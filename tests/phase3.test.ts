import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  DOCUMENT_KINDS,
  EXPENSE_KINDS,
  ORDER_STATUSES,
  PAYMENT_METHODS,
  REQUEST_STATUSES,
  budgetStatus,
  budgetTotals,
  canMoveOrder,
  canMoveRequest,
  isCommitted,
  threeWay,
} from '@/lib/budget'
import { orderLineAmount, orderTotals } from '@/lib/calc'
import { ROLE_MATRIX, normalizeGrant } from '@/lib/rbac'

/**
 * المرحلة 3 — الميزانية، الشراءات، المصاريف. كرّاس الشروط §7.3 · §8 · §18
 * («Les données financières doivent être protégées»).
 */

const SQL = readFileSync('supabase/migrations/20261118090000_gestion.sql', 'utf8')

describe('الأرقام الستّة للميزانية (§7.3)', () => {
  it('في حدود الميزانية: الباقي موجب، والكلفة النهائية هي الميزانية', () => {
    const s = budgetStatus({ initial: 50000, current: 52000, committed: 30000, paid: 12000 })
    expect(s.remaining).toBe(22000)
    expect(s.finalEstimate).toBe(52000)
    expect(s.unpaid).toBe(18000)
    expect(s.overrun).toBe(0)
    expect(s.alert).toBe('none')
    expect(s.usage).toBe(57.7)
  })

  it('تجاوز: الباقي سالب، والكلفة النهائية هي الملتزَم به، والتنبيه أحمر', () => {
    const s = budgetStatus({ initial: 10000, current: 10000, committed: 11250.5, paid: 4000 })
    expect(s.remaining).toBe(-1250.5)
    expect(s.finalEstimate).toBe(11250.5)
    expect(s.overrun).toBe(1250.5)
    expect(s.alert).toBe('over')
  })

  it('قرب التجاوز من 90 % — والميزانية المستنفَدة تماماً ليست تجاوزاً', () => {
    expect(budgetStatus({ initial: 1000, current: 1000, committed: 899.999, paid: 0 }).alert).toBe('none')
    expect(budgetStatus({ initial: 1000, current: 1000, committed: 900, paid: 0 }).alert).toBe('near')
    expect(budgetStatus({ initial: 1000, current: 1000, committed: 1000, paid: 0 }).alert).toBe('near')
    expect(budgetStatus({ initial: 1000, current: 1000, committed: 1000.001, paid: 0 }).alert).toBe('over')
  })

  it('لوطٌ بلا ميزانية وعليه التزام: تجاوز', () => {
    const s = budgetStatus({ initial: 0, current: 0, committed: 300, paid: 300 })
    expect(s.alert).toBe('over')
    expect(s.usage).toBeNull()
    expect(s.remaining).toBe(-300)
  })

  it('التنبيه يتبع الميزانية المحيَّنة، لا الأصلية', () => {
    expect(budgetStatus({ initial: 1000, current: 1500, committed: 1200, paid: 0 }).alert).toBe('none')
    expect(budgetStatus({ initial: 1500, current: 1000, committed: 1200, paid: 0 }).alert).toBe('over')
  })

  it('المجموع: لوطٌ تجاوز لا يغطّيه لوطٌ لم يُصرف', () => {
    const total = budgetTotals([
      { initial: 10000, current: 10000, committed: 12000, paid: 5000 },
      { initial: 20000, current: 20000, committed: 4000, paid: 4000 },
    ])
    expect(total.current).toBe(30000)
    expect(total.committed).toBe(16000)
    expect(total.paid).toBe(9000)
    // من المجموع وحده: 16 000 من 30 000 يبدو سليماً — والسطر الأوّل متجاوز
    expect(total.overLines).toBe(1)
    expect(total.alert).toBe('over')
    expect(total.overrun).toBe(2000)
    expect(total.finalEstimate).toBe(12000 + 20000)
  })

  it('بلا أخطاء الفاصلة العائمة في الجمع', () => {
    const total = budgetTotals([
      { initial: 0.1, current: 0.1, committed: 0.1, paid: 0.1 },
      { initial: 0.2, current: 0.2, committed: 0.2, paid: 0.2 },
    ])
    expect(total.current).toBe(0.3)
    expect(total.paid).toBe(0.3)
  })
})

describe('مجموع طلبية — نفس قاعدة purchase_order_totals', () => {
  const lines = [
    { quantity: 650, unit_price: 28.5 },
    { quantity: 80, unit_price: 35 },
  ]

  it('بالأداء: المجموع هو السطور، وبلا أداء يُستخرج', () => {
    const t = orderTotals(lines, { tax_mode: 'TTC', vat_rate: 19 })
    expect(t.ttc).toBe(21325)
    expect(t.ht).toBe(17920.168)
    expect(Math.round((t.ht + t.vat) * 1000)).toBe(21325000)
  })

  it('بلا أداء: الأداء يُضاف', () => {
    const t = orderTotals(lines, { tax_mode: 'HT', vat_rate: 19 })
    expect(t.ht).toBe(21325)
    expect(t.vat).toBe(4051.75)
    expect(t.ttc).toBe(25376.75)
  })

  it('السطر مقرَّب للملّيم قبل الجمع', () => {
    expect(orderLineAmount({ quantity: 0.333, unit_price: 0.8 })).toBe(0.266)
    expect(orderTotals([], { tax_mode: 'TTC', vat_rate: 19 }).ttc).toBe(0)
  })

  it('والقاعدة تحسبه بنفس الصيغة', () => {
    expect(SQL).toMatch(/sum\(round\(i\.quantity \* i\.unit_price, 3\)\)/)
    expect(SQL).toMatch(/s\.lines \+ round\(s\.lines \* o\.vat_rate \/ 100, 3\)/)
    expect(SQL).toMatch(/round\(s\.lines \/ \(1 \+ o\.vat_rate \/ 100\), 3\)/)
  })
})

describe('دورة الشراء (§8.2)', () => {
  it('مطلب الشراء: مسودّة ← إرسال ← مصادقة أو رفض ← طلبية', () => {
    expect(canMoveRequest('draft', 'submitted')).toBe(true)
    expect(canMoveRequest('submitted', 'validated')).toBe(true)
    expect(canMoveRequest('submitted', 'refused')).toBe(true)
    expect(canMoveRequest('submitted', 'draft')).toBe(true)
    expect(canMoveRequest('validated', 'ordered')).toBe(true)
    // لا طلبية بلا مصادقة، ولا رجوع من قرار
    expect(canMoveRequest('draft', 'validated')).toBe(false)
    expect(canMoveRequest('draft', 'ordered')).toBe(false)
    expect(canMoveRequest('submitted', 'ordered')).toBe(false)
    expect(canMoveRequest('refused', 'validated')).toBe(false)
    expect(canMoveRequest('ordered', 'draft')).toBe(false)
    for (const s of REQUEST_STATUSES) expect(canMoveRequest('cancelled', s)).toBe(false)
  })

  it('الطلبية: تُرسَل ثمّ تُستلَم؛ المستلَمة لا تُلغى', () => {
    expect(canMoveOrder('draft', 'sent')).toBe(true)
    expect(canMoveOrder('sent', 'partially_received')).toBe(true)
    expect(canMoveOrder('partially_received', 'received')).toBe(true)
    expect(canMoveOrder('received', 'cancelled')).toBe(false)
    expect(canMoveOrder('partially_received', 'cancelled')).toBe(false)
    expect(canMoveOrder('draft', 'received')).toBe(false)
  })

  it('ما يُحسب التزاماً: المرسَلة وما بعدها — لا المسودّة ولا الملغاة', () => {
    expect(ORDER_STATUSES.filter(isCommitted)).toEqual(['sent', 'partially_received', 'received'])
    expect(SQL).toMatch(/status in \('sent', 'partially_received', 'received'\)/)
  })

  it('من يُعدّ المطلب لا يصادق عليه بصلاحية الإعداد', () => {
    const src = readFileSync('lib/actions/purchases.ts', 'utf8')
    const decide = src.slice(src.indexOf('export async function decideRequestAction'), src.indexOf('export async function createOrderAction'))
    expect(decide).toMatch(/requireStaff\(locale, 'purchases\.validate'\)/)
    const move = src.slice(src.indexOf('export async function moveRequestAction'), src.indexOf('export async function decideRequestAction'))
    expect(move).toMatch(/\['submitted', 'draft', 'cancelled'\]\.includes\(to\)/)
    expect(ROLE_MATRIX.resp_achats).toContain('purchases.request')
    expect(ROLE_MATRIX.resp_achats).not.toContain('purchases.validate')
    expect(ROLE_MATRIX.ingenieur).not.toContain('purchases.validate')
  })

  it('مقارنة الكمّيات الثلاث (§8.3)', () => {
    expect(threeWay(650, 400, 400)).toEqual({ toReceive: 250, toInvoice: 0, mismatch: false })
    expect(threeWay(650, 400, 100)).toEqual({ toReceive: 250, toInvoice: 300, mismatch: false })
    // فُوتر أكثر ممّا استُلم
    expect(threeWay(650, 400, 650)).toEqual({ toReceive: 250, toInvoice: 0, mismatch: true })
    expect(threeWay(10, 10, 10)).toEqual({ toReceive: 0, toInvoice: 0, mismatch: false })
  })

  it('والقاعدة تمنع استلاماً أو فوترةً فوق المطلوب، ودفعةً فوق الفاتورة', () => {
    expect(SQL).toMatch(/received quantity exceeds the ordered quantity/)
    expect(SQL).toMatch(/invoiced quantity exceeds the ordered quantity/)
    expect(SQL).toMatch(/payment exceeds the invoice amount/)
    expect(SQL).toMatch(/only a validated request becomes an order/)
  })
})

describe('المال لا يُمحى (§18)', () => {
  it('دفعة ومصروف: لا حذف ولا تعديل — إلغاء بسبب، مرّة واحدة', () => {
    expect(SQL).toMatch(/no delete — cancel it with a reason/)
    expect(SQL).toMatch(/immutable — only a cancellation with a reason is allowed/)
    expect(SQL).toMatch(/before update or delete on payments/)
    expect(SQL).toMatch(/before update or delete on actual_expenses/)
    expect(SQL).toMatch(/already cancelled/)
  })

  it('الاستلام والفاتورة ووثائقهما وسجلّ التحيينات: تُكتب ولا تُعدَّل', () => {
    for (const table of ['deliveries', 'delivery_items', 'invoices', 'invoice_items', 'project_documents', 'project_budget_revisions']) {
      expect(SQL, table).toMatch(new RegExp(`before update or delete on ${table}\\s+for each row execute function append_only_guard`))
    }
  })

  it('الميزانية الأصلية لا تتبدّل؛ التحيين بسبب', () => {
    expect(SQL).toMatch(/the initial budget is immutable/)
    expect(SQL).toMatch(/a revision needs a reason/)
    expect(SQL).toMatch(/budget already adopted/)
    expect(SQL).toMatch(/only a validated estimate becomes a budget/)
  })

  it('لا شفرة تحذف من دفاتر المال', () => {
    for (const f of ['lib/actions/expenses.ts', 'lib/actions/purchases.ts']) {
      const src = readFileSync(f, 'utf8')
      expect(/from\('(payments|actual_expenses|invoices|deliveries|purchase_orders|purchase_requests|project_budgets|project_documents)'\)[\s\S]{0,80}\.delete\(/.test(src), f).toBe(false)
    }
  })

  it('«المدفوع» من مصدر واحد: كلّ دفعة فاتورة تُدرج في دفتر المصاريف', () => {
    const fn = SQL.slice(SQL.indexOf('create function record_payment'), SQL.indexOf('create function cancel_payment'))
    expect(fn).toMatch(/insert into actual_expenses/)
    expect(fn).toMatch(/payment_id/)
    // والملتزَم به لا يحسب الدفعة مرّتين: المصاريف المباشرة وحدها تُضاف للطلبيات
    expect(SQL).toMatch(/e\.cancelled_at is null and e\.payment_id is null/)
  })

  it('قوائم الشفرة هي قيود القاعدة', () => {
    const list = (column: string) =>
      SQL.match(new RegExp(`${column} text not null check \\(${column} in \\(([^)]+)\\)\\)`))?.[1]
        .split(',')
        .map((x) => x.trim().replace(/'/g, ''))
    expect(list('kind')).toEqual([...EXPENSE_KINDS])
    expect(list('method')).toEqual([...PAYMENT_METHODS])
    const docKinds = SQL.slice(SQL.indexOf('create table project_documents'))
      .match(/kind text not null check \(kind in \(([^)]+)\)\)/)?.[1]
      .split(',')
      .map((x) => x.trim().replace(/'/g, ''))
    expect(docKinds).toEqual([...DOCUMENT_KINDS])
  })
})

describe('صلاحيات المرحلة 3', () => {
  it('المسؤول المالي يسجّل المال ويصادق على الشراء، ولا يُعدّ الطلبيات', () => {
    expect(ROLE_MATRIX.resp_financier).toEqual(expect.arrayContaining(['budgets.adopt', 'budgets.revise', 'budgets.instalments', 'expenses.invoice', 'expenses.pay', 'expenses.direct', 'expenses.advance', 'expenses.cancel', 'purchases.validate', 'purchases.needs']))
    for (const p of ['purchases.request', 'purchases.order', 'purchases.receive'] as const) expect(ROLE_MATRIX.resp_financier, p).not.toContain(p)
  })

  it('المسؤول التقني والمهندس يطلبان الشراء ولا يسجّلان مصروفاً', () => {
    for (const role of ['resp_technique', 'ingenieur', 'resp_achats'] as const) {
      for (const p of ['purchases.request', 'purchases.order', 'purchases.receive'] as const) expect(ROLE_MATRIX[role], `${role}: ${p}`).toContain(p)
      expect(ROLE_MATRIX[role].some((p) => p.startsWith('expenses.')), role).toBe(false)
      for (const p of ['budgets.adopt', 'budgets.revise', 'budgets.instalments'] as const) expect(ROLE_MATRIX[role], `${role}: ${p}`).not.toContain(p)
    }
  })

  it('العون التجاري والمزوّد لا يريان ميزانية ولا شراءً (§10.3)', () => {
    for (const role of ['agent_commercial', 'fournisseur', 'citoyen'] as const) {
      for (const p of ROLE_MATRIX[role]) expect(/^(budgets|purchases|expenses)\./.test(p), `${role}: ${p}`).toBe(false)
    }
  })

  it('كلّ عملية مال تجرّ الاطّلاع على الشاشة التي تُسجَّل فيها: الطلبية للفاتورة ودفعتها، والميزانية للمصروف والعهدة', () => {
    expect(normalizeGrant('agent_commercial', ['expenses.invoice'])).toEqual(['projects.read', 'purchases.read', 'expenses.invoice'])
    expect(normalizeGrant('agent_commercial', ['expenses.pay'])).toEqual(['projects.read', 'purchases.read', 'expenses.pay'])
    expect(normalizeGrant('agent_commercial', ['expenses.direct'])).toEqual(['projects.read', 'budgets.read', 'expenses.direct'])
    expect(normalizeGrant('agent_commercial', ['expenses.advance'])).toEqual(['projects.read', 'budgets.read', 'expenses.advance'])
    expect(normalizeGrant('agent_commercial', ['expenses.cancel'])).toEqual(['projects.read', 'budgets.read', 'purchases.read', 'expenses.cancel'])
  })

  it('وثائق المشاريع لا تصل المزوّد', () => {
    const route = readFileSync('app/api/files/[kind]/[id]/route.ts', 'utf8')
    const branch = route.slice(route.indexOf("if (kind === 'project')"))
    // إلّا المعماري: وثائق مهامو هو برك (25/11/2026، tests/missions.test.ts)
    expect(branch).toContain("const staff = session.kind === 'staff' && (")
    expect(branch).toContain("session.kind === 'supplier' && !!session.supplierId && (await partnerMaySeeDocument(session.supplierId, id))")
    expect(branch).toContain('if (!staff && !architect) return notFound()')
  })
})
