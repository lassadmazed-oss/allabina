'use client'

import { useId, type ReactNode } from 'react'
import { amountWords } from '@/lib/amount-words'
import { facilitePlan, faciliteToParam, fullCash, toHt, type FaciliteChoice, type FaciliteSettings } from '@/lib/facilite'
import { formatNumber } from '@/lib/format'
import { FACILITE_TEXTS } from '@/lib/i18n/facilite'
import '@/styles/facilite.css'

/**
 * «الخلاص بالتقسيط» (سيف 22/12/2026: «اعتبارها سيميلاتور نتاع بنك … يعرف هو قداش مش يدفع الاول وقداش كل شهر»): الدفعة
 * الأولى والمدّة أزرار (مدّة وحدة = بلا أزرار، مكتوبة تحت)، وتحتهم قدّاش يدفع كي يمضي وقدّاش كلّ شهر، ثمّ السومين والفرق بينهم. نفس المكوّن في نافذة الدار
 * بالبلوك وفي «كيفاش تخلّص؟» متاع الحاسبة. الحساب من lib/facilite.ts، نفسو في الخادم كي يتبعث المطلب.
 * المبالغ بالأداء (اللي يخرج من جيبو)، وبلا أداء مكتوب صغير بجنب السوم.
 */
export default function FacilitePanel({
  locale,
  cash,
  vat,
  settings,
  value,
  onChange,
  tone = 'light',
  more,
}: {
  locale: 'ar' | 'fr'
  /** السوم العادي بالأداء، بالدينار الصحيح */
  cash: number
  vat: number
  settings: FaciliteSettings
  value: FaciliteChoice
  onChange: (next: FaciliteChoice) => void
  tone?: 'light' | 'dark'
  /** سطور زايدة تحت السومين: اللي يقعد بالخلاص العادي (التشطيبات، المسبح) */
  more?: ReactNode
}) {
  const id = useId()
  const t = FACILITE_TEXTS[locale]
  const plan = facilitePlan(cash, value, settings.yearlyRate)
  if (!plan) return null
  const full = fullCash(plan.cash, settings)

  const cur = locale === 'fr' ? 'DT' : 'د.ت'
  const words = (n: number) => <span className="ds-words fac-words">{amountWords(n, locale)}</span>
  const amount = (n: number) => (
    <b>
      <bdi dir="ltr">{formatNumber(n)}</bdi> <small>{cur}</small>
    </b>
  )
  const chips = (name: 'down' | 'months', options: number[], label: (n: number) => string) => (
    <fieldset className="fac-set">
      <legend>{name === 'down' ? t.downTitle : t.timeTitle}</legend>
      <div className="fac-chips">
        {options.map((n) => (
          <label key={n} className="fac-chip">
            <input type="radio" name={`${id}-${name}`} value={n} checked={value[name] === n} onChange={() => onChange({ ...value, [name]: n })} />
            <span>{label(n)}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )

  return (
    <div className={`fac fac--${tone}`} data-fac={faciliteToParam(value)}>
      <div className="fac-side">
        {/* دفعة وحدة (30 % برك، سيف 24/12/2026): بلا زرّ وحيد، الدفعة مكتوبة تحت */}
        {settings.downs.length > 1 && chips('down', settings.downs, (n) => `\u2066${n}\u00a0%\u2069`)}
        {settings.months.length > 1 && chips('months', settings.months, t.time)}
        <div className="fac-main" aria-live="polite">
          <p>
            <span>{t.advance(plan.down)}</span>
            {amount(plan.advance)}
            {words(plan.advance)}
          </p>
          <p className="is-month">
            <span>{t.monthly}</span>
            {amount(plan.monthly)}
            {words(plan.monthly)}
          </p>
        </div>
        <p className="fac-fine">{t.months(plan.months)}</p>
      </div>
      <div className="fac-side">
        <ul className="fac-rows">
          <li>
            <span>
              {plan.extra === 0 ? t.same : t.cashPrice} <small>{t.ttc}</small>
            </span>
            {amount(plan.cash)}
            {words(plan.cash)}
            <small className="fac-ht">
              <bdi dir="ltr">{formatNumber(toHt(plan.cash, vat))}</bdi> {cur} {t.ht}
            </small>
          </li>
          {plan.extra !== 0 && (
            <>
              <li>
                <span>
                  {t.total} <small>{t.ttc}</small>
                </span>
                {amount(plan.total)}
                {words(plan.total)}
              </li>
              <li>
                <span>{t.extra}</span>
                {amount(plan.extra)}
                {words(plan.extra)}
              </li>
            </>
          )}
          {full !== null && (
            <li className="fac-kash">
              <span>
                {t.fullCash(settings.cashOff)} <small>{t.ttc}</small>
              </span>
              {amount(full)}
              {words(full)}
            </li>
          )}
          {more}
        </ul>
        <p className="fac-fine">
          {settings.yearlyRate > 0 ? t.rate(settings.yearlyRate) : t.free}{' '}
          {t.scope}
        </p>
        <p className="fac-fine">{t.note}</p>
      </div>
    </div>
  )
}
