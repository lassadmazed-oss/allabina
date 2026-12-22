import type { Metadata } from 'next'
import { SHOWN_IDS } from '@/lib/maison-eco/catalog'
import { notFound } from 'next/navigation'
import Garantie from '@/components/ds/Garantie'
import { Ic3d, v } from '@/components/ds/parts'
import { iconHref } from '@/components/ds/sprite-url'
import { PHASES, includedFor } from '@/components/maison-eco/plan/facts'
import { HERO_HOUSE, ecoHero } from '@/components/maison-eco/hero'
import MaisonEco from '@/components/maison-eco/ui/MaisonEco'
import { houseById, money } from '@/components/maison-eco/ui/data'
import { TEXTS } from '@/components/maison-eco/ui/texts'
import PublicHeader from '@/components/PublicHeader'
import { amountWords } from '@/lib/amount-words'
import { BLOCK_LINE, WHY_BLOCK } from '@/lib/block-vs-brick'
import { companyPhoneHref } from '@/lib/company'
import { getDict, isLocale } from '@/lib/i18n'
import { DELIVERED, SYSTEM_PARTS, exteriorOf, interiorOf, stagesOf, systemOf } from '@/lib/maison-eco/images'
import { ecoPricing } from '@/lib/maison-eco/live-pricing'
import { lowestRate, rateText } from '@/lib/maison-eco/rates'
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
  // one house on the site, the unfinished house first (Saif 15/12/2026: «the house should show the unfinished first,
  // then at the end the final»): its walls in blocks big, its slab, then the finished façade
  const fanHouse = HERO_HOUSE
  const one = houseById(fanHouse)?.design
  const steps = stagesOf('medina', 1)
  const finished = exteriorOf('medina', 1)
  const block = steps?.find((s) => s.stage === 'bloc')?.img ?? finished
  const slab = steps?.find((s) => s.stage === 'dalle')?.img ?? interiorOf('salon', one?.mood ?? 'clair')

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
                      {/* Saif 22/12/2026: «ابني دارك بالتقسيط»: the 100 m² house at 40 % over 5 years, opens on its own calculation */}
                      <a data-d={HERO_HOUSE} data-fac={hero.example.fac} href={to(`/maison-eco?${hero.example.query}`)}>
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
                  <a className="md-btn md-btn--ink" href="#md-list">
                    <span>{me.heroGo}</span>
                    {arrow}
                  </a>
                  <a className="md-btn md-btn--line" href="#mx-incl">
                    <Ic3d name="blueprint" size={30} eager />
                    {me.heroIncl}
                  </a>
                </div>
              </div>

              <a className="md-hero-art" href={to(`/maison-eco?d=${fanHouse}`)} data-d={fanHouse} aria-label={me.heroGo} data-up="" style={v({ '--d': '.1s' })}>
                <figure className="md-fan md-fan--b">
                  {/* eslint-disable-next-line @next/next/no-img-element -- static WebP in three widths */}
                  <img src={slab.src} srcSet={slab.srcSet} sizes="(max-width: 900px) 40vw, 260px" alt="" width={slab.w} height={slab.h} decoding="async" loading="eager" />
                  <figcaption>
                    <i></i>
                    {me.view.dalle}
                  </figcaption>
                </figure>
                <figure className="md-fan md-fan--a">
                  {/* eslint-disable-next-line @next/next/no-img-element -- the big picture of the hero (LCP) */}
                  <img src={block.src} srcSet={block.srcSet} sizes="(max-width: 900px) 62vw, 360px" alt="" width={block.w} height={block.h} fetchPriority="high" decoding="async" loading="eager" />
                  <figcaption>
                    <i></i>
                    {one?.name[locale]} · {me.artBlock}
                  </figcaption>
                </figure>
                <figure className="md-fan md-fan--c">
                  {/* eslint-disable-next-line @next/next/no-img-element -- static WebP in three widths */}
                  <img src={finished.src} srcSet={finished.srcSet} sizes="(max-width: 900px) 40vw, 260px" alt="" width={finished.w} height={finished.h} decoding="async" loading="eager" />
                  <figcaption>
                    <i></i>
                    {me.groupFinal}
                  </figcaption>
                </figure>
              </a>
            </div>
          </section>

          {/* «علاش البلوك؟» (Saif 22/12/2026: value the block on what it is): lib/block-vs-brick.ts, the full table on /methodes */}
          <section className="mx-why" id="mx-why" aria-labelledby="mx-why-t">
            <div className="container">
              <h2 id="mx-why-t">
                <span>{me.whyTitle}</span> {BLOCK_LINE.a[locale]} {BLOCK_LINE.b[locale]}
              </h2>
              <ul>
                {WHY_BLOCK.map((w) => (
                  <li key={w.t.fr}>
                    <Ic3d name={w.icon} size={52} />
                    <b>{w.t[locale]}</b>
                    <span>{w.p[locale]}</span>
                  </li>
                ))}
              </ul>
              <a className="mx-why-all" href={to('/methodes#vs')}>
                {me.whyAll}
                {arrow}
              </a>
            </div>
          </section>

          {/* «بآش نبنيوها؟»: the blocks, the poteaux, the poutrelles and the entrevous, right under the top (Saif 15/12/2026) */}
          <section className="mx-sys" id="mx-sys" aria-labelledby="mx-sys-t" data-animate="">
            <div className="container">
              <h2 id="mx-sys-t" data-up="">
                {me.sysTitle}
              </h2>
              <p className="mx-incl-lead" data-up="" style={v({ '--d': '.06s' })}>
                {me.sysLead}
              </p>
              <ol className="mx-sys-grid">
                {SYSTEM_PARTS.map((k, i) => {
                  const part = me.sysParts[k]
                  const pic = systemOf(k)
                  return (
                    <li key={k} className="mx-sys-card" data-up="" style={v({ '--d': `${0.1 + i * 0.06}s` })}>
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
                <li className="mx-sys-card mx-sys-wide" data-up="" style={v({ '--d': `${0.1 + SYSTEM_PARTS.length * 0.06}s` })}>
                  <span className="mx-sys-ph">
                    {/* eslint-disable-next-line @next/next/no-img-element -- static WebP in three widths */}
                    <img src={DELIVERED.src} srcSet={DELIVERED.srcSet} sizes="(max-width: 1100px) 92vw, 620px" alt={me.deliveredTitle} width={DELIVERED.w} height={DELIVERED.h} loading="lazy" decoding="async" />
                    <em className="mx-here">{me.deliveredHere}</em>
                  </span>
                  <b>{me.deliveredTitle}</b>
                  <span className="mx-sys-line">{me.deliveredLine}</span>
                </li>
              </ol>
            </div>
          </section>

          <MaisonEco locale={locale} rates={rates} vat={vat} facilite={facilite} />

          <section className="mx-incl" id="mx-incl" aria-labelledby="mx-incl-t">
            <div className="container">
              <h2 id="mx-incl-t">{me.inclTitle}</h2>
              <p className="mx-incl-lead">{me.inclLead}</p>
              <div className="mx-incl-grid">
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
                <div className="mx-finish">
                  <Ic3d name="palette" size={64} />
                  <b>{me.finishTitle}</b>
                  <p>{me.finishLine}</p>
                  {/* the house shown (one for now): the catalogue remembers it and sends him back to it (16/12/2026) */}
                  <a className="md-btn md-btn--y" href={to(`/maison-eco/choisir?d=${SHOWN_IDS[0]}`)}>
                    {me.finishGo}
                  </a>
                </div>
              </div>
            </div>
          </section>

          {/* Saif 17/12/2026: «شنوّة نضمنو؟» — علينا عشر سنين على الهيكل، على الشريك، وموش علينا (lib/garantie.ts) */}
          <section className="mx-garantie" aria-labelledby="mx-garantie-t">
            <div className="container" style={{ paddingBlock: 'clamp(28px, 5vw, 56px)' }}>
              <Garantie locale={locale} id="mx-garantie" compact />
            </div>
          </section>

          <section className="mx-steps" aria-labelledby="mx-steps-t">
            <div className="container">
              <h2 id="mx-steps-t">{me.stepsTitle}</h2>
              <p className="mx-incl-lead">{me.stepsLead}</p>
              <ol>
                {PHASES.map((p) => (
                  <li key={p.name.fr}>{p.name[locale]}</li>
                ))}
              </ol>
            </div>
          </section>

          <section className="md-cta" aria-labelledby="mx-cta-t" data-animate="">
            <div className="container">
              <div className="md-cta-box" data-up="">
                <Ic3d name="key" size={96} className="md-cta-ic ic3d" />
                <div>
                  <h2 id="mx-cta-t">{me.ctaTitle}</h2>
                  <p>{me.ctaLine}</p>
                </div>
                <div className="md-cta-acts">
                  <a className="md-btn md-btn--y" href={to('/commencer')}>
                    {me.ctaStart}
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
