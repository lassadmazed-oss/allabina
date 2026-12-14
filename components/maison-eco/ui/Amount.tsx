// The ONE way an amount is shown on the Maison Éco screens (agent 1, 14/12/2026). Owner: every price is HT and
// logistics is not included. So an amount never appears with a bare «د.ت»:
// - a main amount (hero «من …», 690/m², totals, summary, done) gets the chip «HT · بلا لوجستيك» (PRICE_EXCL_TAG);
// - a smaller amount (monthly, schedule rows) gets «د.ت HT» (CURRENCY_HT, the same words as formatHT).
// Strings inside sentences use texts.ts (orMonthly, saved), built on CURRENCY_HT. tests/maison-eco-ui.test.ts checks
// that every amount the screens render is followed by «HT».

import { money } from './data'
import type { MeTexts } from './texts'

export type AmountUnit = 'total' | 'month' | 'm2'

export default function Amount({
  n,
  t,
  unit = 'total',
  main = false,
  sign = '',
  className = '',
}: {
  n: number
  t: MeTexts
  unit?: AmountUnit
  /** a main amount: plain currency + the «HT · بلا لوجستيك» chip */
  main?: boolean
  /** «+» / «−» in front (fees, savings) */
  sign?: string
  className?: string
}) {
  const cur = main
    ? unit === 'm2'
      ? t.curM2
      : t.cur
    : unit === 'month'
      ? t.perMonth
      : unit === 'm2'
        ? t.perM2
        : t.dt
  return (
    <span className={`me2-amt ${className}`}>
      <b dir="ltr">
        {sign}
        {money(n)}
      </b>{' '}
      <small>{cur}</small>
      {main && (
        <>
          {' '}
          <em className="me2-tag">{t.exclTag}</em>
        </>
      )}
    </span>
  )
}
