import { Banner, btnPrimary, btnSmall } from '@/components/ui'
import { requestPackAction } from '@/lib/actions/partners'
import Link from 'next/link'
import { formatDate, formatQuantity } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'
import { packOfferText } from '@/lib/i18n/v4/pack-offer'
import { trialLastDay } from '@/lib/partners'
import type { RenewalState } from '@/lib/partner-queries'

/**
 * تنبيه التجديد في فضاء الشريك — «باش ما نضيّعو حدّ» (صاحب المشروع، 19/11/2026).
 *
 * قبل هذا كان الاشتراك ينتهي في صمت: الشريك يغيب عن الدليل ولا أحد يعلم. الآن يُقال له
 * قبل النهاية بالمهلة المكتوبة في إعدادات الباكات، ويُقال له يوم تنتهي — ومعه زرّ يطلب
 * التجديد. الطلب يصل الفريق كأيّ طلب باك: لا دفع من هنا.
 */
export default function RenewalNotice({ state, locale, t }: { state: RenewalState; locale: Locale; t: Dict }) {
  const { renewal, requested, canRenew, onFree, trial, trialEnded, office } = state
  // «التجربة 3 شهور» (14/12/2026): كلّ نهار «باقيلك N يوم»، وكي توفى «صفحتك متخبّية» — والزرّ يمشي للباكات
  if (trial || trialEnded) {
    const o = packOfferText(locale)
    return (
      <div id="renewal-notice" className="mb-5">
        <Banner tone={trial ? 'warn' : 'bad'}>
          {trial ? (
            <span id="trial-left">
              <b>{o.trialDaysLeft(trial.daysLeft, formatDate(trialLastDay(trial.endsOn)))}</b> · {o.trialShort}
            </span>
          ) : (
            <span id="trial-ended">{office ? o.trialEndedOffice : o.trialEnded}</span>
          )}
        </Banner>
        <div className="mt-2">
          {requested ? (
            <p className="text-sm font-semibold text-ok">{t.partners.renewAsked}</p>
          ) : (
            <Link href={`/${locale}/fournisseur/abonnement/packs`} className={`${btnPrimary} ${btnSmall}`}>
              {o.trialChoose}
            </Link>
          )}
        </div>
      </div>
    )
  }
  if (!renewal) return null
  const p = t.partners

  return (
    <div id="renewal-notice" className="mb-5">
      <Banner tone={renewal.kind === 'soon' ? 'warn' : 'bad'}>
        {renewal.kind === 'soon' ? (
          <>
            {p.renewSoon} <span className="num font-bold">{formatDate(renewal.date)}</span> · {p.renewDaysLeft}: <span className="num font-bold">{formatQuantity(renewal.daysLeft)}</span>
          </>
        ) : (
          <>
            {p.renewEnded} <span className="num font-bold">{formatDate(renewal.date)}</span>. {onFree ? p.renewEndedFree : p.renewEndedNote}
          </>
        )}
      </Banner>
      <div className="mt-2">
        {requested ? (
          <p className="text-sm font-semibold text-ok">{p.renewAsked}</p>
        ) : canRenew ? (
          <form action={requestPackAction}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="pack_code" value={renewal.pack_code} />
            <button type="submit" className={`${btnPrimary} ${btnSmall}`}>
              {p.renewAsk}
            </button>
          </form>
        ) : null}
      </div>
    </div>
  )
}
