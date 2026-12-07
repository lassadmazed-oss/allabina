/**
 * فضاء الحريف كيما «استوديو التصميم» (07/12/2026، C1–C4): الحسابات الصافية، بلا قاعدة بيانات — تتجرّب وحدها.
 *
 * - المراحل: مكتملة (100 %) · جارية (أوّل وحدة ما كملتش) · قادمة.
 * - الكشف: المتّفق عليه (الأقساط) قدّام المقبوض (client_payments غير الملغاة)، والباقي.
 * - الديفي بالأبواب الكبرى: نسبة كلّ شطر (work_categories.stage_part) من مجموع البيع، والمبلغ من نفس النسبة.
 */

export type StageState = 'done' | 'current' | 'next'
export type StageView<P> = P & { state: StageState; progress: number }

/** حالة كلّ مرحلة: المكتملة، أوّل وحدة ما كملتش (الجارية)، والباقي قادم */
export function stageStates<P extends { code: string }>(phases: readonly P[], rows: readonly { phase_code: string; progress: number }[]): StageView<P>[] {
  let current = false
  return phases.map((p) => {
    const progress = Math.max(0, Math.min(100, Number(rows.find((r) => r.phase_code === p.code)?.progress ?? 0)))
    if (progress >= 100) return { ...p, state: 'done' as const, progress }
    if (!current) {
      current = true
      return { ...p, state: 'current' as const, progress }
    }
    return { ...p, state: 'next' as const, progress }
  })
}

/** رقم المرحلة الجارية (1..n)، والمراحل الكلّ مكتملة = n */
export function currentStageNo(stages: readonly { state: StageState }[]): number {
  const i = stages.findIndex((s) => s.state === 'current')
  return i === -1 ? stages.length : i + 1
}

/** التقدّم الكلّي: معدّل المراحل (نفس قاعدة lib/sites.ts `overallProgress`) */
export function overallOf(stages: readonly { progress: number }[]): number {
  return stages.length === 0 ? 0 : Math.round(stages.reduce((sum, s) => sum + s.progress, 0) / stages.length)
}

/** طرق الخلاص (نفس قيد client_payments.method) */
export const PAYMENT_METHODS = ['virement', 'cheque', 'especes', 'traite', 'autre'] as const
export type PaymentMethod = (typeof PAYMENT_METHODS)[number]
export const isPaymentMethod = (v: string): v is PaymentMethod => (PAYMENT_METHODS as readonly string[]).includes(v)

export type PaymentIn = { id: string; installment_id: string | null; amount: number; paid_on: string; method: string; reference: string | null; cancelled_at: string | null }
export type InstallmentIn = { id: string; label: string; amount: number; due_date: string | null; phase_code: string | null; sort: number }

export type StatementLine = InstallmentIn & {
  paid: number
  rest: number
  state: 'paid' | 'partial' | 'due'
  payments: PaymentIn[]
}

export type Statement = {
  lines: StatementLine[]
  /** دفعات ما تتبعش قسط بعينو */
  loose: PaymentIn[]
  agreed: number
  paid: number
  /** الباقي من العقد (بالأداء) إن عُرف، وإلّا من الأقساط */
  rest: number
}

const millimes = (v: number): number => Math.round(v * 1000)
const dinars = (m: number): number => m / 1000

/**
 * كشف الدفعات: كلّ قسط بما دُفع منه والباقي. دفعة مربوطة بقسط تحسب عليه؛ دفعة بلا قسط تحسب في المجموع برك.
 * الملغاة ما تحسبش. الحساب بالمليم باش ما يطيحش فاصل.
 */
export function paymentsStatement(installments: readonly InstallmentIn[], payments: readonly PaymentIn[], contractTtc: number | null): Statement {
  const live = payments.filter((p) => !p.cancelled_at)
  const lines = [...installments]
    .sort((a, b) => a.sort - b.sort)
    .map((ins) => {
      const own = live.filter((p) => p.installment_id === ins.id)
      const paidM = own.reduce((sum, p) => sum + millimes(p.amount), 0)
      const restM = Math.max(0, millimes(ins.amount) - paidM)
      const state: StatementLine['state'] = restM === 0 ? 'paid' : paidM > 0 ? 'partial' : 'due'
      return { ...ins, paid: dinars(paidM), rest: dinars(restM), state, payments: own }
    })
  const known = new Set(installments.map((i) => i.id))
  const loose = live.filter((p) => !p.installment_id || !known.has(p.installment_id))
  const agreedM = installments.reduce((sum, i) => sum + millimes(i.amount), 0)
  const paidM = live.reduce((sum, p) => sum + millimes(p.amount), 0)
  const baseM = contractTtc !== null && contractTtc > 0 ? millimes(contractTtc) : agreedM
  return { lines, loose, agreed: dinars(agreedM), paid: dinars(paidM), rest: dinars(Math.max(0, baseM - paidM)) }
}

/** نسبة المدفوع من العقد، 0..100 */
export function paidShare(paid: number, contractTtc: number | null): number | null {
  if (contractTtc === null || contractTtc <= 0) return null
  return Math.max(0, Math.min(100, Math.round((paid / contractTtc) * 100)))
}

export type SectionIn = { part: string; amount: number }
export type Section = { part: string; share: number; amount: number }

/**
 * الأبواب الكبرى في الديفي: مجموع البيع لكلّ شطر ← نسبتو، والمبلغ = النسبة × مجموع العرض (بالمليم، والآخر ياخذ
 * الباقي باش المجموع يطابق بالضبط). الشطر الفارغ ما يطلعش.
 */
export function offerSections(rows: readonly SectionIn[], order: readonly string[], total: number): Section[] {
  const byPart = new Map<string, number>()
  for (const r of rows) if (r.amount > 0) byPart.set(r.part, (byPart.get(r.part) ?? 0) + r.amount)
  const parts = [...order.filter((p) => byPart.has(p)), ...[...byPart.keys()].filter((p) => !order.includes(p))]
  const sum = parts.reduce((s, p) => s + (byPart.get(p) ?? 0), 0)
  if (sum <= 0) return []
  const totalM = millimes(total)
  let usedM = 0
  let usedShare = 0
  return parts.map((part, i) => {
    const last = i === parts.length - 1
    const ratio = (byPart.get(part) ?? 0) / sum
    const amountM = last ? totalM - usedM : Math.round(totalM * ratio)
    const share = last ? 100 - usedShare : Math.round(ratio * 100)
    usedM += amountM
    usedShare += share
    return { part, share, amount: dinars(amountM) }
  })
}

/** مدّة الإنجاز بالأشهر (تقريب لفوق)، من الأيّام */
export const monthsOf = (days: number | null): number | null => (days === null || days <= 0 ? null : Math.max(1, Math.ceil(days / 30)))
