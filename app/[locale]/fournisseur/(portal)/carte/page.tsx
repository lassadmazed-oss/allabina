import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import { DoorHead, Flash, Pill, Stat } from '@/components/espaces/kit'
import PageTabs from '@/components/espaces/partner/PageTabs'
import { cancelPackCardAction, givePackCardAction, saveMyCardDiscountAction } from '@/lib/actions/carte'
import { requireSupplier } from '@/lib/auth'
import {
  CARD_DISCOUNT_MAX,
  CARD_DISCOUNT_MIN,
  CARD_NAME_MAX,
  CARD_NAME_MIN,
  CARD_REASON_MAX,
  CARD_REASON_MIN,
  CARD_TERMS_MAX,
  type CardState,
  type CardUseStatus,
  cardDiscountLabel,
  cardDiscountOf,
  cardState,
  holderShort,
  packCardAllowance,
  packCardUntil,
  packCardsUsed,
  partnerFigures,
} from '@/lib/carte'
import { getCardOpenFresh, packCardsOf, supplierUseTotals, usesOfSupplier } from '@/lib/carte-queries'
import { getRunningPack } from '@/lib/partner-queries'
import { tunisToday } from '@/lib/sites'
import { fillText, formatDate, formatMoney, formatNumber, ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { carteText } from '@/lib/i18n/carte'
import { sb } from '@/lib/supabase'
import { getPartnerState } from '../../_lib/state'
import '@/styles/carte-face.css'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: carteText(toLocale((await params).locale)).partner.title }
}

/** لون حالة الشراء في فضاء الشريك: يستنّى ذهبي، مأكّد أخضر، مرفوض أحمر */
const USE_TONE: Record<CardUseStatus, 'hot' | 'ok' | 'bad'> = { pending: 'hot', confirmed: 'ok', refused: 'bad' }
/** «بطاقاتي المجّانية»: صالحة أخضر، ملغاة أحمر، وفات بلا لون */
const GIFT_TONE: Record<CardState, 'ok' | 'bad' | undefined> = { active: 'ok', cancelled: 'bad', expired: undefined }
/** «20 111 222» — the number he typed himself */
const phoneShown = (phone: string) => phone.replace(/^(\d{2})(\d{3})(\d{3})$/, '$1 $2 $3')

/** «7.5» ← 7.5 ولّا «7,5» بالفرنسي: كيما يكتبها الشريك */
const asField = (n: number | null, locale: string): string => (n === null ? '' : locale === 'fr' ? String(n).replace('.', ',') : String(n))

/**
 * فضاء الشريك، باب «صفحتي»، تبويب «بطاقة اللّبنة» (القطعة الأولى، 11/12/2026؛ «الشركاء الكل وكل حد قداش يعطي تخفيض»).
 * الشريك يحطّ النسبة اللي يعطيها لحامل البطاقة وشرط قصير، ويشوف كيفاش تبان في صفحة البطاقة. فارغ = ما يشاركش.
 * الفريق ينجم يصلّحها ولّا ينحّيها من ملفّو. تبان كي الشركة تكون ظاهرة في «شركاء اللّبنة».
 *
 * القطعة الثالثة (نفس النهار): تحت، الشراءات اللي سجّلها الشريك من رمز البطاقة وحالة كلّ وحدة (يستنّى، مأكّد، مرفوض)،
 * ومجموع التخفيض المأكّد. الحامل بالاسم الأوّل وأوّل حرف من اللقب برك.
 *
 * القطعة الرابعة: فوق القائمة أربعة أرقام (شراءات مأكّدة، مبيعاتو بالبطاقة، التخفيض اللي عطاه، الحرفاء) — متاعو هو برك.
 */
export default async function PartnerCardPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const c = carteText(locale)
  const w = c.partner
  const session = await requireSupplier(locale)
  const [state, { data: row }, { data: listed }, uses, totals, running, gifts, cardOpen] = await Promise.all([
    getPartnerState(session.supplierId, session.supplierStatus),
    sb().from('suppliers').select('company_name, trade, card_discount, card_terms, card_terms_fr, card_updated_at').eq('id', session.supplierId).maybeSingle(),
    sb().from('partner_directory').select('supplier_id').eq('supplier_id', session.supplierId).maybeSingle(),
    usesOfSupplier(session.supplierId),
    supplierUseTotals(session.supplierId),
    getRunningPack(session.supplierId),
    packCardsOf(session.supplierId),
    // Saif 17/12/2026: البطاقة مخبّية على الحرفاء حتّى يكثرو الشركاء — الشريك يحطّ تخفيضو، وصفحتها العمومية مسكّرة
    getCardOpenFresh(),
  ])
  // «بطاقاتي المجّانية» (صاحب المشروع 12/12/2026): العدد من الباك الجاري، البنك لا؛ صالحة حتّى يوفى الباك
  const { data: runningPack } = running ? await sb().from('packs').select('free_cards, is_free').eq('code', running.pack_code).maybeSingle() : { data: null }
  const today = tunisToday()
  const allowance = packCardAllowance(runningPack, (row?.trade as string | null) ?? null)
  const giftLeft = Math.max(0, allowance - packCardsUsed(gifts, today))
  const giftUntil = packCardUntil(running?.ends_on ?? null, today)
  const g = c.gift
  const u = c.uses
  // القطعة الرابعة: أرقامو هو برك، من شراءاتو الكلّ (القائمة تحت توري آخر 100)
  const pf = partnerFigures(totals)
  const pl = c.pfigs
  const discount = cardDiscountOf(row?.card_discount)
  const terms = (row?.card_terms as string | null) ?? null
  const termsFr = (row?.card_terms_fr as string | null) ?? null
  const on = discount !== null
  const shownTerms = locale === 'fr' ? (termsFr ?? terms) : (terms ?? termsFr)

  return (
    <>
      <DoorHead title={w.title} lead={w.lead}>
        <span id="card-state">
          <Pill tone={on ? 'ok' : undefined}>{on ? w.on : w.off}</Pill>
        </span>
      </DoorHead>
      <Flash ok={sp.ok} err={sp.err} t={t} />
      <PageTabs locale={locale} t={t} kind={state.kind} on="card" />

      {(allowance > 0 || gifts.length > 0) && (
        <section className="es-card mb-4" id="card-gifts" aria-labelledby="card-gifts-title">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="card-gifts-title" className="text-base font-bold">
              {g.title}
            </h2>
            {allowance > 0 && (
              <span id="card-gifts-left">
                <Pill tone={giftLeft > 0 ? 'ok' : undefined}>{fillText(g.left, { left: formatNumber(giftLeft), n: formatNumber(allowance) })}</Pill>
              </span>
            )}
          </div>
          {allowance > 0 && (
            <p className="es-words mt-1">
              {fillText(g.lead, { n: formatNumber(allowance) })} {fillText(g.until, { date: formatDate(giftUntil) })}
            </p>
          )}
          {allowance > 0 && giftLeft > 0 && (
            <form action={givePackCardAction} className="es-form mt-3" id="card-gift-form">
              <input type="hidden" name="locale" value={locale} />
              <label className="es-field">
                <span>{g.name}</span>
                <input id="card-gift-name" name="holder_name" required minLength={CARD_NAME_MIN} maxLength={CARD_NAME_MAX} dir="auto" autoComplete="off" className="es-input" />
              </label>
              <label className="es-field">
                <span>{g.phone}</span>
                <input id="card-gift-phone" name="holder_phone" required inputMode="tel" dir="ltr" maxLength={20} autoComplete="off" className="es-input" />
                <small>{g.phoneHint}</small>
              </label>
              <button type="submit" className="es-btn es-btn-yellow es-btn-block">
                {g.give}
              </button>
            </form>
          )}
          {allowance > 0 && giftLeft === 0 && <p className="es-note mt-3">{g.full}</p>}
          {gifts.length === 0 ? (
            <p className="es-words mt-2">{g.none}</p>
          ) : (
            <ul className="bqu-list mt-3" id="card-gift-list">
              {gifts.map((gc) => {
                const st = cardState(gc, today)
                return (
                  <li key={gc.id} className="bqu-gift">
                    <span className="bqu-who">
                      {/* the name he typed himself: whole, unlike a client's purchases (holderShort) */}
                      <b dir="auto">{gc.holder_name}</b>
                      <small>
                        {ltr(gc.number)}
                        {gc.holder_phone ? <> · {ltr(phoneShown(gc.holder_phone))}</> : null}
                      </small>
                    </span>
                    <span className="text-sm">
                      <Pill tone={GIFT_TONE[st]}>
                        {g.states[st]} · {formatDate(gc.valid_until)}
                      </Pill>
                    </span>
                    {st !== 'cancelled' && (
                      <Link href={`/${gc.locale}/carte-labina/v/${gc.token}`} className="es-btn es-btn-line es-btn-sm" target="_blank" rel="opener">
                        {g.see}
                      </Link>
                    )}
                    {st === 'active' && (
                      <details className="text-sm">
                        <summary className="cursor-pointer">{g.cancel}…</summary>
                        <form action={cancelPackCardAction} className="es-form mt-2">
                          <input type="hidden" name="locale" value={locale} />
                          <input type="hidden" name="id" value={gc.id} />
                          <label className="es-field">
                            <span>{g.cancelReason}</span>
                            <input name="reason" required minLength={CARD_REASON_MIN} maxLength={CARD_REASON_MAX} className="es-input" />
                            <small>{g.cancelHint}</small>
                          </label>
                          <button type="submit" className="es-btn es-btn-line es-btn-block">
                            {g.cancel}
                          </button>
                        </form>
                      </details>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}

      <div className="es-split">
        <section className="es-card" aria-labelledby="card-form-title">
          <h2 id="card-form-title" className="sr-only">
            {w.title}
          </h2>
          <form action={saveMyCardDiscountAction} className="es-form" id="card-form">
            <input type="hidden" name="locale" value={locale} />
            <label className="es-field">
              <span>{w.discount}</span>
              <input
                id="card-discount"
                name="card_discount"
                inputMode="decimal"
                dir="ltr"
                maxLength={5}
                pattern="[0-9]{1,2}([.,][0-9])?"
                placeholder={`${CARD_DISCOUNT_MIN}–${CARD_DISCOUNT_MAX}`}
                defaultValue={asField(discount, locale)}
                className="es-input"
              />
              <small>{w.discountHint}</small>
            </label>
            <label className="es-field">
              <span>{w.terms}</span>
              <input id="card-terms" name="card_terms" maxLength={CARD_TERMS_MAX} defaultValue={terms ?? ''} className="es-input" />
              <small>{w.termsHint}</small>
            </label>
            <label className="es-field">
              <span>{w.termsFr}</span>
              <input id="card-terms-fr" name="card_terms_fr" lang="fr" dir="ltr" maxLength={CARD_TERMS_MAX} defaultValue={termsFr ?? ''} className="es-input" />
            </label>
            <button type="submit" className="es-btn es-btn-yellow es-btn-block">
              {t.common.save}
            </button>
          </form>
          {on && (
            <form action={saveMyCardDiscountAction} className="mt-2" id="card-remove">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="clear" value="1" />
              <button type="submit" className="es-btn es-btn-line es-btn-block">
                {w.remove}
              </button>
            </form>
          )}
        </section>

        <div className="es-rows content-start" id="card-preview">
          <div className="es-card es-card-dark">
            <p className="es-words" style={{ color: 'inherit', opacity: 0.75 }}>
              {c.name}
            </p>
            <p className="mt-1 flex items-center justify-between gap-3">
              <b className="truncate">{(row?.company_name as string | null) ?? ''}</b>
              <span className="es-pill is-hot num">{on ? cardDiscountLabel(discount) : '—'}</span>
            </p>
            {on && shownTerms && (
              <p className="es-words mt-1" style={{ color: 'inherit', opacity: 0.85 }}>
                {shownTerms}
              </p>
            )}
          </div>
          {(!listed || on || row?.card_updated_at) && (
            <div className="es-note" id="card-visible">
              {!listed && <b>{w.visible}</b>}
              {listed && on && cardOpen && (
                <Link href={`/${locale}/carte-labina#bq-partners`} className="es-btn es-btn-line es-btn-sm">
                  {w.seePage}
                </Link>
              )}
              {!cardOpen && <span className="es-words">{w.notYet}</span>}
              {row?.card_updated_at && (
                <span className="es-words">
                  {fillText(w.since, {
                    date: formatDate(row.card_updated_at as string),
                  })}
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      <section className="es-card mt-4" id="card-uses" aria-labelledby="card-uses-title">
        <h2 id="card-uses-title" className="text-base font-bold">
          {c.use.myUses}
        </h2>
        {pf.count > 0 && (
          <div className="es-grid mt-3" id="card-my-figures" role="group" aria-label={pl.label}>
            <Stat value={formatNumber(pf.count)} label={pl.count} />
            <Stat value={formatMoney(pf.sales, locale)} words={<AmountWords amount={pf.sales} locale={locale} className="es-words" />} label={pl.sales} />
            <Stat value={formatMoney(pf.saved, locale)} words={<AmountWords amount={pf.saved} locale={locale} className="es-words" />} label={pl.saved} />
            <Stat value={formatNumber(pf.clients)} label={pl.clients} />
          </div>
        )}
        <p className="es-words mt-1">{u.howTo}</p>
        {uses.length === 0 ? (
          <p className="es-words mt-2">{u.none}</p>
        ) : (
          <ul className="bqu-list mt-3">
            {uses.map((x) => (
              <li key={x.id}>
                <span className="bqu-who">
                  <b dir="auto">{holderShort(x.holder_name)}</b>
                  <small>
                    {formatDate(x.created_at)} · {ltr(x.number)}
                  </small>
                </span>
                <span className="bqu-money text-sm">
                  <span className="num font-semibold">{formatMoney(x.amount, locale)}</span>
                  <AmountWords amount={x.amount} locale={locale} className="text-xs" />
                </span>
                <span className="bqu-money text-sm">
                  <span className="num">
                    {cardDiscountLabel(x.discount_percent)} · {formatMoney(x.saving, locale)}
                  </span>
                  <AmountWords amount={x.saving} locale={locale} className="text-xs" />
                </span>
                <Pill tone={USE_TONE[x.status]}>{u.statuses[x.status]}</Pill>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}
