import 'server-only'
import { budgetStatus, budgetTotals, type BudgetLine, type BudgetStatus } from '@/lib/budget'
import { OPEN_PROJECT_STATUSES } from '@/lib/estimate-rules'
import { resolveUnitPrice } from '@/lib/estimates'
import { sb } from '@/lib/supabase'

/**
 * قراءات المرحلة 3 — الميزانية كما تحسبها القاعدة (project_budget_overview).
 * نفس النظرة لصفحة ميزانية المشروع وللوحة القيادة: رقم واحد من مصدر واحد.
 */

export type BudgetRow = BudgetLine & {
  project_id: string
  work_category_id: string | null
  budget_id: string | null
  status: BudgetStatus
  /** نفس الأرقام دون أداء — كما حسبتها القاعدة (ترحيل tva_gestion) */
  ht: BudgetLine
  vatRate: number
}

type Raw = {
  project_id: string
  work_category_id: string | null
  budget_id: string | null
  initial_amount: number
  current_amount: number
  committed: number
  paid: number
  vat_rate: number
  initial_ht: number
  current_ht: number
  committed_ht: number
  paid_ht: number
}

const COLUMNS = 'project_id, work_category_id, budget_id, initial_amount, current_amount, committed, paid, vat_rate, initial_ht, current_ht, committed_ht, paid_ht'

const toRow = (r: Raw): BudgetRow => {
  const line = { initial: Number(r.initial_amount), current: Number(r.current_amount), committed: Number(r.committed), paid: Number(r.paid) }
  const ht = { initial: Number(r.initial_ht), current: Number(r.current_ht), committed: Number(r.committed_ht), paid: Number(r.paid_ht) }
  return { ...line, project_id: r.project_id, work_category_id: r.work_category_id, budget_id: r.budget_id, status: budgetStatus(line), ht, vatRate: Number(r.vat_rate) }
}

export async function getBudgetRows(projectId: string): Promise<BudgetRow[]> {
  const { data } = await sb()
    .from('project_budget_overview')
    .select(COLUMNS)
    .eq('project_id', projectId)
  return ((data ?? []) as Raw[]).map(toRow)
}

export type ProjectMoney = {
  id: string
  ref: string
  name: string
  hasBudget: boolean
  totals: ReturnType<typeof budgetTotals>
}

/** المشاريع المفتوحة بأموالها — للوحة القيادة (السيناريو 12) */
export async function getOpenProjectsMoney(): Promise<ProjectMoney[]> {
  const { data: projects } = await sb().from('projects').select('id, ref, name').in('status', [...OPEN_PROJECT_STATUSES]).order('created_at', { ascending: false }).limit(100)
  const list = (projects ?? []) as { id: string; ref: string; name: string }[]
  if (list.length === 0) return []

  const { data } = await sb()
    .from('project_budget_overview')
    .select(COLUMNS)
    .in(
      'project_id',
      list.map((p) => p.id)
    )
  const rows = ((data ?? []) as Raw[]).map(toRow)

  return list.map((p) => {
    const mine = rows.filter((r) => r.project_id === p.id)
    return { ...p, hasBudget: mine.some((r) => r.budget_id !== null), totals: budgetTotals(mine) }
  })
}

export type ProjectDoc = {
  id: string
  kind: string
  title: string
  mime: string
  size_bytes: number
  created_at: string
  request_id: string | null
  order_id: string | null
  expense_id: string | null
}

export async function getProjectDocuments(filter: { project_id?: string; request_id?: string; order_id?: string }): Promise<ProjectDoc[]> {
  let query = sb().from('project_documents').select('id, kind, title, mime, size_bytes, created_at, request_id, order_id, expense_id')
  if (filter.project_id) query = query.eq('project_id', filter.project_id)
  if (filter.request_id) query = query.eq('request_id', filter.request_id)
  if (filter.order_id) query = query.eq('order_id', filter.order_id)
  const { data } = await query.order('created_at', { ascending: false }).limit(200)
  return (data ?? []) as ProjectDoc[]
}

/**
 * كلفة مطلب شراء بالأسعار المرجعية (§8.2 «Vérification du budget»).
 * نفس الدالّة للعرض في الصفحة وللحفظ يوم الإرسال. ما لا سعر له لا يدخل
 * المجموع ويُعدّ — لا يُخمَّن.
 */
export async function priceRequestItems(
  items: readonly { id: string; material_id: string | null; unit_code: string; quantity: number }[],
  governorate: string
): Promise<{ amount: number; unpriced: number; byItem: Map<string, { price: number; origin: string; amount: number } | null> }> {
  const byItem = new Map<string, { price: number; origin: string; amount: number } | null>()
  let millimes = 0
  let unpriced = 0
  // السرعة (11/12/2026): أسوام السطور تتقرا مع بعضها (8 في المرّة)، موش سطر ورا سطر؛ الحساب بعدها بنفس الترتيب
  const prices: (Awaited<ReturnType<typeof resolveUnitPrice>> | undefined)[] = []
  for (let i = 0; i < items.length; i += 8) {
    const batch = items.slice(i, i + 8)
    prices.push(
      ...(await Promise.all(
        batch.map((item) => (item.material_id ? resolveUnitPrice({ materialId: item.material_id, unit: item.unit_code, governorate, taxMode: 'TTC', vatRate: 19 }) : undefined)),
      )),
    )
  }
  for (const [index, item] of items.entries()) {
    // سطر مكتوب باليد (طلب الشيف): ما عندوش سوم مرجعي، سومو يجي من عروض الشركات
    if (!item.material_id) {
      unpriced++
      byItem.set(item.id, null)
      continue
    }
    const found = prices[index]
    if (!found) {
      unpriced++
      byItem.set(item.id, null)
      continue
    }
    const amount = Math.round(Number(item.quantity) * found.price * 1000)
    millimes += amount
    byItem.set(item.id, { price: found.price, origin: found.origin, amount: amount / 1000 })
  }
  return { amount: millimes / 1000, unpriced, byItem }
}

/** مصروفٌ بأرقامه الثلاثة — من النظرة expense_amounts: الحساب في القاعدة وحدها */
export type ExpenseAmounts = { vatRate: number; ht: number; vat: number; ttc: number }

export async function getExpenseAmounts(expenseIds: readonly string[]): Promise<Map<string, ExpenseAmounts>> {
  const out = new Map<string, ExpenseAmounts>()
  if (expenseIds.length === 0) return out
  const { data } = await sb().from('expense_amounts').select('expense_id, vat_rate, amount_ht, amount_vat, amount_ttc').in('expense_id', [...expenseIds])
  for (const r of (data ?? []) as { expense_id: string; vat_rate: number; amount_ht: number; amount_vat: number; amount_ttc: number }[]) {
    out.set(r.expense_id, { vatRate: Number(r.vat_rate), ht: Number(r.amount_ht), vat: Number(r.amount_vat), ttc: Number(r.amount_ttc) })
  }
  return out
}
