'use server'

import { revalidatePath } from '@/lib/revalidate'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { normalizePhone } from '@/lib/citizens'
import { isUuid, str, withFlash } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { STAFF_ROLES } from '@/lib/rbac'
import { sb } from '@/lib/supabase'
import { notifyUser } from '@/lib/notify-user'
import { closeTeamProducts } from '@/lib/house-queries'

/**
 * الفريق من حساب عادي — صاحب المشروع (24/11/2026): «يعمل كونت نتاعو عادي … وأنا نلوّج على النمرو هذاك، أنا
 * نعرفو نمرو … مش "انت تخدم في فريق اللَّبنة"، لا: يعمل كونت عادي، وأنا وقت اللي نحبّ نفتحو، وقت نحبّ نحّي».
 *
 * - الشخص يعمل حساب حريف عادي (التليفون).
 * - `openAdminAction` (users.manage): المدير يلقاه بالنومرو في «الحسابات والأدوار»، يختار دور، ويحلّلو الإدارة —
 *   الحساب يولّي «فريق» بنفس التليفون ونفس كلمة السرّ، وملفّو يبقى.
 * - `closeAdminAction` (users.manage): يرجّعو حساب عادي — أدوار الفريق تتنحّى، وملفّو يرجعلو.
 * المدير ما ينجّمش يمسّ حسابو هو. لا شيء يتفسخ.
 */

const accountsPage = (locale: string, tel: string) => `/${locale}/admin/utilisateurs${tel ? `?tel=${encodeURIComponent(tel)}` : ''}`

async function roleId(code: string): Promise<number | null> {
  const { data } = await sb().from('roles').select('id').eq('code', code).maybeSingle()
  return (data?.id as number | undefined) ?? null
}

export async function openAdminAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'users.manage')
  const back = accountsPage(locale, normalizePhone(str(form, 'tel')) ?? '')
  const userId = str(form, 'user_id')
  const role = str(form, 'role')

  if (!isUuid(userId)) redirect(withFlash(back, 'err', 'not_found'))
  if (userId === actor.userId) redirect(withFlash(back, 'err', 'self_change'))
  if (!(STAFF_ROLES as readonly string[]).includes(role)) redirect(withFlash(back, 'err', 'role_required'))

  // حساب عادي، مفعَّل، وعندو ملفّ حريف بالتليفون
  const { data: profile } = await sb().from('users').select('id, kind, status, full_name').eq('id', userId).maybeSingle()
  if (!profile || profile.kind !== 'citizen' || profile.status !== 'active') redirect(withFlash(back, 'err', 'not_found'))
  const { data: file } = await sb().from('citizens').select('id, phone').eq('user_id', userId).maybeSingle()
  if (!file) redirect(withFlash(back, 'err', 'not_found'))

  const staffRole = await roleId(role)
  const clientRole = await roleId('citoyen')
  if (!staffRole) redirect(withFlash(back, 'err', 'role_required'))

  // الدور أوّلاً، ثمّ النوع (مشروط: حساب عادي مفعَّل)، ثمّ دور الحريف يتنحّى
  const { error: roleError } = await sb()
    .from('user_roles')
    .upsert({ user_id: userId, role_id: staffRole, granted_by: actor.userId }, { onConflict: 'user_id,role_id', ignoreDuplicates: true })
  if (roleError) redirect(withFlash(back, 'err', 'generic'))
  const { data: switched } = await sb().from('users').update({ kind: 'staff' }).eq('id', userId).eq('kind', 'citizen').eq('status', 'active').select('id').maybeSingle()
  if (!switched) {
    await sb().from('user_roles').delete().eq('user_id', userId).eq('role_id', staffRole)
    redirect(withFlash(back, 'err', 'not_found'))
  }
  if (clientRole) await sb().from('user_roles').delete().eq('user_id', userId).eq('role_id', clientRole)

  await audit(actor, 'user.team_add', 'user', userId, { after: { full_name: profile.full_name, phone: file.phone, role } })
  // هو يعرف (إشعارات الدفعة الخامسة)
  await notifyUser(userId, 'admin_opened', {}, '/admin')
  revalidatePath(`/${locale}/admin/utilisateurs`)
  redirect(withFlash(`/${locale}/admin/utilisateurs`, 'ok', 'team_added'))
}

export async function closeAdminAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'users.manage')
  const page = `/${locale}/admin/utilisateurs`
  const userId = str(form, 'user_id')

  if (!isUuid(userId)) redirect(withFlash(page, 'err', 'not_found'))
  if (userId === actor.userId) redirect(withFlash(page, 'err', 'self_change'))

  // عضو فريق جاء من حساب عادي (عندو ملفّ حريف) — حسابات الفريق بالإيميل تتوقف من «أوقف» كيما قبل
  const { data: profile } = await sb().from('users').select('id, kind, full_name').eq('id', userId).maybeSingle()
  if (!profile || profile.kind !== 'staff') redirect(withFlash(page, 'err', 'not_found'))
  const { data: file } = await sb().from('citizens').select('id, phone').eq('user_id', userId).maybeSingle()
  if (!file) redirect(withFlash(page, 'err', 'not_found'))
  const clientRole = await roleId('citoyen')
  if (!clientRole) redirect(withFlash(page, 'err', 'generic'))

  const { data: beforeRows } = await sb().from('user_roles').select('roles(code)').eq('user_id', userId)
  const before = ((beforeRows ?? []) as unknown as { roles: { code: string } | null }[]).map((r) => r.roles?.code).filter(Boolean)

  // دور الحريف يرجع أوّلاً، ثمّ النوع (مشروط)، ثمّ أدوار الفريق تتنحّى
  const { error: roleError } = await sb()
    .from('user_roles')
    .upsert({ user_id: userId, role_id: clientRole, granted_by: actor.userId }, { onConflict: 'user_id,role_id', ignoreDuplicates: true })
  if (roleError) redirect(withFlash(page, 'err', 'generic'))
  const { data: switched } = await sb().from('users').update({ kind: 'citizen' }).eq('id', userId).eq('kind', 'staff').select('id').maybeSingle()
  if (!switched) redirect(withFlash(page, 'err', 'generic'))
  // أدوار الفريق برك تتنحّى (الحساب الواحد، 26/11/2026): عندو شركة؟ دور المزوّد يقعد وفضاء شركتو يقعد
  const { data: staffRoles } = await sb().from('roles').select('id').eq('kind', 'staff')
  const staffIds = ((staffRoles ?? []) as { id: number }[]).map((r) => r.id)
  if (staffIds.length) await sb().from('user_roles').delete().eq('user_id', userId).in('role_id', staffIds)
  // «يهبّط المنتوجات» كانت بصفتو من الفريق: تتسكّر معاها (22/12/2026)
  await closeTeamProducts(userId)
  // ما زِيد له وما نُزع منه يُمحى مع أدواره: من أُعيد للفريق لاحقاً يبدأ من دوره الجديد، لا من بطاقة قديمة
  await sb().from('user_permissions').delete().eq('user_id', userId)

  await audit(actor, 'user.team_remove', 'user', userId, { before: { roles: before }, after: { full_name: profile.full_name, phone: file.phone } })
  await notifyUser(userId, 'admin_closed', {}, null)
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'team_removed'))
}
