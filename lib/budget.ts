/**
 * الميزانية والمصاريف — كرّاس الشروط §7.3.
 *
 * ستّة أرقام لكلّ سطر (لوط)، ولكلٍّ تعريف واحد لا يتبدّل من صفحة إلى أخرى:
 *
 *   الميزانية الأصلية   من الديفي المصادَق عليه، لا تتبدّل
 *   الميزانية المحيَّنة  بعد التحيينات، وكلّ تحيين بسببه
 *   الملتزَم به          الطلبيات المرسَلة + المصاريف المباشرة
 *   المدفوع             ما خرج فعلاً: دفوعات الفواتير + المصاريف المباشرة
 *   الباقي للالتزام      المحيَّنة − الملتزَم به (سالب = تجاوز)
 *   الكلفة النهائية      الأكبر من المحيَّنة والملتزَم به: نفترض أنّ ما بقي
 *   المقدَّرة            من الميزانية سيُصرف، وما تجاوزها صُرف فعلاً
 *
 * «Une alerte doit être générée lorsqu'un poste dépasse son budget autorisé»:
 * التنبيه حين يتجاوز الملتزَم به الميزانية المحيَّنة — ولوطٌ بلا ميزانية
 * وعليه التزام هو تجاوز أيضاً.
 */

export type BudgetLine = { initial: number; current: number; committed: number; paid: number }

export type BudgetStatus = BudgetLine & {
  remaining: number
  finalEstimate: number
  /** ملتزَم به ولم يُدفع بعد */
  unpaid: number
  overrun: number
  alert: 'none' | 'near' | 'over'
  /** الملتزَم به من الميزانية المحيَّنة، بالمئة — null بلا ميزانية */
  usage: number | null
}

/** حدّ «قرب التجاوز»: 90 % من الميزانية */
export const NEAR_THRESHOLD = 90

const m = (n: number): number => Math.round((Number.isFinite(n) ? n : 0) * 1000)
const d = (millimes: number): number => millimes / 1000

export function budgetStatus(line: BudgetLine): BudgetStatus {
  const current = m(line.current)
  const committed = m(line.committed)
  const paid = m(line.paid)
  const usage = current > 0 ? Math.round((committed / current) * 1000) / 10 : null

  // الحدّ يُقارَن بالملّيمات نفسها، لا بالنسبة المقرَّبة: 89,9999 % ليست 90 %
  let alert: BudgetStatus['alert'] = 'none'
  if (committed > current) alert = 'over'
  else if (current > 0 && committed * 100 >= current * NEAR_THRESHOLD) alert = 'near'

  return {
    initial: d(m(line.initial)),
    current: d(current),
    committed: d(committed),
    paid: d(paid),
    remaining: d(current - committed),
    finalEstimate: d(Math.max(current, committed)),
    unpaid: d(Math.max(0, committed - paid)),
    overrun: d(Math.max(0, committed - current)),
    alert,
    usage,
  }
}

/** مجموع سطور — الكلفة النهائية والتجاوز يُجمعان سطراً سطراً، لا من المجموع */
export function budgetTotals(lines: readonly BudgetLine[]): BudgetStatus & { overLines: number } {
  const sum = { initial: 0, current: 0, committed: 0, paid: 0, final: 0, overrun: 0, over: 0 }
  for (const line of lines) {
    const s = budgetStatus(line)
    sum.initial += m(s.initial)
    sum.current += m(s.current)
    sum.committed += m(s.committed)
    sum.paid += m(s.paid)
    sum.final += m(s.finalEstimate)
    sum.overrun += m(s.overrun)
    if (s.alert === 'over') sum.over++
  }
  const total = budgetStatus({ initial: d(sum.initial), current: d(sum.current), committed: d(sum.committed), paid: d(sum.paid) })
  return {
    ...total,
    // لوطٌ تجاوز لا يغطّيه لوطٌ لم يُصرف: التجاوز والكلفة النهائية من السطور
    finalEstimate: d(sum.final),
    overrun: d(sum.overrun),
    alert: sum.over > 0 ? 'over' : total.alert,
    overLines: sum.over,
  }
}

export const EXPENSE_KINDS = ['materials', 'labor', 'equipment', 'transport', 'services', 'fees', 'other'] as const
export const isExpenseKind = (v: string): boolean => (EXPENSE_KINDS as readonly string[]).includes(v)

export const PAYMENT_METHODS = ['virement', 'cheque', 'especes', 'traite', 'autre'] as const
export const isPaymentMethod = (v: string): boolean => (PAYMENT_METHODS as readonly string[]).includes(v)

export const DOCUMENT_KINDS = ['plan', 'devis_fournisseur', 'bon_commande', 'bon_livraison', 'facture', 'justificatif_paiement', 'autre'] as const
/** وثائق بطاقة المشروع (24/11/2026): تُعلَّق على المشروع نفسه، لا على مطلب شراء أو طلبية */
export const CARD_DOCUMENT_KINDS = ['contrat', 'devis_client'] as const
export const isDocumentKind = (v: string): boolean => (DOCUMENT_KINDS as readonly string[]).includes(v) || (CARD_DOCUMENT_KINDS as readonly string[]).includes(v)

// ── مطالب الشراء والطلبيات (§8.2) ────────────────────────────

export const REQUEST_STATUSES = ['draft', 'submitted', 'validated', 'refused', 'ordered', 'cancelled'] as const
export const ORDER_STATUSES = ['draft', 'sent', 'partially_received', 'received', 'cancelled'] as const

const REQUEST_MOVES: Record<string, readonly string[]> = {
  draft: ['submitted', 'cancelled'],
  submitted: ['draft', 'validated', 'refused'],
  validated: ['ordered', 'cancelled'],
  refused: [],
  ordered: [],
  cancelled: [],
}
export const canMoveRequest = (from: string, to: string): boolean => (REQUEST_MOVES[from] ?? []).includes(to)

const ORDER_MOVES: Record<string, readonly string[]> = {
  draft: ['sent', 'cancelled'],
  sent: ['partially_received', 'received', 'cancelled'],
  partially_received: ['received'],
  received: [],
  cancelled: [],
}
export const canMoveOrder = (from: string, to: string): boolean => (ORDER_MOVES[from] ?? []).includes(to)

/** طلبية تُحسب في «الملتزَم به»: أُرسلت ولم تُلغَ */
export const isCommitted = (status: string): boolean => status === 'sent' || status === 'partially_received' || status === 'received'

/** مقارنة الكمّيات الثلاث (§8.3): المطلوبة، المستلَمة، المفوترة */
export function threeWay(ordered: number, received: number, invoiced: number): { toReceive: number; toInvoice: number; mismatch: boolean } {
  const o = m(ordered)
  const r = m(received)
  const i = m(invoiced)
  return {
    toReceive: d(Math.max(0, o - r)),
    toInvoice: d(Math.max(0, r - i)),
    // فُوتر أكثر ممّا استُلم: يُسأل عنه المزوّد قبل الدفع
    mismatch: i > r,
  }
}

// ───────────────────────────────────────────────── دون أداء · الأداء · بالأداء

/**
 * «تابلو TVA وهور TVA … الوحدة وحدها» (صاحب المشروع، 18/11/2026): كلّ مبلغ داخلي
 * بثلاثة أرقام. المحفوظ هو ما خرج من الصندوق (بالأداء)؛ ما دون الأداء تحسبه القاعدة،
 * والأداء هو الفرق — فمجموع الرقمين هو المبلغ المحفوظ دائماً.
 */
export type TaxTriple = { ht: number; vat: number; ttc: number }

export const taxTriple = (ttc: number, ht: number): TaxTriple => ({ ht: d(m(ht)), vat: d(m(ttc) - m(ht)), ttc: d(m(ttc)) })

/** مجموع سطور بأرقامها الثلاثة: يُجمع بالملّيم سطراً سطراً */
export function sumTax(pairs: readonly { ttc: number; ht: number }[]): TaxTriple {
  let ttc = 0
  let ht = 0
  for (const p of pairs) {
    ttc += m(p.ttc)
    ht += m(p.ht)
  }
  return { ht: d(ht), vat: d(ttc - ht), ttc: d(ttc) }
}

/** المرصود، الملتزَم به، المدفوع — لكلٍّ أرقامه الثلاثة */
export function taxTotals(rows: readonly (BudgetLine & { ht: BudgetLine })[]): Record<'current' | 'committed' | 'paid', TaxTriple> {
  return {
    current: sumTax(rows.map((r) => ({ ttc: r.current, ht: r.ht.current }))),
    committed: sumTax(rows.map((r) => ({ ttc: r.committed, ht: r.ht.committed }))),
    paid: sumTax(rows.map((r) => ({ ttc: r.paid, ht: r.ht.paid }))),
  }
}
