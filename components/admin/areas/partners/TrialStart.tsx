import { btn } from '@/components/admin/kit'
import { startTrialAction } from '@/lib/actions/partners'
import type { Locale } from '@/lib/i18n'
import { packOfferText } from '@/lib/i18n/v4/pack-offer'

/**
 * «التجربة 3 شهور ببلاش» (Saif 14/12/2026): زرّ الفريق — في «اقبل الباك» متاع ملفّ الشركة، وفي طلب التجربة متاع
 * «الاشتراكات». ضغطة وحدة: الحساب يتفعّل كان يستنّى، الصفحة تتنشر، والتجربة تبدا اليوم بلا فاتورة.
 * `asked`: الشركة طلبت التجربة بنفسها (تتلوّن وتجي الأولى).
 */
export default function TrialStart({
  locale,
  supplierId,
  pending,
  months,
  asked,
  back,
}: {
  locale: Locale
  supplierId: string
  pending: boolean
  months: number
  asked: boolean
  back: string
}) {
  const o = packOfferText(locale)
  return (
    <form action={startTrialAction} id={`trial-${supplierId}`} className={`grid gap-2 rounded-xl border p-3 ${asked ? 'border-[#f2d77e] bg-[#fff8e1]' : 'border-line bg-surface'}`}>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="supplier_id" value={supplierId} />
      <input type="hidden" name="back" value={back} />
      <p className="text-sm font-bold text-ink">
        {o.trialTitle(months)}
        {asked ? <span className="ms-2 rounded-full bg-[#f2d77e] px-2 py-0.5 text-xs">{o.trialAsked}</span> : null}
      </p>
      <p className="text-xs leading-6 text-ink-soft">{o.trialTeamHint(months)}</p>
      <button type="submit" className={btn(asked ? 'gold' : 'line', 'sm')}>
        {pending ? o.trialActivateStart : o.trialStart}
      </button>
    </form>
  )
}
