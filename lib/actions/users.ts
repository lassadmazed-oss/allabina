'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { isUuid, str, withFlash } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { STAFF_ROLES } from '@/lib/rbac'
import { sb } from '@/lib/supabase'

/**
 * حسابات الفريق وأدوارها — §11.1.
 * لا أحد يبدّل حالة حسابه أو أدواره بنفسه: مديرٌ يسحب صلاحيته خطأً لا
 * يجد من يرجعها له.
 */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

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

  if (fullName.length < 2) redirect(withFlash(page, 'err', 'name_required'))
  if (!EMAIL.test(email)) redirect(withFlash(page, 'err', 'email_invalid'))
  if (password.length < 8) redirect(withFlash(page, 'err', 'password_short'))
  if (roles.length === 0) redirect(withFlash(page, 'err', 'role_required'))

  const { data: created, error: createError } = await sb().auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  })
  if (createError || !created.user) {
    const taken = /already|registered|exists/i.test(createError?.message ?? '')
    redirect(withFlash(page, 'err', taken ? 'email_taken' : 'generic'))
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
    redirect(withFlash(page, 'err', 'generic'))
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
  const { error: deleteError } = await sb()
    .from('user_roles')
    .delete()
    .eq('user_id', userId)
    .not('role_id', 'in', `(${ids.join(',')})`)
  if (deleteError) redirect(withFlash(page, 'err', 'generic'))

  await audit(actor, 'user.roles', 'user', userId, { before: { roles: before }, after: { roles } })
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
