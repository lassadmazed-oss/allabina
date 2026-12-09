import { csvCell } from '@/lib/invoices'

/**
 * «تحليل المصاريف» (owner 09/12/2026: «Faten's account should have an analytics page that tracks all the expenses»): the
 * pure part, without the database. Every expense standing in the ledger (direct ones and those of invoice payments;
 * cancelled ones never come in), summed in millimes like the ledger (lib/budget.ts sumTax), so the page's totals are the
 * ledger's totals for the same expenses.
 */

export const PERIODS = ['month', 'last', 'year', 'custom'] as const
export type PeriodKey = (typeof PERIODS)[number]
export type Period = { key: PeriodKey; from: string; to: string; prevFrom: string; prevTo: string }

const ISO = /^\d{4}-\d{2}-\d{2}$/
const pad = (n: number) => String(n).padStart(2, '0')
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`
const parts = (iso: string) => iso.split('-').map(Number) as [number, number, number]
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate()
const isDay = (v: unknown): v is string => typeof v === 'string' && ISO.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v)

export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
const daysFrom = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000)

/**
 * The period of the chips, and the one it is compared with:
 * - this month (the 1st → today) ↔ last month over the same days;
 * - last month ↔ the month before;
 * - this year (1 January → today) ↔ last year over the same days;
 * - from … to … ↔ as many days just before.
 * A custom period that does not read as two days in order falls back to this month.
 */
export function periodOf(input: { p?: string; from?: string; to?: string }, today: string): Period {
  const [y, m, d] = parts(today)
  const key = (PERIODS as readonly string[]).includes(input.p ?? '') ? (input.p as PeriodKey) : 'month'
  if (key === 'last') {
    const [ly, lm] = m === 1 ? [y - 1, 12] : [y, m - 1]
    const [py, pm] = lm === 1 ? [ly - 1, 12] : [ly, lm - 1]
    return { key, from: ymd(ly, lm, 1), to: ymd(ly, lm, lastDay(ly, lm)), prevFrom: ymd(py, pm, 1), prevTo: ymd(py, pm, lastDay(py, pm)) }
  }
  if (key === 'year') return { key, from: ymd(y, 1, 1), to: today, prevFrom: ymd(y - 1, 1, 1), prevTo: ymd(y - 1, m, Math.min(d, lastDay(y - 1, m))) }
  if (key === 'custom' && isDay(input.from) && isDay(input.to) && input.from <= input.to) {
    const prevTo = addDays(input.from, -1)
    return { key, from: input.from, to: input.to, prevFrom: addDays(prevTo, -daysFrom(input.from, input.to)), prevTo }
  }
  const [py, pm] = m === 1 ? [y - 1, 12] : [y, m - 1]
  return { key: 'month', from: ymd(y, m, 1), to: today, prevFrom: ymd(py, pm, 1), prevTo: ymd(py, pm, Math.min(d, lastDay(py, pm))) }
}

/** the 12 months ending with the period's last month ('YYYY-MM'), oldest first: the bars by month */
export function monthsEnding(iso: string, n = 12): string[] {
  let [y, m] = parts(iso)
  const out: string[] = []
  for (let i = 0; i < n; i++) {
    out.unshift(`${y}-${pad(m)}`)
    ;[y, m] = m === 1 ? [y - 1, 12] : [y, m - 1]
  }
  return out
}

/** one expense of the ledger, as the analysis reads it (amounts with tax and before tax, from expense_amounts) */
export type ExpenseFact = {
  id: string
  ref: string
  date: string
  kind: string
  label: string
  projectId: string | null
  projectRef: string | null
  projectName: string | null
  lotId: string | null
  payee: string | null
  /** false: the line of an invoice payment */
  direct: boolean
  ttc: number
  ht: number
}

export type Sum = { ttc: number; ht: number; vat: number; count: number }

const mm = (n: number) => Math.round(Number(n) * 1000)

/** the totals, in millimes then back to dinars: never a float drift between the page and the ledger */
export function sumOf(rows: readonly ExpenseFact[]): Sum {
  let ttc = 0
  let ht = 0
  for (const r of rows) {
    ttc += mm(r.ttc)
    ht += mm(r.ht)
  }
  return { ttc: ttc / 1000, ht: ht / 1000, vat: (ttc - ht) / 1000, count: rows.length }
}

export const within = (rows: readonly ExpenseFact[], from: string, to: string) => rows.filter((r) => r.date >= from && r.date <= to)

/** the change against the previous period, as a fraction; null when there was nothing before (no «+∞ %») */
export function changeOf(now: number, before: number): number | null {
  if (!(before > 0)) return null
  return (mm(now) - mm(before)) / mm(before)
}

/* ── the breakdowns: one key per expense, the biggest first ── */

export const DIMS = ['month', 'project', 'kind', 'lot', 'payee', 'src'] as const
export type Dim = (typeof DIMS)[number]

/** a payee as one key: spaces and case do not split «Sotuver» from «SOTUVER » */
export const payeeKey = (p: string | null | undefined): string => (p ?? '').trim().replace(/\s+/g, ' ').toLowerCase().slice(0, 120) || 'none'

export function keyOf(dim: Dim, r: ExpenseFact): string {
  switch (dim) {
    case 'month':
      return r.date.slice(0, 7)
    case 'project':
      return r.projectId ?? 'general'
    case 'kind':
      return r.kind
    case 'lot':
      return r.lotId ?? 'none'
    case 'payee':
      return payeeKey(r.payee)
    case 'src':
      return r.direct ? 'direct' : 'invoice'
  }
}

export type Slice = Sum & { key: string; share: number; sample: ExpenseFact }

export function sliceBy(rows: readonly ExpenseFact[], dim: Dim): Slice[] {
  const groups = new Map<string, ExpenseFact[]>()
  for (const r of rows) {
    const k = keyOf(dim, r)
    const list = groups.get(k)
    if (list) list.push(r)
    else groups.set(k, [r])
  }
  const all = mm(sumOf(rows).ttc)
  return [...groups.entries()]
    .map(([key, list]) => {
      const s = sumOf(list)
      return { ...s, key, share: all > 0 ? mm(s.ttc) / all : 0, sample: list[0] }
    })
    .sort((a, b) => b.ttc - a.ttc || a.key.localeCompare(b.key))
}

/** every month of the window, with or without expenses (a month with none is a bar of 0, not a gap) */
export function byMonth(rows: readonly ExpenseFact[], months: readonly string[]): (Sum & { month: string })[] {
  return months.map((month) => ({ month, ...sumOf(rows.filter((r) => r.date.startsWith(month))) }))
}

/** `?list=kind:labor`: the expenses behind one bar or one row, opened in the page's sheet */
export type Drill = { dim: Dim; value: string }

export function parseDrill(v: string | undefined): Drill | null {
  if (!v) return null
  const i = v.indexOf(':')
  if (i < 1) return null
  const dim = v.slice(0, i)
  const value = v.slice(i + 1).slice(0, 120)
  if (!(DIMS as readonly string[]).includes(dim) || !value) return null
  if (dim === 'month' && !/^\d{4}-\d{2}$/.test(value)) return null
  return { dim: dim as Dim, value }
}

export const drillOf = (dim: Dim, value: string) => `${dim}:${value}`
export const matches = (d: Drill) => (r: ExpenseFact) => keyOf(d.dim, r) === d.value

/* ── the export ── */

export type CsvWords = {
  head: { ref: string; date: string; label: string; kind: string; project: string; lot: string; payee: string; source: string; ht: string; vat: string; ttc: string }
  kinds: Record<string, string>
  direct: string
  invoice: string
  general: string
}

const amount = (n: number): string => (mm(n) / 1000).toFixed(3).replace('.', ',')
const day = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`

/** the filtered list for the accountant: «;» and a BOM, as the invoices export (Excel opens it in Arabic and in French) */
export function expensesCsv(rows: readonly ExpenseFact[], w: CsvWords, lotName: (id: string | null) => string): string {
  const h = w.head
  const head = [h.ref, h.date, h.label, h.kind, h.project, h.lot, h.payee, h.source, h.ht, h.vat, h.ttc]
  const lines = rows.map((r) =>
    [
      csvCell(r.ref),
      day(r.date),
      csvCell(r.label),
      csvCell(w.kinds[r.kind] ?? r.kind),
      csvCell(r.projectId ? `${r.projectRef ?? ''} — ${r.projectName ?? ''}` : w.general),
      csvCell(lotName(r.lotId)),
      csvCell(r.payee),
      csvCell(r.direct ? w.direct : w.invoice),
      amount(r.ht),
      amount(r.ttc - r.ht),
      amount(r.ttc),
    ].join(';'),
  )
  return `﻿${[head.map(csvCell).join(';'), ...lines].join('\r\n')}\r\n`
}
