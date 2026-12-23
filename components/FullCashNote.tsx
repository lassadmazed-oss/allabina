import { amountWords } from '@/lib/amount-words'
import { fullCash, type FaciliteSettings } from '@/lib/facilite'
import { formatNumber } from '@/lib/format'
import { FACILITE_TEXTS } from '@/lib/i18n/facilite'
import '@/styles/facilite.css'

/**
 * «الكلّ كاش مرّة وحدة، تنقيص 5 %» (سيف 23/12/2026: «add remise 5% for full payment كاش»): سطر تحت «الخلاص العادي»، في سؤال
 * الخلاص متاع الحاسبة، في «كيفاش نخلّص؟» وفي نافذة الدار. نفس السوم اللي يتقسّط (الأشغال الكبرى والنصف جاهز، بالأداء)
 * ناقص النسبة. في «بالتقسيط» نفس السطر داخل FacilitePanel. الإدارة حطّت 0 ← ما يبان شيء.
 */
export default function FullCashNote({ locale, price, settings, tone = 'light', id }: { locale: 'ar' | 'fr'; price: number; settings: FaciliteSettings; tone?: 'light' | 'dark'; id?: string }) {
  const full = fullCash(price, settings)
  if (full === null) return null
  const t = FACILITE_TEXTS[locale]
  return (
    <div className={`fac-full fac-full--${tone}`} id={id}>
      <span>
        {t.fullCash(settings.cashOff)} <small>{t.ttc}</small>
      </span>
      <b>
        <bdi dir="ltr">{formatNumber(full)}</bdi> <small>{locale === 'fr' ? 'DT' : 'د.ت'}</small>
      </b>
      <span className="ds-words fac-words">{amountWords(full, locale)}</span>
      <small className="fac-full-was">{t.insteadOf(formatNumber(price))}</small>
      <small className="fac-full-scope">{t.fullCashScope}</small>
    </div>
  )
}
