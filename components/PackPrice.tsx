import AmountWords from '@/components/AmountWords'
import { formatMoney } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'
import { periodPrice, type Pack } from '@/lib/partners'

/**
 * ثمن الباك كما يراه الشريك (21/11/2026: «باك نتاع شهر وباك نتاع عام وهو يختار»): بالشهر، بالعام، أو
 * الاثنين — حسب ما كتبو صاحب المشروع في «الباكات والأثمان». ثمن العام: المكتوب للباك، وإلّا 12 شهراً
 * (ناقص التخفيض السنوي العامّ إن كُتب). كلّ الأثمان دون أداء.
 */
export default function PackPrice({ pack, annualRate, locale, t, large = false }: { pack: Pack; annualRate: number; locale: Locale; t: Dict; large?: boolean }) {
  const p = t.partners
  const s = t.subs
  if (pack.price_on_request) {
    return (
      <>
        <p className={large ? 'mt-2' : 'mt-1'}>
          <span className={`display font-extrabold text-gold ${large ? 'text-2xl' : 'text-lg'}`}>{p.priceOnRequestTag}</span>
        </p>
        <p className="text-xs text-muted">{p.priceOnRequestNote}</p>
      </>
    )
  }
  const year = pack.sells_annual ? periodPrice(pack, 'year', annualRate) : null
  const twelve = Math.round(pack.monthly_price * 12 * 1000) / 1000
  const big = `num display font-extrabold text-gold ${large ? 'text-3xl' : 'text-2xl'}`
  const unit = large ? 'ms-2 text-sm text-muted' : 'text-xs text-muted'

  return (
    <>
      {pack.sells_monthly ? (
        <>
          <p className={large ? 'mt-2' : 'mt-1'}>
            <span className={big}>{formatMoney(pack.monthly_price, locale)}</span> <span className={unit}>{p.perMonth}</span>
            {/* «أيّ رقم، تحت منه … بلسان القلم» (21/11/2026) */}
            <AmountWords amount={pack.monthly_price} locale={locale} />
          </p>
          {year !== null && (
            <p className="pack-year text-sm text-ink">
              <span className="num font-bold">{formatMoney(year, locale)}</span> <span className="text-xs text-muted">{s.perYear}</span>
              {year < twelve && (
                <span className="ms-2 text-xs text-muted">
                  {s.insteadOf} <span className="num line-through">{formatMoney(twelve, locale)}</span>
                </span>
              )}
              <AmountWords amount={year} locale={locale} />
            </p>
          )}
        </>
      ) : (
        year !== null && (
          <p className={large ? 'mt-2' : 'mt-1'}>
            <span className={big}>{formatMoney(year, locale)}</span> <span className={unit}>{s.perYear}</span>
            <AmountWords amount={year} locale={locale} />
          </p>
        )
      )}
      <p className="text-xs text-muted">{t.sim.taxHt}</p>
    </>
  )
}
