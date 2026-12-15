import Link from 'next/link'
import { Ic3d, Ico, pick, v } from '@/components/ds/parts'
import { HOME_HOUSES, designById, money, priceOf, type Design } from '@/components/maison-eco/ui/data'
import { TEXTS } from '@/components/maison-eco/ui/texts'
import { amountWords } from '@/lib/amount-words'
import type { Locale } from '@/lib/i18n'
import { DESIGNS } from '@/lib/maison-eco/catalog'
import { galleryOf } from '@/lib/maison-eco/images'
import { PRICE_PER_M2 } from '@/lib/maison-eco/pricing'
import { SIZES } from '@/lib/maison-eco/types'
import '@/styles/v4/home-maison-eco.css'

/**
 * «المنزل الاقتصادي السريع» on the home page, right under the hero (Saif 15/12/2026: «publish it, add it to the
 * landing page»; then «redesign this»: the dark picture panel became a light section like the rest of the home).
 * The section head (kicker, title with the gold word, one line, «شوف الديار الكلّ»), three facts with their 3D icons
 * (690 DT HT per m² with its words, 60 to 90 days, how many designs in which sizes) and four real houses as the
 * /maison-eco cards: a tap opens that house's popup there (?d=). Every word comes from the page's own texts
 * (components/maison-eco/ui/texts.ts) and its catalogue, so the two never disagree. Prefix hme- (home maison éco).
 */
export default function HomeMaisonEco({ locale }: { locale: Locale }) {
  const t = TEXTS[locale]
  const L = pick(locale)
  const page = `/${locale}/maison-eco`
  const houses = HOME_HOUSES.map((id) => designById(id)).filter((d): d is Design => !!d)
  return (
    <section className="hme" id="maison-eco" aria-labelledby="hme-title">
      <div className="container">
        <div className="hme-head" data-animate>
          <div>
            <p className="hme-kicker" data-up>
              <span className="hme-new">{L('جديد', 'Nouveau')}</span>
              {t.brand}
            </p>
            <h2 id="hme-title" data-up style={v({ '--d': '.06s' })}>
              {t.heroTitleA} <span className="hme-gold">{t.heroTitleB}</span>
            </h2>
            <p className="hme-lead" data-up style={v({ '--d': '.1s' })}>
              {t.introLine}
            </p>
          </div>
          <Link className="hme-all" href={page} id="hme-go" data-up style={v({ '--d': '.14s' })}>
            <span>{L('شوف الديار الكلّ', 'Voir toutes les maisons')}</span>
            <span className="hme-all-ic" aria-hidden="true">
              <Ico id="arrow" className="i" />
            </span>
          </Link>
        </div>

        <ul className="hme-facts" data-animate>
          <li id="hme-price" data-up>
            <Ic3d name="calculator" size={52} />
            <span>
              <b>
                <bdi>{PRICE_PER_M2}</bdi> <small>{t.dt}</small>
              </b>
              <span className="hme-fact-sub">{t.factPerM2}</span>
              <span className="ds-words">{amountWords(PRICE_PER_M2, locale)}</span>
            </span>
          </li>
          <li data-up style={v({ '--d': '.06s' })}>
            <Ic3d name="stopwatch" size={52} />
            <span>
              {/* a word between the two numbers: «60 لـ90 يوم», never a dash range that flips in Arabic */}
              <b>{t.range}</b>
              <span className="hme-fact-sub">{t.factDays}</span>
            </span>
          </li>
          <li data-up style={v({ '--d': '.12s' })}>
            <Ic3d name="blueprint" size={52} />
            <span>
              <b>
                <bdi>{DESIGNS.length}</bdi> {t.factDesigns}
              </b>
              <span className="hme-fact-sub">{t.factSizes(Math.min(...SIZES), Math.max(...SIZES))}</span>
            </span>
          </li>
        </ul>

        <ul className="hme-houses" data-animate>
          {houses.map((d, i) => {
            const img = galleryOf(d)[0]
            const price = priceOf(d)
            return (
              <li key={d.id} data-up style={v({ '--d': `${0.05 * i}s` })}>
                <Link className="hme-card" href={`${page}?d=${d.id}`}>
                  <span className="hme-ph">
                    {/* eslint-disable-next-line @next/next/no-img-element -- static WebP in three widths */}
                    <img src={img.src} srcSet={img.srcSet} sizes="(max-width: 640px) 78vw, (max-width: 1100px) 40vw, 290px" alt={d.name[locale]} width={img.w} height={img.h} loading="lazy" decoding="async" />
                    <span className="hme-m2">
                      <bdi>{d.size}</bdi> <small>{t.m2}</small>
                    </span>
                  </span>
                  <span className="hme-body">
                    <span className="hme-by">
                      {t.styles[d.style]}
                      <em>{t.badgeShort}</em>
                    </span>
                    <b className="hme-name">{d.name[locale]}</b>
                    <span className="hme-specs">
                      <span>{t.bedsShort(d.bedrooms)}</span>
                      <span>{t.levels(d.levels)}</span>
                      <span>{t.baths(d.bathrooms)}</span>
                    </span>
                    <span className="hme-price">
                      <bdi dir="ltr">{money(price)}</bdi> <small>{t.dt}</small>
                    </span>
                    <span className="ds-words">{amountWords(price, locale)}</span>
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
