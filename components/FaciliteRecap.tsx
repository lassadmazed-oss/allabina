import AmountWords from '@/components/AmountWords'
import { formatMoney } from '@/lib/format'
import type { FaciliteSnapshot } from '@/lib/facilite'
import { toHt } from '@/lib/facilite'
import { FACILITE_TEXTS } from '@/lib/i18n/facilite'

/**
 * «اختار الخلاص بالتقسيط» عند الفريق (22/12/2026): السومين، الدفعة الأولى والقسط كيما تحسبو في الخادم نهار اللي بعث
 * المطلب — في صفحة طلب «المنزل الاقتصادي السريع» وفي جدول الخلاص متاع المطلب.
 */
export default function FaciliteRecap({
  id,
  plan,
  locale,
  rest,
}: {
  id: string
  plan: FaciliteSnapshot
  locale: 'ar' | 'fr'
  /** في ديفي: اللي يقعد بالخلاص العادي (0 = ما فمّاش). بلاها = مطلب عند الفريق */
  rest?: number
}) {
  const quote = rest !== undefined
  const t = FACILITE_TEXTS[locale]
  const rows: [string, number, string?][] = [
    [t.advance(plan.down), plan.advance],
    [`${t.monthly} · ${t.months(plan.months)}`, plan.monthly],
    [`${quote ? `${t.basis}: ` : ''}${plan.extra === 0 ? t.same : t.cashPrice} · ${t.ttc}`, plan.cash, `${formatMoney(toHt(plan.cash, plan.vat), locale)} ${t.ht}`],
    ...(plan.extra === 0
      ? []
      : ([
          [`${t.total} · ${t.ttc}`, plan.total],
          [t.extra, plan.extra],
        ] as [string, number][])),
    ...(rest ? ([[`${t.quoteRest} · ${t.ttc}`, rest]] as [string, number][]) : []),
  ]
  return (
    <div id={id} className="avoid-break mt-2 rounded-xl border border-gold/40 bg-gold-soft px-3 py-2 text-sm">
      <p className="font-semibold text-ink">
        {quote ? t.quote : t.chosen} · {t.time(plan.months)}
      </p>
      <ul className="mt-1.5 grid gap-1.5">
        {rows.map(([label, amount, note]) => (
          <li key={label} className="flex flex-wrap items-baseline justify-between gap-x-3">
            <span className="text-ink-soft">{label}</span>
            <span className="text-end">
              <span className="num font-semibold text-brand">{formatMoney(amount, locale)}</span>
              {note && <span className="block text-xs text-muted">{note}</span>}
              <AmountWords amount={amount} locale={locale} className="text-xs font-normal" />
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-1.5 text-xs leading-5 text-muted">
        {plan.yearlyRate > 0 ? t.rate(plan.yearlyRate) : t.free} {quote ? t.quoteNote : t.team}
      </p>
    </div>
  )
}
