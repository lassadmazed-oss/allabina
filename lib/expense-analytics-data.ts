import 'server-only'
import type { ExpenseFact } from '@/lib/expense-analytics'
import { isUuid } from '@/lib/form'
import { EXPENSE_KINDS } from '@/lib/budget'
import { sb } from '@/lib/supabase'

/**
 * «تحليل المصاريف»: the reads. The expenses come from the ledger itself (actual_expenses), cancelled ones left out in the
 * query; their amounts before tax from expense_amounts, the view the ledger reads; the budgets from
 * project_budget_overview, the view of the project's budget page. One number, one source.
 */

export type ExpenseFilter = { project: string; kind: string; lot: string }

/** the filters of the URL, kept only when they read right */
export function cleanFilter(sp: { project?: string; kind?: string; lot?: string }): ExpenseFilter {
  return {
    project: sp.project === 'general' || (sp.project && isUuid(sp.project)) ? sp.project : '',
    kind: sp.kind && (EXPENSE_KINDS as readonly string[]).includes(sp.kind) ? sp.kind : '',
    lot: sp.lot === 'none' || (sp.lot && isUuid(sp.lot)) ? sp.lot : '',
  }
}

type Raw = {
  id: string
  ref: string
  expense_date: string
  kind: string
  label: string
  project_id: string | null
  work_category_id: string | null
  payee: string | null
  payment_id: string | null
  amount: number
  projects: { ref: string; name: string } | null
}

const PAGE = 1000
/** a guard, not a limit anyone should meet: 50 000 expenses in the window */
const MAX = 50_000
const CHUNK = 150

/** every expense standing between two days (both included), with the filters */
export async function loadExpenseFacts(from: string, to: string, f: ExpenseFilter): Promise<ExpenseFact[]> {
  const raw: Raw[] = []
  for (let start = 0; start < MAX; start += PAGE) {
    let q = sb()
      .from('actual_expenses')
      .select('id, ref, expense_date, kind, label, project_id, work_category_id, payee, payment_id, amount, projects(ref, name)')
      .is('cancelled_at', null)
      .gte('expense_date', from)
      .lte('expense_date', to)
    if (f.project === 'general') q = q.is('project_id', null)
    else if (f.project) q = q.eq('project_id', f.project)
    if (f.kind) q = q.eq('kind', f.kind)
    if (f.lot === 'none') q = q.is('work_category_id', null)
    else if (f.lot) q = q.eq('work_category_id', f.lot)
    const { data, error } = await q.order('expense_date', { ascending: false }).order('id').range(start, start + PAGE - 1)
    if (error) throw new Error(`expense analytics: ${error.message}`)
    raw.push(...((data ?? []) as unknown as Raw[]))
    if ((data ?? []).length < PAGE) break
  }

  // before tax, as the ledger shows it (the rate of the order for an invoice payment)
  const ht = new Map<string, number>()
  const ids = raw.map((r) => r.id)
  const chunks: string[][] = []
  for (let i = 0; i < ids.length; i += CHUNK) chunks.push(ids.slice(i, i + CHUNK))
  const parts = await Promise.all(chunks.map((c) => sb().from('expense_amounts').select('expense_id, amount_ht').in('expense_id', c)))
  for (const { data, error } of parts) {
    if (error) throw new Error(`expense analytics (amounts): ${error.message}`)
    for (const a of (data ?? []) as { expense_id: string; amount_ht: number }[]) ht.set(a.expense_id, Number(a.amount_ht))
  }

  return raw.map((r) => ({
    id: r.id,
    ref: r.ref,
    date: r.expense_date,
    kind: r.kind,
    label: r.label,
    projectId: r.project_id,
    projectRef: r.projects?.ref ?? null,
    projectName: r.projects?.name ?? null,
    lotId: r.work_category_id,
    payee: r.payee,
    direct: r.payment_id === null,
    ttc: Number(r.amount),
    ht: ht.get(r.id) ?? Number(r.amount),
  }))
}

export type ProjectBudget = { budget: number; spent: number; hasBudget: boolean }

/** the adopted budget of each project (with tax) and what it has spent so far, all periods: the budget page's numbers */
export async function loadBudgets(projectIds: readonly string[]): Promise<Map<string, ProjectBudget>> {
  const out = new Map<string, ProjectBudget>()
  const ids = [...new Set(projectIds)]
  const chunks: string[][] = []
  for (let i = 0; i < ids.length; i += CHUNK) chunks.push(ids.slice(i, i + CHUNK))
  const parts = await Promise.all(chunks.map((c) => sb().from('project_budget_overview').select('project_id, budget_id, current_amount, paid').in('project_id', c)))
  for (const { data } of parts) {
    for (const r of (data ?? []) as { project_id: string; budget_id: string | null; current_amount: number; paid: number }[]) {
      const b = out.get(r.project_id) ?? { budget: 0, spent: 0, hasBudget: false }
      b.budget = (Math.round(b.budget * 1000) + Math.round(Number(r.current_amount) * 1000)) / 1000
      b.spent = (Math.round(b.spent * 1000) + Math.round(Number(r.paid) * 1000)) / 1000
      b.hasBudget ||= r.budget_id !== null
      out.set(r.project_id, b)
    }
  }
  return out
}

/** the projects of the filter (as the ledger lists them) */
export async function loadProjectChoices(): Promise<{ id: string; ref: string; name: string }[]> {
  const { data } = await sb().from('projects').select('id, ref, name').neq('status', 'archived').order('created_at', { ascending: false }).limit(200)
  return (data ?? []) as { id: string; ref: string; name: string }[]
}
