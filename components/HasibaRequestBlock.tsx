import AmountWords from '@/components/AmountWords'
import { hasibaChoiceRows, hasibaQuantityRows } from '@/components/HasibaResult'
import { formatMoney } from '@/lib/format'
import { durationOf, type HasibaSnapshot } from '@/lib/hasiba'
import type { Dict, Locale } from '@/lib/i18n'
import { STAGE_PARTS, isStage } from '@/lib/simulator'

const cell = 'border-b border-line px-2 py-1.5 align-top text-sm'

/**
 * المطلب في الإدارة، كي التقدير جا من «الحاسبة الذكية» (05/12/2026). صاحب المشروع: «نشوف الرقم متاعو حتى في الإدارة …
 * وكي يختار الحريف تسطيباتهم من الكتالوج، دونك الرقم الحقيقي ياخذ بلاصتو في الإدارة». فهنا: اختياراته، الركائز الثلاث
 * بلا أداء وبالأداء، المدّة والكمّيات — وكي عندو تشطيبات من الكاتالوج: الهيكل والتجهيز + تشطيباتو الحقيقية.
 * قراءة برك: الديفي والبوردرو والمتري يقعدو كيما هوما.
 */
export default function HasibaRequestBlock({
  locale,
  t,
  snapshot,
  stage,
  wilayaName,
  choices,
}: {
  locale: Locale
  t: Dict
  snapshot: HasibaSnapshot
  stage: string | null
  wilayaName: string | null
  /** مجموع التشطيبات اللي اختارها من الكاتالوج (لوحة الاختيارات)، بأداء اللوحة */
  choices: { total: number; tax: 'ht' | 'ttc' } | null
}) {
  const r = t.hasibaRequest
  const h = t.hasiba
  const parts = (STAGE_PARTS[stage && isStage(stage) ? stage : 'fini'] as readonly string[]) ?? []
  const rows = (
    [
      ['p1', 'gros_oeuvre'],
      ['p2', 'second_oeuvre'],
      ['p3', 'finitions'],
    ] as const
  ).filter(([, part]) => parts.includes(part))
  const sum = (a: { p1: number; p2: number; p3: number }) => rows.reduce((acc, [k]) => acc + Math.round(a[k] * 1000), 0) / 1000
  const withChoices =
    choices && choices.total > 0 ? Math.round((choices.tax === 'ttc' ? snapshot.ttc.p1 + snapshot.ttc.p2 : snapshot.ht.p1 + snapshot.ht.p2) * 1000 + choices.total * 1000) / 1000 : null
  const taxLabel = (tax: 'ht' | 'ttc') => (tax === 'ttc' ? t.sim.taxTtc : t.sim.taxHt)

  return (
    <div id="request-hasiba" className="mt-4 rounded-xl border border-gold-light bg-gold-soft/40 p-3">
      <p className="text-sm font-bold text-brand-deep">{r.title}</p>
      <dl className="mt-2 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
        {hasibaChoiceRows(snapshot, t, locale, wilayaName).map(([label, value]) => (
          <div key={label} className="flex flex-wrap items-baseline justify-between gap-x-3 border-b border-line/60 py-1">
            <dt className="text-muted">{label}</dt>
            <dd className="font-semibold">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="table-wrap mt-3">
        <table className="w-full">
          <thead>
            <tr>
              <th className={`${cell} text-start text-xs text-muted`}>{h.split}</th>
              <th className={`${cell} text-end text-xs text-muted`}>{t.sim.taxHt}</th>
              <th className={`${cell} text-end text-xs text-muted`}>{t.sim.taxTtc}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([k]) => (
              <tr key={k}>
                <td className={cell}>{h.pillars[k].title}</td>
                <td className={`${cell} text-end`}>
                  <span className="num font-semibold">{formatMoney(snapshot.ht[k], locale)}</span>
                  <AmountWords amount={snapshot.ht[k]} locale={locale} />
                </td>
                <td className={`${cell} text-end`}>
                  <span className="num font-semibold">{formatMoney(snapshot.ttc[k], locale)}</span>
                  <AmountWords amount={snapshot.ttc[k]} locale={locale} />
                </td>
              </tr>
            ))}
            <tr>
              <td className={`${cell} font-bold`}>{t.sim.total}</td>
              <td className={`${cell} text-end`}>
                <span id="request-hasiba-ht" className="num font-extrabold text-brand">
                  {formatMoney(sum(snapshot.ht), locale)}
                </span>
                <AmountWords amount={sum(snapshot.ht)} locale={locale} />
              </td>
              <td className={`${cell} text-end`}>
                <span id="request-hasiba-ttc" className="num font-extrabold text-brand">
                  {formatMoney(sum(snapshot.ttc), locale)}
                </span>
                <AmountWords amount={sum(snapshot.ttc)} locale={locale} />
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <p className="text-xs font-semibold text-muted">{r.months}</p>
          <p className="font-bold">
            <span dir="ltr" className="num">
              {durationOf(snapshot, h).min} – {durationOf(snapshot, h).max}
            </span>{' '}
            {durationOf(snapshot, h).unit}
          </p>
        </div>
        <div>
          <p className="text-xs font-semibold text-muted">{r.quantities}</p>
          <ul className="mt-1 grid gap-0.5 text-xs">
            {hasibaQuantityRows(snapshot, t).map(([label, value, unit]) => (
              <li key={label} className="flex justify-between gap-3">
                <span className="text-ink-soft">{label}</span>
                <span className="font-semibold">
                  <span className="num">{value}</span> {unit}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {parts.includes('finitions') && <p className="mt-3 text-xs leading-6 text-ink-soft">{r.levelNote}</p>}

      {choices && withChoices !== null && (
        <div id="request-hasiba-choices" className="mt-3 grid gap-2 rounded-lg bg-surface px-3 py-2 text-sm sm:grid-cols-2">
          <div>
            <p className="text-xs font-semibold text-muted">
              {r.choicesTotal} ({taxLabel(choices.tax)})
            </p>
            <p className="num font-bold">{formatMoney(choices.total, locale)}</p>
            <AmountWords amount={choices.total} locale={locale} />
          </div>
          <div>
            <p className="text-xs font-semibold text-muted">
              {r.withChoices} ({taxLabel(choices.tax)})
            </p>
            <p className="num font-extrabold text-brand">{formatMoney(withChoices, locale)}</p>
            <AmountWords amount={withChoices} locale={locale} />
          </div>
        </div>
      )}
    </div>
  )
}
