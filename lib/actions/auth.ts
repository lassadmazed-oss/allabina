'use server'

import { rememberDevice } from '@/lib/citizen-devices'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { adoptVisitorBasket } from '@/lib/board-draft'
import { normalizePhone, phoneAlias } from '@/lib/citizens'
import { DEV_ACCOUNTS, devLoginEnabled } from '@/lib/dev-login'
import { citizenNext, EMAIL_MAX, isEmailAddress, withFlash } from '@/lib/form'
import { keyHash, takeFormSlot } from '@/lib/form-limits'
import { toLocale } from '@/lib/i18n'
import { tradeForKind } from '@/lib/partners'
import { linkInvitedSignup } from '@/lib/prospect-invite'
import { confirmPage, sendPartnerConfirmation, unconfirmedPartnerByEmail, verifyPage } from '@/lib/partner-confirm'
import { authClient, sb } from '@/lib/supabase'
import { humanCheck } from '@/lib/turnstile'

/**
 * الدخول والخروج وتسجيل المزوّد.
 *
 * الدخول يمرّ دائماً من عميل الجلسة (authClient) — لا من العميل السرّي:
 * دخولٌ على العميل السرّي كان سيحمّله جلسة مستخدم، فتصير كلّ قراءة بعده
 * بصلاحيات ذلك المستخدم لا بالمفتاح السرّي.
 */

export type LoginState = { error?: 'wrong' | 'suspended' | 'too_many' | 'unconfirmed'; email?: string }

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
  // شريك ما أكّدش إيميلو (24/11/2026): خادم التوثيق يقولها كان كلمة السرّ صحيحة — يتقالو يحلّ الرابط
  if (error?.code === 'email_not_confirmed') return { error: 'unconfirmed', email }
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

  // شريك ما أكّدش إيميلو ما يدخلش، مهما كان إعداد خادم التوثيق (تأكيد الإيميل، 24/11/2026)
  if (profile.kind === 'supplier') {
    const { data: partner } = await sb().from('suppliers').select('email_confirmed_at').eq('user_id', data.user.id).maybeSingle()
    if (partner && !partner.email_confirmed_at) {
      await client.auth.signOut({ scope: 'local' })
      return { error: 'unconfirmed', email }
    }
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
  error?: 'company_required' | 'name_required' | 'email_invalid' | 'email_taken' | 'password_short' | 'form_too_many' | 'form_busy' | 'human_check' | 'generic'
  values?: { company: string; contact: string; email: string; phone: string; governorate: string; trade: string; category: string }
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
    // صنف المزوّد: يختارو هو (24/11/2026)
    category: field('category', 30),
  }
  const password = String(form.get('password') ?? '')

  if (values.company.length < 2) return { error: 'company_required', values }
  if (values.contact.length < 2) return { error: 'name_required', values }
  if (!isEmailAddress(values.email)) return { error: 'email_invalid', values }
  if (password.length < 8) return { error: 'password_short', values }

  // السبام (24/11/2026): كلّ تسجيل يفتح حساب ويبعث إيميل ترحيب للعنوان المكتوب — روبوت عمّر الخانة
  // المخبّية ما يتسجّلش، وحدّ لكلّ جهاز وسقف صغير للنهار يحبسو الموقع ما يولّيش يبعث لناس ما طلبوش
  if (String(form.get('company_url') ?? '') !== '') return { error: 'generic', values }
  // Cloudflare Turnstile (24/11/2026): إنسان موش روبوت — يتقبل وحدو ما دام المفاتيح موش موجودين
  if (!(await humanCheck(form))) return { error: 'human_check', values }
  const slot = await takeFormSlot('partner_signup')
  if (slot !== 'ok') return { error: slot === 'busy' ? 'form_busy' : 'form_too_many', values }

  // تأكيد الإيميل (24/11/2026): الحساب يتفتح «يستنّى تأكيد الإيميل» — ما يدخل بيه حدّ حتّى يضغط على
  // الرابط اللي يوصلو على هذا الإيميل
  const { data: created, error: createError } = await sb().auth.admin.createUser({
    email: values.email,
    password,
    email_confirm: false,
  })
  if (createError || !created.user) {
    const taken = /already|registered|exists/i.test(createError?.message ?? '')
    if (!taken) return { error: 'generic', values }
    // إيميل عندو حساب شريك ما تأكّدش (تسجيل قبل ما كمّلش، ولّا واحد كتب إيميل موش متاعو): التسجيل الجديد
    // ياخذ بلاصتو — كلمة السرّ والمعطيات تتبدّل، والروابط القديمة تبطل. صاحب الإيميل وحدو يأكّد
    const stale = await unconfirmedPartnerByEmail(values.email)
    if (!stale) return { error: 'email_taken', values }
    return signupAgain(stale, values, password, locale, field('invitation', 40))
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
      // نوع الشريك، لا مهنته (24/11/2026، «نحي المهنة، خلي كاين مزود»): مزوّد، معماري، معماري داخلي، أو بنك
      trade: tradeForKind(values.trade, values.category),
      status: 'pending',
      // ما تأكّدش: الفريق ما يتنبّهش والترحيب ما يتبعثش حتّى يأكّد (lib/partner-confirm.ts)
      email_confirmed_at: null,
    })
    .select('id, ref')
    .single()
  if (supplierError || !supplier) return fail('supplier', supplierError?.message ?? 'no row')

  await audit({ userId, fullName: values.contact }, 'supplier.signup', 'supplier', supplier.id, {
    after: { ref: supplier.ref, company_name: values.company },
  })
  // من رابط الدعوة (الـCRM، 25/11/2026): البطاقة متاع الجهة تتربط بالحساب وحدها
  const invitation = field('invitation', 40)
  if (invitation) await linkInvitedSignup(invitation, { id: supplier.id as string, ref: supplier.ref as string })
  return afterSignup({ userId, supplierId: supplier.id as string, email: values.email, locale })
}

type SignupValues = NonNullable<SignupState['values']>

/** نفس التسجيل على حساب شريك ما تأكّدش بنفس الإيميل: كلمة السرّ والمعطيات الجديدة، ورابط جديد */
async function signupAgain(stale: { userId: string; supplierId: string }, values: SignupValues, password: string, locale: ReturnType<typeof toLocale>, invitation: string): Promise<SignupState> {
  const { error } = await sb().auth.admin.updateUserById(stale.userId, { password })
  if (error) return { error: 'generic', values }
  await sb().from('users').update({ full_name: values.contact, phone: values.phone || null, locale }).eq('id', stale.userId)
  const { data: supplier } = await sb()
    .from('suppliers')
    .update({
      company_name: values.company,
      contact_name: values.contact,
      phone: values.phone || null,
      governorate_code: values.governorate || null,
      trade: tradeForKind(values.trade, values.category),
    })
    .eq('id', stale.supplierId)
    .is('email_confirmed_at', null)
    .select('id, ref')
    .maybeSingle()
  if (!supplier) return { error: 'email_taken', values }
  await audit({ userId: stale.userId, fullName: values.contact }, 'supplier.signup', 'supplier', stale.supplierId, { after: { ref: supplier.ref, company_name: values.company, again: true } })
  if (invitation) await linkInvitedSignup(invitation, { id: stale.supplierId, ref: supplier.ref as string })
  return afterSignup({ userId: stale.userId, supplierId: stale.supplierId, email: values.email, locale })
}

/**
 * بعد التسجيل: رابط التأكيد للإيميل اللي كتبو، مع ملخّص تسجيلو — والشريك يمشي لصفحة «تثبّت من إيميلك»،
 * بلا ما يدخل. الإيميل ما خرجش: نفس الصفحة تقولّو، ويطلب رابط جديد من غادي.
 */
async function afterSignup(account: { userId: string; supplierId: string; email: string; locale: ReturnType<typeof toLocale> }): Promise<never> {
  const sent = await sendPartnerConfirmation(account)
  // جهاز التطوير وحدو يرجّع رابط ما خرجش: يتحلّ على الشاشة
  if (sent.token && sent.outcome !== 'sent') redirect(withFlash(confirmPage(account.locale, sent.token), 'ok', 'confirm_dev'))
  redirect(sent.outcome === 'sent' ? withFlash(verifyPage(account.locale), 'ok', 'confirm_sent') : withFlash(verifyPage(account.locale), 'err', 'confirm_not_sent'))
}
