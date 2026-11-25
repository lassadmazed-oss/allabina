/**
 * إدخال قائمة كاملة مرّة وحدة (الـCRM، الدفعة الثانية، 25/11/2026): «الفريق التجاري يحضّر أول قائمة صفاقس حسب
 * الأصناف». الفريق ينسخ السطور من Excel (ولّا CSV) ويلصقها؛ المنصّة تقرا كلّ سطر، تقول شنوّة ناقص، وتقارن بكلّ
 * اللي عندنا قبل ما تزيد حتّى شيء: «الـERP ينبّه للتكرار قبل خلق بطاقة ثانية».
 *
 * دوالّ صافية: لا قاعدة ولا شبكة. الأصناف والولايات تجي من اللي ينادي (قاموس الاسم → الرمز).
 */

import { normalizePhone } from '@/lib/citizens'
import { isEmailAddress } from '@/lib/form'
import { findDuplicates, type DuplicateCandidate } from '@/lib/prospects'

/** الأعمدة بهذا الترتيب كي ما فمّاش سطر عناوين */
export const IMPORT_COLUMNS = ['company_name', 'trade', 'phone', 'email', 'governorate', 'contact_name', 'source', 'note'] as const
export type ImportColumn = (typeof IMPORT_COLUMNS)[number]

/** دفعة وحدة: قائمة ولاية ولّا صنف، موش الدليل الكلّ */
export const MAX_IMPORT_ROWS = 1000

/**
 * أسماء الأعمدة اللي نعرفوها في سطر العناوين (عربي وفرنسي)، باش الترتيب في Excel ما يهمّش. الكلمة تتقارن بعد
 * normalizeLabel.
 */
const HEADER_WORDS: Record<ImportColumn, string[]> = {
  company_name: ['الاسم', 'اسم', 'اسمالشركة', 'الشركة', 'المؤسسة', 'nom', 'societe', 'raisonsociale', 'entreprise', 'company', 'name'],
  trade: ['الصنف', 'صنف', 'النشاط', 'المهنة', 'categorie', 'activite', 'metier', 'secteur', 'category'],
  phone: ['التليفون', 'تليفون', 'الهاتف', 'هاتف', 'الجوال', 'tel', 'telephone', 'gsm', 'mobile', 'phone'],
  email: ['الايميل', 'ايميل', 'البريد', 'email', 'mail', 'courriel'],
  governorate: ['الولاية', 'ولاية', 'المدينة', 'gouvernorat', 'ville', 'region', 'wilaya'],
  contact_name: ['جهةالاتصال', 'المسؤول', 'المتصل', 'contact', 'responsable', 'interlocuteur'],
  source: ['المصدر', 'مصدر', 'source'],
  note: ['ملاحظة', 'ملاحظات', 'note', 'notes', 'remarque', 'commentaire'],
}

/** كلمة بلا شكل: صغيرة، بلا حركات ولا رموز (Sfax = sfax = «SFAX »، «صفاقس» = «صَفاقِس») */
export function normalizeLabel(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ًͯ-ْٰ]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '')
}

/** الفاصل: Excel يعطي «Tab»؛ ملفّ CSV فيه «;» (الفرنسي) ولّا «,» */
export function detectSeparator(text: string): string {
  const first = text.split(/\r?\n/).find((l) => l.trim()) ?? ''
  if (first.includes('\t')) return '\t'
  return (first.match(/;/g)?.length ?? 0) >= (first.match(/,/g)?.length ?? 0) && first.includes(';') ? ';' : first.includes(',') ? ',' : '\t'
}

/** سطر واحد بخاناته، والخانة بين «"» تنجّم تحتوي الفاصل («"Ste X; Sfax"») */
export function splitLine(line: string, sep: string): string[] {
  const out: string[] = []
  let cur = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"'
        i++
      } else if (ch === '"') quoted = false
      else cur += ch
    } else if (ch === '"' && cur.trim() === '') {
      quoted = true
      cur = ''
    } else if (ch === sep) {
      out.push(cur.trim())
      cur = ''
    } else cur += ch
  }
  out.push(cur.trim())
  return out
}

/** سطر العناوين: كلّ خانة تتعرف بكلمة من HEADER_WORDS، وعلى الأقلّ عمود الاسم */
export function headerMap(cells: readonly string[]): Partial<Record<ImportColumn, number>> | null {
  const map: Partial<Record<ImportColumn, number>> = {}
  cells.forEach((cell, index) => {
    const word = normalizeLabel(cell)
    if (!word) return
    for (const col of IMPORT_COLUMNS) {
      if (map[col] === undefined && HEADER_WORDS[col].some((w) => normalizeLabel(w) === word)) {
        map[col] = index
        return
      }
    }
  })
  return map.company_name === undefined ? null : map
}

export type ImportProblem = 'name' | 'phone' | 'email'
export type ImportWarning = 'trade_unknown' | 'governorate_unknown'

export type ImportRow = {
  /** رقم السطر كيما في اللصقة (يحسب سطر العناوين) */
  line: number
  company_name: string
  trade: string | null
  phone: string | null
  email: string | null
  governorate: string | null
  contact_name: string | null
  source: string | null
  note: string | null
  /** ما يتزادش: اسم ناقص، تليفون ولّا إيميل غالط */
  problems: ImportProblem[]
  /** يتزاد، أمّا خانة فارغة: صنف ولّا ولاية ما عرفناهمش */
  warnings: ImportWarning[]
  /** جهة ولّا شريك عندنا يشبهو (الاسم، التليفون، الإيميل) */
  duplicate: DuplicateCandidate | null
  /** نفس الجهة في سطر قبلو في نفس اللصقة */
  repeatOf: number | null
}

export type ImportOptions = {
  /** الاسم (عربي، فرنسي ولّا الرمز) → رمز الصنف */
  trades: ReadonlyMap<string, string>
  /** الاسم ولّا الرمز → رمز الولاية */
  governorates: ReadonlyMap<string, string>
  /** للسطور اللي خانتها فارغة */
  defaults: { trade: string | null; governorate: string | null; source: string | null }
}

/** قاموس الاسم → الرمز، بالكلمة بلا شكل */
export function labelMap(entries: Iterable<[code: string, names: readonly string[]]>): Map<string, string> {
  const map = new Map<string, string>()
  for (const [code, names] of entries) for (const name of [code, ...names]) if (normalizeLabel(name)) map.set(normalizeLabel(name), code)
  return map
}

/** يقرا اللصقة: السطور الفارغة تتنحّى، سطر العناوين يتعرف وحدو */
export function parseImport(text: string, options: ImportOptions): { rows: ImportRow[]; tooMany: boolean; header: boolean } {
  const sep = detectSeparator(text)
  const lines = text.split(/\r?\n/).map((raw, index) => ({ raw, line: index + 1 })).filter((l) => l.raw.trim() !== '')
  if (lines.length === 0) return { rows: [], tooMany: false, header: false }
  const first = headerMap(splitLine(lines[0].raw, sep))
  const order: Partial<Record<ImportColumn, number>> = first ?? Object.fromEntries(IMPORT_COLUMNS.map((c, i) => [c, i]))
  const body = first ? lines.slice(1) : lines
  const tooMany = body.length > MAX_IMPORT_ROWS

  const rows = body.slice(0, MAX_IMPORT_ROWS).map(({ raw, line }) => {
    const cells = splitLine(raw, sep)
    const cell = (col: ImportColumn): string => {
      const i = order[col]
      return i === undefined ? '' : (cells[i] ?? '').trim()
    }
    const problems: ImportProblem[] = []
    const warnings: ImportWarning[] = []

    const name = cell('company_name').replace(/\s+/g, ' ').slice(0, 160)
    if (name.length < 2) problems.push('name')

    const rawPhone = cell('phone')
    // خانة فيها زوز أرقام («74 123 456 / 98 765 432»): الأوّل
    const firstPhone = rawPhone.split(/[/|,]| - /)[0] ?? ''
    const phone = firstPhone ? normalizePhone(firstPhone) : null
    if (rawPhone && !phone) problems.push('phone')

    const email = cell('email').toLowerCase() || null
    if (email && !isEmailAddress(email)) problems.push('email')

    const rawTrade = cell('trade')
    let trade = options.defaults.trade
    if (rawTrade) {
      const code = options.trades.get(normalizeLabel(rawTrade))
      if (code) trade = code
      else warnings.push('trade_unknown')
    }

    const rawGov = cell('governorate')
    let governorate = options.defaults.governorate
    if (rawGov) {
      const code = options.governorates.get(normalizeLabel(rawGov))
      if (code) governorate = code
      else warnings.push('governorate_unknown')
    }

    return {
      line,
      company_name: name,
      trade,
      phone,
      email,
      governorate,
      contact_name: cell('contact_name').slice(0, 120) || null,
      source: cell('source').slice(0, 160) || options.defaults.source,
      note: cell('note').slice(0, 500) || null,
      problems,
      warnings,
      duplicate: null,
      repeatOf: null,
    } satisfies ImportRow
  })
  return { rows, tooMany, header: !!first }
}

/** التكرار: مع اللي عندنا (جهات وشركاء)، ومع السطور اللي قبلو في نفس اللصقة */
export function markDuplicates(rows: readonly ImportRow[], existing: readonly DuplicateCandidate[]): ImportRow[] {
  const seen: { line: number; candidate: DuplicateCandidate }[] = []
  return rows.map((row) => {
    if (row.problems.includes('name')) return row
    const input = { name: row.company_name, phone: row.phone, email: row.email }
    const duplicate = findDuplicates(input, existing)[0] ?? null
    const earlier = findDuplicates(
      input,
      seen.map((s) => s.candidate)
    )[0]
    const repeatOf = earlier ? (seen.find((s) => s.candidate === earlier)?.line ?? null) : null
    seen.push({ line: row.line, candidate: { id: `line-${row.line}`, ref: '', name: row.company_name, phone: row.phone, email: row.email, kind: 'prospect' } })
    return { ...row, duplicate, repeatOf }
  })
}

/** يتزاد: بلا غلطة، ما يشبه حتّى حدّ عندنا، وموش معاود في اللصقة */
export const isAddable = (row: ImportRow): boolean => row.problems.length === 0 && !row.duplicate && row.repeatOf === null

/** اسم الدفعة المقترح: «قائمة 25/11/2026» — الفريق يبدّلو («قائمة صفاقس 1») */
export const defaultBatchName = (today: string, word: string): string => `${word} ${today.slice(8, 10)}/${today.slice(5, 7)}/${today.slice(0, 4)}`
