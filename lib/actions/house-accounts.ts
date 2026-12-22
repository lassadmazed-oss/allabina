'use server'

import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { PASSWORD_MIN, normalizePhone, phoneAlias } from '@/lib/citizens'
import { isUuid, str, withFlash, withOpen } from '@/lib/form'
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

/** الكونت بمعرّفو، كان هو كونت منتوجات: معرّف حساب آخر ما يعدّيش من هنا */
async function memberStatus(userId: string): Promise<string | null> {
  if (!isUuid(userId)) return null
  const { data } = await sb().from('house_members').select('users!house_members_user_id_fkey(status)').eq('user_id', userId).maybeSingle()
  return (data as unknown as { users: { status: string } | null } | null)?.users?.status ?? null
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
