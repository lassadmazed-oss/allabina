'use server'

import { rememberDevice } from '@/lib/citizen-devices'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { adoptVisitorBasket } from '@/lib/board-draft'
import { normalizePhone, phoneAlias } from '@/lib/citizens'
import { DEV_ACCOUNTS, devLoginEnabled } from '@/lib/dev-login'
import { citizenNext, EMAIL_MAX, isEmailAddress } from '@/lib/form'
import { keyHash, takeFormSlot } from '@/lib/form-limits'
import { toLocale } from '@/lib/i18n'
import { isTrade } from '@/lib/partners'
import { authClient, sb } from '@/lib/supabase'
import { emailPartnerSignup } from '@/lib/emails'

/**
 * الدخول والخروج وتسجيل المزوّد.
 *
 * الدخول يمرّ دائماً من عميل الجلسة (authClient) — لا من العميل السرّي:
 * دخولٌ على العميل السرّي كان سيحمّله جلسة مستخدم، فتصير كلّ قراءة بعده
 * بصلاحيات ذلك المستخدم لا بالمفتاح السرّي.
 */

export type LoginState = { error?: 'wrong' | 'suspended' | 'too_many'; email?: string }

export async function loginAction(_prev: LoginState, form: FormData): Promise<LoginState> {
  const locale = toLocale(form.get('locale'))
  // الموظّف والمزوّد يدخلان ببريدهما؛ المواطن برقم هاتفه (بلا SMS)
  const email = String(form.get('email') ?? '').trim().toLowerCase().slice(0, EMAIL_MAX + 1)
  const password = String(form.get('password') ?? '')
  if (!email || !password) return { error: 'wrong', email }
  const phone = email.includes('@') ? null : normalizePhone(email)
  if (!email.includes('@') && !phone) return { error: 'wrong', email }

  // تخمين كلمات السرّ (السبام، 24/11/2026): حدّ لكلّ جهاز، وحدّ لكلّ حساب (رقم ولّا إيميل) — كلّ محاولة
  // تُحسب قبل ما نسألو خادم التوثيق. اللي تعدّى يستنّى ربع ساعة
  if ((await takeFormSlot('login_ip')) !== 'ok' || (await takeFormSlot('login_id', keyHash(`login:${phone ?? email}`))) !== 'ok') return { error: 'too_many', email }

  const client = await authClient()
  const { data, error } = await client.auth.signInWithPassword({ email: phone ? phoneAlias(phone) : email, password })
  if (error || !data.user) return { error: 'wrong', email }

  const { data: profile } = await sb()
    .from('users')
    .select('kind, status')
    .eq('id', data.user.id)
    .maybeSingle()

  if (!profile || profile.status !== 'active') {
    await client.auth.signOut()
    return { error: 'suspended', email }
  }

  // الاختيار بلا حساب (23/11/2026): حريفٌ اختار زائراً ثمّ دخل بحسابه — ما اختاره يدخل لوحته
  if (profile.kind === 'citizen') {
    const { data: citizen } = await sb().from('citizens').select('id').eq('user_id', data.user.id).maybeSingle()
    if (citizen) await adoptVisitorBasket(citizen.id as string)
    // الجهاز المعروف (23/11/2026): الحريف اللي دخل بتليفونو من هذا المتصفّح يرجّع كلمة سرّو منّو بلا ما يستنّى العون
    if (citizen && phone) await rememberDevice(citizen.id as string)
  }

  redirect(
    profile.kind === 'staff'
      ? `/${locale}/admin`
      : profile.kind === 'supplier'
        ? `/${locale}/fournisseur`
        : citizenNext(String(form.get('next') ?? ''), locale)
  )
}

/** بعد الخروج: صفحة الدخول، أو صفحة التسجيل التي جاء منها — لا عنوان آخر */
const AFTER_LOGOUT = ['connexion', 'citoyen/inscription', 'fournisseur/inscription']

export async function logoutAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const back = String(form.get('back') ?? '')
  // الشاشة التي كان يقصدها (مثلاً «ابعثلنا» من التقدير، وهو داخل بحساب الفريق) تبقى معه بعد الخروج:
  // يدخل بحساب حريف ويصل إليها. وجهة حريف من الموقع وحدها — عنوان آخر يُرمى
  const next = String(form.get('next') ?? '')
  const keep = next !== '' && citizenNext(next, locale) === next ? `?next=${encodeURIComponent(next)}` : ''
  const client = await authClient()
  await client.auth.signOut()
  redirect(`/${locale}/${AFTER_LOGOUT.includes(back) ? back : 'connexion'}${keep}`)
}

/**
 * دخول سريع بحساب تجربة — جهاز التطوير وحده (lib/dev-login.ts: ثلاثة أقفال).
 * خارج ذلك لا يفعل شيئاً: يرجع لصفحة الدخول.
 */
export async function devLoginAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const login = `/${locale}/connexion`
  if (!devLoginEnabled((await headers()).get('host'))) redirect(login)
  const account = DEV_ACCOUNTS.find((a) => a.id === String(form.get('account') ?? ''))
  if (!account) redirect(login)

  const phone = account.login.includes('@') ? null : normalizePhone(account.login)
  const client = await authClient()
  const { data, error } = await client.auth.signInWithPassword({
    email: phone ? phoneAlias(phone) : account.login,
    password: process.env.DEMO_PASSWORD ?? '',
  })
  if (error || !data.user) redirect(`${login}?dev=missing`)

  const { data: profile } = await sb().from('users').select('kind').eq('id', data.user.id).maybeSingle()
  redirect(profile?.kind === 'staff' ? `/${locale}/admin` : profile?.kind === 'supplier' ? `/${locale}/fournisseur` : `/${locale}/citoyen`)
}

// ───────────────────────────────────────── تسجيل مزوّد (§2.3)

export type SignupState = {
  error?: 'company_required' | 'name_required' | 'email_invalid' | 'email_taken' | 'password_short' | 'form_too_many' | 'form_busy' | 'generic'
  values?: { company: string; contact: string; email: string; phone: string; governorate: string; trade: string }
}


export async function supplierSignupAction(_prev: SignupState, form: FormData): Promise<SignupState> {
  const locale = toLocale(form.get('locale'))
  // كلّ خانة بحدّها: نصّ بلا حدّ يتسجّل في القاعدة، يرجع في الصفحة، ويمشي في إيميل الترحيب (السيكيوريتي، 24/11/2026)
  const field = (key: string, max: number) => String(form.get(key) ?? '').trim().slice(0, max)
  const values = {
    company: field('company', 120),
    contact: field('contact', 80),
    email: field('email', EMAIL_MAX + 1).toLowerCase(),
    phone: field('phone', 30),
    governorate: field('governorate', 10),
    trade: field('trade', 30),
  }
  const password = String(form.get('password') ?? '')

  if (values.company.length < 2) return { error: 'company_required', values }
  if (values.contact.length < 2) return { error: 'name_required', values }
  if (!isEmailAddress(values.email)) return { error: 'email_invalid', values }
  if (password.length < 8) return { error: 'password_short', values }

  // السبام (24/11/2026): كلّ تسجيل يفتح حساب ويبعث إيميل ترحيب للعنوان المكتوب — روبوت عمّر الخانة
  // المخبّية ما يتسجّلش، وحدّ لكلّ جهاز وسقف صغير للنهار يحبسو الموقع ما يولّيش يبعث لناس ما طلبوش
  if (String(form.get('company_url') ?? '') !== '') return { error: 'generic', values }
  const slot = await takeFormSlot('partner_signup')
  if (slot !== 'ok') return { error: slot === 'busy' ? 'form_busy' : 'form_too_many', values }

  const { data: created, error: createError } = await sb().auth.admin.createUser({
    email: values.email,
    password,
    email_confirm: true,
  })
  if (createError || !created.user) {
    const taken = /already|registered|exists/i.test(createError?.message ?? '')
    return { error: taken ? 'email_taken' : 'generic', values }
  }
  const userId = created.user.id

  // الحساب بلا ملفّ ولا شركة حسابٌ يتيم: أيّ فشل بعده يمحوه كاملاً
  const fail = async (step: string, message: string): Promise<SignupState> => {
    console.error('supplier signup', step, message)
    await sb().auth.admin.deleteUser(userId)
    return { error: 'generic', values }
  }

  const { error: profileError } = await sb().from('users').insert({
    id: userId,
    kind: 'supplier',
    full_name: values.contact,
    email: values.email,
    phone: values.phone || null,
    locale,
  })
  if (profileError) return fail('profile', profileError.message)

  const { data: role } = await sb().from('roles').select('id').eq('code', 'fournisseur').maybeSingle()
  if (!role) return fail('role', 'role fournisseur missing')
  const { error: roleError } = await sb().from('user_roles').insert({ user_id: userId, role_id: role.id })
  if (roleError) return fail('user_role', roleError.message)

  const { data: supplier, error: supplierError } = await sb()
    .from('suppliers')
    .insert({
      user_id: userId,
      company_name: values.company,
      contact_name: values.contact,
      phone: values.phone || null,
      email: values.email,
      governorate_code: values.governorate || null,
      // مهنة الشريك (معماري، نجارة، إنارة…): ما لم يُختر شيء صالح فهو مزوّد موادّ
      trade: isTrade(values.trade) ? values.trade : 'materiaux',
      status: 'pending',
    })
    .select('id, ref')
    .single()
  if (supplierError || !supplier) return fail('supplier', supplierError?.message ?? 'no row')

  await audit({ userId, fullName: values.contact }, 'supplier.signup', 'supplier', supplier.id, {
    after: { ref: supplier.ref, company_name: values.company },
  })
  // «الميل يجيه من اللَّبنة»: ملخّص تسجيله، وتنبيه للفريق ليتّصل به. لا يوقف التسجيل إن لم يُبعث
  await emailPartnerSignup(supplier.id)

  const client = await authClient()
  await client.auth.signInWithPassword({ email: values.email, password })
  redirect(`/${locale}/fournisseur`)
}
