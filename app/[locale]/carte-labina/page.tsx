import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import PartnersMap from '@/components/PartnersMap'
import PublicHeader from '@/components/PublicHeader'
import { metierIcon } from '@/components/ds/partenaires/metiers'
import { LogoMark, Swoosh } from '@/components/ds/b6/parts'
import { Ic3d, Ico, v } from '@/components/ds/parts'
import { CARD_MONTHS, CARD_PRICE_TTC, byDiscount, cardDiscountLabel, cardTermsIn } from '@/lib/carte'
import { TRADE_ICONS } from '@/lib/catalogue'
import { displayPhone } from '@/lib/citizens'
import { currencyLabel, fillText, formatNumber } from '@/lib/format'
import { partnerIn } from '@/lib/french-text'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { carteText } from '@/lib/i18n/carte'
import { isExampleName } from '@/lib/opening'
import { partnerSlug } from '@/lib/partners'
import { publicCardOffers, publicDirectory, publicGovernorates } from '@/lib/public-cache'
import { pageSeo } from '@/lib/seo'
import type { MapPin } from '@/lib/shuraka'
import '@/styles/ds/legal.css'
import '@/styles/ds-b6.css'
import '@/styles/ds-carte.css'

/**
 * «بطاقة اللّبنة» — الصفحة العمومية (القطعة الأولى، 11/12/2026). ما تقراش الجلسة: تتحضّر مرّة وتتبعث جاهزة، وتتجدّد
 * كي شريك ولّا الفريق يبدّل تخفيض (revalidatePublic) وإلّا كلّ خمس دقايق.
 *
 * الشعار كلمة صاحب المشروع («دارك تستاهل أكثر، وإنت تخلّص أقل») على البطاقة والصفحة برك؛ شعار الموقع ما يتبدّلش.
 * أرقام الدراسة (التقييم، مثال الدار) ما تطلعش هنا. الشركاء: اللي ظاهرين في «شركاء اللّبنة» وعندهم تخفيض، الأكبر الأوّل.
 */
export const revalidate = 300

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  return {
    ...pageSeo(locale, '/carte-labina', getDict(locale)),
    title: carteText(locale).name,
  }
}

export default async function CardPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const c = carteText(locale)
  const [offers, directory, governorates] = await Promise.all([publicCardOffers(), publicDirectory(undefined, undefined, undefined), publicGovernorates()])

  const shown = new Map(directory.map((d) => [d.supplier_id, d]))
  const govName = new Map(governorates.map((g) => [g.code, nameOf(locale, g)]))
  const partners = offers
    .flatMap((o) => {
      const d = shown.get(o.supplier_id)
      if (!d) return []
      const named = partnerIn(locale, d)
      return [
        {
          slug: partnerSlug(d.ref),
          // «… (مثال)» ← الاسم بلا العلامة، والعلامة «مثال» تبان وحدها (كيما «شركاء اللّبنة»)
          name: named.company_name.replace(/\s*\((مثال|exemple)\)\s*$/i, ''),
          trade: t.partners.trades[d.trade] ?? d.trade,
          tradeCode: d.trade,
          place: d.governorate_code ? (govName.get(d.governorate_code) ?? '') : '',
          discount: o.discount,
          terms: cardTermsIn(locale, {
            card_terms: o.terms,
            card_terms_fr: o.terms_fr,
          }),
          example: isExampleName(d.company_name),
          pin: d.lat !== null && d.lng !== null ? { lat: d.lat, lng: d.lng, address: d.address, phone: d.phone } : null,
        },
      ]
    })
    .sort(byDiscount)
  const partnersPath = `/${locale}/partenaires`
  const pins: MapPin[] = partners.flatMap((p) =>
    p.pin
      ? [
          {
            slug: p.slug,
            name: p.name,
            trade: `${p.trade} · ${c.pub.discount} ${cardDiscountLabel(p.discount)}`,
            icon: TRADE_ICONS[p.tradeCode] ?? 'store',
            lat: p.pin.lat,
            lng: p.pin.lng,
            place: p.place,
            address: p.pin.address,
            phone: p.pin.phone ? displayPhone(p.pin.phone) : null,
            href: `${partnersPath}/${p.slug}`,
          },
        ]
      : [],
  )
  const ask = `/${locale}/carte-labina/demande`

  return (
    <>
      <PublicHeader locale={locale} t={t} path="/carte-labina" overlay solid />
      <div className="ds ds-c-legal">
        <main id="main" className="lg bq">
          <section className="lg-hero" aria-labelledby="bq-title" data-animate>
            <span className="pt-sun" aria-hidden="true"></span>
            <span className="pt-dotgrid" aria-hidden="true"></span>
            <div className="container lg-hero-in bq-hero-in">
              <div className="bq-hero-text">
                <p className="pt-chip" data-up>
                  <Ic3d name="key-gold" size={36} eager />
                  {c.pub.chip}
                </p>
                <h1 id="bq-title" data-up style={v({ '--d': '.06s' })}>
                  {c.slogan1}{' '}
                  <span className="pt-gold">
                    {c.slogan2}
                    <Swoosh />
                  </span>
                </h1>
                <p className="lg-lead" data-up style={v({ '--d': '.1s' })}>
                  {c.pub.lead}
                </p>
                <div id="bq-price" className="bq-price" data-up style={v({ '--d': '.14s' })}>
                  <span className="bq-price-n num">
                    {formatNumber(CARD_PRICE_TTC)} <small>{currencyLabel(locale)}</small>
                  </span>
                  <span className="bq-price-meta">
                    <strong>
                      {c.pub.perYear} · {c.pub.ttc}
                    </strong>
                    <span>{fillText(c.pub.months, { n: CARD_MONTHS })}</span>
                  </span>
                  <AmountWords amount={CARD_PRICE_TTC} locale={locale} />
                </div>
                <p className="bq-cash">{c.pub.cash}</p>
                <p className="bq-acts">
                  <Link id="bq-want" href={ask} className="btn btn-primary btn-lg">
                    {c.pub.cta}
                    <Ico id="arrow" className="i i-move b6-flip" />
                  </Link>
                  <a href="#bq-partners" className="btn btn-outline-dark btn-lg">
                    {c.pub.seePartners}
                  </a>
                </p>
              </div>
              <div className="bq-card" role="img" aria-label={`${c.name} — ${c.slogan1} ${c.slogan2}`} data-up style={v({ '--d': '.12s' })}>
                <div className="bq-card-top">
                  <span className="bq-card-brand">
                    <LogoMark id="bq-card-gold" />
                    {c.name}
                  </span>
                  <span className="bq-card-chip" aria-hidden="true"></span>
                </div>
                <p className="bq-card-slogan">
                  {c.slogan1} {c.slogan2}
                </p>
                <div className="bq-card-foot">
                  <span>{fillText(c.pub.mockValid, { n: CARD_MONTHS })}</span>
                  <b>AL LABINA</b>
                </div>
              </div>
            </div>
          </section>

          <section className="b6-sec" aria-labelledby="bq-steps-t">
            <div className="container">
              <h2 id="bq-steps-t" className="bq-h2">
                {c.pub.stepsTitle}
              </h2>
              <ol className="bq-steps">
                {c.pub.steps.map((s, k) => (
                  <li key={s.t} className="bq-step">
                    <span className="bq-step-top">
                      <span className="bq-step-n num">{k + 1}</span>
                      <Ic3d name={(['phone', 'wallet', 'shop'] as const)[k] ?? 'handshake'} size={56} />
                    </span>
                    <h3>{s.t}</h3>
                    <p>{s.d}</p>
                  </li>
                ))}
              </ol>
            </div>
          </section>

          <section id="bq-partners" className="b6-sec b6-sec--end" aria-labelledby="bq-partners-t">
            <div className="container">
              <h2 id="bq-partners-t" className="bq-h2">
                {c.pub.partnersTitle}
                {partners.length > 0 && <span className="bq-count num">{fillText(c.pub.partnersCount, { n: partners.length })}</span>}
              </h2>
              <p className="bq-sub">{c.pub.partnersLead}</p>
              {partners.length === 0 ? (
                <div className="bq-empty">
                  <Ic3d name="handshake" size={72} />
                  <p>{c.pub.partnersEmpty}</p>
                </div>
              ) : (
                <>
                  <ul className="bq-partners">
                    {partners.map((p) => (
                      <li key={p.slug}>
                        <Link href={`${partnersPath}/${p.slug}`} className="bq-partner" data-pin={p.pin ? p.slug : undefined}>
                          <Ic3d name={metierIcon(p.tradeCode)} size={46} />
                          <span className="bq-partner-b">
                            <span className="bq-partner-n">
                              {p.name}
                              {p.example && <span className="bq-tag">{c.pub.example}</span>}
                            </span>
                            <span className="bq-partner-m">{[p.trade, p.place].filter(Boolean).join(' · ')}</span>
                            {p.terms && <span className="bq-partner-t">{p.terms}</span>}
                          </span>
                          <span className="bq-off">
                            <b className="num">{cardDiscountLabel(p.discount)}</b>
                            <span>{c.pub.discount}</span>
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                  {pins.length > 0 && (
                    <PartnersMap
                      pins={pins}
                      mode="directory"
                      className="bq-map"
                      labels={{
                        open: t.shuraka.map.open,
                        loading: t.shuraka.map.loading,
                        empty: t.shuraka.map.empty,
                      }}
                    />
                  )}
                </>
              )}
              <div className="bq-join">
                <div>
                  <h2>{c.pub.joinTitle}</h2>
                  <p>{c.pub.joinText}</p>
                </div>
                <Link href={`/${locale}/fournisseur/carte`} className="btn btn-primary">
                  {c.pub.joinCta}
                  <Ico id="arrow" className="i i-move b6-flip" />
                </Link>
              </div>
            </div>
          </section>
        </main>
      </div>
    </>
  )
}
