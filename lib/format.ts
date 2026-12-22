import type { Locale } from '@/lib/i18n'

/**
 * الأرقام والمبالغ — لاتينية دائماً، ولا تنقلب وسط نصّ عربي.
 *
 * العادة التونسية: أرقام لاتينية (123)، فاصلة عشرية، وفراغ بين الآلاف.
 * والدينار بثلاث منازل (المليم): آجرّة بـ0,800 وكيس إسمنت بـ29,500.
 * كلّ رقم يُعزل اتّجاهياً (LRI…PDI) حتّى لا يقلبه النصّ العربي حوله،
 * والفراغ بين الآلاف رفيع غير منكسر (U+202F) حتّى لا ينقسم الرقم على سطرين.
 */

export const THIN_NBSP = ' '
const LRI = '⁦'
const PDI = '⁩'

/** يعزل مقطعاً يُقرأ من اليسار (رقم، مرجع، هاتف) داخل نصّ عربي */
export const ltr = (text: string): string => `${LRI}${text}${PDI}`

/** يعزل اسماً (شركة، شخص) باتّجاه أوّل حرف فيه (FSI…PDI): اسم عربي في جملة فرنسية ما تتقلبش أقواسو ولا نقطتو */
export const isolate = (text: string): string => `\u2068${text}${PDI}`

/**
 * المُنسِّق يتصنع مرّة لكلّ عدد منازل ويتعاود (السرعة 7، 03/12/2026): صنعه يكلّف قرابة 50 مرّة أكثر من استعماله،
 * وجدول ديفي ولّا كشف حساب فيه مئات المبالغ في كلّ رسم للصفحة.
 */
const formatters = new Map<number, Intl.NumberFormat>()
function formatterFor(decimals: number): Intl.NumberFormat {
  let f = formatters.get(decimals)
  if (!f) {
    f = new Intl.NumberFormat('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
    formatters.set(decimals, f)
  }
  return f
}

function grouped(value: number, decimals: number): string {
  return formatterFor(decimals)
    .format(value)
    .replace(/,/g, THIN_NBSP)
    .replace('.', ',')
}

export function formatNumber(value: number, decimals = 0): string {
  return ltr(grouped(Number.isFinite(value) ? value : 0, decimals))
}

/** نسبة مئوية: «15 %» — بلا أصفار زائدة، معزولة اتّجاهياً كأيّ رقم */
/**
 * a counted word's form for n, by the language's plural rules (Intl.PluralRules): Arabic one, two, 3–10, then the
 * singular again («اختيار واحد», «زوز اختيارات», «3 اختيارات», «11 اختيار»); French has one form for all here
 */
export function countForm<T>(locale: Locale, n: number, forms: { one: T; two: T; few: T; many: T }): T {
  const rule = new Intl.PluralRules(locale).select(n)
  return rule === 'one' || rule === 'two' || rule === 'few' ? forms[rule] : forms.many
}

export function formatPercent(rate: number): string {
  const v = Number.isFinite(rate) ? rate : 0
  return ltr(`${grouped(v, Number.isInteger(v) ? 0 : 2)}${THIN_NBSP}%`)
}

/** نقصان بالمئة: «−15 %» — العلامة داخل العزل، وإلّا خرجت في جملة عربية على يمين الرقم */
export function formatPercentDrop(rate: number): string {
  const v = Number.isFinite(rate) ? Math.abs(rate) : 0
  return ltr(`−${grouped(v, Number.isInteger(v) ? 0 : 2)}${THIN_NBSP}%`)
}

/** زيادة بالمئة: «+5 %» — نفس العزل */
export function formatPercentRise(rate: number): string {
  const v = Number.isFinite(rate) ? Math.abs(rate) : 0
  return ltr(`+${grouped(v, Number.isInteger(v) ? 0 : 2)}${THIN_NBSP}%`)
}

export const currencyLabel = (locale: Locale): string => (locale === 'fr' ? 'DT' : 'د.ت')

/** مبلغ بالدينار — ثلاث منازل، والعملة خارج العزل حتّى تتبع اتّجاه الجملة */
export function formatMoney(value: number, locale: Locale): string {
  return `${formatNumber(value, 3)}${THIN_NBSP}${currencyLabel(locale)}`
}

/** مبلغ بإشارتو (+ ولّا −) داخل نفس العزل مع الرقم، باش ما تتقلبش في العربي */
export function formatSignedMoney(value: number, locale: Locale): string {
  if (!value) return formatMoney(0, locale)
  return formatMoney(Math.abs(value), locale).replace(LRI, `${LRI}${value > 0 ? '+' : '\u2212'}`)
}

/** كمّية: بلا أصفار زائدة (12 · 5,2 · 0,125) */
export function formatQuantity(value: number): string {
  const v = Number.isFinite(value) ? value : 0
  const decimals = Number.isInteger(v) ? 0 : Math.min(3, (String(v).split('.')[1] ?? '').length)
  return formatNumber(v, decimals)
}

export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return '—'
  const d = typeof value === 'string' ? new Date(value) : value
  if (Number.isNaN(d.getTime())) return '—'
  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  return ltr(`${dd}/${mm}/${d.getFullYear()}`)
}

/** أرقام عربية-هندية أو فارسية ← لاتينية: لوحة الهاتف العربية تكتب ٢٧٫٥ */
export function toAsciiDigits(input: string): string {
  return input
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x06f0))
}

/**
 * يقرأ مبلغاً أو كمّية كتبها إنسان: «27,5» · «27.500» · «٢٧٫٥» · «4 350».
 * يرجع null إذا لم يكن رقماً واضحاً — لا تخمين: «1.250,500» ملتبس فيُرفض.
 */
export function parseDecimal(input: unknown): number | null {
  if (input == null) return null
  const raw = toAsciiDigits(String(input))
    .replace(/[\s  ]/g, '')
    .replace(/[٫,]/g, '.')
  if (!raw) return null
  if (!/^\d+(\.\d+)?$/.test(raw)) return null
  const n = Number(raw)
  return Number.isFinite(n) ? n : null
}

/**
 * نصّ حرّ مكتوب من الإدارة فيه أرقام ومدى («65 – 115 د.ت/م²»، «3% – 4%»، «+190»، «05/12/2026»): كلّ مقطع رقمي بعد
 * كلام عربي يتعزل يسار-يمين، وإلّا النصّ العربي يقلب المدى («115 – 65»). الرقم الملصوق بكلمة («BA13»، «Ø8») ولّا اللي
 * بعد كلمة لاتينية («CEM II 32.5»، «Somfy: +190») يقعد في سطرها اللاتيني: هناك ما ينقلبش، والعزل هو اللي يقلبو.
 * الآلاف بفراغ («2 750») تقعد رقم واحد. الحاسبة الذكية، مرصد الأسعار ومراحل البناء (05/12/2026).
 *
 * أوديت 05/12/2026: «60x60»، «10h30»، «8:00 – 18:00»، «+216 98 120 630» و«-10%» يقعدو كلّ واحد مقطع واحد (قبل كانو
 * يتقسّمو ويتقلبو)، والنقطة ولّا الفاصلة اللي تكمّل الجملة («… في 2026.») تقعد برّا العزل.
 */
const ONE_NUMBER = String.raw`\d[\d.,\u202F]*(?:[ \u00A0]\d{3}(?!\d)[\d.,\u202F]*)*(?::\d{2})*(?:[A-Za-z]+(?:\d[\d.,]*)?)*(?: ?%)?`
const PHONE = String.raw`\+\d{1,3}(?:[ \u00A0]\d{2,3}(?!\d))+`
const ONE = String.raw`(?:${PHONE}|[+\-\u2212]?${ONE_NUMBER})`
const NUMERIC_RUN = new RegExp(String.raw`${ONE}(?:\s*(?:[–—\-×/]|[xX](?=\s*\d))\s*${ONE})*`, 'g')
const LAST_LETTER = /\p{L}(?=\P{L}*$)/u
const LATIN = /[A-Za-z\u00C0-\u024F]/
export const isolateNumbers = (text: string): string =>
  text.replace(NUMERIC_RUN, (match: string, offset: number) => {
    const before = text.slice(0, offset)
    if (/[\p{L}\d.,]$/u.test(before)) return match
    const last = LAST_LETTER.exec(before)?.[0]
    if (last && LATIN.test(last)) return match
    // ما يكمّل الجملة يقعد في سطرها: داخل العزل يبان في الجيهة الغالطة
    const run = match.replace(/[.,\u202F]+$/, '')
    return ltr(run) + match.slice(run.length)
  })

/**
 * The Arabic counted noun (Saif 10/12/2026, «اعمل التصليح الكبير متاع الأعداد»): from 3 to 10 the plural («5 تصاور»),
 * otherwise the singular («12 تصويرة», «1 تصويرة», «0 تصويرة»). In a dictionary text it is written `{n|تصويرة|تصاور}`
 * and `fill()` picks the form from the number given for `{n}`.
 */
export function arCount(n: number, one: string, many: string): string {
  return n >= 3 && n <= 10 ? many : one
}

/** The French counted noun (11/12/2026): 0 and 1 the singular, 2 and more the plural («1 jour», «2 jours»). */
export function frCount(n: number, one: string, many: string): string {
  return Math.abs(n) >= 2 ? many : one
}

/** The word after a number of years: «5 سنوات», «15 سنة» (3 to 10 take the plural), «1 an» / «5 ans» (10/12/2026:
 *  the loan length read «5 سنة»). */
export function yearsWord(locale: Locale, n: number): string {
  if (locale === 'fr') return n > 1 ? 'ans' : 'an'
  return arCount(n, 'سنة', 'سنوات')
}

/** the whole number a value stands for: «12», «⁦1 234⁩» (isolates and thousands spaces dropped); null for «∞», «—», «12,5»… */
const countOf = (value: string | number): number | null => {
  const digits = String(value).replace(/[\u2066-\u2069\u00A0\u202F\s]/g, '')
  return /^\d+$/.test(digits) ? Number(digits) : null
}

/** a French token: 0 and 1 take the singular, 2 and more the plural, «∞» the plural («1 photo», «2 photos», «1,5 jour») */
const frPlural = (value: string | number): boolean => {
  const raw = String(value).replace(/[\u2066-\u2069\u00A0\u202F\s]/g, '').replace(',', '.')
  if (raw === '∞') return true
  const v = Number(raw)
  return Number.isFinite(v) && Math.abs(v) >= 2
}

/**
 * يعبّي {…} في نصّ القاموس. `{n|مفرد|جمع}` يختار الكلمة حسب الرقم اللي تعطى لـ{n}: من 3 لـ10 الجمع، والباقي المفرد
 * («{n} {n|تصويرة|تصاور}» → «5 تصاور»، «12 تصويرة»). قيمة موش رقم («∞») تاخذ المفرد.
 * Saif 11/12/2026 («اي ابدا»): a token with no Arabic letter is French — `{n} {n|photo|photos}` → «1 photo», «2 photos».
 */
export const fillText = (template: string, vars: Record<string, string | number> = {}): string =>
  template
    .replace(/\{(\w+)\|([^|{}]+)\|([^|{}]+)\}/g, (whole, key: string, one: string, many: string) => {
      if (!(key in vars)) return whole
      if (!/[\u0600-\u06FF]/.test(one + many)) return frPlural(vars[key]) ? many : one
      const n = countOf(vars[key])
      return n === null ? one : arCount(n, one, many)
    })
    .replace(/\{(\w+)\}/g, (whole, key: string) => (key in vars ? String(vars[key]) : whole))
