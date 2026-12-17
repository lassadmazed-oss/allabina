import Link from 'next/link'
import { redirect } from 'next/navigation'
import AmountWords from '@/components/AmountWords'
import { CardFront, CardPreview, QrCode } from '@/components/carte/CardFace'
import CardPartnersList, { type CardPartnerRow } from '@/components/carte/CardPartnersList'
import { Ai, type AiName } from '@/components/espaces/Ai'
import { Flash } from '@/components/espaces/kit'
import { Sheet, SheetOpen } from '@/components/espaces/Sheet'
import { Pill, btnGhost, btnPrimary } from '@/components/ui'
import { decideCardUseAction, requestCardAction, requestCardRenewalAction } from '@/lib/actions/carte'
import { requireCitizen } from '@/lib/auth'
import { CARD_MONTHS, CARD_PRICE_TTC, CARD_STATE_TONE, CARD_USE_TONE, cardDiscountLabel, cardPaidBack, cardRenewable, cardState, cardUseSplit, cardVerifyUrl, savedTotal } from '@/lib/carte'
import { cardPartners } from '@/lib/carte-partners'
import { getCardOpenFresh, latestCardOf, usesOfCitizen } from '@/lib/carte-queries'
import { displayPhone } from '@/lib/citizens'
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
 *
 * Saif 11/12/2026 («make a better design in the space, both buttons open popups inside the same workspace»): بلا
 * بطاقة، البطاقة مرسومة باسمو (بلا رقم)، الشعار، ثلاث نقاط بإيكونات والسوم. «اطلب البطاقة» و«شوف الشركاء والتخفيضات»
 * يحلّو نوافذ (Sheet) في نفس الصفحة، في الحالات الكلّ: الطلب يتبعث من النافذة ويرجع لـ«بطاقتي» بالجواب الفوق.
 */
const ASK_SHEET = 'bq-ask-sheet'
const PARTNERS_SHEET = 'bq-partners-sheet'
const PERK_ICONS: readonly AiName[] = ['handshake', 'stopwatch', 'wallet']
export default async function MyCardPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const c = carteText(locale)
  const m = c.mine
  const session = await requireCitizen(locale)
  const today = tunisToday()
  const [card, { data: open }, uses, partnerList, { data: me }, cardOpen] = await Promise.all([
    latestCardOf(session.citizenId, today),
    sb().from('card_requests').select('id').eq('citizen_id', session.citizenId).neq('status', 'closed').limit(1).maybeSingle(),
    usesOfCitizen(session.citizenId),
    cardPartners(locale),
    sb().from('citizens').select('full_name, phone').eq('id', session.citizenId).maybeSingle(),
    getCardOpenFresh(),
  ])
  // Saif 17/12/2026: البطاقة مخبّية حتّى يكثرو الشركاء — اللي ما عندوش بطاقة ولا طلب يرجع لـ«مشروعي»
  if (!cardOpen && !card && !open) redirect(`/${locale}/citoyen`)
  const partnerRows: CardPartnerRow[] = partnerList.map((p) => ({
    slug: p.slug,
    name: p.name,
    trade: p.trade,
    icon: p.icon,
    place: p.place,
    off: cardDiscountLabel(p.discount),
    terms: p.terms,
    example: p.example,
    // «مثال» موش شريك حقيقي: بلا «كلّمو»
    phone: p.phone && !p.example ? { label: displayPhone(p.phone), href: `tel:${p.phone}` } : null,
  }))
  const u = c.uses
  const pending = uses.filter((x) => x.status === 'pending')
  const saved = savedTotal(uses)
  // القطعة الرابعة: «البطاقة كلّفتك» بسوم البطاقة اللي خلّصها، و«رجّعت سومها» كي التوفير المأكّد يوصلو
  const price = card ? Number(card.price_ttc) : CARD_PRICE_TTC
  // بالفرنسي فراغ رقيق قبل «:» («économisé :»)
  const colon = locale === 'fr' ? '\u202F:' : ':'
  const state = card ? cardState(card, today) : null
  const renewable = card ? cardRenewable(card, today) : false
  // نافذة الطلب: ما عندوش بطاقة (ولّا ملغاة) وما عندوش طلب مفتوح
  const canAsk = (!card || state === 'cancelled') && !open
  const close = t.v4espaces.frame.close
  const partnersButton = (
    <SheetOpen target={PARTNERS_SHEET} className={btnGhost} id="bq-partners-open">
      {m.partners}
      {partnerRows.length > 0 && <span className="bqn-count num">{partnerRows.length}</span>}
    </SheetOpen>
  )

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
                  <AmountWords amount={card.price_ttc} locale={locale} className="text-xs" />
                </p>
              </>
            ) : (
              <p className="bqm-lead">{fillText(state === 'expired' ? m.expired : m.cancelled, { number: ltr(card.number), date: formatDate(card.valid_until) })}</p>
            )}
            <p className="bqm-acts">
              {canAsk ? (
                <SheetOpen target={ASK_SHEET} className={btnPrimary} id="bq-ask-open">
                  {m.ask}
                </SheetOpen>
              ) : null}
              {state === 'cancelled' && open ? <span className="bqm-lead">{m.pending}</span> : null}
              {partnersButton}
            </p>
          </section>
        </div>
      ) : (
        <section className="bqn" id="bq-mine-none" aria-labelledby="bq-none-t">
          <CardPreview locale={locale} name={me?.full_name ?? ''} note={m.preview} />
          <div className="bqn-side">
            <p className="bqn-kicker">{m.noneTitle}</p>
            <h2 id="bq-none-t" className="bqn-title">
              {c.slogan1} <span>{c.slogan2}</span>
            </h2>
            <ul className="bqn-perks">
              {m.perks.map((p, k) => (
                <li key={p.t}>
                  <Ai name={PERK_ICONS[k] ?? 'handshake'} size={40} />
                  <span>
                    <b>{p.t}</b>
                    <small>{p.d}</small>
                  </span>
                </li>
              ))}
            </ul>
            <p className="bqn-price" id="bq-none-price">
              <b className="num">
                {formatNumber(CARD_PRICE_TTC)} {currencyLabel(locale)}
              </b>
              <span>
                {c.pub.ttc} · {c.pub.perYear}
              </span>
              <AmountWords amount={CARD_PRICE_TTC} locale={locale} className="text-xs" />
            </p>
            <p className="bqm-acts">
              {open ? (
                <span className="bqn-pending" id="bq-none-pending">
                  {m.pending}
                </span>
              ) : (
                <SheetOpen target={ASK_SHEET} className={btnPrimary} id="bq-ask-open">
                  {m.ask}
                </SheetOpen>
              )}
              {partnersButton}
            </p>
          </div>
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

      {canAsk && (
        <Sheet id={ASK_SHEET} title={c.ask.title} closeLabel={close}>
          <form action={requestCardAction} className="bqs-ask" id="bq-ask-form">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="from" value="space" />
            <p className="bqm-lead">{c.ask.lead}</p>
            <dl className="bqs-rows">
              <div>
                <dt>{c.ask.card}</dt>
                <dd>{c.name}</dd>
              </div>
              <div>
                <dt>{c.ask.price}</dt>
                <dd>
                  <span className="num">
                    {formatNumber(CARD_PRICE_TTC)} {currencyLabel(locale)}
                  </span>{' '}
                  {c.pub.ttc}
                  <AmountWords amount={CARD_PRICE_TTC} locale={locale} className="text-xs" />
                </dd>
              </div>
              <div>
                <dt>{c.ask.valid}</dt>
                <dd>{fillText(c.ask.validValue, { n: CARD_MONTHS })}</dd>
              </div>
              <div>
                <dt>{c.ask.pay}</dt>
                <dd>{c.ask.payValue}</dd>
              </div>
              {me?.phone ? (
                <div>
                  <dt>{c.ask.callOn}</dt>
                  <dd className="num" dir="ltr">
                    {displayPhone(me.phone as string)}
                  </dd>
                </div>
              ) : null}
            </dl>
            <p className="bqs-hint">
              {c.ask.wrongPhone}{' '}
              <Link href={`/${locale}/citoyen/profil`}>{c.ask.settings}</Link>
            </p>
            <button type="submit" className={`${btnPrimary} bqs-send`} id="bq-ask-send">
              {c.ask.send}
            </button>
          </form>
        </Sheet>
      )}

      <Sheet id={PARTNERS_SHEET} title={c.pub.partnersTitle} kicker={partnerRows.length > 0 ? fillText(c.pub.partnersCount, { n: partnerRows.length }) : undefined} closeLabel={close} wide tall>
        <p className="bqm-lead bqs-lead">{c.pub.partnersLead}</p>
        <CardPartnersList
          partners={partnerRows}
          labels={{ search: m.search, noMatch: m.noMatch, discount: c.pub.discount, example: c.pub.example, call: m.call, empty: c.pub.partnersEmpty }}
        />
      </Sheet>
    </div>
  )
}
