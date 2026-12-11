import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import PublicHeader from '@/components/PublicHeader'
import { Ic3d } from '@/components/ds/parts'
import { recordCardUseAction } from '@/lib/actions/carte'
import { getSession } from '@/lib/auth'
import { CARD_TOKEN_RE, cardDiscountLabel, cardDiscountOf, cardState, cardTermsIn, cardUseSplit, holderShort } from '@/lib/carte'
import { cardByToken, lastUseBy } from '@/lib/carte-queries'
import { fillText, formatDate, formatMoney, isolate, ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { carteText } from '@/lib/i18n/carte'
import { NOINDEX } from '@/lib/seo'
import { tunisToday } from '@/lib/sites'
import { sb } from '@/lib/supabase'
import '@/styles/ds/legal.css'
import '@/styles/ds-b6.css'
import '@/styles/ds-carte.css'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  return { ...NOINDEX, title: carteText(locale).verify.title }
}

/**
 * صفحة التحقّق (القطعة الثانية من «بطاقة اللّبنة»، 11/12/2026): رمز QR اللي على البطاقة يحلّها. الشريك يشوف: صالحة ولّا
 * انتهات ولّا ملغاة، الرقم، والتاريخ — والاسم الأوّل مع أوّل حرف من اللقب برك (لا تليفون لا لقب كامل). السرّ عشوائي
 * (12 بايت)، والصفحة ما تتفهرسش. رمز غالط = «ما لقيناهاش»، بلا تفاصيل.
 *
 * القطعة الثالثة (نفس النهار، «باهي ابدا بالقطعة الثالثة»): الشريك الداخل بحساب شركتو (مفعّل، وحاطط نسبة) يلقى تحت
 * «البطاقة صالحة» فورم «سجّل الشراء»: مبلغ الشراء قبل التخفيض، والموقع يحسب التخفيض بنسبتو هو. بعد التسجيل النتيجة
 * الفوق: المبلغ، التخفيض، وقدّاش يخلّص الحريف (بالحروف). موش داخل = «ادخل بحساب شركتك» ويرجع لنفس البطاقة.
 */
export default async function CardVerifyPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; token: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const { locale: raw, token } = await params
  const sp = await searchParams
  const locale = toLocale(raw)
  const t = getDict(locale)
  const c = carteText(locale)
  const v = c.verify
  const u = c.use
  const here = `/${locale}/carte-labina/v/${token}`
  const [session, card] = await Promise.all([getSession(), CARD_TOKEN_RE.test(token) ? cardByToken(token) : Promise.resolve(null)])
  const state = card ? cardState(card, tunisToday()) : null

  // الشريك اللي يشوف: شركتو ونسبتها، وآخر شراء سجّلو هنا كي يرجع من «سجّل الشراء»
  const own = Boolean(card?.citizen_id && session?.citizenId && card.citizen_id === session.citizenId)
  const partnerId = session?.supplierId ?? null
  const [{ data: me }, done] = await Promise.all([
    partnerId && card && state === 'active' && !own
      ? sb().from('suppliers').select('company_name, card_discount, card_terms, card_terms_fr').eq('id', partnerId).maybeSingle()
      : Promise.resolve({ data: null }),
    partnerId && card && sp.ok === 'card_use_recorded' ? lastUseBy(card.id, partnerId) : Promise.resolve(null),
  ])
  const discount = cardDiscountOf(me?.card_discount)
  const canRecord = Boolean(me && discount !== null && session?.supplierStatus === 'active')
  const terms = me ? cardTermsIn(locale, { card_terms: (me.card_terms as string | null) ?? null, card_terms_fr: (me.card_terms_fr as string | null) ?? null }) : null
  const err = typeof sp.err === 'string' ? ((t.err as Record<string, string>)[sp.err] ?? t.err.generic) : null
  const doneSplit = done ? cardUseSplit(done.amount, done.discount_percent) : null

  return (
    <>
      <PublicHeader locale={locale} t={t} session={session} path={`/carte-labina/v/${token}`} overlay solid />
      <div className="ds ds-c-legal">
        <main id="main" className="lg">
          <section className="lg-hero" aria-labelledby="bq-verify-t">
            <span className="pt-sun" aria-hidden="true"></span>
            <div className="container bq-ask">
              <div id="bq-verify" className={`b6-form-card bq-ask-done bq-verify is-${state ?? 'unknown'}`}>
                {done && doneSplit && (
                  <div id="bq-use-done" className="bq-use-done" role="status">
                    <h2>{u.doneTitle}</h2>
                    <dl className="bq-rows">
                      <div>
                        <dt>{u.total}</dt>
                        <dd>
                          <span className="num">{formatMoney(doneSplit.amount, locale)}</span>
                          <AmountWords amount={doneSplit.amount} locale={locale} />
                        </dd>
                      </div>
                      <div>
                        <dt>{fillText(u.discount, { rate: cardDiscountLabel(done.discount_percent) })}</dt>
                        <dd>
                          <span className="num">{formatMoney(doneSplit.saving, locale)}</span>
                          <AmountWords amount={doneSplit.saving} locale={locale} />
                        </dd>
                      </div>
                      <div className="bq-use-pay">
                        <dt>{u.toPay}</dt>
                        <dd>
                          <span className="num">{formatMoney(doneSplit.toPay, locale)}</span>
                          <AmountWords amount={doneSplit.toPay} locale={locale} />
                        </dd>
                      </div>
                    </dl>
                    <p>{u.waiting}</p>
                    <Link href={`/${locale}/fournisseur/carte#card-uses`} className="btn btn-outline-dark">
                      {u.myUses}
                    </Link>
                  </div>
                )}
                <Ic3d name={state === 'active' ? 'shield' : 'stopwatch'} size={84} eager />
                <h1 id="bq-verify-t">{card && state ? v.states[state] : v.unknown}</h1>
                {err && !canRecord && (
                  <p className="b6-flash b6-flash--bad" role="alert">
                    {err}
                  </p>
                )}
                {card && state ? (
                  <dl className="bq-rows">
                    <div>
                      <dt>{v.holder}</dt>
                      <dd dir="auto">{holderShort(card.holder_name)}</dd>
                    </div>
                    <div>
                      <dt>{v.number}</dt>
                      <dd className="num">{ltr(card.number)}</dd>
                    </div>
                    {state !== 'cancelled' && (
                      <div>
                        <dt>{state === 'active' ? v.until : v.ended}</dt>
                        <dd>{formatDate(card.valid_until)}</dd>
                      </div>
                    )}
                  </dl>
                ) : (
                  <p>{v.unknownText}</p>
                )}
                {card && <p className="bq-verify-note">{v.note}</p>}

                {card && state === 'active' && own && (
                  <p className="bq-use-note">
                    {u.own} <Link href={`/${locale}/citoyen/carte`}>{u.mine}</Link>
                  </p>
                )}
                {card && state === 'active' && !own && partnerId && !canRecord && (
                  <p className="bq-use-note" id="bq-use">
                    {session?.supplierStatus !== 'active' ? (
                      u.notActive
                    ) : (
                      <>
                        {u.noDiscount} <Link href={`/${locale}/fournisseur/carte`}>{u.setDiscount}</Link>
                      </>
                    )}
                  </p>
                )}
                {card && state === 'active' && !own && canRecord && discount !== null && (
                  <form id="bq-use" action={recordCardUseAction} className="bq-use">
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="token" value={token} />
                    <h2>{u.title}</h2>
                    <p className="bq-use-lead">{fillText(u.lead, { company: isolate((me?.company_name as string | null) ?? ''), discount: cardDiscountLabel(discount) })}</p>
                    {terms && (
                      <p className="bq-use-terms">
                        {u.terms}: {terms}
                      </p>
                    )}
                    {err && (
                      <p className="b6-flash b6-flash--bad" role="alert">
                        {err}
                      </p>
                    )}
                    <label className="bq-use-field" htmlFor="bq-use-amount">
                      <span>{u.amount}</span>
                      <input id="bq-use-amount" name="amount" inputMode="decimal" dir="ltr" required autoComplete="off" maxLength={16} placeholder="1250,500" className="bq-use-in" />
                      <small>{u.amountHint}</small>
                    </label>
                    <button id="bq-use-send" type="submit" className="btn btn-primary btn-lg">
                      {u.submit}
                    </button>
                  </form>
                )}
                {card && state === 'active' && !session && (
                  <div className="bq-use-login">
                    <p>{u.partnerQ}</p>
                    <Link href={`/${locale}/connexion?next=${encodeURIComponent(here)}`} className="btn btn-primary">
                      {u.login}
                    </Link>
                  </div>
                )}

                <Link href={`/${locale}/carte-labina#bq-partners`} className="btn btn-outline-dark btn-lg">
                  {v.partners}
                </Link>
              </div>
            </div>
          </section>
        </main>
      </div>
    </>
  )
}
