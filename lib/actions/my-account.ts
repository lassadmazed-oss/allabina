'use server'

import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireSupplier } from '@/lib/auth'
import { PASSWORD_LIMITS } from '@/lib/citizen-account'
import { str, withFlash } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { accountLogin, loginPasswordMatches } from '@/lib/my-account'
import { revalidatePath } from '@/lib/revalidate'
import { markSignedIn } from '@/lib/signed-in-hint'
import { authClient, sb } from '@/lib/supabase'

/**
 * أفعال «حسابي» لحساب الشركة/المعماري (fournisseur): الاسم وكلمة السرّ. الحساب ديما من الجلسة (requireSupplier)، موش من
 * الفورمولار؛ كلّ فعل يرجع للصفحة بكلمة (#details / #password). تبديل الإيميل والنمرة: شريحة جاية (الإيميل يحتاج purpose
 * جديد في account_codes = ميقراسيون، والنمرة تمسّ مسار تبديل النمرة المشترك).
 */

type Part = 'details' | 'password'
const page = (locale: string): string => `/${locale}/fournisseur/compte`
/** `in`: السطر اللي تتحلّ وتقول فيه الكلمة (#part ما يوصلش للخادم) */
const back = (locale: string, part: Part, kind: 'ok' | 'err', code: string): string => withFlash(`${page(locale)}?in=${part}#${part}`, kind, code)

/** «معطياتي»: الاسم واللقب (users.full_name). الحساب من الجلسة */
export async function saveMyAccountNameAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const fullName = str(form, 'full_name').replace(/\s+/g, ' ').slice(0, 120)
  if (fullName.length < 2) redirect(back(locale, 'details', 'err', 'name_required'))
  const { error } = await sb().from('users').update({ full_name: fullName }).eq('id', session.userId)
  if (error) redirect(back(locale, 'details', 'err', 'generic'))
  revalidatePath(`/${locale}/fournisseur`, 'layout')
  redirect(back(locale, 'details', 'ok', 'details_saved'))
}

/** «كلمة السرّ»: الحالية، الجديدة (8–72، نفس «أنشئ حسابك»)، وعاودها. التثبّت على مفتاح الدخول الحقيقي */
export async function setMyAccountPasswordAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const current = String(form.get('current') ?? '')
  const password = String(form.get('password') ?? '')
  if (password.length < PASSWORD_LIMITS.min) redirect(back(locale, 'password', 'err', 'password_short'))
  if (password.length > PASSWORD_LIMITS.max) redirect(back(locale, 'password', 'err', 'password_long'))
  if (password !== String(form.get('password2') ?? '')) redirect(back(locale, 'password', 'err', 'password_mismatch'))

  // جلسة محلولة على جهاز منسي ما تكفيش: الكلمة الحالية قبل كلّ شيء، على إيميل الدخول الحقيقي (يخدم بالإيميل وبالتليفون)
  const login = await accountLogin(session.userId)
  const pw = login.authEmail ? await loginPasswordMatches(login.authEmail, current) : 'wrong'
  if (!login.authEmail || pw !== 'ok') redirect(back(locale, 'password', 'err', pw === 'busy' ? 'password_busy' : 'password_wrong'))
  if (password === current) redirect(back(locale, 'password', 'err', 'password_same'))

  const { error } = await sb().auth.admin.updateUserById(session.userId, { password })
  if (error) redirect(back(locale, 'password', 'err', 'generic'))
  // تبديل الكلمة يسكّر الجلسات الكلّ (هذي زادة): تتحلّ من جديد بالكلمة الجديدة، والأجهزة الأخرى تخرج
  const client = await authClient()
  const { error: signInError } = await client.auth.signInWithPassword({ email: login.authEmail, password })
  if (!signInError) await markSignedIn()
  await audit(session, 'user.password_change', 'user', session.userId, { after: { by: 'settings' } })
  redirect(back(locale, 'password', 'ok', 'password_set'))
}
