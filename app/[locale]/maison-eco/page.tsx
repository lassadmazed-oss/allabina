import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import Garantie from '@/components/ds/Garantie'
import { Ic3d, v } from '@/components/ds/parts'
import { iconHref } from '@/components/ds/sprite-url'
import { PHASES, includedFor } from '@/components/maison-eco/plan/facts'
import { ecoHero } from '@/components/maison-eco/hero'
import BlockVsBrick from '@/components/ds/BlockVsBrick'
import EcoHouse from '@/components/maison-eco/ui/EcoHouse'
import EcoPopup from '@/components/maison-eco/ui/EcoPopup'
import MaisonEco from '@/components/maison-eco/ui/MaisonEco'
import { PAGE_TEXTS, WHY_ICONS } from '@/components/maison-eco/ui/page-texts'
import { money } from '@/components/maison-eco/ui/data'
import { TEXTS } from '@/components/maison-eco/ui/texts'
import PublicHeader from '@/components/PublicHeader'
import { amountWords } from '@/lib/amount-words'
import { BLOCK_LINE } from '@/lib/block-vs-brick'
import { companyPhoneHref } from '@/lib/company'
import { isFaster } from '@/lib/construction'
import { ltr } from '@/lib/format'
import { OFFER_BLOC } from '@/lib/ds/offer'
import { getDict, isLocale } from '@/lib/i18n'
import { FACILITE_TEXTS } from '@/lib/i18n/facilite'
import { SHOW_HOUSES, fanOf } from '@/lib/maison-eco/houses'
import { DELIVERED, SYSTEM_PARTS, systemOf } from '@/lib/maison-eco/images'
import { ecoPricing } from '@/lib/maison-eco/live-pricing'
import { lowestRate, rateText } from '@/lib/maison-eco/rates'
import { publicMethods } from '@/lib/public-cache'
import { pageSeo } from '@/lib/seo'
import '@/styles/ds/modeles.css'
import '@/styles/ds/picker.css'

/**
 * «دار صحيحة» / «Maison Solide» (Saif 22/12/2026; first «المنزل الاقتصادي السريع») v4 (Saif 15/12/2026: «redesign it completely to match our website,
 * like /modeles»). The site's header and footer, the /modeles hero, the houses in cards with a popup each
 * (components/maison-eco/ui/MaisonEco.tsx), then what the price includes, the finishes, the stages, and the custom line.
 * PUBLIC since 15/12/2026: indexed, in the sitemap, linked from the home page (HomeMaisonEco).
 *
 * The same page for every visitor (no session, no address read on the server): the client reads ?size ?d ?plan ?pool.
 */
export const revalidate = 300

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale: raw } = await params
  const locale = isLocale(raw) ? raw : 'ar'
  const me = TEXTS[locale]
  return { ...pageSeo(locale, '/maison-eco', getDict(locale)), title: { absolute: me.metaTitle }, description: me.metaDesc }
}

export default async function MaisonEcoPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const me = TEXTS[locale]
  const t = getDict(locale)
  // Saif 22/12/2026: no fixed 690 any more, the price follows the admin's rates; the speed is said first
  const { rates, vat, facilite } = await ecoPricing()
  const from = lowestRate(rates)
  const hero = ecoHero(locale, { rates, vat, facilite })
  const to = (p: string) => `/${locale}${p}`
  const x = PAGE_TEXTS[locale]
  const ft = FACILITE_TEXTS[locale]
  // every big button: the simulator, on the block, semi-finished, by instalments
  const sim = to(OFFER_BLOC)
  const arrow = (
    <span className="arrow-swap" aria-hidden="true">
      <svg className="i">
        <use href={iconHref('arrow')} />
      </svg>
      <svg className="i">
        <use href={iconHref('arrow')} />
      </svg>
    </span>
  )
  // the hero's three pictures: a house with its pool, its façade, its living room — a click opens the house
  // the unfinished house first, then at the end the final (Saif 15/12/2026), with the palace's pictures (22/12/2026)
  const fan = fanOf()
  const wall = systemOf('bloc')
  const bloc = (await publicMethods()).find((m) => m.code === 'bloc')

  return (
    <>
      <PublicHeader locale={locale} t={t} path="/maison-eco" overlay solid />
      <div className="ds ds-c-modeles ds-c-picker ds-c-mx">
        <main id="main" className="md">
          <section className="md-hero" aria-labelledby="mx-title" data-animate="">
            <span className="pt-sun" aria-hidden="true"></span>
            <span className="pt-dotgrid" aria-hidden="true"></span>
            <div className="container md-hero-in">
              <div>
                <p className="pt-chip" data-up="">
                  <Ic3d name="stopwatch" size={36} eager />
                  {me.heroChip} · {me.brand}
                </p>
                <h1 id="mx-title" data-up="" style={v({ '--d': '.06s' })}>
                  {hero.a}{' '}
                  <span className="pt-gold">
                    {hero.b}
                    <svg className="pt-swoosh" viewBox="0 0 300 40" preserveAspectRatio="none" aria-hidden="true">
                      <path d="M2 31C70 14 170 7 298 15c-120 1-214 9-290 24Z" />
                    </svg>
                  </span>
                  <span className="pt-spark" aria-hidden="true">
                    <i></i>
                    <i></i>
                  </span>
                </h1>
                <p className="md-lead" data-up="" style={v({ '--d': '.12s' })}>
                  {hero.lead}
                </p>
                <ul className="md-facts mx-hero-facts" data-up="" style={v({ '--d': '.18s' })}>
                  <li>
                    {/* a word between the two numbers: «60 لـ90», never a dash that flips in Arabic */}
                    <b>{me.range}</b>
                    <span>{me.factDays}</span>
                  </li>
                  <li>
                    <b>
                      <bdi>{rateText(from)}</bdi> <small>{me.dt}</small>
                    </b>
                    <span>
                      {me.factPerM2}
                      <span className="ds-words">{amountWords(from, locale)}</span>
                    </span>
                  </li>
                  {hero.example && (
                    <li className="mx-fac">
                      {/* Saif 22/12/2026: «ابني دارك بالتقسيط»: the 100 m² house at 30 % over 18 months (30 % only since 24/12/2026); his own is worked out in the simulator */}
                      <a href={sim}>
                        <b>
                          <bdi>{money(hero.example.monthly)}</bdi> <small>{me.curTtc}</small>
                        </b>
                        <span>
                          {hero.example.line}
                          <span className="ds-words">{amountWords(hero.example.monthly, locale)}</span>
                        </span>
                      </a>
                    </li>
                  )}
                </ul>
                <div className="md-hero-cta" data-up="" style={v({ '--d': '.24s' })}>
                  <a className="md-btn md-btn--ink" href={sim} id="mx-go">
                    <span>{x.go}</span>
                    {arrow}
                  </a>
                  {hero.example && (
                    <EcoPopup id="mx-pop-pay" className="md-btn md-btn--line" title={x.how} close={me.close} label={<><Ic3d name="coins" size={30} eager />{x.how}</>}>
                      <ol className="mx-pop-pay">
                        {x.pay.map((p, i) => (
                          <li key={p}>
                            {p}
                            {i === 0 && <b>{facilite.downs.map((d) => ltr(`${d} %`)).join(' · ')}</b>}
                            {i === 2 && <b>{ft.nameLine(Math.min(...facilite.months), Math.max(...facilite.months))}</b>}
                          </li>
                        ))}
                      </ol>
                      <p>{facilite.yearlyRate === 0 ? ft.free : ft.rate(facilite.yearlyRate)}</p>
                      {facilite.cashOff > 0 && <p>{ft.fullCash(facilite.cashOff)}.</p>}
                      <p>{ft.scope}</p>
                      <p>{ft.note}</p>
                      <a className="md-btn md-btn--y" href={sim}>
                        {x.go}
                      </a>
                    </EcoPopup>
                  )}
                </div>
              </div>

              <a className="md-hero-art mx-fan" href={sim} aria-label={x.go} data-up="" style={v({ '--d': '.1s' })}>
                <figure className="md-fan md-fan--b">
                  {/* eslint-disable-next-line @next/next/no-img-element -- static WebP in three widths */}
                  <img src={fan.slab.src} srcSet={fan.slab.srcSet} sizes="(max-width: 900px) 40vw, 260px" alt="" width={fan.slab.w} height={fan.slab.h} decoding="async" loading="eager" />
                  <figcaption>
                    <i></i>
                    {me.view.dalle}
                  </figcaption>
                </figure>
                <figure className="md-fan md-fan--a">
                  {/* eslint-disable-next-line @next/next/no-img-element -- the big picture of the hero (LCP) */}
                  <img src={fan.block.src} srcSet={fan.block.srcSet} sizes="(max-width: 900px) 62vw, 360px" alt="" width={fan.block.w} height={fan.block.h} fetchPriority="high" decoding="async" loading="eager" />
                  <figcaption>
                    <i></i>
                    {fan.name[locale]} <span className="fan-how">· {me.artBlock}</span>
                  </figcaption>
                </figure>
                <figure className="md-fan md-fan--c">
                  {/* eslint-disable-next-line @next/next/no-img-element -- static WebP in three widths */}
                  <img src={fan.finished.src} srcSet={fan.finished.srcSet} sizes="(max-width: 900px) 40vw, 260px" alt="" width={fan.finished.w} height={fan.finished.h} decoding="async" loading="eager" />
                  <figcaption>
                    <i></i>
                    {me.groupFinal}
                  </figcaption>
                </figure>
              </a>
            </div>
          </section>

          {/* 2. what the price includes: four words, the rest in popups */}
          <section className="mx-incl" id="mx-incl" aria-labelledby="mx-incl-t">
            <div className="container">
              <h2 id="mx-incl-t">{x.inclTitle}</h2>
              <ul className="mx-four">
                {x.incl.map((it) => (
                  <li key={it.t}>
                    <Ic3d name={it.icon} size={64} />
                    <b>{it.t}</b>
                  </li>
                ))}
              </ul>
              <p className="mx-short">
                <span className="is-out">✕ {x.out}</span>
                <span className="is-in">✓ {x.guarantee}</span>
              </p>
              <div className="mx-more">
                <EcoPopup id="mx-pop-list" className="mx-more-b" title={x.inclTitle} close={me.close} label={x.all}>
                  <p>{me.inclLead}</p>
                <ul className="mx-incl-list">
                  {includedFor(1).map((it) => (
                    <li key={it.fr}>
                      <svg className="i" aria-hidden="true">
                        <use href={iconHref('shield')} />
                      </svg>
                      {it[locale]}
                    </li>
                  ))}
                  {/* Saif 16/12/2026: «السقف بالجبس… ماهوش داخل في السوم»: one line after the included ones */}
                  <li className="mx-incl-no">
                    <svg className="i" aria-hidden="true">
                      <use href={iconHref('close')} />
                    </svg>
                    {me.ceilingNote}
                  </li>
                </ul>
                  <p>
                    <b>{me.finishTitle}</b> {me.finishLine}
                  </p>
                </EcoPopup>
                <EcoPopup id="mx-pop-garantie" className="mx-more-b" title={x.ours} close={me.close} label={x.ours}>
                  <Garantie locale={locale} id="mx-garantie" as="h3" compact />
                </EcoPopup>
                <EcoPopup id="mx-pop-steps" className="mx-more-b" title={x.steps} close={me.close} label={x.steps}>
                  <p>{me.stepsLead}</p>
                  <ol className="mx-pop-steps">
                    {PHASES.map((p) => (
                      <li key={p.name.fr}>{p.name[locale]}</li>
                    ))}
                  </ol>
                </EcoPopup>
              </div>
            </div>
          </section>

          {/* 3. the block: one picture, three words; how it is built and the comparison in popups */}
          <section className="mx-bloc" id="mx-sys" aria-labelledby="mx-sys-t">
            <div className="container mx-bloc-in">
              <figure>
                {/* eslint-disable-next-line @next/next/no-img-element -- static WebP in three widths */}
                <img src={wall.src} srcSet={wall.srcSet} sizes="(max-width: 900px) 92vw, 560px" alt={me.sysParts.bloc.name} width={wall.w} height={wall.h} loading="lazy" decoding="async" />
              </figure>
              <div>
                <h2 id="mx-sys-t">
                  <span>{BLOCK_LINE.a[locale]}</span> {BLOCK_LINE.b[locale]}
                </h2>
                <ul className="mx-three">
                  {x.why.map((w, i) => (
                    <li key={w}>
                      <Ic3d name={WHY_ICONS[i]} size={44} />
                      <b>{w}</b>
                    </li>
                  ))}
                </ul>
                <div className="mx-more">
                  <EcoPopup id="mx-pop-sys" className="mx-more-b" title={me.sysTitle} close={me.close} label={x.build}>
                    <p>{me.sysLead}</p>
                  <ol className="mx-sys-grid">
                    {SYSTEM_PARTS.map((k, i) => {
                      const part = me.sysParts[k]
                      const pic = systemOf(k)
                      return (
                        <li key={k} className="mx-sys-card">
                          <span className="mx-sys-ph">
                            {/* eslint-disable-next-line @next/next/no-img-element -- static WebP in three widths */}
                            <img src={pic.src} srcSet={pic.srcSet} sizes="(max-width: 640px) 46vw, (max-width: 1100px) 46vw, 300px" alt={part.name} width={pic.w} height={pic.h} loading="lazy" decoding="async" />
                            <i className="mx-sys-n">{i + 1}</i>
                          </span>
                          <b>
                            {part.name}
                            {/* a size reads left to right in Arabic too, never flipped */}
                            {part.size && <bdi dir="ltr">{part.size}</bdi>}
                          </b>
                          <span className="mx-sys-line">{part.line}</span>
                        </li>
                      )
                    })}
                    {/* Saif 16/12/2026: «باش يعرف هو المرحلة اللي مش يوصل لها»: walls rendered, the ceiling left for the plaster */}
                    <li className="mx-sys-card mx-sys-wide">
                      <span className="mx-sys-ph">
                        {/* eslint-disable-next-line @next/next/no-img-element -- static WebP in three widths */}
                        <img src={DELIVERED.src} srcSet={DELIVERED.srcSet} sizes="(max-width: 1100px) 92vw, 620px" alt={me.deliveredTitle} width={DELIVERED.w} height={DELIVERED.h} loading="lazy" decoding="async" />
                        <em className="mx-here">{me.deliveredHere}</em>
                      </span>
                      <b>{me.deliveredTitle}</b>
                      <span className="mx-sys-line">{me.deliveredLine}</span>
                    </li>
                  </ol>
                  </EcoPopup>
                  <EcoPopup id="mx-pop-vs" className="mx-more-b" title={x.vs} close={me.close} label={x.vs}>
                    {/* rate 0: no «5 % more» row here (Saif 22/12/2026); the table on /methodes keeps it */}
                    <BlockVsBrick locale={locale} rate={0} faster={!!bloc && isFaster(bloc)} id="mx-vs" />
                  </EcoPopup>
                </div>
              </div>
            </div>
          </section>

          {SHOW_HOUSES ? <MaisonEco locale={locale} rates={rates} vat={vat} facilite={facilite} /> : <EcoHouse locale={locale} rates={rates} vat={vat} facilite={facilite} />}

          {/* 4. the action: his own house in the simulator, already on the block */}
          <section className="md-cta" aria-labelledby="mx-cta-t" data-animate="">
            <div className="container">
              <div className="md-cta-box" data-up="">
                <Ic3d name="calculator" size={96} className="md-cta-ic ic3d" />
                <div>
                  <h2 id="mx-cta-t">{x.endTitle}</h2>
                  <p>{x.endLine}</p>
                </div>
                <div className="md-cta-acts">
                  <a className="md-btn md-btn--y" href={sim}>
                    {x.go}
                  </a>
                  <a className="md-btn md-btn--glass" href={companyPhoneHref()}>
                    {me.ctaCall}
                  </a>
                </div>
              </div>
            </div>
          </section>
        </main>
      </div>
    </>
  )
}
