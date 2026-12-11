/**
 * «مرصد الأسوام» بالتصميم الجديد (07/12/2026، prix.html متاع allabina-desing). السوم في القاعدة نصّ كيما يتقرا
 * («بلوك: 1.35 – 2.40 د.ت»، «13,200 – 14,500 د.ت»)، والإدارة تكتبو هكّا في /admin/prix-marche. التصميم يقسمو:
 * اللاصقة («بلوك») فوق، المدى بالكبير، وبعدو الباقي («د.ت»، «د.ت/م²»…)، وخيط من أرخص سوم لأغلاه، والملاحظة تحتو
 * («آجور 12: 880 – 1 050 د.ت للألف») بأرقامها بالغليظ. هنا القسمة هاذي، بلا React ولا قاعدة: تخدم في الخادم، في
 * المتصفّح (البحث) وفي الاختبارات (tests/ds-b3.test.ts).
 *
 * الأرقام كيما يكتبهم التونسي: الفاصلة والنقطة فاصل عشري («13,200» = 13,2 د.ت، «1.35»)، والفراغ بين الآلاف («2 750»).
 */

/** رقم واحد: آلاف بفراغ («1 050»)، ولّا أرقام بفاصل عشري («13,200»، «1.35») */
const NUM = String.raw`\d{1,3}(?:[   ]\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)?`
const RANGE = new RegExp(String.raw`^(\+?)(${NUM})(?:\s*[–-]\s*(${NUM}))?\s*(.*)$`, 's')
/** في الملاحظة: «+18»، «880 – 1 050»، «100» — كلّ رقم ولّا مدى يتكتب بالغليظ */
const NUM_RUN = new RegExp(String.raw`\+?(?:${NUM})(?:\s*–\s*(?:${NUM}))?`, 'g')
/** السوم فيه دينار؟ («د.ت» ولّا «DT») — بلاه الملاحظة كلام برك (px-alt--txt) */
const CURRENCY = /د\.ت|\bDT\b/

/** «13,200» ← 13.2 · «2 750» ← 2750 · «1.35» ← 1.35 */
export const toNumber = (s: string): number => Number(s.replace(/[   ]/g, '').replace(',', '.'))

/**
 * السوم بالملّيم كيف بقيّة الموقع (11/12/2026): «1.35» ← «1,350»، «2.40» ← «2,400»، «13,200» يقعد كيف هو. نفس القيمة (toNumber)،
 * أمّا الصفحة ما تخلّطش «1.35 – 2.40 د.ت» و«13,200 – 14,500 د.ت».
 */
const millimes = (s: string): string => s.replace(/[.,](\d{1,3})$/, (_, d: string) => `,${d.padEnd(3, '0')}`)

/** «بلوك: 1.35 – 2.40 د.ت» ← «بلوك» + الباقي. اللاصقة كلام (موش رقم وحدو)، والباقي فيه رقم */
export function splitLabel(text: string): { label: string | null; rest: string } {
  const clean = text.trim()
  const m = /^([^:]{1,80}?)\s*:\s+(.+)$/s.exec(clean)
  if (m && /\d/.test(m[2]) && /[^\d\s.,–+-]/.test(m[1])) return { label: m[1].trim(), rest: m[2].trim() }
  return { label: null, rest: clean }
}

export type PxPrice = {
  /** «بلوك»، «تالة»… (px-pl) */
  label: string | null
  /** المدى كيما تكتب («13,200 – 14,500»)؛ null كي النصّ ما يبداش برقم */
  amount: string | null
  /** الطرف الأوّل كيما تكتب («13,200») — بطاقات الواجهة */
  loText: string | null
  lo: number | null
  hi: number | null
  /** اللي بعد الرقم: «د.ت»، «د.ت (بلاستيك)»، «DT/m²» — ولّا النصّ الكلّ كي ما فماش رقم */
  suffix: string
}

/** سوم المرصد مقسوم كيما التصميم */
export function parsePrice(text: string): PxPrice {
  const { label, rest } = splitLabel(text)
  const m = RANGE.exec(rest)
  if (!m || (!m[3] && !CURRENCY.test(m[4]))) return { label, amount: null, loText: null, lo: null, hi: null, suffix: rest }
  const lo = toNumber(m[2])
  const hi = m[3] ? toNumber(m[3]) : lo
  const a = millimes(m[2])
  const b = m[3] ? millimes(m[3]) : null
  return { label, amount: `${m[1]}${a}${b ? ` – ${b}` : ''}`, loText: a, lo, hi, suffix: m[4].trim() }
}

/** خيط المدى: من وين يبدا الأصفر («--lo: 91.0%» = 13,2 من 14,5) */
export const rangeStart = (lo: number, hi: number): string => `${hi > 0 ? ((lo / hi) * 100).toFixed(1) : '0.0'}%`

export type PxNote = { kind: 'txt'; text: string } | { kind: 'price'; label: string | null; value: string }

/** الملاحظة تحت السوم: بسوم (لاصقة + قيمة) ولّا كلام برك */
export function parseNote(text: string): PxNote {
  const clean = text.trim()
  if (!CURRENCY.test(clean)) return { kind: 'txt', text: clean }
  const { label, rest } = splitLabel(clean)
  return { kind: 'price', label, value: rest }
}

export type Run = { text: string; on: boolean }

/** القيمة مقسومة: الأرقام والمدى (`on`) بالغليظ، والباقي كلام */
export function numberRuns(text: string): Run[] {
  const out: Run[] = []
  let at = 0
  for (const m of text.matchAll(NUM_RUN)) {
    const i = m.index ?? 0
    if (i > at) out.push({ text: text.slice(at, i), on: false })
    out.push({ text: m[0], on: true })
    at = i + m[0].length
  }
  if (at < text.length) out.push({ text: text.slice(at), on: false })
  return out
}

/**
 * الكلام اللاتيني والأرقام وسط العربي («(Rond à Béton)»، «50kg»، «CEM II 32.5») يتعزلو في <bdi dir="ltr"> كيما التصميم.
 * القوسين يدخلو مع الكلام كي بينهم حروف لاتينية برك؛ «(4/15 و 15/25)» تقعد أقواسها عربية والأرقام وحدهم.
 */
const LATIN = /\([^()؀-ۿ]*[A-Za-zÀ-ÿ][^()؀-ۿ]*\)|[A-Za-zÀ-ÿØ0-9][A-Za-zÀ-ÿØ0-9 .,/×+%²³&'’-]*[A-Za-zÀ-ÿØ0-9²³%]|[A-Za-zÀ-ÿØ0-9]/g
export function latinRuns(text: string): Run[] {
  const out: Run[] = []
  let at = 0
  for (const m of text.matchAll(LATIN)) {
    const i = m.index ?? 0
    if (i > at) out.push({ text: text.slice(at, i), on: false })
    out.push({ text: m[0], on: true })
    at = i + m[0].length
  }
  if (at < text.length) out.push({ text: text.slice(at), on: false })
  return out
}

/** عدد الموادّ بكلمتو (prix.js): «مادّة وحدة»، «مادّتين»، «موادّ» (3–10)، «مادّة» — وبالفرنسي «article(s)» */
export const pxPlural = (n: number, fr = false): string => (fr ? (n > 1 ? 'articles' : 'article') : n === 1 ? 'مادّة وحدة' : n === 2 ? 'مادّتين' : n >= 3 && n <= 10 ? 'موادّ' : 'مادّة')

/** البحث (prix.js): بلا شكل، ألف وتاء مربوطة وألف مقصورة بشكل واحد — وزيد الحروف الفرنسية بلا accents («beton» يلقى «béton») */
export const pxNorm = (s: string | null | undefined): string =>
  String(s || '')
    .toLowerCase()
    .replace(/[ً-ْٰـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .normalize('NFD')
    .replace(/[̀-ٕͯٔ]/g, '')
    .replace(/\s+/g, ' ')
