'use server'

import { revalidatePath } from '@/lib/revalidate'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { STAFF_PASSWORD_MIN, requireStaff } from '@/lib/auth'
import { isEmailAddress, isUuid, str, withFlash, withOpen } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { EDITABLE_ROLES, RETIRED_PERMISSIONS, ROLE_MATRIX, STAFF_ROLES, effectivePermissions, normalizeGrant, overridesFor } from '@/lib/rbac'
import { isTeamSection, pickedFromSections } from '@/lib/rights'
import { sb } from '@/lib/supabase'
import { notifyUser } from '@/lib/notify-user'

/**
 * حسابات الفريق وأدوارها — §11.1.
 * لا أحد يبدّل حالة حسابه أو أدواره بنفسه: مديرٌ يسحب صلاحيته خطأً لا
 * يجد من يرجعها له.
 */


/** الأدوار المختارة في النموذج — أدوار الموظّفين وحدها */
function pickedRoles(form: FormData): string[] {
  const picked = form.getAll('roles').map((v) => String(v))
  return [...new Set(picked)].filter((code) => (STAFF_ROLES as readonly string[]).includes(code))
}

async function roleIds(codes: string[]): Promise<number[]> {
  const { data } = await sb().from('roles').select('id, code').in('code', codes)
  return (data ?? []).map((r) => r.id as number)
}

export async function createStaffAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'users.manage')
  const page = `/${locale}/admin/utilisateurs`

  const fullName = str(form, 'full_name')
  const email = str(form, 'email').toLowerCase()
  const password = String(form.get('password') ?? '')
  const roles = pickedRoles(form)
  // a refusal opens the «new account» fold again, the message at its top (manager 09/12, settings sweep B)
  const again = withOpen(`${page}#new-staff`, 'staff')

  if (fullName.length < 2) redirect(withFlash(again, 'err', 'full_name_required'))
  if (!isEmailAddress(email)) redirect(withFlash(again, 'err', 'email_invalid'))
  if (password.length < STAFF_PASSWORD_MIN) redirect(withFlash(again, 'err', 'password_short_staff'))
  if (roles.length === 0) redirect(withFlash(again, 'err', 'role_required'))

  const { data: created, error: createError } = await sb().auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { temp_password: true },
  })
  if (createError || !created.user) {
    const taken = /already|registered|exists/i.test(createError?.message ?? '')
    redirect(withFlash(again, 'err', taken ? 'email_taken' : 'generic'))
  }
  const userId = created.user.id

  const { error: profileError } = await sb()
    .from('users')
    .insert({ id: userId, kind: 'staff', full_name: fullName, email, locale })
  const ids = profileError ? [] : await roleIds(roles)
  const { error: rolesError } = profileError
    ? { error: profileError }
    : await sb()
        .from('user_roles')
        .insert(ids.map((role_id) => ({ user_id: userId, role_id, granted_by: actor.userId })))

  if (profileError || rolesError || ids.length === 0) {
    // حسابٌ بلا ملفّ أو بلا دور لا يُترك: يُمحى كاملاً
    await sb().auth.admin.deleteUser(userId)
    redirect(withFlash(again, 'err', 'generic'))
  }

  await audit(actor, 'user.create', 'user', userId, { after: { full_name: fullName, email, roles } })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'user_created'))
}

export async function setUserRolesAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'users.manage')
  const page = `/${locale}/admin/utilisateurs`
  const userId = str(form, 'user_id')
  const roles = pickedRoles(form)

  if (!isUuid(userId)) redirect(withFlash(page, 'err', 'not_found'))
  if (userId === actor.userId) redirect(withFlash(page, 'err', 'self_change'))
  if (roles.length === 0) redirect(withFlash(page, 'err', 'role_required'))

  const { data: target } = await sb().from('users').select('id, kind').eq('id', userId).maybeSingle()
  if (!target || target.kind !== 'staff') redirect(withFlash(page, 'err', 'not_found'))

  const { data: beforeRows } = await sb().from('user_roles').select('roles(code)').eq('user_id', userId)
  const before = ((beforeRows ?? []) as unknown as { roles: { code: string } | null }[])
    .map((r) => r.roles?.code)
    .filter(Boolean)

  const ids = await roleIds(roles)
  if (ids.length === 0) redirect(withFlash(page, 'err', 'role_required'))

  // الإدراج قبل الحذف: لو فشل الإدراج بقيت الأدوار القديمة، ولا يبقى الحساب بلا دور
  const { error: upsertError } = await sb()
    .from('user_roles')
    .upsert(
      ids.map((role_id) => ({ user_id: userId, role_id, granted_by: actor.userId })),
      { onConflict: 'user_id,role_id', ignoreDuplicates: true }
    )
  if (upsertError) redirect(withFlash(page, 'err', 'generic'))
  // أدوار الفريق برك تتبدّل هنا (الحساب الواحد، 26/11/2026): دور المزوّد متاع شركتو يقعد، شركتو ما تتسكّرش
  const staffIds = await roleIds([...STAFF_ROLES])
  const { error: deleteError } = await sb()
    .from('user_roles')
    .delete()
    .eq('user_id', userId)
    .in('role_id', staffIds)
    .not('role_id', 'in', `(${ids.join(',')})`)
  if (deleteError) redirect(withFlash(page, 'err', 'generic'))

  await audit(actor, 'user.roles', 'user', userId, { before: { roles: before }, after: { roles } })
  // هو يعرف (إشعارات الدفعة الخامسة): التبديل من عند واحد آخر ديما (self_change ممنوع)
  await notifyUser(userId, 'account_rights_changed', {}, '/admin')
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'roles_updated'))
}

export async function setUserStatusAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'users.manage')
  const page = `/${locale}/admin/utilisateurs`
  const userId = str(form, 'user_id')
  const to = str(form, 'to')

  if (!isUuid(userId) || (to !== 'active' && to !== 'suspended')) redirect(withFlash(page, 'err', 'not_found'))
  if (userId === actor.userId) redirect(withFlash(page, 'err', 'self_change'))

  const { data: before } = await sb().from('users').select('id, kind, status').eq('id', userId).maybeSingle()
  if (!before || before.kind !== 'staff') redirect(withFlash(page, 'err', 'not_found'))

  const { error } = await sb().from('users').update({ status: to }).eq('id', userId)
  if (error) redirect(withFlash(page, 'err', 'generic'))

  await audit(actor, to === 'active' ? 'user.reactivate' : 'user.suspend', 'user', userId, {
    before: { status: before.status },
    after: { status: to },
  })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', to === 'active' ? 'user_reactivated' : 'user_suspended'))
}

// ───────────────────────────────────────────────── صلاحيات الأدوار (§11.1)

async function grantsOf(roleCode: string): Promise<string[]> {
  const { data } = await sb().from('roles').select('role_permissions(permission_code)').eq('code', roleCode).maybeSingle()
  const rows = (data?.role_permissions ?? []) as { permission_code: string }[]
  return rows.map((r) => r.permission_code).sort()
}

/**
 * يكتب صلاحيات دور ويسجّل الفرق. يرجع false إن رفضت القاعدة.
 *
 * Only a role whose shown rights changed is written and logged (manager 09/12, settings sweep A): the template form
 * sends every role, and the retired rights (RETIRED_PERMISSIONS) are never shown in it, so comparing them made one tick
 * rewrite and log every role still holding one. A role keeps its retired rights as they are.
 */
async function applyGrant(
  actor: { userId: string; fullName: string },
  role: string,
  wanted: readonly string[],
  action: string
): Promise<boolean> {
  const held = await grantsOf(role)
  const kept = held.filter((p) => RETIRED_PERMISSIONS.includes(p))
  const before = held.filter((p) => !RETIRED_PERMISSIONS.includes(p))
  const after = [...new Set(wanted)].filter((p) => !RETIRED_PERMISSIONS.includes(p)).sort()
  if (before.join('|') === after.join('|')) return true
  const { error } = await sb().rpc('set_role_permissions', { p_role: role, p_permissions: [...after, ...kept].sort() })
  if (error) return false
  await audit(actor, action, 'role', role, { before: { permissions: before }, after: { permissions: after } })
  return true
}

/**
 * المصفوفة كلّها في نموذج واحد: خانة لكلّ (دور، صلاحية). المدير العامّ خارج
 * النموذج — صلاحياته لا تُنقَص، والقاعدة ترفض ذلك ولو طُلب.
 */
export async function setRolePermissionsAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'users.manage')
  const page = `/${locale}/admin/utilisateurs`

  for (const role of EDITABLE_ROLES) {
    const wanted = normalizeGrant(
      role,
      form.getAll(`grant:${role}`).map((v) => String(v))
    )
    if (!wanted) continue
    if (!(await applyGrant(actor, role, wanted, 'role.permissions'))) redirect(withFlash(page, 'err', 'generic'))
  }

  revalidatePath(`/${locale}/admin`, 'layout')
  redirect(withFlash(page, 'ok', 'permissions_saved'))
}

// ───────────────────────────────────────────────── بطاقة صلاحيات الشخص (24/11/2026)

type Overrides = { grants: string[]; revokes: string[] }

/** ما تعطيه أدوار هذا الحساب اليوم، وأسماء أدواره */
async function rolePermissionsOf(userId: string): Promise<{ roles: string[]; permissions: Set<string> }> {
  const { data } = await sb().from('user_roles').select('roles(code, role_permissions(permission_code))').eq('user_id', userId)
  const rows = (data ?? []) as unknown as { roles: { code: string; role_permissions: { permission_code: string }[] } | null }[]
  const permissions = new Set<string>()
  for (const row of rows) for (const p of row.roles?.role_permissions ?? []) permissions.add(p.permission_code)
  return { roles: rows.map((r) => r.roles?.code ?? '').filter(Boolean), permissions }
}

async function overridesOf(userId: string): Promise<Overrides> {
  const { data } = await sb().from('user_permissions').select('permission_code, granted').eq('user_id', userId)
  const rows = (data ?? []) as { permission_code: string; granted: boolean }[]
  return { grants: rows.filter((r) => r.granted).map((r) => r.permission_code).sort(), revokes: rows.filter((r) => !r.granted).map((r) => r.permission_code).sort() }
}

/** من تُفتح بطاقته: موظّف، غير صاحب الجلسة، وغير مدير عامّ (صلاحياته كاملة ولا تُنقَص) */
async function sheetTarget(actor: { userId: string }, locale: string, userId: string): Promise<{ page: string; fromRoles: Set<string> }> {
  const list = `/${locale}/admin/utilisateurs`
  if (!isUuid(userId)) redirect(withFlash(list, 'err', 'not_found'))
  const page = `${list}/${userId}`
  if (userId === actor.userId) redirect(withFlash(page, 'err', 'self_change'))
  const { data: target } = await sb().from('users').select('id, kind').eq('id', userId).maybeSingle()
  if (!target || target.kind !== 'staff') redirect(withFlash(list, 'err', 'not_found'))
  const { roles, permissions } = await rolePermissionsOf(userId)
  if (roles.includes('super_admin')) redirect(withFlash(page, 'err', 'rights_locked'))
  return { page, fromRoles: permissions }
}

async function writeOverrides(actor: { userId: string; fullName: string }, userId: string, next: Overrides, action: string): Promise<boolean> {
  const before = await overridesOf(userId)
  if (before.grants.join('|') === next.grants.join('|') && before.revokes.join('|') === next.revokes.join('|')) return true
  const { error } = await sb().rpc('set_user_permissions', { p_user: userId, p_grants: next.grants, p_revokes: next.revokes, p_actor: actor.userId })
  if (error) return false
  await audit(actor, action, 'user', userId, { before, after: next })
  return true
}

/**
 * «كل تاس تخرج لنا ويخرج لنا قدامها واش نعطيوها واش ما نعطيوهاش»: البطاقة كلّها في نموذج واحد، علامة لكلّ
 * عملية. ما يُحفظ هو الفرق مع أدواره (ما زِيد له وما نُزع منه)، فتبديل دوره لاحقاً لا يمحو ما خُصّ به.
 */
export async function setUserPermissionsAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'users.manage')
  const userId = str(form, 'user_id')
  const { page, fromRoles } = await sheetTarget(actor, locale, userId)

  const picked = form.getAll('grant').map((v) => String(v))
  const { grants, revokes } = overridesFor(fromRoles, picked)
  if (!(await writeOverrides(actor, userId, { grants: [...grants].sort(), revokes: [...revokes].sort() }, 'user.permissions'))) redirect(withFlash(page, 'err', 'generic'))
  await notifyUser(userId, 'account_rights_changed', {}, '/admin')

  revalidatePath(`/${locale}/admin`, 'layout')
  redirect(withFlash(page, 'ok', 'rights_saved'))
}

/** «كما في دوره»: يُمحى ما زِيد له وما نُزع منه */
export async function resetUserPermissionsAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'users.manage')
  const userId = str(form, 'user_id')
  const { page } = await sheetTarget(actor, locale, userId)

  if (!(await writeOverrides(actor, userId, { grants: [], revokes: [] }, 'user.permissions_reset'))) redirect(withFlash(page, 'err', 'generic'))
  await notifyUser(userId, 'account_rights_changed', {}, '/admin')

  revalidatePath(`/${locale}/admin`, 'layout')
  redirect(withFlash(page, 'ok', 'rights_reset'))
}

/** الرجوع للإعدادات الأصلية (lib/rbac.ts) — لمن بدّل ثمّ ندم */
export async function resetRolePermissionsAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'users.manage')
  const page = `/${locale}/admin/utilisateurs`

  for (const role of EDITABLE_ROLES) {
    if (!(await applyGrant(actor, role, ROLE_MATRIX[role], 'role.reset'))) redirect(withFlash(page, 'err', 'generic'))
  }

  revalidatePath(`/${locale}/admin`, 'layout')
  redirect(withFlash(page, 'ok', 'permissions_reset'))
}

// ───────────────────────────────────────────────── صفحة الفريق على طريقة مزاد (02/12/2026)

/**
 * «سجّل» في بطاقة العضو — صاحب المشروع، 02/12/2026 (صفحة الفريق متاع مزاد): «دونك كيف نتعامل معها كيف من هكاك».
 * - دور بنقرة (choice = رمز دور): يولّي دورو هذا وحدو، وما زِيد له وما نُزع منه يتمحى — يرجع كيما الدور بالضبط.
 * - «على القياس» (choice = custom): أدوارو تقعد، والأقسام المعلَّمة تتكتب فرقاً على أدوارو (نفس بطاقة الصلاحيات):
 *   قسم معلَّم ← عملياتو الكلّ، «جزئي» ما تمسّش ← كيما هو، موش معلَّم ← حتّى وحدة.
 * ما حدّ يبدّل روحو؛ المدير العامّ ما يتعملّوش «على القياس» (صلاحياتو كاملة)، أما ينجم يتبدّل دورو.
 */
export async function saveTeamMemberAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'users.manage')
  const list = `/${locale}/admin/utilisateurs`
  const userId = str(form, 'user_id')
  if (!isUuid(userId)) redirect(withFlash(list, 'err', 'not_found'))
  const page = `${list}#m-${userId}`
  if (userId === actor.userId) redirect(withFlash(page, 'err', 'self_change'))

  const { data: target } = await sb().from('users').select('id, kind').eq('id', userId).maybeSingle()
  if (!target || target.kind !== 'staff') redirect(withFlash(list, 'err', 'not_found'))

  const choice = str(form, 'choice')
  const { roles: rolesBefore, permissions: fromRoles } = await rolePermissionsOf(userId)
  const before = await overridesOf(userId)
  let changed = false

  if ((STAFF_ROLES as readonly string[]).includes(choice)) {
    const staffBefore = rolesBefore.filter((r) => (STAFF_ROLES as readonly string[]).includes(r)).sort()
    if (staffBefore.join('|') !== choice) {
      const ids = await roleIds([choice])
      if (ids.length !== 1) redirect(withFlash(page, 'err', 'role_required'))
      // الإدراج قبل الحذف: لو فشل الإدراج يقعد الدور القديم، ولا يبقى الحساب بلا دور
      const { error: upsertError } = await sb()
        .from('user_roles')
        .upsert([{ user_id: userId, role_id: ids[0], granted_by: actor.userId }], { onConflict: 'user_id,role_id', ignoreDuplicates: true })
      if (upsertError) redirect(withFlash(page, 'err', 'generic'))
      // دور المزوّد متاع شركتو يقعد (الحساب الواحد): أدوار الفريق برك تتبدّل
      const staffIds = await roleIds([...STAFF_ROLES])
      const { error: deleteError } = await sb().from('user_roles').delete().eq('user_id', userId).in('role_id', staffIds).neq('role_id', ids[0])
      if (deleteError) redirect(withFlash(page, 'err', 'generic'))
      await audit(actor, 'user.roles', 'user', userId, { before: { roles: staffBefore }, after: { roles: [choice] } })
      changed = true
    }
    if (before.grants.length > 0 || before.revokes.length > 0) {
      if (!(await writeOverrides(actor, userId, { grants: [], revokes: [] }, 'user.permissions_reset'))) redirect(withFlash(page, 'err', 'generic'))
      changed = true
    }
  } else if (choice === 'custom') {
    if (rolesBefore.includes('super_admin')) redirect(withFlash(page, 'err', 'rights_locked'))
    const full = form.getAll('full').map(String).filter(isTeamSection)
    const keep = form.getAll('keep').map(String).filter(isTeamSection)
    const held = effectivePermissions(fromRoles, [
      ...before.grants.map((permission_code) => ({ permission_code, granted: true })),
      ...before.revokes.map((permission_code) => ({ permission_code, granted: false })),
    ])
    const { grants, revokes } = overridesFor(fromRoles, pickedFromSections(held, full, keep))
    const next = { grants: [...grants].sort(), revokes: [...revokes].sort() }
    changed = before.grants.join('|') !== next.grants.join('|') || before.revokes.join('|') !== next.revokes.join('|')
    if (!(await writeOverrides(actor, userId, next, 'user.permissions'))) redirect(withFlash(page, 'err', 'generic'))
  } else {
    redirect(withFlash(page, 'err', 'generic'))
  }

  if (changed) await notifyUser(userId, 'account_rights_changed', {}, '/admin')
  revalidatePath(`/${locale}/admin`, 'layout')
  redirect(withFlash(page, 'ok', 'rights_saved'))
}
