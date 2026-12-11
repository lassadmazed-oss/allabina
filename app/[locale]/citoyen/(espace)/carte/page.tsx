import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import { CardFront, QrCode } from '@/components/carte/CardFace'
import { Flash } from '@/components/espaces/kit'
import { Pill, btnGhost, btnPrimary } from '@/components/ui'
import { decideCardUseAction, requestCardRenewalAction } from '@/lib/actions/carte'
import { requireCitizen } from '@/lib/auth'
import { CARD_PRICE_TTC, CARD_STATE_TONE, CARD_USE_TONE, cardDiscountLabel, cardPaidBack, cardRenewable, cardState, cardUseSplit, cardVerifyUrl, savedTotal } from '@/lib/carte'
import { latestCardOf, usesOfCitizen } from '@/lib/carte-queries'
import { currencyLabel, fillText, formatDate, formatMoney, formatNumber, isolate, ltr } from '@/lib/format'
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
 *
 * القطعة الثالثة (نفس النهار): الشراءات اللي سجّلها الشركاء الفوق، «أكّد» ولّا «موش أنا» (هي اللي يلزمها جواب)، وتحت
 * البطاقة عدّاد «وفّرت حتّى توّا» (المأكّد برك) وقائمة الشراءات بالبطاقة.
 *
 * القطعة الرابعة: جنب العدّاد «البطاقة كلّفتك» (سومها)، و«البطاقة رجّعت سومها» كي التوفير المأكّد يوصلو.
 *
 * التجديد (11/12/2026): من 30 يوم قبل ما توفى (وبعد ما وفات)، الفوق «بطاقتك توفى نهار …» و«نحبّ نجدّد» (#bq-renew)؛
 * الطلب يوصل للفريق، اللي يقبض الكاش ويمدّ نفس البطاقة عام. الملغاة: «اطلب البطاقة» كيما قبل.
 */
export default async function MyCardPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const c = carteText(locale)
  const m = c.mine
  const session = await requireCitizen(locale)
  const today = tunisToday()
  const [card, { data: open }, uses] = await Promise.all([
    latestCardOf(session.citizenId, today),
    sb().from('card_requests').select('id').eq('citizen_id', session.citizenId).neq('status', 'closed').limit(1).maybeSingle(),
    usesOfCitizen(session.citizenId),
  ])
  const u = c.uses
  const pending = uses.filter((x) => x.status === 'pending')
  const saved = savedTotal(uses)
  // القطعة الرابعة: «البطاقة كلّفتك» بسوم البطاقة اللي خلّصها، و«رجّعت سومها» كي التوفير المأكّد يوصلو
  const price = card ? Number(card.price_ttc) : CARD_PRICE_TTC
  // بالفرنسي فراغ رقيق قبل «:» («économisé :»)
  const colon = locale === 'fr' ? '\u202F:' : ':'
  const state = card ? cardState(card, today) : null
  const renewable = card ? cardRenewable(card, today) : false
  const ask = `/${locale}/carte-labina/demande`
  const partners = `/${locale}/carte-labina#bq-partners`

  return (
    <div className="bqm" id="bq-mine">
      <header className="cx-head">
        <h1>{m.title}</h1>
      </header>
      <Flash ok={sp.ok} err={sp.err} t={t} />

      {pending.length > 0 && (
        <section id="bq-pending" className="bqu-pending" aria-labelledby="bq-pending-t">
          <h2 id="bq-pending-t">{u.pendingTitle}</h2>
          {pending.map((x) => {
            const split = cardUseSplit(x.amount, x.discount_percent)
            return (
              <article key={x.id} className="bqu-item">
                <p className="bqu-lead">
                  {fillText(u.pendingLead, { company: isolate(x.supplier_name), number: ltr(x.number) })} <span className="bqu-date">{formatDate(x.created_at)}</span>
                </p>
                <dl className="bqu-nums">
                  <div>
                    <dt>{u.amount}</dt>
                    <dd>
                      <span className="num">{formatMoney(split.amount, locale)}</span>
                      <AmountWords amount={split.amount} locale={locale} className="text-xs" />
                    </dd>
                  </div>
                  <div>
                    <dt>
                      {u.saving} {cardDiscountLabel(x.discount_percent)}
                    </dt>
                    <dd>
                      <span className="num">{formatMoney(split.saving, locale)}</span>
                      <AmountWords amount={split.saving} locale={locale} className="text-xs" />
                    </dd>
                  </div>
                  <div>
                    <dt>{u.toPay}</dt>
                    <dd>
                      <span className="num">{formatMoney(split.toPay, locale)}</span>
                      <AmountWords amount={split.toPay} locale={locale} className="text-xs" />
                    </dd>
                  </div>
                </dl>
                <div className="bqu-acts">
                  <form action={decideCardUseAction}>
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="id" value={x.id} />
                    <input type="hidden" name="decision" value="confirmed" />
                    <button type="submit" className={btnPrimary}>
                      {u.confirm}
                    </button>
                  </form>
                  <form action={decideCardUseAction}>
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="id" value={x.id} />
                    <input type="hidden" name="decision" value="refused" />
                    <button type="submit" className={btnGhost}>
                      {u.refuse}
                    </button>
                  </form>
                </div>
              </article>
            )
          })}
        </section>
      )}

      {card && renewable ? (
        <section id="bq-renew" className="bqm-renew" aria-labelledby="bq-renew-t">
          <p id="bq-renew-t" className="bqm-renew-lead">
            {fillText(state === 'expired' ? m.renewExpired : m.renewSoon, { date: formatDate(card.valid_until) })}
          </p>
          {open ? (
            <p className="bqm-lead">{m.renewPending}</p>
          ) : (
            <form action={requestCardRenewalAction} className="bqm-renew-form">
              <input type="hidden" name="locale" value={locale} />
              <button type="submit" className={btnPrimary}>
                {m.renewAsk}
              </button>
              <span className="bqm-renew-price">
                {fillText(m.renewPrice, { price: formatMoney(CARD_PRICE_TTC, locale) })}
                <AmountWords amount={CARD_PRICE_TTC} locale={locale} className="text-xs" />
              </span>
            </form>
          )}
        </section>
      ) : null}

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
              {state === 'cancelled' && !open ? (
                <Link href={ask} className={btnPrimary}>
                  {m.ask}
                </Link>
              ) : null}
              {state === 'cancelled' && open ? <span className="bqm-lead">{m.pending}</span> : null}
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

      {uses.length > 0 && (
        <section id="bq-uses" className="bqu" aria-labelledby="bq-uses-t">
          <div className="bqu-head">
            <h2 id="bq-uses-t">{u.title}</h2>
            <div className="bqu-sums">
              <p className="bqu-saved">
                {u.saved}
                {colon} <b className="num">{formatMoney(saved, locale)}</b>
                <AmountWords amount={saved} locale={locale} className="text-xs" />
                <small>{u.savedHint}</small>
              </p>
              <p className="bqu-cost" id="bq-cost">
                {u.cost}
                {colon} <b className="num">{formatMoney(price, locale)}</b>
                <AmountWords amount={price} locale={locale} className="text-xs" />
                {cardPaidBack(saved, price) && (
                  <span className="bqu-back" id="bq-paid-back">
                    {u.paidBack}
                  </span>
                )}
              </p>
            </div>
          </div>
          <ul className="bqu-list">
            {uses.map((x) => (
              <li key={x.id}>
                <span className="bqu-who">
                  <b dir="auto">{x.supplier_name}</b>
                  <small>
                    {formatDate(x.created_at)} · {ltr(x.number)}
                  </small>
                </span>
                <span className="bqu-money">
                  <span className="num">{formatMoney(x.amount, locale)}</span>
                  <AmountWords amount={x.amount} locale={locale} className="text-xs" />
                </span>
                <span className="bqu-money">
                  <span className="num">
                    {cardDiscountLabel(x.discount_percent)} · {formatMoney(x.saving, locale)}
                  </span>
                  <AmountWords amount={x.saving} locale={locale} className="text-xs" />
                </span>
                <Pill tone={CARD_USE_TONE[x.status]}>{u.statuses[x.status]}</Pill>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
