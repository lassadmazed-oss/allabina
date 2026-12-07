'use server'

import { createClient } from '@supabase/supabase-js'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { STAFF_PASSWORD_MIN, requireStaff } from '@/lib/auth'
import { withFlash } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { authClient, sb } from '@/lib/supabase'
import { markSignedIn } from '@/lib/signed-in-hint'

/**
 * «حسابي» — الموظّف يبدّل كلمة سرّه بيده (طلب صاحب المشروع، 19/11/2026: «اعطيني تغيير مود
 * باس تو نبدّلو أنا»).
 *
 * كلمةٌ مؤقّتة (scripts/temp-password.mjs) تُدخله مرّة؛ الموقع لا يفتح له بعدها إلّا هذه
 * العملية حتّى يختار كلمته. والكلمة الحالية تُطلب دائماً: جلسة مفتوحة على جهاز منسيّ لا
 * تكفي لتبديلها.
 */

/** يتثبّت من الكلمة الحالية بعميل لا يحفظ جلسة ولا يمسّ كعكات صاحب الطلب */
async function passwordMatches(email: string, password: string): Promise<boolean> {
  if (!email || !password) return false
  const probe = createClient(process.env.SUPABASE_URL ?? '', process.env.SUPABASE_PUBLISHABLE_KEY ?? '', { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await probe.auth.signInWithPassword({ email, password })
  if (error || !data.session) return false
  await probe.auth.signOut({ scope: 'local' })
  return true
}

export async function changeStaffPasswordAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, undefined, { allowTemporary: true })
  const page = `/${locale}/admin/compte`

  const current = String(form.get('current') ?? '')
  const password = String(form.get('password') ?? '')
  if (password.length < STAFF_PASSWORD_MIN) redirect(withFlash(page, 'err', 'password_short_staff'))
  if (password !== String(form.get('password2') ?? '')) redirect(withFlash(page, 'err', 'password_mismatch'))
  if (password === current) redirect(withFlash(page, 'err', 'password_same'))
  if (!session.email || !(await passwordMatches(session.email, current))) redirect(withFlash(page, 'err', 'password_wrong'))

  // الكلمة الجديدة تُنهي صفة «مؤقّتة»: من هنا يفتح له الموقع كلّ ما يحقّ له
  const { error } = await sb().auth.admin.updateUserById(session.userId, { password, app_metadata: { temp_password: false } })
  if (error) redirect(withFlash(page, 'err', 'generic'))

  // تبديل الكلمة يُسقط الجلسات القديمة (ومنها هذه): يدخل من جديد بالكلمة الجديدة
  const client = await authClient()
  const { error: signInError } = await client.auth.signInWithPassword({ email: session.email, password })
  if (!signInError) await markSignedIn()

  await audit(session, 'user.password_change', 'user', session.userId)
  redirect(withFlash(page, 'ok', 'password_set'))
}
