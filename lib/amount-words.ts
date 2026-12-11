/**
 * المبلغ «بلسان القلم» — صاحب المشروع (21/11/2026): «الأرقام اكتب تحت منهم … أيّ رقم، تحت منه، باش
 * الناس ما تغلطش … اكتب تحت منه بلسان القلم».
 *
 * الدينار بثلاث منازل: «106 920,000 د.ت» مائة وستّة آلاف، ويقرؤها من لا يعرف مائة وستّة ملايين؛
 * و«6,000 د.ت» ستّة دنانير لا ستّة آلاف. فتحت كلّ مبلغ يراه الحريف، نفس المبلغ بالحروف.
 *
 * لا رقم يُحسب هنا: نفس القيمة التي تُعرض بالأرقام تُكتب بالحروف (بالملّيم، عدداً صحيحاً).
 */

import type { Locale } from '@/lib/i18n'

/** أقصى ما يُكتب: دون ألف مليار دينار. ما فوقه (أو قيمة غير رقمية) بلا حروف */
const MAX_DINARS = 999_999_999_999

// ───────────────────────────────────────────────── العربية

const AR_ONES = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستّة', 'سبعة', 'ثمانية', 'تسعة', 'عشرة']
const AR_TEENS = ['عشرة', 'أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستّة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر']
const AR_TENS = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستّون', 'سبعون', 'ثمانون', 'تسعون']
const AR_HUNDREDS = ['', 'مائة', 'مائتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة', 'ستّمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة']

/** المعدود في صوره الخمس: واحد، اثنان، من ثلاثة إلى عشرة (جمع)، من أحد عشر إلى تسعة وتسعين (تمييز منصوب)، وبعد المائة والألف (مفرد) */
type Counted = { one: string; two: string; plural: string; accusative: string; singular: string }

const DINAR: Counted = { one: 'دينار واحد', two: 'ديناران', plural: 'دنانير', accusative: 'ديناراً', singular: 'دينار' }
const MILLIME: Counted = { one: 'ملّيم واحد', two: 'ملّيمان', plural: 'ملّيمات', accusative: 'ملّيماً', singular: 'ملّيم' }
const THOUSAND: Counted = { one: 'ألف', two: 'ألفان', plural: 'آلاف', accusative: 'ألفاً', singular: 'ألف' }
const MILLION: Counted = { one: 'مليون', two: 'مليونان', plural: 'ملايين', accusative: 'مليوناً', singular: 'مليون' }
const BILLION: Counted = { one: 'مليار', two: 'ملياران', plural: 'مليارات', accusative: 'ملياراً', singular: 'مليار' }

/** 1 … 99 */
function arBelow100(n: number): string {
  if (n <= 10) return AR_ONES[n]
  if (n < 20) return AR_TEENS[n - 10]
  const ones = n % 10
  const tens = AR_TENS[Math.floor(n / 10)]
  return ones === 0 ? tens : `${AR_ONES[ones]} و${tens}`
}

/** 1 … 999 */
function arBelow1000(n: number): string {
  const hundreds = AR_HUNDREDS[Math.floor(n / 100)]
  const rest = n % 100
  return [hundreds, rest ? arBelow100(rest) : ''].filter(Boolean).join(' و')
}

/** المضاف: «مائتان» ← «مائتا»، «ألفان» ← «ألفا»، «عشرون ألفاً» ← «عشرون ألف» — قبل المعدود مباشرة */
const construct = (words: string): string => words.replace(/(ألف|مليون|مليار)اً$/, '$1').replace(/(مائت|ألف|مليون|مليار)ان$/, '$1ا')

/** عدد صحيح موجب بالحروف، بلا معدود: «مائة وستّة آلاف وتسعمائة وعشرون» */
function arNumber(n: number): string {
  const groups: [number, Counted | null][] = [
    [Math.floor(n / 1_000_000_000), BILLION],
    [Math.floor(n / 1_000_000) % 1000, MILLION],
    [Math.floor(n / 1000) % 1000, THOUSAND],
    [n % 1000, null],
  ]
  return groups
    .filter(([value]) => value > 0)
    .map(([value, scale]) => (scale ? arScale(value, scale) : arBelow1000(value)))
    .join(' و')
}

/**
 * العدد ومعدوده: «دينار واحد»، «ديناران»، «ثلاثة دنانير»، «أحد عشر ديناراً»، «مائة دينار»،
 * «مائة ودينار واحد»، «ثلاثمائة وديناران».
 *
 * الواحد والاثنان بعد المئات والآلاف (26/11/2026، المراجعة: «صلّحوا النص بالحروف: ثلاثمائة وديناران
 * وخمسمائة ملّيم»): المعدود مرّة وحدة، كيف الشيك — موش «ثلاثمائة دينار وديناران».
 */
function arCount(n: number, noun: Counted, spell: (n: number) => string = arNumber): string {
  if (n === 1) return noun.one
  if (n === 2) return noun.two
  const rest = n % 100
  if (rest === 0) return `${construct(spell(n))} ${noun.singular}`
  if (rest === 1) return `${spell(n - 1)} و${noun.one}`
  if (rest === 2) return `${spell(n - 2)} و${noun.two}`
  return `${spell(n)} ${rest <= 10 ? noun.plural : noun.accusative}`
}

/**
 * الألف والمليون والمليار (11/12/2026): الواحد والاثنان بعد المئات يحملو المعدود في الزوز — «مائة ألف وألف» (101 000)،
 * «مائتا ألف وألفان» (202 000). «مائة وألف» تتقرا 1 100، فالديفي «101 606» كان يتقرا «1 706».
 * الدينار والملّيم يقعدو كيف الشيك: «مائة ودينار واحد» (المراجعة، 26/11/2026).
 */
function arScale(n: number, scale: Counted): string {
  const rest = n % 100
  if (n > 100 && (rest === 1 || rest === 2)) return `${construct(arBelow1000(n - rest))} ${scale.singular} و${rest === 1 ? scale.one : scale.two}`
  return arCount(n, scale, arBelow1000)
}

/**
 * بعد حرف الجرّ («من … إلى …»، 11/12/2026): المثنّى وجمع العقود بالياء — «من اثنين وثلاثين ديناراً إلى خمسين ديناراً»،
 * «من ألفين وسبعمائة وخمسين ديناراً»، «إلى دينارين وأربعمائة ملّيم»، «ومائتي دينار». التمييز المنصوب («ديناراً»، «ألفاً») ما يتبدّلش.
 */
const AR_GENITIVE: [RegExp, string][] = [
  [/(^|\s|و)اثنان(?=\s|$)/g, '$1اثنين'],
  [/(^|\s|و)اثنا(?=\s|$)/g, '$1اثني'],
  [/(^|\s|و)(عشر|ثلاث|أربع|خمس|ستّ|سبع|ثمان|تسع)ون(?=\s|$)/g, '$1$2ين'],
  [/(^|\s|و)(مائت|ألف|مليون|مليار|دينار|ملّيم)ان(?=\s|$)/g, '$1$2ين'],
  [/(^|\s|و)(مائت|ألف|مليون|مليار)ا(?=\s|$)/g, '$1$2ي'],
]
const arGenitive = (words: string): string => AR_GENITIVE.reduce((s, [re, to]) => s.replace(re, to), words)

function arAmount(dinars: number, millimes: number): string {
  if (dinars === 0 && millimes === 0) return 'صفر دينار'
  return [dinars ? arCount(dinars, DINAR) : '', millimes ? arCount(millimes, MILLIME) : ''].filter(Boolean).join(' و')
}

// ───────────────────────────────────────────────── الفرنسية

const FR_UNITS = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf']
const FR_TENS = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante', 'soixante', 'quatre-vingt', 'quatre-vingt']

/** 0 … 99. `last`: آخر كلمة في العدد — «quatre-vingts» بحرف الجمع، و«quatre-vingt mille» بلا */
function frBelow100(n: number, last: boolean): string {
  if (n < 20) return FR_UNITS[n]
  const tens = Math.floor(n / 10)
  const ones = n % 10
  if (tens === 7) return ones === 1 ? 'soixante et onze' : `soixante-${FR_UNITS[10 + ones]}`
  if (tens === 9) return `quatre-vingt-${FR_UNITS[10 + ones]}`
  if (ones === 0) return tens === 8 ? (last ? 'quatre-vingts' : 'quatre-vingt') : FR_TENS[tens]
  if (ones === 1 && tens !== 8) return `${FR_TENS[tens]} et un`
  return `${FR_TENS[tens]}-${FR_UNITS[ones]}`
}

/** 1 … 999. «deux cents» في الآخر، «deux cent mille» و«deux cent un» بلا حرف الجمع */
function frBelow1000(n: number, last: boolean): string {
  const hundreds = Math.floor(n / 100)
  const rest = n % 100
  if (hundreds === 0) return frBelow100(rest, last)
  const head = hundreds === 1 ? 'cent' : `${FR_UNITS[hundreds]} cent${rest === 0 && last ? 's' : ''}`
  return rest === 0 ? head : `${head} ${frBelow100(rest, last)}`
}

function frNumber(n: number): string {
  if (n === 0) return FR_UNITS[0]
  const billions = Math.floor(n / 1_000_000_000)
  const millions = Math.floor(n / 1_000_000) % 1000
  const thousands = Math.floor(n / 1000) % 1000
  const units = n % 1000
  const parts: string[] = []
  // «million» و«milliard» اسمان: ما قبلهما يأخذ حرف الجمع («deux cents millions»)
  if (billions) parts.push(`${frBelow1000(billions, true)} milliard${billions > 1 ? 's' : ''}`)
  if (millions) parts.push(`${frBelow1000(millions, true)} million${millions > 1 ? 's' : ''}`)
  if (thousands) parts.push(thousands === 1 ? 'mille' : `${frBelow1000(thousands, false)} mille`)
  if (units) parts.push(frBelow1000(units, true))
  return parts.join(' ')
}

function frAmount(dinars: number, millimes: number): string {
  // «deux millions de dinars»: بعد مليون أو مليار تامّ
  const of = dinars >= 1_000_000 && dinars % 1_000_000 === 0 ? 'de ' : ''
  const main = `${frNumber(dinars)} ${of}dinar${dinars > 1 ? 's' : ''}`
  const small = `${frNumber(millimes)} millime${millimes > 1 ? 's' : ''}`
  if (millimes === 0) return main
  return dinars === 0 ? small : `${main} et ${small}`
}

// ───────────────────────────────────────────────── الواجهة

/** ما يُكتب قبل المبلغ بالحروف في الوثائق (الديفي، العرض) */
export const WORDS_LABEL: Record<Locale, string> = { ar: 'بلسان القلم', fr: 'en toutes lettres' }

/**
 * مبلغ بالدينار، بالحروف: «مائة وستّة آلاف وتسعمائة وعشرون ديناراً»، «تسعة وعشرون ديناراً وخمسمائة ملّيم».
 * قيمة غير رقمية أو أكبر من الحدّ ← نصّ فارغ (لا حروف خاطئة).
 */
export function amountWords(value: number, locale: Locale, opts: { afterPreposition?: boolean } = {}): string {
  if (!Number.isFinite(value)) return ''
  const total = Math.round(Math.abs(value) * 1000)
  const dinars = Math.floor(total / 1000)
  const millimes = total % 1000
  if (dinars > MAX_DINARS) return ''
  const words = locale === 'fr' ? frAmount(dinars, millimes) : opts.afterPreposition ? arGenitive(arAmount(dinars, millimes)) : arAmount(dinars, millimes)
  return value < 0 && total > 0 ? `${locale === 'fr' ? 'moins' : 'ناقص'} ${words}` : words
}
