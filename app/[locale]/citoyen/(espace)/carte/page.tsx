import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import { CardFront, QrCode } from '@/components/carte/CardFace'
import { Flash } from '@/components/espaces/kit'
import { Pill, btnGhost, btnPrimary } from '@/components/ui'
import { requireCitizen } from '@/lib/auth'
import { CARD_PRICE_TTC, CARD_STATE_TONE, cardState, cardVerifyUrl } from '@/lib/carte'
import { latestCardOf } from '@/lib/carte-queries'
import { currencyLabel, fillText, formatDate, formatMoney, formatNumber, ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { carteText } from '@/lib/i18n/carte'
import { tunisToday } from '@/lib/sites'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: carteText(toLocale((await params).locale)).mine.title }
}

/**
 * «بطاقتي» (القطعة الثانية من «بطاقة اللّبنة»، 11/12/2026): البطاقة مرسومة باسم الحريف ورقمها، ورمز QR كبير يمسحو
 * الشريك من التليفون، ونهار الخلاص. انتهات ولّا تلغات: تضعف، والجملة تقول علاش. ما عندوش: «اطلب البطاقة» (ولّا «طلبك
 * وصل» كي يكون عندو طلب مفتوح). القراءة بحساب الجلسة برك.
 */
export default async function MyCardPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const c = carteText(locale)
  const m = c.mine
  const session = await requireCitizen(locale)
  const today = tunisToday()
  const [card, { data: open }] = await Promise.all([
    latestCardOf(session.citizenId, today),
    sb().from('card_requests').select('id').eq('citizen_id', session.citizenId).neq('status', 'closed').limit(1).maybeSingle(),
  ])
  const state = card ? cardState(card, today) : null
  const ask = `/${locale}/carte-labina/demande`
  const partners = `/${locale}/carte-labina#bq-partners`

  return (
    <div className="bqm" id="bq-mine">
      <header className="cx-head">
        <h1>{m.title}</h1>
      </header>
      <Flash ok={sp.ok} err={sp.err} t={t} />

      {card && state ? (
        <div className="bqm-grid">
          <CardFront locale={locale} name={card.holder_name} number={card.number} validUntil={formatDate(card.valid_until)} qr={cardVerifyUrl(card.locale, card.token)} dim={state !== 'active'} />
          <section className="bqm-side" aria-label={c.admin.card.title}>
            <p className="bqm-state">
              <Pill tone={CARD_STATE_TONE[state]}>{c.admin.card.states[state]}</Pill>
              <span className="num">{ltr(card.number)}</span>
            </p>
            {state === 'active' ? (
              <>
                <p className="bqm-lead">{m.lead}</p>
                <figure className="bqm-qr" id="bq-mine-qr">
                  <QrCode value={cardVerifyUrl(card.locale, card.token)} label={m.scanTitle} />
                  <figcaption>{m.scanHint}</figcaption>
                </figure>
                <p className="bqm-paid">
                  {fillText(m.paid, { amount: formatMoney(card.price_ttc, locale), date: formatDate(card.paid_on) })}{' '}
                  {c.admin.card.validUntil}: <b>{formatDate(card.valid_until)}</b>
                </p>
              </>
            ) : (
              <p className="bqm-lead">{fillText(state === 'expired' ? m.expired : m.cancelled, { number: ltr(card.number), date: formatDate(card.valid_until) })}</p>
            )}
            <p className="bqm-acts">
              {state !== 'active' && !open ? (
                <Link href={ask} className={btnPrimary}>
                  {m.ask}
                </Link>
              ) : null}
              {state !== 'active' && open ? <span className="bqm-lead">{m.pending}</span> : null}
              <Link href={partners} className={btnGhost}>
                {m.partners}
              </Link>
            </p>
          </section>
        </div>
      ) : (
        <section className="bqm-none" id="bq-mine-none">
          <h2>{m.noneTitle}</h2>
          <p className="bqm-lead">{m.noneText}</p>
          <p className="bqm-price">
            <b className="num">
              {formatNumber(CARD_PRICE_TTC)} {currencyLabel(locale)}
            </b>{' '}
            {c.pub.ttc} · {c.pub.perYear}
            <AmountWords amount={CARD_PRICE_TTC} locale={locale} className="text-xs" />
          </p>
          <p className="bqm-acts">
            {open ? (
              <span className="bqm-lead">{m.pending}</span>
            ) : (
              <Link href={ask} className={btnPrimary}>
                {m.ask}
              </Link>
            )}
            <Link href={partners} className={btnGhost}>
              {m.partners}
            </Link>
          </p>
        </section>
      )}
    </div>
  )
}
