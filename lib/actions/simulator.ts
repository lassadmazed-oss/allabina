'use server'

import { revalidatePublic } from '@/lib/revalidate'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { DEFAULT_METHOD, discountOk, durationGainOk } from '@/lib/construction'
import { FACILITE_LIMITS, strictList } from '@/lib/facilite'
import { parseDecimal } from '@/lib/format'
import { str, withFlash } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { HOUSING_TYPES, stageReady, type SimRates } from '@/lib/simulator'
import { getSimulatorConfig } from '@/lib/simulator-data'
import { sb } from '@/lib/supabase'

/**
 * إعدادات المحاكي — كرّاس الشروط §6.
 *
 * كلّ رقم يراه المواطن يخرج من هنا: سعر المتر لكلّ قسم (أشغال كبرى، ثانوية،
 * تشطيبات — كلٌّ شاملٌ الموادّ واليد العاملة)، معامل نوع السكن، وثمن كلّ خيار.
 * لا رقم مكتوب في البرنامج. والمحاكي لا يظهر للعموم إلّا بعد نشره، ولا يُنشر
 * وقسمٌ بلا سعر.
 */

const MAX_M2 = 100_000
const MAX_AMOUNT = 10_000_000

const number = (form: FormData, key: string, max: number): number | null => {
  const n = parseDecimal(str(form, key) || '0')
  return n === null || n < 0 || n > max ? null : n
}

/**
 * طريقة بناء: اسمها، ما يراه المواطن، والفرق على التقليدي (أغلى ولّا أرخص، 22/12/2026). التقليدي هو المرجع: نسبته صفر
 * دائماً ولا يُعطَّل — بلا مرجع لا معنى لـ«أقلّ بـ15 %».
 */
export async function saveConstructionMethodAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'rates.simulator')
  const page = `/${locale}/admin/simulateur`

  const code = str(form, 'code')
  const nameAr = str(form, 'name_ar')
  const nameFr = str(form, 'name_fr')
  const summaryAr = str(form, 'summary_ar')
  const summaryFr = str(form, 'summary_fr')
  const reference = code === DEFAULT_METHOD
  // الرقم يتكتب موجب، و«أغلى / أرخص» وحدو: المحفوظ (discount_rate) سالب كي تكون أغلى
  const written = reference ? 0 : parseDecimal(str(form, 'difference_rate') || '0')
  const rate = written === null ? null : str(form, 'difference_way') === 'more' && written > 0 ? -written : written
  if (nameAr.length < 2 || nameFr.length < 2 || summaryAr.length < 2 || summaryFr.length < 2) redirect(`${withFlash(page, 'err', 'name_required')}#methodes`)
  if (rate === null || !discountOk(rate)) redirect(`${withFlash(page, 'err', 'discount_invalid')}#methodes`)
  // ربح الوقت: فارغ إلى أن يتحدّد الرقم — لا رقم مخترَع يُعرض للمواطن
  const gainRaw = str(form, 'duration_gain_rate')
  const gain = reference || gainRaw === '' ? null : parseDecimal(gainRaw)
  if ((gainRaw !== '' && !reference && gain === null) || !durationGainOk(gain)) redirect(`${withFlash(page, 'err', 'duration_invalid')}#methodes`)

  const { data: before } = await sb().from('construction_methods').select('code, discount_rate, is_active').eq('code', code).maybeSingle()
  if (!before) redirect(`${withFlash(page, 'err', 'not_found')}#methodes`)

  const payload = {
    name_ar: nameAr.slice(0, 80),
    name_fr: nameFr.slice(0, 80),
    summary_ar: summaryAr.slice(0, 400),
    summary_fr: summaryFr.slice(0, 400),
    principle_ar: str(form, 'principle_ar').slice(0, 1500) || null,
    principle_fr: str(form, 'principle_fr').slice(0, 1500) || null,
    discount_rate: rate,
    time_note_ar: reference ? null : str(form, 'time_note_ar').slice(0, 300) || null,
    time_note_fr: reference ? null : str(form, 'time_note_fr').slice(0, 300) || null,
    duration_gain_rate: gain,
    is_active: reference || str(form, 'is_active') === 'on',
    updated_by: actor.userId,
    updated_at: new Date().toISOString(),
  }
  const { error } = await sb().from('construction_methods').update(payload).eq('code', code)
  if (error) redirect(`${withFlash(page, 'err', 'generic')}#methodes`)

  await audit(actor, 'simulator.method', 'simulator', null, { before, after: { code, discount_rate: rate, is_active: payload.is_active } })
  revalidatePublic(page)
  for (const l of ['ar', 'fr']) {
    revalidatePublic(`/${l}/simulateur`)
    revalidatePublic(`/${l}/methodes`)
    revalidatePublic(`/${l}/maison-eco`)
  }
  redirect(`${withFlash(page, 'ok', 'saved')}#methodes`)
}

/** «الخلاص بالتقسيط» (سيف 22/12/2026): مفتاحو، النسبة في العام، الدفعات الأولى، الأشهر وعرض الافتتاح — كلّ شيء من الإدارة */
export async function saveFaciliteAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'rates.simulator')
  const page = `/${locale}/admin/simulateur`
  const rate = parseDecimal(str(form, 'facilite_rate') || '0')
  // غلطة وحدة في القايمة («30 abc»، «30 400») تترفض: ما نسجّلوش ناقصة من غير ما نقولو
  const downs = strictList(str(form, 'facilite_downs'), FACILITE_LIMITS.down)
  const months = strictList(str(form, 'facilite_months'), FACILITE_LIMITS.months)
  const count = (name: string, max: number = FACILITE_LIMITS.offer.max): number | null => {
    const raw = str(form, name)
    return /^\d{1,4}$/.test(raw) && Number(raw) <= max ? Number(raw) : null
  }
  const total = count('facilite_offer_total')
  const taken = count('facilite_offer_taken')
  const cashOff = count('facilite_cash_off', FACILITE_LIMITS.cashOff.max)
  if (rate === null || rate > FACILITE_LIMITS.rate.max || downs.length === 0 || months.length === 0 || total === null || taken === null || taken > total || cashOff === null) redirect(`${withFlash(page, 'err', 'facilite_invalid')}#facilite`)

  const { facilite: before } = await getSimulatorConfig()
  const after = { facilite_on: str(form, 'facilite_on') === 'on', facilite_rate: rate, facilite_downs: downs, facilite_months: months, facilite_offer_total: total, facilite_offer_taken: taken, facilite_cash_off: cashOff }
  const { error } = await sb()
    .from('simulator_settings')
    .update({ ...after, updated_by: actor.userId, updated_at: new Date().toISOString() })
    .eq('id', true)
  if (error) redirect(`${withFlash(page, 'err', 'generic')}#facilite`)
  await audit(actor, 'simulator.facilite', 'simulator', null, { before, after })
  revalidatePublic(page)
  for (const l of ['ar', 'fr']) {
    revalidatePublic(`/${l}`)
    revalidatePublic(`/${l}/taqsit`)
    revalidatePublic(`/${l}/simulateur`)
    revalidatePublic(`/${l}/maison-eco`)
  }
  redirect(`${withFlash(page, 'ok', 'saved')}#facilite`)
}

export async function saveSimulatorRatesAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'rates.simulator')
  const page = `/${locale}/admin/simulateur`
  const config = await getSimulatorConfig()

  const floorExtra = number(form, 'floor_extra_rate', 100)
  const margin = number(form, 'margin_rate', 50)
  const taxMode = str(form, 'tax_mode') === 'ttc' ? 'ttc' : 'ht'
  // التسبقة كي يمضي العقد («30% تسبقة، والباقي حسب كلّ مرحلة تكمل»، 24/11/2026)
  const advance = number(form, 'advance_percent', 100)
  if (floorExtra === null || margin === null || advance === null) redirect(withFlash(page, 'err', 'rate_invalid'))

  // سعران للمتر، كلٌّ شاملٌ الموادّ واليد العاملة. سعر التشطيبات لم يعد يُكتب (ثمنها من اختيارات
  // الحريف): النموذج لا يرسله، فيبقى المحفوظ كما هو — لا يُمحى رقم سبق أن كُتب
  const go = number(form, 'rate_go', MAX_M2)
  const so = number(form, 'rate_so', MAX_M2)
  const fi = str(form, 'rate_fi') === '' ? config.typedRates.finitions_m2 : number(form, 'rate_fi', MAX_M2)
  if (go === null || so === null || fi === null) redirect(withFlash(page, 'err', 'amount_invalid'))
  // السور بالمتر الطولي: صفر = لا ثمن يُعرض
  const cloture = number(form, 'rate_cloture', MAX_M2)
  if (cloture === null) redirect(`${withFlash(page, 'err', 'amount_invalid')}#cloture-rate`)
  const rates: SimRates = { gros_oeuvre_m2: go, second_oeuvre_m2: so, finitions_m2: fi }

  const factors = HOUSING_TYPES.map((type) => ({ housing_type: type, factor: parseDecimal(str(form, `factor_${type}`) || '1') }))
  if (factors.some((f) => f.factor === null || f.factor <= 0 || f.factor > 5)) redirect(withFlash(page, 'err', 'factor_invalid'))

  // منشور؟ لا يُحفظ ما يترك قسماً معروضاً بلا سعر: المواطن يرى المرحلتين في نفس اللحظة
  if (config.settings.published && !stageReady('semi_fini', rates)) redirect(withFlash(page, 'err', 'simulator_incomplete'))

  const now = new Date().toISOString()
  const results = await Promise.all([
    sb()
      .from('simulator_settings')
      .update({ ...rates, cloture_ml_rate: cloture, floor_extra_rate: floorExtra, margin_rate: margin, tax_mode: taxMode, advance_percent: advance, updated_by: actor.userId, updated_at: now })
      .eq('id', true),
    sb().from('simulator_type_factors').upsert(factors, { onConflict: 'housing_type' }),
  ])
  if (results.some((r) => r.error)) redirect(withFlash(page, 'err', 'generic'))

  await audit(actor, 'simulator.update', 'simulator', null, {
    before: { settings: config.settings, rates: config.typedRates, cloture_ml_rate: config.cloture_ml_rate, factors: config.factors },
    after: { settings: { floor_extra_rate: floorExtra, margin_rate: margin, tax_mode: taxMode, advance_percent: advance }, rates, cloture_ml_rate: cloture, factors },
  })
  revalidatePublic(page)
  revalidatePublic(`/${locale}/simulateur`)
  redirect(withFlash(page, 'ok', 'saved'))
}

/** أثمان الخيارات (§6.2 — الخطوة 4): مبلغ، وحدات متضمَّنة، حدّ أقصى، ومفعَّل أم لا */
export async function saveSimulatorOptionsAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'rates.simulator')
  const page = `/${locale}/admin/simulateur`
  const config = await getSimulatorConfig()

  const rows = config.options.map((o) => {
    const amount = number(form, `amount_${o.id}`, MAX_AMOUNT)
    const included = o.input === 'count' ? Number.parseInt(str(form, `included_${o.id}`) || '0', 10) : 0
    const max = o.input === 'count' ? Number.parseInt(str(form, `max_${o.id}`) || '10', 10) : 1
    return { id: o.id, amount, included, max_count: max, is_active: form.get(`active_${o.id}`) === 'on' }
  })
  if (rows.some((r) => r.amount === null)) redirect(withFlash(page, 'err', 'amount_invalid'))
  if (rows.some((r) => !Number.isFinite(r.included) || !Number.isFinite(r.max_count) || r.included < 0 || r.max_count < 1 || r.max_count > 50 || r.included > r.max_count)) {
    redirect(withFlash(page, 'err', 'quantity_invalid'))
  }

  const results = await Promise.all(
    rows.map((r) => sb().from('simulator_options').update({ amount: r.amount, included: r.included, max_count: r.max_count, is_active: r.is_active }).eq('id', r.id))
  )
  if (results.some((r) => r.error)) redirect(withFlash(page, 'err', 'generic'))

  await audit(actor, 'simulator.options', 'simulator', null, { after: { options: rows.map((r) => ({ id: r.id, amount: r.amount, is_active: r.is_active })) } })
  revalidatePublic(page)
  revalidatePublic(`/${locale}/simulateur`)
  redirect(`${withFlash(page, 'ok', 'saved')}#options`)
}

/** النشر قرار: قبله لا يرى المواطن رقماً، وبعده كلّ رقم في اللوحة يصله */
export async function publishSimulatorAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'rates.publish')
  const page = `/${locale}/admin/simulateur`
  const publish = str(form, 'publish') === '1'

  if (publish) {
    const config = await getSimulatorConfig()
    if (!stageReady('semi_fini', config.rates)) redirect(withFlash(page, 'err', 'simulator_incomplete'))
  }

  const { error } = await sb().from('simulator_settings').update({ published: publish, updated_by: actor.userId, updated_at: new Date().toISOString() }).eq('id', true)
  if (error) redirect(withFlash(page, 'err', 'generic'))

  await audit(actor, publish ? 'simulator.publish' : 'simulator.unpublish', 'simulator', null)
  revalidatePublic(page)
  revalidatePublic(`/${locale}/simulateur`)
  redirect(withFlash(page, 'ok', publish ? 'simulator_published' : 'simulator_unpublished'))
}
