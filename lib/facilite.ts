import { convertTax } from '@/lib/calc'

/**
 * «الخلاص بالتقسيط» (سيف 22/12/2026: «نحبوا زادا نعملوا البايمون بار فاسيليتي … اعتبارها سيميلاتور نتاع بنك … تحسب الفلوس
 * وقداش قعدوا على قداش من عام، دونك وتخرج لنا قداش»). دالّة صافية، بلا قاعدة وبلا خادم: نفسها في المتصفّح وفي الخادم.
 *
 * القاعدة كيما قالها:
 *   · الدفعة الأولى 30 ولّا 40 ولّا 50 % من المجموع **بالتقسيط** («من المونطون توتال بالفاسيليتي»)، كي يمضي العقد.
 *   · الباقي أقساط شهرية متساوية، من عام لـ5 سنين. أوّل قسط شهر بعد إمضاء العقد، موش بعد ما توفى الأشغال.
 *   · الزيادة 10 % في العام على الفلوس اللي مازالت (كيف البنك: كلّ ما تخلّص، الزيادة تنقص).
 *   · على الأشغال الكبرى والنصف جاهز برك. التشطيبات ديما بالخلاص العادي.
 *
 * الحساب: C السوم العادي، d الدفعة الأولى، r = النسبة/12، n عدد الأشهر، k = r / (1 − (1+r)^−n).
 *   F = المجموع بالتقسيط، والقسط M = (C − d·F)·k ، و F = d·F + n·M   ←   F = n·k·C / (1 − d + n·k·d).
 * الدفعة والقسط بالدينار الصحيح (قسط يتقرا ويتخلّص)، والمجموع هو بالضبط الدفعة + عدد الأقساط × القسط.
 */

export type FaciliteSettings = {
  enabled: boolean
  /** الزيادة في العام على الفلوس اللي مازالت، بالمئة */
  yearlyRate: number
  /** الدفعة الأولى، بالمئة من المجموع بالتقسيط */
  downs: number[]
  years: number[]
}

export type FaciliteChoice = { down: number; years: number }

export const FACILITE_DEFAULTS: FaciliteSettings = { enabled: true, yearlyRate: 10, downs: [30, 40, 50], years: [1, 2, 3, 4, 5] }

export const FACILITE_LIMITS = { rate: { min: 0, max: 40 }, down: { min: 10, max: 90 }, years: { min: 1, max: 10 }, choices: 6 } as const

export type FacilitePlan = {
  down: number
  years: number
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
export function readFacilite(row: { facilite_enabled?: unknown; facilite_rate?: unknown; facilite_downs?: unknown; facilite_years?: unknown } | null | undefined): FaciliteSettings {
  const d = FACILITE_DEFAULTS
  if (!row) return { ...d, enabled: false }
  const rate = Number(row.facilite_rate ?? NaN)
  const downs = cleanList(row.facilite_downs, FACILITE_LIMITS.down)
  const years = cleanList(row.facilite_years, FACILITE_LIMITS.years)
  return {
    enabled: row.facilite_enabled === true,
    yearlyRate: Number.isFinite(rate) && rate >= FACILITE_LIMITS.rate.min && rate <= FACILITE_LIMITS.rate.max ? rate : d.yearlyRate,
    downs: downs.length ? downs : d.downs,
    years: years.length ? years : d.years,
  }
}

/** جدول التقسيط على سوم عادي؛ null كي ما فمّاش سوم */
export function facilitePlan(cash: number, choice: FaciliteChoice, yearlyRate: number): FacilitePlan | null {
  if (!Number.isFinite(cash) || cash <= 0) return null
  const d = choice.down / 100
  const months = Math.round(choice.years * 12)
  if (!(d > 0 && d < 1) || months < 1) return null
  const r = Math.max(0, yearlyRate) / 100 / 12
  const k = r === 0 ? 1 / months : r / (1 - (1 + r) ** -months)
  const exact = (months * k * cash) / (1 - d + months * k * d)
  const advance = Math.round(d * exact)
  const monthly = Math.round((cash - advance) * k)
  const rest = monthly * months
  const total = advance + rest
  return { down: choice.down, years: choice.years, months, yearlyRate, cash, total, advance, monthly, rest, extra: Math.round((total - cash) * 1000) / 1000 }
}

/** المبلغ اللي يخلّصو بيدو هو بالأداء: القسط يتحسب على السوم بالأداء، موش بلاش */
export const cashTtc = (amount: number, mode: 'ht' | 'ttc', vat: number): number => (mode === 'ttc' ? amount : convertTax(amount, 'HT', 'TTC', vat))
export const toHt = (ttc: number, vat: number): number => Math.round(convertTax(Math.round(ttc * 1000) / 1000, 'TTC', 'HT', vat))

// ───────────────────────────────────────── في الرابط: `h_fac=40-3` (الدفعة، والأعوام)

/** نفس عايلة `h_…` متاع الحاسبة: يمشي في كلّ رابط ونموذج كيما المسبح (h_pool) */
export const FACILITE_PARAM = 'h_fac'
/** مكان الاختيار في رابط جاهز: يتبدّل في المتصفّح بلا ما نعاودو نبنيو الرابط (رابط الزائر متشفّر في `next=`) */
export const FACILITE_SLOT = 'FACILITE'
export const faciliteToParam = (c: FaciliteChoice): string => `${c.down}-${c.years}`

/** اختيار من المعروضين برك: رابط مكتوب باليد ولّا قديم ما يعطيش نسبة أخرى */
export function faciliteFromParam(raw: unknown, settings: FaciliteSettings): FaciliteChoice | null {
  if (!settings.enabled || typeof raw !== 'string') return null
  const hit = /^(\d{1,2})-(\d{1,2})$/.exec(raw)
  if (!hit) return null
  const down = Number(hit[1])
  const years = Number(hit[2])
  return settings.downs.includes(down) && settings.years.includes(years) ? { down, years } : null
}

/** شكل الاختيار برك (`40-3`)، بلا إعداد: لليّ يحملو من شاشة لشاشة — اللي يحسب يعاود يثبّتو بـfaciliteFromParam */
export const isFaciliteParam = (raw: unknown): raw is string => typeof raw === 'string' && /^\d{1,2}-\d{1,2}$/.test(raw)

/** اللي يدخل في التقسيط، بالأداء وبالدينار الصحيح: الأشغال الكبرى والثانوية برك. التشطيبات والزيادات بالخلاص العادي */
export const faciliteCash = (parts: { gros_oeuvre: number; second_oeuvre: number }, mode: 'ht' | 'ttc', vat: number): number =>
  Math.round(cashTtc(parts.gros_oeuvre + parts.second_oeuvre, mode, vat))

/** أصغر قسط معروض: أكبر دفعة على أطول مدّة («من … في الشهر»)؛ null كي التقسيط مسكّر ولّا ما فمّاش سوم */
export const lowestMonthly = (cash: number, s: FaciliteSettings): number | null =>
  s.enabled ? (facilitePlan(cash, { down: Math.max(...s.downs), years: Math.max(...s.years) }, s.yearlyRate)?.monthly ?? null) : null

/** الاختيار اللي يبان أوّل مرّة: أصغر دفعة، والأعوام في الوسط */
export const firstChoice = (s: FaciliteSettings): FaciliteChoice => ({ down: s.downs[0], years: s.years[Math.floor((s.years.length - 1) / 2)] })

// ───────────────────────────────────────── المحفوظ مع التقدير / المطلب

/** كيما حسبو الخادم نهار اللي بعث: السوم العادي والسوم بالتقسيط، بالأداء (housing_simulations.result.facilite، house.facilite) */
export type FaciliteSnapshot = FacilitePlan & { tax: 'ttc'; vat: number }

export const faciliteSnapshot = (plan: FacilitePlan, vat: number): FaciliteSnapshot => ({ ...plan, tax: 'ttc', vat })

/** يقرا المحفوظ بحذر: معطى قديم ولّا خربان ← لا شيء */
export function readFaciliteSnapshot(raw: unknown): FaciliteSnapshot | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const keys = ['down', 'years', 'months', 'yearlyRate', 'cash', 'total', 'advance', 'monthly', 'rest', 'extra', 'vat'] as const
  const out = {} as Record<(typeof keys)[number], number>
  for (const key of keys) {
    const n = r[key]
    if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) return null
    out[key] = n
  }
  return out.months > 0 && out.total > 0 ? { ...out, tax: 'ttc' } : null
}
