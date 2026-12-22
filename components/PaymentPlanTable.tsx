import AmountWords from '@/components/AmountWords'
import FaciliteRecap from '@/components/FaciliteRecap'
import { readFaciliteSnapshot } from '@/lib/facilite'
import { formatMoney, formatPercent } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'
import { budgetVerdict, partsOf, paymentPlan } from '@/lib/payment-plan'

/**
 * «كيفاش نخلّص؟» عند الفريق (24/11/2026، «إيه، زيد الجدول في ملفّ الحريف عند الفريق»): نفس جدول الحريف،
 * محسوب من تقديره المحفوظ بنسبة التسبقة متاع اليوم. سطر التسبقة ظاهر، والمراحل تتحلّ بضغطة. كان المطلب
 * فيه «قدّاش عندك للبداية؟»، يتقارن بالتسبقة. محاكاة قديمة بلا مراحل: لا شيء.
 */
export default function PaymentPlanTable({
  id,
  result,
  percent,
  budget,
  open = false,
  locale,
  t,
}: {
  id: string
  result: unknown
  percent: number
  /** «قدّاش عندك للبداية؟» كما كتبه في المطلب — لا شيء: ما يتقارنش */
  budget?: number | null
  open?: boolean
  locale: Locale
  t: Dict
}) {
  const parts = partsOf(result)
  if (!parts) return null
  const plan = paymentPlan(parts, percent)
  if (plan.total <= 0) return null
  const verdict = budget !== null && budget !== undefined && Number.isFinite(budget) ? budgetVerdict(budget, plan.advance) : null
  const p = t.pay
  // اختار «بالتقسيط» (22/12/2026): السومين تحت الجدول العادي
  const facilite = readFaciliteSnapshot((result as { facilite?: unknown } | null)?.facilite)

  return (
    <>
    <details id={id} open={open} className="mt-2 rounded-xl border border-line bg-surface px-3 py-2 text-sm">
      <summary className="cursor-pointer font-semibold text-ink">
        {p.teamTitle} · {p.advanceLabel} <span className="num">{formatPercent(plan.percent)}</span> ={' '}
        <span className="num text-brand">{formatMoney(plan.advance, locale)}</span>
        <AmountWords amount={plan.advance} locale={locale} />
      </summary>
      <ol className="mt-2 grid gap-1.5">
        <li className="flex flex-wrap items-baseline justify-between gap-x-3 border-b border-line pb-1.5">
          <span className="text-ink-soft">
            <span className="num">1</span> · {p.advanceWhen}
          </span>
          <span className="text-end">
            <span className="num font-semibold text-brand">{formatMoney(plan.advance, locale)}</span>
            <AmountWords amount={plan.advance} locale={locale} />
          </span>
        </li>
        {plan.steps.map((step, i) => (
          <li key={step.part} className="flex flex-wrap items-baseline justify-between gap-x-3 border-b border-line pb-1.5">
            <span className="text-ink-soft">
              <span className="num">{i + 2}</span> · {p.when[step.part]}
            </span>
            <span className="text-end">
              <span className="num font-semibold text-brand">{formatMoney(step.amount, locale)}</span>
              <AmountWords amount={step.amount} locale={locale} />
            </span>
          </li>
        ))}
        <li className="flex flex-wrap items-baseline justify-between gap-x-3">
          <span className="font-semibold text-ink">{p.total}</span>
          <span className="text-end">
            <span className="num font-bold text-brand">{formatMoney(plan.total, locale)}</span>
            <AmountWords amount={plan.total} locale={locale} />
          </span>
        </li>
      </ol>
      {verdict?.enough && <p className="mt-2 rounded-lg bg-ok-soft px-2.5 py-1.5 text-xs font-semibold text-ok">{p.teamBudgetOk}</p>}
      {verdict && !verdict.enough && (
        <p className="mt-2 rounded-lg bg-warn-soft px-2.5 py-1.5 text-xs font-semibold text-warn">
          {p.teamBudgetShort} <span className="num">{formatMoney(verdict.missing, locale)}</span>
          <AmountWords amount={verdict.missing} locale={locale} />
        </p>
      )}
      <p className="mt-2 text-xs leading-5 text-muted">{p.teamHint}</p>
    </details>
    {facilite && <FaciliteRecap id={`${id}-facilite`} plan={facilite} locale={locale} />}
    </>
  )
}
