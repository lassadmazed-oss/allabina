import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import { ClientOfferPill } from '@/components/status'
import OfferDuration from '@/components/OfferDuration'
import { btnDanger, btnSmall } from '@/components/ui'
import { withdrawClientOfferAction } from '@/lib/actions/client-offers'
import type { OfferRow } from '@/lib/client-offer-queries'
import { formatDate, formatMoney, ltr } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'

/**
 * عروض الأشغال كما يراها الفريق: المرجع، الديفي، المبلغ، الحالة، ومتى بُعث ومتى جاوب الحريف،
 * وملاحظاته. «اسحب العرض» لمن له قرار المطالب، ما دام الحريف لم يجب.
 */
export default function ClientOffersList({
  offers,
  locale,
  t,
  canWithdraw,
  show,
}: {
  offers: OfferRow[]
  locale: Locale
  t: Dict
  canWithdraw: boolean
  /** ماذا يُكتب بجانب المرجع: الديفي (في صفحة المطلب) أو المطلب والحريف (في صفحة الديفي) */
  show: 'estimate' | 'request'
}) {
  const o = t.clientOffer
  return (
    <ul className="grid gap-3">
      {offers.map((x) => (
        <li key={x.id} className="rounded-lg border border-line px-3 py-2.5 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex flex-wrap items-center gap-2">
              <span className="num font-bold text-brand">{ltr(x.ref)}</span>
              <ClientOfferPill status={x.status} t={t} />
            </span>
            <span className="num font-bold text-gold">{formatMoney(x.amount_ht, locale)}
            <AmountWords amount={x.amount_ht} locale={locale} /></span>
          </div>
          <p className="mt-1 text-xs text-muted">
            {show === 'estimate' && x.version ? (
              <Link href={`/${locale}/admin/devis/${x.version.id}`} className="font-semibold text-brand underline-offset-4 hover:underline">
                {o.estimate} <span className="num">{ltr(`${x.version.estimate?.ref ?? ''} · v${x.version.version_no}`)}</span>
              </Link>
            ) : x.request ? (
              <Link href={`/${locale}/admin/demandes/${x.request.id}#offre`} className="font-semibold text-brand underline-offset-4 hover:underline">
                {o.request} <span className="num">{ltr(x.request.ref)}</span>
                {x.request.citizen ? ` · ${x.request.citizen.full_name}` : ''}
              </Link>
            ) : null}
            {' · '}
            {o.sentOn} {formatDate(x.sent_at)}
            {x.valid_until && (
              <>
                {' · '}
                {o.validUntil} {formatDate(x.valid_until)}
              </>
            )}
            {x.duration_days !== null && (
              <>
                {' · '}
                <OfferDuration days={x.duration_days} advance={x.advance_percent} t={t} inline />
              </>
            )}
            {x.responded_at && (
              <>
                {' · '}
                {o.answeredOn} {formatDate(x.responded_at)}
              </>
            )}
          </p>
          {x.message && <p className="mt-1 text-xs leading-6 text-ink-soft">{x.message}</p>}
          {x.response_note && (
            <p className="mt-2 rounded-md bg-warn-soft px-2 py-1.5 text-sm leading-6 text-ink">
              <span className="block text-xs font-semibold text-warn">{o.clientNote}</span>
              {x.response_note}
            </p>
          )}
          {canWithdraw && x.status === 'sent' && (
            <form action={withdrawClientOfferAction} className="mt-2">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="offer_id" value={x.id} />
              <button type="submit" className={`${btnDanger} ${btnSmall}`}>
                {o.withdraw}
              </button>
            </form>
          )}
        </li>
      ))}
    </ul>
  )
}
