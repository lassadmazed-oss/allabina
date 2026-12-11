import type { ReactNode } from 'react'
import AmountWords from '@/components/AmountWords'
import { THIN_NBSP, currencyLabel, fillText, formatMoney, formatNumber } from '@/lib/format'
import type { Locale } from '@/lib/i18n'
import type { PrimeDict } from '@/lib/i18n/prime'
import { pctLabel, tierProgress, type PrimeCost, type PrimeLine, type PrimeRule, type PrimeSettings } from '@/lib/prime'

/**
 * بطاقات «البريم» المشتركة: سطور البريم (بالخطّ «باقيلك …» للشريحة الجاية)، صندوق الفريق، وقدّاش يكلّف الشركة.
 * بلا حالة: تخدم في المحاكي (عند المتصفّح) وفي «الثلاثي» و«بريمي» (عند الخادم).
 */

export const primeMoney = (m: number, locale: Locale) => formatMoney(m / 1000, locale)
/** زيادة ولّا خصم: الإشارة (+ ولّا −) داخل العزل مع الرقم، باش ما تتقلبش في العربي */
export const primeSigned = (m: number, locale: Locale) =>
  m === 0 ? formatMoney(0, locale) : formatMoney(Math.abs(m) / 1000, locale).replace('\u2066', `\u2066${m > 0 ? '+' : '\u2212'}`)
export const primeRound = (m: number, locale: Locale) => `${formatNumber(m / 1000, m % 1000 === 0 ? 0 : 3)}${THIN_NBSP}${currencyLabel(locale)}`
const pick = (locale: Locale, ar: string | null, fr: string | null) => (locale === 'fr' && fr) || ar || ''
export const primeLineLabel = (r: PrimeRule, locale: Locale, d: PrimeDict) => (r.source === 'activity' ? pick(locale, r.unit_ar, r.unit_fr) : d.sourceShort[r.source])

export function PrimeLinesCard({
  title,
  badge,
  total,
  lines,
  locale,
  d,
  footer,
  id,
}: {
  title: string
  badge?: ReactNode
  total: number
  lines: PrimeLine[]
  locale: Locale
  d: PrimeDict
  footer?: ReactNode
  id?: string
}) {
  const dt = (m: number) => primeMoney(m, locale)
  const dtRound = (m: number) => primeRound(m, locale)
  return (
    <section id={id} className="rounded-xl border border-gold bg-gold-soft p-3" aria-live="polite">
      <h2 className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink-soft">
        {title}
        {badge}
      </h2>
      <p className="mt-1 text-3xl font-extrabold text-ink">{dt(total)}</p>
      <AmountWords amount={total / 1000} locale={locale} />
      <ul className="mt-3 grid gap-2">
        {lines.map((l) => {
          const prog = l.rule.source !== 'activity' && l.rule.tiers.length ? tierProgress(l.base, l.rule.rate_bp ?? 0, l.rule.tiers) : null
          const width = prog?.next ? Math.round(((l.base - prog.prevFrom) * 100) / Math.max(1, prog.next.from - prog.prevFrom)) : 100
          return (
            <li key={l.rule.id} className="rounded-lg bg-surface px-3 py-2 text-sm">
              <div className="flex items-baseline justify-between gap-3">
                <span className="min-w-0">
                  <bdi className="font-semibold text-ink">{primeLineLabel(l.rule, locale, d)}</bdi>
                  <span className="block text-xs text-muted">
                    {l.rule.source === 'activity'
                      ? fillText(d.lineUnit, { n: formatNumber(l.base), amount: dtRound(l.rule.amount_millimes ?? 0) })
                      : l.rule.tiers.length
                        ? fillText(d.lineTiered, { base: dtRound(l.base) })
                        : fillText(d.lineMoney, { rate: pctLabel(l.rule.rate_bp ?? 0), base: dtRound(l.base) })}
                  </span>
                </span>
                <span className="shrink-0 font-bold text-ink">{dt(l.amount)}</span>
              </div>
              {prog ? (
                <>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-line" aria-hidden>
                    <div className="h-full rounded-full bg-gold" style={{ width: `${Math.min(100, Math.max(0, width))}%` }} />
                  </div>
                  <p className="mt-1 text-xs font-semibold text-ink">
                    {prog.next
                      ? fillText(d.nextTier, { remaining: dtRound(prog.next.remaining), rate: pctLabel(prog.next.rate) })
                      : fillText(d.topTier, { rate: pctLabel(prog.rate) })}
                  </p>
                  <p className="text-xs text-muted">{fillText(d.perThousand, { k: dtRound(1_000_000), amount: dtRound(prog.rate * 100) })}</p>
                </>
              ) : null}
            </li>
          )
        })}
      </ul>
      {footer}
    </section>
  )
}

export function JarCard({
  total,
  collected,
  goal,
  message,
  locale,
  d,
  children,
}: {
  total: number
  collected: number
  goal: number
  message: ReactNode
  locale: Locale
  d: PrimeDict
  children?: ReactNode
}) {
  return (
    <section className="rounded-xl border border-gold bg-gold-soft p-3">
      <h2 className="text-sm font-semibold text-ink-soft">{d.jar}</h2>
      <p className="mt-1 text-2xl font-extrabold text-ink">{primeMoney(total, locale)}</p>
      <AmountWords amount={total / 1000} locale={locale} />
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-line" aria-hidden>
        <div className="h-full rounded-full bg-gold" style={{ width: `${goal > 0 ? Math.min(100, Math.round((collected * 100) / goal)) : 100}%` }} />
      </div>
      <p className="mt-1 text-xs text-muted">{fillText(d.jarFill, { collected: primeRound(collected, locale), goal: primeRound(goal, locale) })}</p>
      <p className="mt-1 text-sm font-semibold text-ink">{message}</p>
      {children}
    </section>
  )
}

export function CostCard({ cost, settings, locale, d }: { cost: PrimeCost; settings: PrimeSettings; locale: Locale; d: PrimeDict }) {
  const dt = (m: number) => primeMoney(m, locale)
  const tone = cost.level === 'over' ? 'bad' : cost.level === 'near' ? 'warn' : 'ok'
  return (
    <section className={`rounded-xl border p-3 ${tone === 'bad' ? 'border-bad' : tone === 'warn' ? 'border-warn' : 'border-line'} bg-surface`}>
      <h2 className="text-sm font-semibold text-ink-soft">{d.costTitle}</h2>
      <dl className="mt-2 grid gap-1 text-sm">
        <div className="flex justify-between gap-3">
          <dt className="text-muted">{d.costBonus}</dt>
          <dd className="num font-bold">{dt(cost.bonus)}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-muted">{fillText(d.costCharges, { rate: pctLabel(settings.charges_bp) })}</dt>
          <dd className="text-end">
            <span className="num font-bold">{dt(cost.withCharges)}</span>
            <AmountWords amount={cost.withCharges / 1000} locale={locale} />
          </dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-muted">{d.costMargin}</dt>
          <dd className="num">{dt(cost.margin)}</dd>
        </div>
      </dl>
      <p className={`mt-2 text-lg font-extrabold ${tone === 'bad' ? 'text-bad' : tone === 'warn' ? 'text-warn' : 'text-ok'}`}>
        {pctLabel(cost.ratioBp)} {d.costRatio}
      </p>
      <p className="text-xs font-semibold text-ink-soft">{fillText(d.levels[cost.level], { ceiling: pctLabel(settings.ceiling_bp) })}</p>
    </section>
  )
}
