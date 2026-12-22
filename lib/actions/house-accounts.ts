'use server'

import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { PASSWORD_MIN, normalizePhone, phoneAlias } from '@/lib/citizens'
import { isUuid, str, withFlash, withOpen } from '@/lib/form'
import { closeTeamProducts } from '@/lib/house-queries'
import { toLocale } from '@/lib/i18n'
import { revalidatePath } from '@/lib/revalidate'
import { sb } from '@/lib/supabase'

/**
 * كونتوات المنتوجات متاع الإدارة (سيف، 22/12/2026): «اصنع لي 2 كونت illimité … هذوما متاع الإدارة، أنا نعطيهم اللي نحبّ
 * من الخدّامة». المدير وحدو (users.manage) يعملهم، يبدّل كلمة السرّ (كي يعطي الكونت لواحد آخر)، ويوقّفهم. الكونت يهبّط
 * المنتوجات باسم «اللَّبنة» برك (lib/auth.ts requireSupplier). كلمة السرّ ما تتكتبش في سجلّ التدقيق.
 */

const pageOf = (locale: string): string => `/${locale}/admin/choix/comptes`

export async function createHouseAccountAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'users.manage')
  const page = pageOf(locale)
  const again = withOpen(page, 'new')

  const fullName = str(form, 'full_name').slice(0, 120)
  const phone = normalizePhone(str(form, 'phone'))
  const password = String(form.get('password') ?? '')
  if (fullName.length < 2) redirect(withFlash(again, 'err', 'full_name_required'))
  if (!phone) redirect(withFlash(again, 'err', 'phone_invalid'))
  if (password.length < PASSWORD_MIN) redirect(withFlash(again, 'err', 'password_short'))

  // رقم عندو ملفّ حريف ما يولّيش كونت منتوجات: صاحبو ما عادش يدخل لملفّو
  const { data: known } = await sb().from('citizens').select('id').eq('phone', phone).maybeSingle()
  if (known) redirect(withFlash(again, 'err', 'house_phone_known'))

  const { data: created, error: createError } = await sb().auth.admin.createUser({ email: phoneAlias(phone), password, email_confirm: true })
  if (createError || !created.user) {
    const taken = /already|registered|exists/i.test(createError?.message ?? '')
    redirect(withFlash(again, 'err', taken ? 'house_phone_known' : 'generic'))
  }
  const userId = created.user.id

  const { data: role } = await sb().from('roles').select('id').eq('code', 'fournisseur').maybeSingle()
  const { error: profileError } = await sb().from('users').insert({ id: userId, kind: 'supplier', full_name: fullName, phone, locale })
  const { error: roleError } = profileError || !role ? { error: true } : await sb().from('user_roles').insert({ user_id: userId, role_id: role.id, granted_by: actor.userId })
  const { error: memberError } = roleError ? { error: true } : await sb().from('house_members').insert({ user_id: userId, created_by: actor.userId })
  if (memberError) {
    // كونت ناقص ما يقعدش
    await sb().auth.admin.deleteUser(userId)
    redirect(withFlash(again, 'err', 'generic'))
  }

  await audit(actor, 'house_account.create', 'user', userId, { after: { full_name: fullName, phone } })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'house_created'))
}

/**
 * «يهبّط المنتوجات» لعضو من الفريق (سيف، 22/12/2026، على بطاقتي Moemen وImen): نفس حسابو ورقمو وكلمة سرّو، دورو يقعد
 * كيما هو، ويزيد باب «منتوجات اللَّبنة». الغلقان ينحّي الباب برك؛ المنتوجات اللي هبّطها تقعد.
 */
export async function setTeamProductsAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'users.manage')
  const userId = str(form, 'user_id')
  const on = str(form, 'to') === 'on'
  const back = str(form, 'from') === 'comptes' ? pageOf(locale) : `/${locale}/admin/utilisateurs#m-${userId}`
  if (!isUuid(userId)) redirect(withFlash(pageOf(locale), 'err', 'not_found'))
  // المدير ما يعطيهاش لروحو: هو اللي يصادق على هالمنتوجات
  if (userId === actor.userId) redirect(withFlash(back, 'err', 'self_change'))
  const { data: person } = await sb().from('users').select('kind, status, full_name').eq('id', userId).maybeSingle()
  if (!person || person.kind !== 'staff') redirect(withFlash(back, 'err', 'not_found'))

  if (!on) {
    if (!(await closeTeamProducts(userId))) redirect(withFlash(back, 'err', 'generic'))
  } else {
    if (person.status !== 'active') redirect(withFlash(back, 'err', 'not_found'))
    // عندو شركتو هو: فضاء الشركة يحلّها هي، موش «اللَّبنة»
    const [{ data: own }, { data: role }] = await Promise.all([
      sb().from('suppliers').select('id').eq('user_id', userId).maybeSingle(),
      sb().from('roles').select('id').eq('code', 'fournisseur').maybeSingle(),
    ])
    if (own) redirect(withFlash(back, 'err', 'house_own_company'))
    if (!role) redirect(withFlash(back, 'err', 'generic'))
    const { error: memberError } = await sb().from('house_members').upsert({ user_id: userId, created_by: actor.userId }, { onConflict: 'user_id', ignoreDuplicates: true })
    if (memberError) redirect(withFlash(back, 'err', 'generic'))
    const { error: roleError } = await sb().from('user_roles').upsert({ user_id: userId, role_id: role.id, granted_by: actor.userId }, { onConflict: 'user_id,role_id', ignoreDuplicates: true })
    if (roleError) {
      await closeTeamProducts(userId)
      redirect(withFlash(back, 'err', 'generic'))
    }
  }
  await audit(actor, on ? 'house_account.team_add' : 'house_account.team_remove', 'user', userId, { after: { full_name: person.full_name } })
  revalidatePath(back)
  redirect(withFlash(back, 'ok', on ? 'house_team_on' : 'house_team_off'))
}

/** الكونت بمعرّفو، كان هو كونت منتوجات وحدو: حساب عضو من الفريق ما تتبدّلش كلمة سرّو وما يتوقّفش من هنا */
async function memberStatus(userId: string): Promise<string | null> {
  if (!isUuid(userId)) return null
  const { data } = await sb().from('house_members').select('users!house_members_user_id_fkey(status, kind)').eq('user_id', userId).maybeSingle()
  const user = (data as unknown as { users: { status: string; kind: string } | null } | null)?.users
  return user?.kind === 'supplier' ? user.status : null
}

/** كلمة سرّ جديدة: اللي كان داخل بالقديمة يخرج من كلّ تليفون */
export async function setHousePasswordAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'users.manage')
  const page = pageOf(locale)
  const userId = str(form, 'user_id')
  if ((await memberStatus(userId)) === null) redirect(withFlash(page, 'err', 'not_found'))
  const again = withOpen(page, `pw-${userId}`)
  const password = String(form.get('password') ?? '')
  if (password.length < PASSWORD_MIN) redirect(withFlash(again, 'err', 'password_short'))

  const { error } = await sb().auth.admin.updateUserById(userId, { password })
  if (error) redirect(withFlash(again, 'err', 'generic'))
  const { error: endError } = await sb().rpc('end_house_sessions', { p_user: userId })
  await audit(actor, 'house_account.password', 'user', userId, {})
  if (endError) redirect(withFlash(again, 'err', 'house_sessions_open'))
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'house_password'))
}

export async function setHouseStatusAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'users.manage')
  const page = pageOf(locale)
  const userId = str(form, 'user_id')
  const to = str(form, 'to')
  const before = await memberStatus(userId)
  if (before === null || (to !== 'active' && to !== 'suspended')) redirect(withFlash(page, 'err', 'not_found'))

  const { error } = await sb().from('users').update({ status: to }).eq('id', userId)
  if (error) redirect(withFlash(page, 'err', 'generic'))
  await audit(actor, to === 'active' ? 'house_account.reactivate' : 'house_account.suspend', 'user', userId, { before: { status: before }, after: { status: to } })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', to === 'active' ? 'user_reactivated' : 'user_suspended'))
}
