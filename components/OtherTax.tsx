import AmountWords from '@/components/AmountWords'
import { formatMoney, formatPercent } from '@/lib/format'
import type { Locale } from '@/lib/i18n'
import { otherTax } from '@/lib/other-tax'

/**
 * المبلغ بالأساس الآخر (30/11/2026، سيف: «الأسوام بتاع المتر المربّع … نعطيوها HT وTTC باش يفضوا»): المحاكي يحسب
 * دون أداء (ولّا بالأداء، حسب إعدادو)، وتحت كلّ رقم يبان نفس الرقم بالأساس الآخر، بنسبة الأداء متاع الإدارة، وبحروفو.
 */

export default function OtherTax({
  amount,
  mode,
  vatRate,
  locale,
  labels,
  suffix,
  id,
  className = 'mt-1 text-xs text-muted',
  exact,
}: {
  amount: number
  mode: 'ht' | 'ttc'
  vatRate: number
  locale: Locale
  labels: { taxHt: string; taxTtc: string; vatRate: string }
  /** بعد الرقم: «للمتر المربّع»… */
  suffix?: string
  id?: string
  className?: string
  /**
   * الرقم بالأساس الآخر كي يكون محسوب من قبل (الحاسبة الذكية: مجموع ركائزها بالأداء وبلاش، أوديت 05/12/2026) —
   * التحويل من المجموع يطلع بفرق مليم على الطباعة والإدارة
   */
  exact?: number
}) {
  const other = exact ?? otherTax(amount, mode, vatRate)
  return (
    <div id={id} className={className} data-other-tax={mode === 'ht' ? 'ttc' : 'ht'}>
      <p>
        {mode === 'ht' ? labels.taxTtc : labels.taxHt} ({labels.vatRate} <span className="num">{formatPercent(vatRate)}</span>):{' '}
        <span className="num font-semibold text-ink">{formatMoney(other, locale)}</span>
        {suffix && ` ${suffix}`}
      </p>
      <AmountWords amount={other} locale={locale} />
    </div>
  )
}
