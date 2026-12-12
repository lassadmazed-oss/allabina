import { notFound } from 'next/navigation'
import PrintButton from '@/components/PrintButton'
import { CardBack, CardFront } from '@/components/carte/CardFace'
import { PageHead, btn } from '@/components/admin/kit'
import { requireStaff } from '@/lib/auth'
import { cardState, cardVerifyUrl } from '@/lib/carte'
import { cardById, cardOfRequest } from '@/lib/carte-queries'
import { fillText, formatDate, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { carteText } from '@/lib/i18n/carte'
import { tunisToday } from '@/lib/sites'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: carteText(toLocale((await params).locale)).admin.print.title }
}

/**
 * «اطبع البطاقة» (القطعة الثانية، 11/12/2026): الوجه والظهر بقياس البطاقة البنكية (85,6 × 54 مم)، بخطّ قصّ منقّط حواليهم،
 * بلغة الحريف. للطابعة متاع البطاقات ولّا للورق ثمّ التغليف. البطاقة الملغاة ما تتطبعش.
 */
export default async function CardPrintPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale: raw, id } = await params
  const locale = toLocale(raw)
  const t = getDict(locale)
  await requireStaff(locale, 'citizens.requests')
  if (!isUuid(id)) notFound()
  // «بطاقاتي المجّانية» (12/12/2026): البطاقة المجّانية ما عندهاش طلب، الـid متاعها هي
  const card = (await cardOfRequest(id)) ?? (await cardById(id))
  if (!card) notFound()
  const gift = card.request_id === null
  const k = carteText(locale).admin
  const cancelled = cardState(card, tunisToday()) === 'cancelled'

  return (
    <>
      <div className="no-print">
        <PageHead
          back={gift ? { href: `/${locale}/admin/cartes?list=gifts`, label: carteText(locale).figs.tabs.gifts } : { href: `/${locale}/admin/cartes/${id}#card-issued`, label: `${k.card.title} ${ltr(card.number)}` }}
          title={`${k.print.title} ${ltr(card.number)}`}
          sub={k.print.hint}
          action={cancelled ? undefined : <PrintButton label={t.estimates.printAction} className={btn('gold', 'sm')} />}
        />
      </div>
      {cancelled ? (
        <p id="card-sheet-cancelled" className="text-sm text-bad">
          {fillText(k.card.cancelled, { date: formatDate(card.cancelled_at), reason: card.cancel_reason ?? '' })}
        </p>
      ) : (
        <div id="card-sheet" className="print-doc bqf-sheet">
          <figure>
            <CardFront locale={card.locale} name={card.holder_name} number={card.number} validUntil={formatDate(card.valid_until)} qr={cardVerifyUrl(card.locale, card.token)} />
            <figcaption>{k.print.front}</figcaption>
          </figure>
          <figure>
            <CardBack locale={card.locale} />
            <figcaption>{k.print.back}</figcaption>
          </figure>
        </div>
      )}
    </>
  )
}
