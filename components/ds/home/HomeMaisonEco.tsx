import { Ic3d, pick, v } from '@/components/ds/parts'
import { iconHref } from '@/components/ds/sprite-url'
import { designById } from '@/components/maison-eco/ui/data'
import { TEXTS } from '@/components/maison-eco/ui/texts'
import { amountWords } from '@/lib/amount-words'
import type { Locale } from '@/lib/i18n'
import { DESIGNS } from '@/lib/maison-eco/catalog'
import { SYSTEM_PARTS, exteriorOf, interiorOf, stagesOf, systemOf } from '@/lib/maison-eco/images'
import { PRICE_PER_M2 } from '@/lib/maison-eco/pricing'
import { SIZES } from '@/lib/maison-eco/types'
import '@/styles/v4/home-maison-eco.css'

/**
 * «المنزل الاقتصادي السريع» on the home page, right under the hero (Saif 15/12/2026: «publish it, add it to the landing
 * page»; then «I want the landing page section to look like this, not like how it is», with a shot of /maison-eco's
 * own top): the same top as the page. The chip («جديد من اللّبنة · المنزل الاقتصادي السريع»), the title with the gold
 * words and the swoosh, the line, the three white facts (690 DT HT per m² with its words, 60 to 90 days, how many
 * designs in which sizes), «شوف الديار» and «شنوّة داخل في السوم؟», and on the other side three pictures fanned (the
 * façade, the house, the living room) that open the house on the page. Every word and picture comes from the page's
 * own texts and catalogue (components/maison-eco/ui/texts.ts, lib/maison-eco/images.ts), so the two never disagree.
 * Here the title is an h2 (the home has its own h1) and the pictures load lazily (the section is under the fold).
 * Prefix hme- (home maison éco).
 */
export default function HomeMaisonEco({ locale }: { locale: Locale }) {
  const t = TEXTS[locale]
  const L = pick(locale)
  const page = `/${locale}/maison-eco`
  // the page's three pictures: a house with its pool once rendered, its façade, its living room — a tap opens the house
  // one house on the site, the unfinished house first (Saif 15/12/2026: «the house should show the unfinished first,
  // then at the end the final»): its walls in blocks big, its slab, then the finished façade
  const fanHouse = '100-medina'
  const one = designById(fanHouse)
  const steps = stagesOf('medina', 1)
  const finished = exteriorOf('medina', 1)
  const block = steps?.find((s) => s.stage === 'bloc')?.img ?? finished
  const slab = steps?.find((s) => s.stage === 'dalle')?.img ?? interiorOf('salon', one?.mood ?? 'clair')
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
  return (
    <section className="hme" id="maison-eco" aria-labelledby="hme-title" data-animate>
      <span className="pt-sun" aria-hidden="true"></span>
      <span className="pt-dotgrid" aria-hidden="true"></span>
      <div className="container hme-in">
        <div>
          <p className="pt-chip" data-up>
            <Ic3d name="stopwatch" size={36} />
            {t.heroChip} · {t.brand}
          </p>
          <h2 id="hme-title" data-up style={v({ '--d': '.06s' })}>
            {t.heroTitleA}{' '}
            <span className="pt-gold">
              {t.heroTitleB}
              <svg className="pt-swoosh" viewBox="0 0 300 40" preserveAspectRatio="none" aria-hidden="true">
                <path d="M2 31C70 14 170 7 298 15c-120 1-214 9-290 24Z" />
              </svg>
            </span>
            <span className="pt-spark" aria-hidden="true">
              <i></i>
              <i></i>
            </span>
          </h2>
          <p className="hme-lead" data-up style={v({ '--d': '.12s' })}>
            {t.heroLead}
          </p>
          <ul className="hme-facts" data-up style={v({ '--d': '.18s' })}>
            <li id="hme-price">
              <b>
                <bdi>{PRICE_PER_M2}</bdi> <small>{t.dt}</small>
              </b>
              <span>
                {t.factPerM2}
                <span className="ds-words">{amountWords(PRICE_PER_M2, locale)}</span>
              </span>
            </li>
            <li>
              {/* a word between the two numbers: «60 لـ90», never a dash that flips in Arabic */}
              <b>{t.range}</b>
              <span>{t.factDays}</span>
            </li>
            {DESIGNS.length === 1 && one ? (
              <li>
                <b>
                  <bdi>{one.size}</bdi> <small>{t.m2}</small>
                </b>
                <span>
                  {t.beds(one.bedrooms)} · {t.levels(one.levels as 1 | 2)}
                </span>
              </li>
            ) : (
              <li>
                <b>
                  <bdi>{DESIGNS.length}</bdi>
                </b>
                <span>
                  {t.factDesigns} · {t.factSizes(Math.min(...SIZES), Math.max(...SIZES))}
                </span>
              </li>
            )}
          </ul>
          {/* the construction system in one line, to its section (Saif 15/12/2026: «value them, keep them present») */}
          <a className="hme-sys" href={`${page}#mx-sys`} data-up style={v({ '--d': '.21s' })}>
            <span className="hme-sys-ph" aria-hidden="true">
              {SYSTEM_PARTS.map((k) => (
                // eslint-disable-next-line @next/next/no-img-element -- a small round picture
                <img key={k} src={systemOf(k).srcSet.split(' ')[0]} alt="" width={480} height={270} loading="lazy" decoding="async" />
              ))}
            </span>
            {t.sysChip}
            {arrow}
          </a>
          <div className="hme-cta" data-up style={v({ '--d': '.24s' })}>
            <a className="hme-btn hme-btn--ink" href={page} id="hme-go">
              <span>{t.heroGo}</span>
              {arrow}
            </a>
            <a className="hme-btn hme-btn--line" href={`${page}#mx-incl`}>
              <Ic3d name="blueprint" size={30} />
              {t.heroIncl}
            </a>
          </div>
        </div>

        <a className="hme-art" href={`${page}?d=${fanHouse}`} aria-label={L('شوف الدار', 'Voir la maison')} data-up style={v({ '--d': '.1s' })}>
          <figure className="hme-fan hme-fan--b">
            {/* eslint-disable-next-line @next/next/no-img-element -- static WebP in three widths */}
            <img src={slab.src} srcSet={slab.srcSet} sizes="(max-width: 900px) 40vw, 260px" alt="" width={slab.w} height={slab.h} loading="lazy" decoding="async" />
            <figcaption>
              <i></i>
              {t.view.dalle}
            </figcaption>
          </figure>
          <figure className="hme-fan hme-fan--a">
            {/* eslint-disable-next-line @next/next/no-img-element -- static WebP in three widths */}
            <img src={block.src} srcSet={block.srcSet} sizes="(max-width: 900px) 62vw, 360px" alt="" width={block.w} height={block.h} loading="lazy" decoding="async" />
            <figcaption>
              <i></i>
              {one?.name[locale]} · {t.artBlock}
            </figcaption>
          </figure>
          <figure className="hme-fan hme-fan--c">
            {/* eslint-disable-next-line @next/next/no-img-element -- static WebP in three widths */}
            <img src={finished.src} srcSet={finished.srcSet} sizes="(max-width: 900px) 40vw, 260px" alt="" width={finished.w} height={finished.h} loading="lazy" decoding="async" />
            <figcaption>
              <i></i>
              {t.groupFinal}
            </figcaption>
          </figure>
        </a>
      </div>
    </section>
  )
}
