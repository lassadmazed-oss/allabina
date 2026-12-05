import AmountWords from '@/components/AmountWords'
import { formatMoney } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'
import { yearSaving } from '@/lib/partner-page'
import { periodPrice, type Pack, type Period } from '@/lib/partners'

/**
 * ثمن الباك في «صفحتي للعموم» (05/12/2026): طريقة وحدة في المرّة — بالشهر ولّا بالعام، حسب الزرّ اللي فوق
 * البطاقات. `PackPrice` يكتب الزوز مع بعضهم؛ هنا الشريك يبدّل ويقارن.
 *
 * ثمن العام: المكتوب للباك في الإدارة، وإلّا 12 شهر (ناقص التخفيض السنوي العامّ إن كُتب). «عوض …» يتكتب
 * كان وقت العام أرخص فعلاً من 12 شهر: ما نكتبوش تخفيض ما هوش موجود. الكلّ دون أداء.
 */
export default function PackChoicePrice({ pack, period, annualRate, locale, t }: { pack: Pack; period: Period; annualRate: number; locale: Locale; t: Dict }) {
  const k = t.safhati.packs
  const price = periodPrice(pack, period, annualRate)
  const twelve = Math.round(pack.monthly_price * 12 * 1000) / 1000
  return (
    <>
      <p>
        <span className="num display text-2xl font-extrabold text-ink">{formatMoney(price, locale)}</span> <span className="text-xs text-muted">{period === 'year' ? k.perYear : k.perMonth}</span>
      </p>
      {/* «أيّ رقم، تحت منه … بلسان القلم» (21/11/2026) */}
      <AmountWords amount={price} locale={locale} />
      {period === 'year' && yearSaving(pack.monthly_price, price) > 0 && (
        <p className="text-xs text-muted">
          {k.instead} <span className="num line-through">{formatMoney(twelve, locale)}</span>
        </p>
      )}
      <p className="text-[11px] text-muted">{k.ht}</p>
    </>
  )
}
