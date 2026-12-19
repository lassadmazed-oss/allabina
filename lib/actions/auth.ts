'use server'

import { rememberDevice } from '@/lib/citizen-devices'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { emailPartnerSignup } from '@/lib/emails'
import { adoptVisitorBasket } from '@/lib/board-draft'
import { PASSWORD_MIN, normalizePhone, phoneAlias } from '@/lib/citizens'
import { DEV_ACCOUNTS, devLoginEnabled } from '@/lib/dev-login'
import { HINT_COOKIE, SHORT_SESSION_COOKIE } from '@/lib/ds/remember'
import { signupEmailError } from '@/lib/email-check'
import { resetAccountForPhone } from '@/lib/reset-accounts'
import { citizenNext, EMAIL_MAX, isCardVerifyPath, isEmailAddress, withFlash } from '@/lib/form'
import { keyHash, takeFormSlot } from '@/lib/form-limits'
import { toLocale } from '@/lib/i18n'
import { TRIAL_PACK, isTrialCode, tradeForKind } from '@/lib/partners'
import { requestSignupTrial } from '@/lib/signup-trial'
import { codeFlow } from '@/lib/phone-codes'
import { linkInvitedSignup } from '@/lib/prospect-invite'
import { adoptReferral } from '@/lib/esp-partenaire-referral'
import { clientDoor } from '@/lib/sms'
import { companySignupPath } from '@/lib/spaces'
import { authClient, sb } from '@/lib/supabase'
import { humanCheck } from '@/lib/turnstile'
import { branchDraftsFrom, signupBranchCap, type BranchDraft } from '@/lib/branch-drafts'
import { saveSignupBranches } from '@/lib/signup-branches'
import { markSignedIn } from '@/lib/signed-in-hint'
import { staffStart } from '@/lib/prospection-board-queries'

/**
 * الدخول والخروج وتسجيل المزوّد.
 *
 * الدخول يمرّ دائماً من عميل الجلسة (authClient) — لا من العميل السرّي:
 * دخولٌ على العميل السرّي كان سيحمّله جلسة مستخدم، فتصير كلّ قراءة بعده
 * بصلاحيات ذلك المستخدم لا بالمفتاح السرّي.
 */

export type LoginState = { error?: 'wrong' | 'suspended' | 'too_many' | 'unconfirmed'; email?: string }

/**
 * حسابات بنفس الإيميل على الملفّ: نفس الحساب على أكثر من فضاء ممكن، وحتّى حسابين (الشخص الواحد = إيميل واحد). سقف
 * صغير: كلّ حساب = دخول زايد عند خادم التوثيق (وحدّو للعنوان)، فكلمة سرّ غالطة ما تكلّفش أكثر من 3 محاولات
 */
const PROFILE_LOGIN_MAX = 2

/**
 * إيميلات الدخول (عند خادم التوثيق) للحسابات اللي ملفّها — حريف ولّا شركة/مهندس — فيه هذا الإيميل. الحساب اللي تعمل
 * بالرقم إيميل دخولو اسم مستعار (phoneAlias)؛ هذا يخلّي «ادخل بالجيميل» يخدم ليه. الإيميل نفسو ما يرجعش.
 */
async function loginEmailsByProfile(email: string): Promise<string[]> {
  if (!isEmailAddress(email)) return []
  // ilike بلا حروف البحث: «_» و«%» في الإيميل يتقراو حرفياً؛ و«*» (PostgREST يقراها «أيّ حرف») — المقارنة الصحيحة
  // في الآخر هنا، بالحرف، كي ما يتلقاش إلّا الإيميل بالضبط
  const pattern = email.replace(/[\\%_]/g, (m) => `\\${m}`)
  const exact = (r: { email?: unknown }) => String(r.email ?? '').trim().toLowerCase() === email
  const [{ data: clients }, { data: companies }] = await Promise.all([
    sb().from('citizens').select('user_id, email').ilike('email', pattern).not('user_id', 'is', null).limit(6),
    sb().from('suppliers').select('user_id, email').ilike('email', pattern).not('user_id', 'is', null).limit(6),
  ])
  const ids = [...new Set([...(clients ?? []), ...(companies ?? [])].filter(exact).map((r) => r.user_id as string))].slice(0, PROFILE_LOGIN_MAX)
  const logins = await Promise.all(ids.map(async (id) => (await sb().auth.admin.getUserById(id)).data.user?.email?.toLowerCase() ?? null))
  return [...new Set(logins.filter((x): x is string => !!x && x !== email))]
}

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
  let { data, error } = await client.auth.signInWithPassword({ email: phone ? phoneAlias(phone) : email, password })
  // الدخول بالجيميل (صاحب المشروع، 10/12/2026: «the gmail doesn't work at all»): أغلب الحسابات تتعمل بالرقم، فإيميل
  // الدخول متاعها اسم مستعار من الرقم (phoneAlias)، والجيميل الحقيقي مكتوب على الملفّ برك. الإيميل المكتوب ما لقاش
  // حساب بيه ← نلوّجو على الحسابات اللي ملفّها (حريف، شركة، مهندس) فيه نفس الإيميل، ونجرّبو كلمة السرّ على كلّ واحد.
  // نفس الجواب «غالط» كان ما صحّش، ونفس عدّ المحاولات (مرّة وحدة للطلب)
  if (!phone && (error || !data.user) && error?.code !== 'email_not_confirmed') {
    for (const login of await loginEmailsByProfile(email)) {
      const retry = await client.auth.signInWithPassword({ email: login, password })
      if (!retry.error && retry.data.user) {
        ;({ data, error } = retry)
        break
      }
    }
  }
  // الدخول بالرقم لشركة ولّا مهندس تسجّل بالإيميل (10/12/2026، مراجعة agent 2): إيميل الدخول متاعو حقيقي موش اسم
  // مستعار من الرقم، فالرقم وحدو كان يقول «غالط». الرقم المكتوب على ملفّ الشركة (شركة وحدة برك بيه) ← إيميل دخولها
  if (phone && (error || !data.user) && error?.code !== 'email_not_confirmed') {
    const account = await resetAccountForPhone(phone)
    if (account?.loginEmail && account.loginEmail !== phoneAlias(phone)) {
      const retry = await client.auth.signInWithPassword({ email: account.loginEmail, password })
      if (!retry.error && retry.data.user) ({ data, error } = retry)
    }
  }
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

  // الحساب الواحد (V4، المدير 08/12): أكثر من فضاء وما جاش لشاشة معيّنة ← «فضاءاتك» (فيها «مهامي» زادة كي عندو مهام)
  const asked = String(form.get('next') ?? '')
  if (asked === '' && (await spaceCount(data.user.id, profile.kind)) > 1) redirect(`/${locale}/connexion/espaces`)
  // حساب عادي بفضاء واحد عندو مهام بالكعبة (07/12/2026): بلا وجهة مطلوبة، يدخل لشاشات مهامو
  if (profile.kind === 'citizen' && asked === '') {
    const { count } = await sb().from('user_tasks').select('id', { count: 'exact', head: true }).eq('user_id', data.user.id)
    if ((count ?? 0) > 0) redirect(`/${locale}/tache`)
  }

  redirect(
    profile.kind === 'staff'
      ? await staffStart(data.user.id, locale)
      : profile.kind === 'supplier'
        ? // «بطاقة اللّبنة» (القطعة الثالثة): الشريك اللي مسح رمز البطاقة يرجعلها باش يسجّل الشراء
          isCardVerifyPath(asked, locale)
          ? asked
          : `/${locale}/fournisseur`
        : citizenNext(asked, locale)
  )
}

/** كم فضاء عند الحساب (حدّ أعلى: الفريق، ملفّ حريف، شركة) — «فضاءاتك» تثبّت من الجلسة (lib/spaces.ts → spacesOf) */
async function spaceCount(userId: string, kind: string): Promise<number> {
  const [{ data: citizen }, { data: company }] = await Promise.all([
    sb().from('citizens').select('id').eq('user_id', userId).maybeSingle(),
    sb().from('suppliers').select('id').eq('user_id', userId).maybeSingle(),
  ])
  return (kind === 'staff' ? 1 : 0) + (citizen ? 1 : 0) + (company ? 1 : 0)
}

/** بعد الخروج: صفحة الدخول، أو صفحة التسجيل التي جاء منها — لا عنوان آخر */
const AFTER_LOGOUT = ['connexion', 'client/inscription', 'fournisseur/inscription']

export async function logoutAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const back = String(form.get('back') ?? '')
  // الشاشة التي كان يقصدها (مثلاً «ابعثلنا» من التقدير، وهو داخل بحساب الفريق) تبقى معه بعد الخروج:
  // يدخل بحساب حريف ويصل إليها. وجهة حريف من الموقع وحدها — عنوان آخر يُرمى
  const next = String(form.get('next') ?? '')
  const keep = next !== '' && citizenNext(next, locale) === next ? `?next=${encodeURIComponent(next)}` : ''
  const client = await authClient()
  await client.auth.signOut()
  // «خلّيني داخل» (V4): العلامة تمشي مع الجلسة، والدخول الجاي يبدا من الافتراضي
  const store = await cookies()
  store.delete(SHORT_SESSION_COOKIE)
  store.delete(HINT_COOKIE)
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
  await markSignedIn()

  const { data: profile } = await sb().from('users').select('kind').eq('id', data.user.id).maybeSingle()
  redirect(profile?.kind === 'staff' ? await staffStart(data.user.id, locale) : profile?.kind === 'supplier' ? `/${locale}/fournisseur` : `/${locale}/client`)
}

// ───────────────────────────────────────── تسجيل مزوّد (§2.3)

export type SignupState = {
  error?: 'company_required' | 'your_name_required' | 'phone_invalid' | 'phone_known' | 'email_required' | 'email_invalid' | 'password_short' | 'password_mismatch' | 'branch_label' | 'form_too_many' | 'form_busy' | 'human_check' | 'generic'
  values?: { company: string; contact: string; email: string; phone: string; governorate: string; trade: string; category: string; branches?: BranchDraft[] }
}

/**
 * «سجّل شركتك» للزائر — بالرقم وكلمة السرّ (الحساب الواحد، الدفعة الثانية، 26/11/2026، صاحب المشروع: «the same
 * account can be a cleint an admin a copmy … jsut egester it with his number»).
 *
 * الرقم هو الحساب: يدخل بيه وبكلمة السرّ، كيما الحريف، وفي نفس الحساب فضاء الشركة وفضاء الحريف (ملفّ الحريف
 * يتحلّ معاه: بيه يرجّع كلمة السرّ من «نسيت كلمة السرّ» ويدخل بكود SMS كي يتشعّل). ما فمّاش رابط إيميل يستنّاه:
 * الإيميل اختياري، معلومة على الشركة. الشركة «تستنّى التفعيل» والفريق يتنبّه ويتّصل بيه.
 *
 * - كود SMS محلول: الحساب يتفتح بالكود وحدو (الرقم يثبت)، ومن بعد استمارة الشركة وهو داخل — هذا الفعل ما
 *   يفتحش حساب بكلمة سرّ برقم ما ثبتش، حتّى بطلب مباشر (نفس قفل تسجيل الحريف).
 * - رقم عندو حساب ولّا ملفّ: «ادخل بيه، وسجّل شركتك من حسابك» — ما يتربطش حساب موجود من هنا.
 * - الترحيب ما يتبعثش للإيميل المكتوب (ما ثبتش متاع شكون): تنبيه الفريق برك، والترحيب على الشاشة.
 */
export async function supplierSignupAction(_prev: SignupState, form: FormData): Promise<SignupState> {
  const locale = toLocale(form.get('locale'))
  // كلّ خانة بحدّها: نصّ بلا حدّ يتسجّل في القاعدة، يرجع في الصفحة، ويمشي في إيميل الفريق (السيكيوريتي، 24/11/2026)
  const field = (key: string, max: number) => String(form.get(key) ?? '').trim().slice(0, max)
  const invitation = field('invitation', 40)
  // the trial asked on «جرّب 3 شهور ببلاش» (19/12/2026) goes through the code door and back
  const trial = isTrialCode(field('pack_code', 40))
  if (await codeFlow()) redirect(clientDoor(locale, companySignupPath(locale, invitation, undefined, trial ? { pack: TRIAL_PACK } : undefined), true))

  const values = {
    company: field('company', 120),
    contact: field('contact', 80),
    email: field('email', EMAIL_MAX + 1).toLowerCase(),
    phone: field('phone', 30),
    governorate: field('governorate', 10),
    trade: field('trade', 30),
    // صنف المزوّد: يختارو هو (24/11/2026)
    category: field('category', 30),
    // «عندك شي مقرّ آخر؟» (04/12/2026)
    branches: branchDraftsFrom(form).drafts,
  }
  const password = String(form.get('password') ?? '')
  const phone = normalizePhone(values.phone)

  if (values.company.length < 2) return { error: 'company_required', values }
  if (values.contact.length < 2) return { error: 'your_name_required', values }
  if (!phone) return { error: 'phone_invalid', values }
  // the e-mail is required (owner 10/12/2026: «make it NECESSARY, even at the account creation phase»)
  const mailError = signupEmailError(values.email)
  if (mailError) return { error: mailError, values }
  if (password.length < PASSWORD_MIN) return { error: 'password_short', values }
  if (password !== String(form.get('password2') ?? '')) return { error: 'password_mismatch', values }
  if (branchDraftsFrom(form).error) return { error: 'branch_label', values }

  // السبام (24/11/2026): روبوت عمّر الخانة المخبّية ما يتسجّلش، وحدّ لكلّ جهاز وسقف صغير للنهار
  if (String(form.get('company_url') ?? '') !== '') return { error: 'generic', values }
  // Cloudflare Turnstile (24/11/2026): إنسان موش روبوت — يتقبل وحدو ما دام المفاتيح موش موجودين
  if (!(await humanCheck(form))) return { error: 'human_check', values }
  const slot = await takeFormSlot('partner_signup')
  if (slot !== 'ok') return { error: slot === 'busy' ? 'form_busy' : 'form_too_many', values }

  // رقم عندو ملفّ (بحساب ولّا بلا حساب): يدخل بيه، والشركة يسجّلها من حسابو
  const { data: known } = await sb().from('citizens').select('id').eq('phone', phone).maybeSingle()
  if (known) return { error: 'phone_known', values }

  const { data: created, error: createError } = await sb().auth.admin.createUser({ email: phoneAlias(phone), password, email_confirm: true })
  if (createError || !created.user) return { error: /already|registered|exists/i.test(createError?.message ?? '') ? 'phone_known' : 'generic', values }
  const userId = created.user.id

  // حساب بلا شركة حساب يتيم، وملفّ بلا حساب يحبس الرقم: أيّ فشل يمحي الكلّ
  const fail = async (step: string, message: string, error: 'generic' | 'phone_known' = 'generic'): Promise<SignupState> => {
    console.error('supplier signup', step, message)
    await sb().from('suppliers').delete().eq('user_id', userId)
    await sb().from('citizens').delete().eq('user_id', userId)
    await sb().auth.admin.deleteUser(userId)
    return { error, values }
  }

  const { error: profileError } = await sb().from('users').insert({ id: userId, kind: 'supplier', full_name: values.contact, phone, locale })
  if (profileError) return fail('profile', profileError.message)

  // دور المزوّد لفضاء الشركة، ودور الحريف لفضاء الحريف — نفس الحساب
  const { data: roles } = await sb().from('roles').select('id').in('code', ['fournisseur', 'citoyen'])
  if ((roles ?? []).length !== 2) return fail('role', 'roles fournisseur/client missing')
  const { error: roleError } = await sb().from('user_roles').insert((roles ?? []).map((r) => ({ user_id: userId, role_id: r.id })))
  if (roleError) return fail('user_role', roleError.message)

  const { data: citizen, error: citizenError } = await sb()
    .from('citizens')
    .insert({ user_id: userId, full_name: values.contact, phone, email: values.email || null, governorate_code: values.governorate || null, created_by: userId })
    .select('id, ref')
    .single()
  // نفس الرقم في نفس اللحظة: الثاني يلقاه مسجّل
  if (citizenError || !citizen) return fail('citizen', citizenError?.message ?? 'no row', citizenError?.code === '23505' ? 'phone_known' : 'generic')

  const { data: supplier, error: supplierError } = await sb()
    .from('suppliers')
    .insert({
      user_id: userId,
      company_name: values.company,
      contact_name: values.contact,
      phone,
      email: values.email || null,
      governorate_code: values.governorate || null,
      // نوع الشريك، لا مهنته (24/11/2026، «نحي المهنة، خلي كاين مزود»): مزوّد، معماري، معماري داخلي، أو بنك
      trade: tradeForKind(values.trade, values.category),
      status: 'pending',
      // الدخول بالرقم: ما فمّاش إيميل يستنّى رابط — الحساب يتحلّ توّا، والفريق يتنبّه
      email_confirmed_at: new Date().toISOString(),
    })
    .select('id, ref')
    .single()
  if (supplierError || !supplier) return fail('supplier', supplierError?.message ?? 'no row')

  const actor = { userId, fullName: values.contact }
  await audit(actor, 'citizen.signup', 'citizen', citizen.id as string, { after: { ref: citizen.ref, by: 'company_signup' } })
  await audit(actor, 'supplier.signup', 'supplier', supplier.id as string, { after: { ref: supplier.ref, company_name: values.company, by: 'phone' } })
  // الفروع اللي كتبها (04/12/2026): تتكتب في «فروعك» — للشركات والبنوك برك. From 10/12/2026 they follow the pack, as
  // «add a branch»: this sign-up has none, so the main place only; he adds them from «فروعك» with a pack that takes them
  await saveSignupBranches(supplier.id as string, tradeForKind(values.trade, values.category), values.branches.slice(0, signupBranchCap(null)))
  // من رابط الدعوة (الـCRM، 25/11/2026): البطاقة متاع الجهة تتربط بالحساب وحدها
  if (invitation) await linkInvitedSignup(invitation, { id: supplier.id as string, ref: supplier.ref as string })
  // «جرّب 3 شهور ببلاش» (Saif 19/12/2026): the trial request, the team only approves
  if (trial) await requestSignupTrial(supplier.id as string, tradeForKind(values.trade, values.category), actor)
  // رابط الإحالة الشخصي (فضاء الشريك P5، 07/12/2026): «جات من عند فلان»
  await adoptReferral(supplier.id as string)
  await emailPartnerSignup(supplier.id as string, { welcome: false })

  const client = await authClient()
  const { error: signInError } = await client.auth.signInWithPassword({ email: phoneAlias(phone), password })
  if (!signInError) await markSignedIn()
  // الجهاز المعروف: «نسيت كلمة السرّ» من هذا المتصفّح يمشي أسرع؛ وما اختارو زائراً يدخل لوحتو
  await rememberDevice(citizen.id as string)
  await adoptVisitorBasket(citizen.id as string)
  redirect(withFlash(`/${locale}/fournisseur`, 'ok', 'company_signed_up'))
}
