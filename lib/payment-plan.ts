/**
 * «كيفاش نخلّص؟» — جدول الخلاص من التقدير (24/11/2026). صاحب المشروع: «نحبّو نقولولو راه تدفع 30% افونس
 * وباقي الخلاص يكون سويفون لافونسمون … باش يعرف هو الحاجة شنو باش يدفع فيها»، وجوابه: «30% تسبقة،
 * والباقي حسب كلّ مرحلة تكمل».
 *
 * دالّة صافية (لا قاعدة): التسبقة نسبة من المجموع كي يمضي العقد، والباقي يتقسم على مراحل التقدير نفسها —
 * كلّ مرحلة تخلّص نفس النسبة الباقية من قيمتها كي تكمل (70% من قيمتها بتسبقة 30%). ما فمّا حتّى نسبة
 * أخرى مخترعة: المراحل وقيمها من المحاكي (lib/simulator.ts)، والمجموع يرجع هو بالضبط (الملّيم الأخير
 * في آخر مرحلة).
 */

/** مراحل التقدير بترتيب الإنجاز: الأشغال الكبرى، الثانوية، التشطيبات، ثمّ الخيارات التكميلية */
export const PAY_PARTS = ['gros_oeuvre', 'second_oeuvre', 'finitions', 'extras'] as const
export type PayPart = (typeof PAY_PARTS)[number]

export type PlanParts = Record<PayPart, number>
export type PayStep = { part: PayPart; value: number; amount: number }
export type PaymentPlan = { percent: number; advance: number; steps: PayStep[]; total: number }

const m = (n: number): number => Math.round((Number.isFinite(n) ? n : 0) * 1000)
const d = (millimes: number): number => Math.round(millimes) / 1000

/** نسبة التسبقة كما تُقبل: بين 0 و100، بفاصلتين على الأكثر */
export const cleanPercent = (p: number): number => (Number.isFinite(p) ? Math.min(100, Math.max(0, Math.round(p * 100) / 100)) : 0)

export function paymentPlan(parts: PlanParts, advancePercent: number): PaymentPlan {
  const percent = cleanPercent(advancePercent)
  const values = PAY_PARTS.map((part) => ({ part, value: Math.max(0, m(parts[part])) })).filter((x) => x.value > 0)
  const total = values.reduce((sum, x) => sum + x.value, 0)
  const advance = Math.round((total * Math.round(percent * 100)) / 10000)
  const rest = total - advance
  let given = 0
  const steps: PayStep[] = values.map((x, i) => {
    const amount = i === values.length - 1 ? rest - given : Math.round((x.value * rest) / total)
    given += amount
    return { part: x.part, value: d(x.value), amount: d(amount) }
  })
  return { percent, advance: d(advance), steps, total: d(total) }
}

export type BudgetVerdict = { enough: true } | { enough: false; missing: number }

/** «قدّاش عندك توّا؟» مقابل التسبقة: يكفي، ولّا قدّاش باقي */
export function budgetVerdict(budget: number, advance: number): BudgetVerdict {
  const missing = m(advance) - m(budget)
  return missing <= 0 ? { enough: true } : { enough: false, missing: d(missing) }
}

/**
 * أقسام التقدير من محاكاة محفوظة (housing_simulations.result) — للفريق في ملفّ الحريف والمطلب (24/11/2026).
 * محاكاة قديمة بلا أقسام (قبل محرّك المراحل) ولّا معطى خربان: لا جدول.
 */
export function partsOf(result: unknown): PlanParts | null {
  if (!result || typeof result !== 'object') return null
  const r = result as Record<string, unknown>
  if (r.gros_oeuvre === undefined || r.gros_oeuvre === null) return null
  const parts = Object.fromEntries(PAY_PARTS.map((p) => [p, Number(r[p] ?? 0)])) as PlanParts
  return PAY_PARTS.every((p) => Number.isFinite(parts[p]) && parts[p] >= 0) ? parts : null
}
