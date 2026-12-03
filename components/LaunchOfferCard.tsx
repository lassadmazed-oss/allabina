import { formatQuantity, ltr } from '@/lib/format'
import type { Dict } from '@/lib/i18n'
import { launchLeft, launchOpen, type LaunchOffer } from '@/lib/partners'

/**
 * عرض الانطلاق كيما «Offre de lancement» في مزاد (03/12/2026): الشروط من «الباكات والأثمان» (نسبة، أشهر، أماكن)،
 * ولا كلمة مكتوبة هنا كان العرض مسكّر. نسبة 100 % = «N أشهر بلاش» — نفس عرض مزاد بالضبط.
 */
export default function LaunchOfferCard({ offer, t, id = 'launch-offer' }: { offer: LaunchOffer; t: Dict; id?: string }) {
  if (!launchOpen(offer)) return null
  const s = t.proSpace
  const months = <span className="num font-extrabold">{formatQuantity(offer.months)}</span>
  const slots = <span className="num font-extrabold">{formatQuantity(offer.slots)}</span>
  return (
    <section id={id} className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <p className="text-xs font-bold tracking-wide text-gold uppercase">{s.launchEyebrow}</p>
      <p className="display mt-1 text-base font-extrabold text-ink sm:text-lg">
        {offer.rate >= 100 ? (
          <>
            {months} {s.freeMonths} {slots} {s.partnersUnit}
          </>
        ) : (
          <>
            <span className="num font-extrabold">{ltr(`−${formatQuantity(offer.rate)} %`)}</span> {s.discountOn} {months} {s.monthsFor} {slots} {s.partnersUnit}
          </>
        )}
      </p>
      <p className="mt-1 text-sm font-semibold text-brand">
        {s.leftA} <span className="num">{formatQuantity(launchLeft(offer))}</span> {s.leftB} <span className="num">{formatQuantity(offer.slots)}</span>
      </p>
      <p className="mt-2 text-xs leading-6 text-muted">{s.launchHow}</p>
    </section>
  )
}
