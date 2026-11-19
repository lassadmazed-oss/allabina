import { Banner, btnPrimary, btnSmall } from '@/components/ui'
import { requestPackAction } from '@/lib/actions/partners'
import { formatDate, formatQuantity } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'
import type { RenewalState } from '@/lib/partner-queries'

/**
 * تنبيه التجديد في فضاء الشريك — «باش ما نضيّعو حدّ» (صاحب المشروع، 19/11/2026).
 *
 * قبل هذا كان الاشتراك ينتهي في صمت: الشريك يغيب عن الدليل ولا أحد يعلم. الآن يُقال له
 * قبل النهاية بالمهلة المكتوبة في إعدادات الباكات، ويُقال له يوم تنتهي — ومعه زرّ يطلب
 * التجديد. الطلب يصل الفريق كأيّ طلب باك: لا دفع من هنا.
 */
export default function RenewalNotice({ state, locale, t }: { state: RenewalState; locale: Locale; t: Dict }) {
  const { renewal, requested, canRenew, onFree } = state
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
