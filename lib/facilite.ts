import { convertTax } from '@/lib/calc'

/**
 * «الخلاص بالتقسيط» (سيف 22/12/2026: «نحبوا زادا نعملوا البايمون بار فاسيليتي … اعتبارها سيميلاتور نتاع بنك … تحسب الفلوس
 * وقداش قعدوا على قداش من عام، دونك وتخرج لنا قداش»). دالّة صافية، بلا قاعدة وبلا خادم: نفسها في المتصفّح وفي الخادم.
 *
 * القاعدة كيما تبدّلت نفس النهار، بعد ما شفنا القانون («خلينا ناخذوا احنا المده دونك 18 شهر في الاقصى … تدفع تسبقه 30%
 * والباقي على 18 شهر، ولا 40%»، ثمّ «مش لازم نزيدوا ل 10% ل 5% ل 3% حتى شيء»):
 *   · الدفعة الأولى 30 ولّا 40 % من المجموع، والباقي أقساط شهرية متساوية على 18 شهر. أوّل قسط شهر بعد إمضاء العقد.
 *   · **بلا حتى زيادة**: السوم بالتقسيط هو السوم العادي بالضبط. النسبة تقعد إعداد (صفر)، والحسبة متاع البنك تقعد تخدم كان
 *     تبدّلت، ولمطالب 22/12 القديمة (من عام لـ5 سنين بـ10 %).
 *   · 18 شهر هو الأقصى في قرار وزير التجارة 3/2/1999 (الفصل 2) على البيع والخدمات بالتقسيط: الإدارة ما تنجّمش تفوتو.
 *   · على الأشغال الكبرى والنصف جاهز برك، بالبناء العادي وبالبلوك. التشطيبات ديما بالخلاص العادي.
 *   · **كاش**: اللي يخلّص الكلّ مرّة وحدة عندو تنقيص 5 % على نفس الأشغال (سيف 23/12/2026: «add remise 5% for full payment
 *     كاش»)، والنسبة من الإدارة. السوم العادي (تسبقة والباقي حسب الأشغال) والتقسيط ما يتبدّلوش.
 *   · عرض الافتتاح: أوّل 10 ديار (سيف 23/12/2026، كانت 50)، والعدد والمحجوز من الإدارة.
 *
 * الحساب: C السوم العادي، d الدفعة الأولى، r = النسبة/12، n عدد الأشهر، k = r / (1 − (1+r)^−n).
 *   F = المجموع بالتقسيط، والقسط M = (C − d·F)·k ، و F = d·F + n·M   ←   F = n·k·C / (1 − d + n·k·d).
 * الدفعة والقسط بالدينار الصحيح (قسط يتقرا ويتخلّص)، والمجموع هو بالضبط الدفعة + عدد الأقساط × القسط. بلا زيادة: القسط
 * يتدوّر، والدفعة الأولى تاخذ الفرق (أقلّ من عشرة دنانير)، باش المجموع يطلع السوم العادي بالدينار.
 */

export type FaciliteSettings = {
  enabled: boolean
  /** الزيادة في العام على الفلوس اللي مازالت، بالمئة */
  yearlyRate: number
  /** الدفعة الأولى، بالمئة من المجموع بالتقسيط */
  downs: number[]
  /** على قدّاش من شهر */
  months: number[]
  /** عرض الافتتاح: أوّل `total` دار، و`taken` تحجزت */
  offer: { total: number; taken: number }
  /** تنقيص الكاش، بالمئة: للّي يخلّص الكلّ مرّة وحدة. 0 = بلا تنقيص */
  cashOff: number
}

export type FaciliteChoice = { down: number; months: number }

// تسبقة 30 % برك (سيف 24/12/2026: «only the offre of 30 percent only no 40»)؛ الإدارة تنجّم تزيد دفعات أخرى
export const FACILITE_DEFAULTS: FaciliteSettings = { enabled: true, yearlyRate: 0, downs: [30], months: [18], offer: { total: 10, taken: 0 }, cashOff: 5 }

export const FACILITE_LIMITS = { rate: { min: 0, max: 40 }, down: { min: 10, max: 90 }, months: { min: 3, max: 18 }, offer: { min: 0, max: 1000 }, cashOff: { min: 0, max: 30 }, choices: 6 } as const

/** قدّاش مازال من ديار العرض؛ 0 = ما فمّاش عرض (وفا، ولّا التقسيط مسكّر) */
export const offerLeft = (s: FaciliteSettings): number => (s.enabled ? Math.max(0, s.offer.total - s.offer.taken) : 0)

export type FacilitePlan = {
  down: number
  months: number
  yearlyRate: number
  /** السوم العادي (الخلاص حسب تقدّم الأشغال) */
  cash: number
  /** المجموع بالتقسيط: الدفعة الأولى + الأقساط الكلّ */
  total: number
  /** كي يمضي العقد */
  advance: number
  /** كلّ شهر */
  monthly: number
  /** الأقساط الكلّ مع بعضها */
  rest: number
  /** قدّاش يزيد على السوم العادي */
  extra: number
}

const whole = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : Number(String(v ?? '').trim() || NaN)
  return Number.isInteger(n) ? n : null
}

/** قايمة أرقام صحيحة في حدودها، مرتّبة وبلا تكرار */
export function cleanList(raw: unknown, limit: { min: number; max: number }): number[] {
  const items = Array.isArray(raw) ? raw : String(raw ?? '').split(/[^\d]+/)
  const out = new Set<number>()
  for (const x of items) {
    const n = x === '' ? null : whole(x)
    if (n !== null && n >= limit.min && n <= limit.max) out.add(n)
  }
  return [...out].sort((a, b) => a - b).slice(0, FACILITE_LIMITS.choices)
}

/** القايمة كيما كتبها المدير: حاجة وحدة غالطة (حروف، برّا الحدود، أكثر من المسموح) ← فارغة، والحفظ يترفض */
export function strictList(raw: string, limit: { min: number; max: number }): number[] {
  const items = raw.split(/[\s,،;؛%]+/).filter(Boolean)
  const list = cleanList(items, limit)
  return items.every((x) => /^\d+$/.test(x)) && list.length === new Set(items.map(Number)).size ? list : []
}

/** الإعداد كيما جا من القاعدة: ناقص ولّا خربان ← الرقم الأصلي */
export type FaciliteRow = { facilite_on?: unknown; facilite_rate?: unknown; facilite_downs?: unknown; facilite_months?: unknown; facilite_offer_total?: unknown; facilite_offer_taken?: unknown; facilite_cash_off?: unknown }

export function readFacilite(row: FaciliteRow | null | undefined): FaciliteSettings {
  const d = FACILITE_DEFAULTS
  if (!row) return { ...d, enabled: false }
  const rate = Number(row.facilite_rate ?? NaN)
  const downs = cleanList(row.facilite_downs, FACILITE_LIMITS.down)
  const months = cleanList(row.facilite_months, FACILITE_LIMITS.months)
  const count = (v: unknown, fallback: number, limit: { min: number; max: number } = FACILITE_LIMITS.offer): number => {
    const n = whole(v)
    return n !== null && n >= limit.min && n <= limit.max ? n : fallback
  }
  return {
    enabled: row.facilite_on === true,
    yearlyRate: Number.isFinite(rate) && rate >= FACILITE_LIMITS.rate.min && rate <= FACILITE_LIMITS.rate.max ? rate : d.yearlyRate,
    downs: downs.length ? downs : d.downs,
    months: months.length ? months : d.months,
    offer: { total: count(row.facilite_offer_total, d.offer.total), taken: count(row.facilite_offer_taken, 0) },
    cashOff: count(row.facilite_cash_off, d.cashOff, FACILITE_LIMITS.cashOff),
  }
}

/** جدول التقسيط على سوم عادي؛ null كي ما فمّاش سوم */
export function facilitePlan(cash: number, choice: FaciliteChoice, yearlyRate: number): FacilitePlan | null {
  if (!Number.isFinite(cash) || cash <= 0) return null
  const d = choice.down / 100
  const { months } = choice
  if (!(d > 0 && d < 1) || !Number.isInteger(months) || months < 1) return null
  const r = Math.max(0, yearlyRate) / 100 / 12
  let advance: number
  let monthly: number
  if (r === 0) {
    // نفس السوم بالضبط: الدفعة الأولى تاخذ فرق التدوير
    monthly = Math.round((cash * (1 - d)) / months)
    advance = Math.round(cash) - monthly * months
  } else {
    const k = r / (1 - (1 + r) ** -months)
    const exact = (months * k * cash) / (1 - d + months * k * d)
    advance = Math.round(d * exact)
    monthly = Math.round((cash - advance) * k)
  }
  const rest = monthly * months
  const total = advance + rest
  return { down: choice.down, months, yearlyRate, cash, total, advance, monthly, rest, extra: Math.round((total - cash) * 1000) / 1000 }
}

/** المبلغ اللي يخلّصو بيدو هو بالأداء: القسط يتحسب على السوم بالأداء، موش بلاش */
export const cashTtc = (amount: number, mode: 'ht' | 'ttc', vat: number): number => (mode === 'ttc' ? amount : convertTax(amount, 'HT', 'TTC', vat))
export const toHt = (ttc: number, vat: number): number => Math.round(convertTax(Math.round(ttc * 1000) / 1000, 'TTC', 'HT', vat))

// ───────────────────────────────────────── في الرابط: `h_fac=40-18` (الدفعة، والأشهر)

/** نفس عايلة `h_…` متاع الحاسبة: يمشي في كلّ رابط ونموذج كيما المسبح (h_pool) */
export const FACILITE_PARAM = 'h_fac'
/** مكان الاختيار في رابط جاهز: يتبدّل في المتصفّح بلا ما نعاودو نبنيو الرابط (رابط الزائر متشفّر في `next=`) */
export const FACILITE_SLOT = 'FACILITE'
export const faciliteToParam = (c: FaciliteChoice): string => `${c.down}-${c.months}`

/** اختيار من المعروضين برك: رابط مكتوب باليد ولّا قديم ما يعطيش نسبة أخرى */
export function faciliteFromParam(raw: unknown, settings: FaciliteSettings): FaciliteChoice | null {
  if (!settings.enabled || typeof raw !== 'string') return null
  const hit = /^(\d{1,2})-(\d{1,2})$/.exec(raw)
  if (!hit) return null
  const down = Number(hit[1])
  const months = Number(hit[2])
  return settings.downs.includes(down) && settings.months.includes(months) ? { down, months } : null
}

/** شكل الاختيار برك (`40-18`)، بلا إعداد: لليّ يحملو من شاشة لشاشة — اللي يحسب يعاود يثبّتو بـfaciliteFromParam */
export const isFaciliteParam = (raw: unknown): raw is string => typeof raw === 'string' && /^\d{1,2}-\d{1,2}$/.test(raw)

/** اللي يدخل في التقسيط، بالأداء وبالدينار الصحيح: الأشغال الكبرى والثانوية برك. التشطيبات والزيادات بالخلاص العادي */
export const faciliteCash = (parts: { gros_oeuvre: number; second_oeuvre: number }, mode: 'ht' | 'ttc', vat: number): number =>
  Math.round(cashTtc(parts.gros_oeuvre + parts.second_oeuvre, mode, vat))

/** أصغر قسط معروض: أكبر دفعة على أطول مدّة («من … في الشهر»)؛ null كي التقسيط مسكّر ولّا ما فمّاش سوم */
export const lowestMonthly = (cash: number, s: FaciliteSettings): number | null =>
  s.enabled ? (facilitePlan(cash, { down: Math.max(...s.downs), months: Math.max(...s.months) }, s.yearlyRate)?.monthly ?? null) : null

/** السوم كي يخلّص الكلّ كاش مرّة وحدة، بالدينار الصحيح؛ null كي ما فمّاش تنقيص (صفر، ولّا العرض مسكّر) */
export const fullCash = (price: number, s: FaciliteSettings): number | null =>
  s.enabled && s.cashOff > 0 && price > 0 ? Math.round((price * (100 - s.cashOff)) / 100) : null

/** الاختيار اللي يبان أوّل مرّة: أصغر دفعة، على أطول مدّة */
export const firstChoice = (s: FaciliteSettings): FaciliteChoice => ({ down: s.downs[0], months: Math.max(...s.months) })

// ───────────────────────────────────────── المحفوظ مع التقدير / المطلب

/** كيما حسبو الخادم نهار اللي بعث: السوم العادي والسوم بالتقسيط، بالأداء (housing_simulations.result.facilite، house.facilite) */
export type FaciliteSnapshot = FacilitePlan & { tax: 'ttc'; vat: number }

export const faciliteSnapshot = (plan: FacilitePlan, vat: number): FaciliteSnapshot => ({ ...plan, tax: 'ttc', vat })

/** يقرا المحفوظ بحذر: خربان ← لا شيء. مطالب 22/12 بالأعوام فيها الأشهر زادا، فتتقرا كيما تحسبت نهارها */
export function readFaciliteSnapshot(raw: unknown): FaciliteSnapshot | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const keys = ['down', 'months', 'yearlyRate', 'cash', 'total', 'advance', 'monthly', 'rest', 'extra', 'vat'] as const
  const out = {} as Record<(typeof keys)[number], number>
  for (const key of keys) {
    const n = r[key]
    if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) return null
    out[key] = n
  }
  return out.months > 0 && out.total > 0 ? { ...out, tax: 'ttc' } : null
}
