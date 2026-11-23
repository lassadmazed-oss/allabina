'use server'

import { after } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { consumeCode } from '@/lib/account-codes'
import { audit } from '@/lib/audit'
import { adoptVisitorBasket } from '@/lib/board-draft'
import { requireCitizen } from '@/lib/auth'
import {
  PASSWORD_MIN,
  citizenCanUpload,
  isApplicationDocumentKind,
  isFamilyStatus,
  isHousingType,
  normalizePhone,
  phoneAlias,
} from '@/lib/citizens'
import { titleFromFilename } from '@/lib/files'
import { parseDecimal } from '@/lib/format'
import { citizenNext, isUuid, opt, str, withFlash } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { choicesFrom, runSimulation, storeSimulation } from '@/lib/simulator-data'
import { AMENAGEMENT_AREA, BUDGET_MAX, CLOTURE_LENGTH, isPlanWorkKind, isRequestWorkKind, isSpaceKind, isWorkKind } from '@/lib/work-kinds'
import { answerColumns, attachPlan, readPlanAnswers } from '@/lib/request-answers'
import { fileOf, removeStored, storeUpload } from '@/lib/storage'
import { authClient, sb } from '@/lib/supabase'
import { flushNotificationEmails } from '@/lib/notify-emails'

/**
 * بوّابة المواطن — كرّاس الشروط §2.1 و§9.
 *
 * الدخول برقم الهاتف وكلمة سرّ (قرار 17/11/2026: لا رمز SMS). ومن نسي
 * كلمته يطلب استرجاعها، فيتّصل به عون ويمليه رمزاً مؤقّتاً.
 *
 * القاعدة التي لا تُكسر: المواطن يتصرّف في **ملفّه هو**. معرّف الملفّ يأتي من
 * الجلسة دائماً، وكلّ مطلب أو وثيقة يُفحص أنّه له قبل أيّ قراءة أو كتابة.
 */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

/** حساب توثيق + ملفّ مستخدم + دور «مواطن». يرجع معرّف المستخدم، أو null ويمحو ما بدأه. */
async function createCitizenUser(fullName: string, phone: string, password: string, locale: string): Promise<string | null> {
  const { data: created, error } = await sb().auth.admin.createUser({ email: phoneAlias(phone), password, email_confirm: true })
  if (error || !created.user) return null
  const userId = created.user.id

  const { error: profileError } = await sb().from('users').insert({ id: userId, kind: 'citizen', full_name: fullName, phone, locale })
  const { data: role } = profileError ? { data: null } : await sb().from('roles').select('id').eq('code', 'citoyen').maybeSingle()
  const { error: roleError } = role ? await sb().from('user_roles').insert({ user_id: userId, role_id: role.id }) : { error: new Error('no role') }
  if (profileError || roleError) {
    await sb().auth.admin.deleteUser(userId)
    return null
  }
  return userId
}

/**
 * يتثبّت من كلمة السرّ بعميل لا يحفظ جلسة ولا يمسّ كعكات صاحب الطلب.
 * والخروج «local»: يُنهي جلسة الفحص وحدها، لا جلسات المواطن.
 */
async function passwordMatches(phone: string, password: string): Promise<boolean> {
  if (!password) return false
  const probe = createClient(process.env.SUPABASE_URL ?? '', process.env.SUPABASE_PUBLISHABLE_KEY ?? '', { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await probe.auth.signInWithPassword({ email: phoneAlias(phone), password })
  if (error || !data.session) return false
  await probe.auth.signOut({ scope: 'local' })
  return true
}

// ───────────────────────────────────────────────── التسجيل

export type CitizenSignupState = {
  error?: 'citizen_name' | 'phone_invalid' | 'zone_required' | 'email_invalid' | 'password_short' | 'password_mismatch' | 'phone_known' | 'generic'
  values?: { fullName: string; phone: string; governorate: string; email: string }
}

export async function citizenSignupAction(_prev: CitizenSignupState, form: FormData): Promise<CitizenSignupState> {
  const locale = toLocale(form.get('locale'))
  const values = { fullName: str(form, 'full_name'), phone: str(form, 'phone'), governorate: str(form, 'governorate_code'), email: str(form, 'email').toLowerCase() }
  const password = String(form.get('password') ?? '')
  const phone = normalizePhone(values.phone)

  if (values.fullName.length < 2) return { error: 'citizen_name', values }
  if (!phone) return { error: 'phone_invalid', values }
  if (!values.governorate) return { error: 'zone_required', values }
  // الإيميل اختياري: فارغ مقبول، ومكتوب لازم يكون صالح
  if (values.email && (values.email.length > 254 || !EMAIL.test(values.email))) return { error: 'email_invalid', values }
  if (password.length < PASSWORD_MIN) return { error: 'password_short', values }
  if (password !== String(form.get('password2') ?? '')) return { error: 'password_mismatch', values }

  const { data: gov } = await sb().from('governorates').select('code').eq('code', values.governorate).maybeSingle()
  if (!gov) return { error: 'zone_required', values }

  // رقمٌ له ملفّ (بحساب أو بلا حساب): نفس الجواب — الدخول، أو رمزٌ من اللَّبنة.
  // بلا SMS لا شيء يثبت أنّ الكاتب صاحب الرقم، فلا يُربط ملفّ موجود من هنا.
  const { data: existing } = await sb().from('citizens').select('id').eq('phone', phone).maybeSingle()
  if (existing) return { error: 'phone_known', values }

  const userId = await createCitizenUser(values.fullName.slice(0, 120), phone, password, locale)
  if (!userId) return { error: 'phone_known', values }

  const { data: citizen, error } = await sb()
    .from('citizens')
    .insert({ user_id: userId, full_name: values.fullName.slice(0, 120), phone, email: values.email || null, governorate_code: values.governorate, created_by: userId })
    .select('id, ref')
    .single()
  if (error || !citizen) {
    await sb().auth.admin.deleteUser(userId)
    return { error: 'generic', values }
  }

  await audit({ userId, fullName: values.fullName }, 'citizen.signup', 'citizen', citizen.id, { after: { ref: citizen.ref } })
  const client = await authClient()
  await client.auth.signInWithPassword({ email: phoneAlias(phone), password })
  // الاختيار بلا حساب (23/11/2026): ما اختاره زائراً يدخل لوحته الآن
  await adoptVisitorBasket(citizen.id)
  redirect(withFlash(citizenNext(str(form, 'next'), locale), 'ok', 'welcome'))
}

// ───────────────────────────────────────────────── كلمة السرّ المنسيّة

/**
 * «نسيت كلمة السرّ»: يُسجَّل الطلب ليتّصل عون بصاحب الرقم. الجواب واحد سواء
 * كان الرقم معروفاً أم لا — الصفحة لا تكشف من له ملفّ.
 */
export async function requestPasswordResetAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const done = `/${locale}/citoyen/mot-de-passe?sent=1`
  const phone = normalizePhone(str(form, 'phone'))
  if (!phone) redirect(withFlash(`/${locale}/citoyen/mot-de-passe`, 'err', 'phone_invalid'))

  const { data: citizen } = await sb().from('citizens').select('id').eq('phone', phone).maybeSingle()
  if (citizen) {
    // طلبٌ معلَّق واحد لكلّ رقم: إعادة الإرسال لا تملأ القائمة
    const { count } = await sb().from('password_reset_requests').select('id', { count: 'exact', head: true }).eq('phone', phone).eq('status', 'pending')
    if ((count ?? 0) === 0) await sb().from('password_reset_requests').insert({ phone, citizen_id: citizen.id })
  }
  redirect(done)
}

export type RedeemState = { error?: 'phone_invalid' | 'password_short' | 'password_mismatch' | 'account_code_invalid' | 'generic'; phone?: string }

/** الرمز الذي أملاه العون + كلمة سرّ جديدة. به يُفعَّل حساب ملفٍّ فتحته الإدارة، أو تُسترجَع كلمة منسيّة. */
export async function redeemCodeAction(_prev: RedeemState, form: FormData): Promise<RedeemState> {
  const locale = toLocale(form.get('locale'))
  const rawPhone = str(form, 'phone')
  const phone = normalizePhone(rawPhone)
  const code = str(form, 'code').replace(/\s/g, '')
  const password = String(form.get('password') ?? '')

  if (!phone) return { error: 'phone_invalid', phone: rawPhone }
  if (password.length < PASSWORD_MIN) return { error: 'password_short', phone: rawPhone }
  if (password !== String(form.get('password2') ?? '')) return { error: 'password_mismatch', phone: rawPhone }

  // رقم غير معروف ورمز خاطئ: نفس الجواب
  const { data: citizen } = await sb().from('citizens').select('id, user_id, full_name').eq('phone', phone).maybeSingle()
  if (!citizen) return { error: 'account_code_invalid', phone: rawPhone }
  const checked = await consumeCode(citizen.id as string, code)
  if (!checked.ok) return { error: 'account_code_invalid', phone: rawPhone }

  let userId = citizen.user_id as string | null
  if (userId) {
    const { error } = await sb().auth.admin.updateUserById(userId, { password })
    if (error) return { error: 'generic', phone: rawPhone }
  } else {
    // ملفّ فتحته الإدارة: الرمز يثبت أنّ العون تثبّت من صاحبه — يُنشأ الحساب ويُربط
    userId = await createCitizenUser(citizen.full_name as string, phone, password, locale)
    if (!userId) return { error: 'generic', phone: rawPhone }
    const { error } = await sb().from('citizens').update({ user_id: userId }).eq('id', citizen.id).is('user_id', null)
    if (error) {
      await sb().auth.admin.deleteUser(userId)
      return { error: 'generic', phone: rawPhone }
    }
  }

  await sb()
    .from('password_reset_requests')
    .update({ status: 'handled', handled_at: new Date().toISOString() })
    .eq('phone', phone)
    .eq('status', 'pending')
  await audit({ userId, fullName: citizen.full_name as string }, checked.purpose === 'activation' ? 'citizen.account_activate' : 'citizen.password_reset', 'citizen', citizen.id as string)

  const client = await authClient()
  await client.auth.signInWithPassword({ email: phoneAlias(phone), password })
  redirect(withFlash(`/${locale}/citoyen`, 'ok', 'password_set'))
}

// ───────────────────────────────────────────────── معطياتي

export async function saveMyProfileAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireCitizen(locale)
  const page = `/${locale}/citoyen/profil`

  const fullName = str(form, 'full_name')
  const email = str(form, 'email').toLowerCase()
  const governorate = str(form, 'governorate_code')
  if (fullName.length < 2) redirect(withFlash(page, 'err', 'citizen_name'))
  if (email && !EMAIL.test(email)) redirect(withFlash(page, 'err', 'email_invalid'))
  const { data: gov } = await sb().from('governorates').select('code').eq('code', governorate).maybeSingle()
  if (!gov) redirect(withFlash(page, 'err', 'zone_required'))

  // رقم الهاتف هو مفتاح الدخول: لا يتبدّل من هنا
  const { error } = await sb()
    .from('citizens')
    .update({ full_name: fullName.slice(0, 120), email: email || null, governorate_code: governorate, address: opt(form, 'address') })
    .eq('id', session.citizenId)
  if (error) redirect(withFlash(page, 'err', 'generic'))
  await sb().from('users').update({ full_name: fullName.slice(0, 120) }).eq('id', session.userId)

  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'saved'))
}

/**
 * النموذج التكميلي (§9): الوضعية العائلية والمالية كما يصرّح بها هو — حين
 * يطلبها الفريق لمطلبٍ صار جدّياً، لا عند الإيداع (قرار 17/11/2026).
 *
 * القاعدة ترفض الكتابة إن لم تُطلب التكملة لهذا المطلب، أو لم يكن مطلبه.
 */
export async function submitComplementAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  // الإشعارات (21/11/2026): الإيميلات التي كتبتها القاعدة لهذا الحدث تُبعث بعد الردّ
  after(() => flushNotificationEmails())
  const session = await requireCitizen(locale)
  const requestId = str(form, 'request_id')
  if (!isUuid(requestId)) redirect(withFlash(`/${locale}/citoyen`, 'err', 'not_found'))
  const tracking = `/${locale}/citoyen/demandes/${requestId}`
  const page = `${tracking}/complement`

  const amount = (key: string): number | null | 'bad' => {
    const raw = str(form, key)
    if (!raw) return null
    const n = parseDecimal(raw)
    return n === null || n < 0 || n > 1_000_000_000 ? 'bad' : n
  }
  const family = str(form, 'family_status')
  const dependentsRaw = str(form, 'dependents')
  const dependents = dependentsRaw ? Number.parseInt(dependentsRaw, 10) : null
  const values = { income: amount('income'), spouse_income: amount('spouse_income'), charges: amount('charges'), personal_contribution: amount('personal_contribution') }
  if (family && !isFamilyStatus(family)) redirect(withFlash(page, 'err', 'generic'))
  if (dependents !== null && (!Number.isFinite(dependents) || dependents < 0 || dependents > 30)) redirect(withFlash(page, 'err', 'quantity_invalid'))
  if (Object.values(values).includes('bad')) redirect(withFlash(page, 'err', 'amount_invalid'))

  const { error } = await sb().rpc('submit_citizen_details', {
    p_request: requestId,
    p_citizen: session.citizenId,
    p_family: family || null,
    p_dependents: dependents,
    p_income: values.income,
    p_spouse_income: values.spouse_income,
    p_charges: values.charges,
    p_contribution: values.personal_contribution,
    p_actor: session.userId,
  })
  if (error) {
    const code = error.message.includes('not requested') ? 'details_not_requested' : error.message.includes('closed') ? 'request_closed' : error.message.includes('not found') ? 'not_found' : 'generic'
    redirect(withFlash(code === 'not_found' ? `/${locale}/citoyen` : tracking, 'err', code))
  }

  // السجلّ يشهد أنّه كمّل — ولا يحمل أرقامه
  await audit(session, 'request.details_submit', 'housing_request', requestId)
  revalidatePath(tracking)
  redirect(withFlash(tracking, 'ok', 'details_submitted'))
}

export async function changeMyPasswordAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireCitizen(locale)
  const page = `/${locale}/citoyen/profil`
  const password = String(form.get('password') ?? '')
  if (password.length < PASSWORD_MIN) redirect(withFlash(page, 'err', 'password_short'))
  if (password !== String(form.get('password2') ?? '')) redirect(withFlash(page, 'err', 'password_mismatch'))

  // جلسة مفتوحة على جهاز منسيّ لا تكفي لتبديل الكلمة: الحالية أوّلاً
  const { data: me } = await sb().from('citizens').select('phone').eq('id', session.citizenId).maybeSingle()
  if (!me || !(await passwordMatches(me.phone as string, String(form.get('current') ?? '')))) redirect(withFlash(page, 'err', 'password_wrong'))

  const { error } = await sb().auth.admin.updateUserById(session.userId, { password })
  if (error) redirect(withFlash(page, 'err', 'generic'))

  // تبديل الكلمة يُسقط كلّ الجلسات القديمة (ومنها هذه): يدخل من جديد بالكلمة الجديدة
  const client = await authClient()
  await client.auth.signInWithPassword({ email: phoneAlias(me.phone as string), password })

  await audit(session, 'citizen.password_change', 'citizen', session.citizenId)
  redirect(`${withFlash(page, 'ok', 'password_set')}#password`)
}

// ───────────────────────────────────────────────── المحاكاة والمطلب

/** يحفظ محاكاة في ملفّه — محسوبة هنا من مدخلاتها، لا من مجموعٍ يرسله المتصفّح */
export async function saveSimulationAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireCitizen(locale)
  // الخطأ يرجع إلى نفس النتيجة بمدخلاتها، لا إلى محاكٍ فارغ
  const inputs = new URLSearchParams([['kind', 'construction'], ...[...form.entries()].filter(([k, v]) => typeof v === 'string' && (['type', 'area', 'floors', 'stage', 'method'].includes(k) || k.startsWith('opt_'))).map(([k, v]) => [k, String(v)] as [string, string])])
  const simulator = `/${locale}/simulateur?${inputs.toString()}`

  const run = await runSimulation({ type: form.get('type'), stage: form.get('stage'), area: form.get('area'), floors: form.get('floors'), choices: choicesFrom(form), method: form.get('method') })
  if (!run.ok) redirect(`${withFlash(simulator, 'err', run.reason === 'unpublished' ? 'simulator_closed' : 'simulator_invalid')}#sim-steps`)

  const id = await storeSimulation(session.citizenId, run)
  if (!id) redirect(`${withFlash(simulator, 'err', 'generic')}#sim-steps`)

  // «transmettre son projet à AL LABINA pour étude technique» (§6.3)
  if (str(form, 'then') === 'request') redirect(`/${locale}/citoyen/demandes/nouvelle?simulation=${id}`)
  redirect(withFlash(`/${locale}/citoyen`, 'ok', 'simulation_saved'))
}

/** مدخلات التقدير كما يكتبها المحاكي في عنوانه — ومعها `opt_<رمز>` لكلّ خيار */
const ESTIMATE_INPUTS = ['type', 'area', 'floors', 'stage', 'method']

export async function depositRequestAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  // الإشعارات (21/11/2026): الإيميلات التي كتبتها القاعدة لهذا الحدث تُبعث بعد الردّ
  after(() => flushNotificationEmails())
  const session = await requireCitizen(locale)
  const workKind = str(form, 'work_kind') || 'construction'
  const simulationId = str(form, 'simulation_id')
  const offerId = str(form, 'offer_id')
  const modelId = str(form, 'model_id')
  // من التقدير مباشرة («ابعث مطلبك توّا»، 23/11/2026): داره كما حسبها تصل في النموذج بأسماء المحاكي،
  // ويُعاد الحساب هنا — لا مجموع يُقرأ من المتصفّح
  const fromEstimate = workKind === 'construction' && str(form, 'from_estimate') === '1' && !simulationId && !offerId && !modelId
  // الخطأ يرجع إلى نفس الشاشة: نفس النوع، ونفس المحاكاة أو العرض أو النموذج — أو نفس التقدير بمدخلاته
  const again = new URLSearchParams()
  if (simulationId) again.set('simulation', simulationId)
  else if (offerId) again.set('offre', offerId)
  else if (modelId) again.set('modele', modelId)
  else if (isRequestWorkKind(workKind)) again.set('travaux', workKind)
  if (fromEstimate) for (const [key, value] of form.entries()) if (typeof value === 'string' && (ESTIMATE_INPUTS.includes(key) || key.startsWith('opt_'))) again.set(key, value)
  const page = `/${locale}/citoyen/demandes/nouvelle${again.size ? `?${again.toString()}` : ''}`
  if (!isRequestWorkKind(workKind)) redirect(withFlash(page, 'err', 'generic'))
  const onPlan = isPlanWorkKind(workKind)
  const house = workKind === 'construction'

  const run = fromEstimate ? await runSimulation({ type: form.get('type'), stage: form.get('stage'), area: form.get('area'), floors: form.get('floors'), choices: choicesFrom(form), method: form.get('method') }) : null
  if (run && !run.ok) redirect(withFlash(page, 'err', run.reason === 'unpublished' ? 'simulator_closed' : 'simulator_invalid'))

  // «السور بالمتر لينيير»، و«الأميناجمون» بلا أشغال كبرى (20/11/2026): نوع السكن «آخر»
  const shopOrFence = workKind !== 'construction'
  const type = shopOrFence ? 'autre' : run ? run.type : str(form, 'housing_type')
  const governorate = str(form, 'governorate_code')
  const areaRaw = workKind === 'cloture' ? '' : str(form, 'desired_area_m2')
  const area = run ? run.input.area : areaRaw ? parseDecimal(areaRaw) : null
  const level = shopOrFence ? '' : str(form, 'finishing_level_code')
  const linear = workKind === 'cloture' ? parseDecimal(str(form, 'linear_meters')) : null
  const spaceKind = workKind === 'amenagement' ? str(form, 'space_kind') : ''
  if (!isHousingType(type)) redirect(withFlash(page, 'err', 'housing_type'))
  if (!governorate) redirect(withFlash(page, 'err', 'zone_required'))
  if (!run && areaRaw && (area === null || area <= 0 || area > 100000)) redirect(withFlash(page, 'err', 'area_invalid'))
  if (workKind === 'cloture' && (linear === null || linear < CLOTURE_LENGTH.min || linear > CLOTURE_LENGTH.max)) redirect(withFlash(page, 'err', 'cloture_length'))
  if (workKind === 'amenagement' && !isSpaceKind(spaceKind)) redirect(withFlash(page, 'err', 'space_kind'))
  if (workKind === 'amenagement' && (area === null || area < AMENAGEMENT_AREA.min || area > AMENAGEMENT_AREA.max)) redirect(withFlash(page, 'err', 'area_invalid'))
  if (shopOrFence && (simulationId || offerId || modelId)) redirect(withFlash(page, 'err', 'generic'))

  // «قدّاش عندك للبداية؟» — لكلّ نوع، اختياري
  const budgetRaw = str(form, 'budget_amount')
  const budget = budgetRaw ? parseDecimal(budgetRaw) : null
  if (budgetRaw && (budget === null || budget < 0 || budget > BUDGET_MAX)) redirect(withFlash(page, 'err', 'amount_invalid'))

  // على البلان: الطوابق كما كتبها. ودار من التقدير: طوابقها كما حُسبت
  const floorsRaw = onPlan ? str(form, 'floors') : ''
  const floors = run ? run.input.floors : floorsRaw ? Number.parseInt(floorsRaw, 10) : null
  if (floorsRaw && (floors === null || !Number.isFinite(floors) || floors < 1 || floors > 50)) redirect(withFlash(page, 'err', 'quantity_invalid'))
  // «عندك بلان؟ عندك معماري؟» — على البلان، ولكلّ مطلب بناء دار منذ 23/11/2026 (lib/request-answers.ts):
  // المدينة، البلان (يُخزَّن هنا ويُربط بالمطلب بعد فتحه)، والمعماري من الدليل الظاهر وحده
  const asked = onPlan || house ? await readPlanAnswers(form, { architect: house }) : null
  if (asked && !asked.ok) redirect(withFlash(page, 'err', asked.error))
  const answers = asked ? asked.answers : null

  // المحاكاة المرفقة: من محاكاته هو
  if (simulationId) {
    if (!isUuid(simulationId)) redirect(withFlash(page, 'err', 'not_found'))
    const { data: mine } = await sb().from('housing_simulations').select('id').eq('id', simulationId).eq('citizen_id', session.citizenId).maybeSingle()
    if (!mine) redirect(withFlash(page, 'err', 'not_found'))
  }

  // العرض الذي جاء منه: منشورٌ فعلاً
  if (offerId) {
    if (!isUuid(offerId)) redirect(withFlash(page, 'err', 'not_found'))
    const { data: offer } = await sb().from('housing_offers').select('id').eq('id', offerId).eq('status', 'published').maybeSingle()
    if (!offer) redirect(withFlash(page, 'err', 'not_found'))
  }

  // النموذج الذي أعجبه: منشورٌ فعلاً
  if (modelId) {
    if (!isUuid(modelId)) redirect(withFlash(page, 'err', 'not_found'))
    const { data: model } = await sb().from('house_models').select('id').eq('id', modelId).eq('status', 'published').maybeSingle()
    if (!model) redirect(withFlash(page, 'err', 'not_found'))
  }

  // تقديره هو يُحفظ في ملفّه ويُرفق بالمطلب: المرحلة، الطريقة، الطوابق والمدى
  const estimateId = run ? await storeSimulation(session.citizenId, run) : null
  if (run && !estimateId) redirect(withFlash(page, 'err', 'generic'))

  const { data, error } = await sb().rpc('create_housing_request', {
    p_citizen: session.citizenId,
    p_type: type,
    p_gov: governorate,
    p_area: area,
    p_level: level || null,
    p_description: opt(form, 'description'),
    p_actor: session.userId,
  })
  if (error || !data) redirect(withFlash(page, 'err', 'generic'))
  if (simulationId || estimateId || offerId || modelId || shopOrFence || budget !== null || answers || floors !== null) {
    await sb()
      .from('housing_requests')
      .update({
        ...(simulationId || estimateId ? { simulation_id: simulationId || estimateId } : {}),
        ...(offerId ? { offer_id: offerId } : {}),
        ...(modelId ? { model_id: modelId } : {}),
        ...(workKind === 'cloture' ? { work_kind: 'cloture', linear_meters: linear } : {}),
        ...(workKind === 'amenagement' ? { work_kind: 'amenagement', space_kind: spaceKind } : {}),
        ...(onPlan ? { work_kind: workKind } : {}),
        ...(floors !== null ? { floors } : {}),
        ...(answers ? answerColumns(answers) : {}),
        ...(budget !== null ? { budget_amount: budget } : {}),
      })
      .eq('id', data)
      .eq('citizen_id', session.citizenId)
  }

  // البلان المرفوع: وثيقة «بلان» في مطلبه، كما يرفعها من صفحة المطلب
  await attachPlan(String(data), answers?.plan ?? null, session.userId)

  await audit(session, 'request.deposit', 'housing_request', String(data))
  redirect(withFlash(`/${locale}/citoyen/demandes/${data}`, 'ok', 'request_deposited'))
}

export async function uploadMyDocumentAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireCitizen(locale)
  const requestId = str(form, 'request_id')
  const home = `/${locale}/citoyen`
  if (!isUuid(requestId)) redirect(withFlash(home, 'err', 'not_found'))
  const page = `${home}/demandes/${requestId}`

  // مطلبه هو، وما زال مفتوحاً
  const { data: request } = await sb().from('housing_requests').select('id, status').eq('id', requestId).eq('citizen_id', session.citizenId).maybeSingle()
  if (!request) redirect(withFlash(home, 'err', 'not_found'))
  if (!citizenCanUpload(request.status as string)) redirect(withFlash(page, 'err', 'request_closed'))

  const kind = str(form, 'kind')
  if (!isApplicationDocumentKind(kind)) redirect(withFlash(page, 'err', 'kind_required'))

  const file = fileOf(form, 'file')
  const stored = await storeUpload('citizen', file)
  if (!stored.ok) redirect(withFlash(page, 'err', stored.error))

  const title = str(form, 'title').slice(0, 120) || titleFromFilename(file?.name ?? '') || kind
  const { error } = await sb()
    .from('application_documents')
    .insert({ request_id: requestId, kind, title, storage_path: stored.file.path, mime: stored.file.mime, size_bytes: stored.file.size, uploaded_by: session.userId })
  if (error) {
    await removeStored('citizen', stored.file.path)
    redirect(withFlash(page, 'err', 'generic'))
  }

  await sb().from('application_history').insert({ request_id: requestId, kind: 'document', note: title, created_by: session.userId })
  revalidatePath(page)
  redirect(`${withFlash(page, 'ok', 'document_added')}#documents`)
}

export async function markNotificationsReadAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireCitizen(locale)
  await sb().from('notifications').update({ read_at: new Date().toISOString() }).eq('user_id', session.userId).is('read_at', null)
  revalidatePath(`/${locale}/citoyen`)
  redirect(`/${locale}/citoyen`)
}
