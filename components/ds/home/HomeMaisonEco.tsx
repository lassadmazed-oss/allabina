import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import { Ico, pick, v } from '@/components/ds/parts'
import { TEXTS } from '@/components/maison-eco/ui/texts'
import { fillText } from '@/lib/format'
import type { Locale } from '@/lib/i18n'
import { DESIGNS } from '@/lib/maison-eco/catalog'
import { formatBuildRange } from '@/lib/maison-eco/delivery'
import { HERO } from '@/lib/maison-eco/images'
import { PRICE_EXCL_TAG, PRICE_PER_M2 } from '@/lib/maison-eco/pricing'
import { SIZES } from '@/lib/maison-eco/types'
import '@/styles/v4/home-maison-eco.css'

/**
 * «المنزل الاقتصادي السريع» on the home page (Saif 15/12/2026: «publish it, add it to the landing page», placed right
 * under the hero image). One wide panel on the house render: the name, the promise, three facts (690 DT HT per m²
 * with its words, 60–90 days, how many designs in how many sizes) and «اختار دارك» → /maison-eco, the configurator.
 * Every word comes from the page's own texts (components/maison-eco/ui/texts.ts) or its catalogue, so the two never
 * disagree. Prefix hme- (home maison éco).
 */
export default function HomeMaisonEco({ locale }: { locale: Locale }) {
  const t = TEXTS[locale]
  const L = pick(locale)
  const page = `/${locale}/maison-eco`
  const designs = fillText(L('{n} {n|تصميم|تصاميم}', '{n} {n|modèle|modèles}'), { n: DESIGNS.length })
  const sizes = fillText(L('{n} {n|قياس|قياسات}', '{n} {n|taille|tailles}'), { n: SIZES.length })
  return (
    <section className="hme" id="maison-eco" aria-labelledby="hme-title" data-animate>
      <div className="container">
        <div className="hme-panel">
          {/* eslint-disable-next-line @next/next/no-img-element -- the render's own WebP copies (lib/maison-eco/images) */}
          <img className="hme-img" src={HERO.src} srcSet={HERO.srcSet} sizes="(max-width: 900px) 100vw, 1200px" width={HERO.w} height={HERO.h} alt="" loading="lazy" decoding="async" />
          <div className="hme-shade" aria-hidden="true" />
          <div className="hme-text">
            <p className="hme-pill" data-up>
              <span className="hme-new">{L('جديد', 'Nouveau')}</span>
              {t.brand}
            </p>
            <h2 id="hme-title" className="hme-h2" data-up style={v({ '--d': '.06s' })}>
              {t.introTitle}
            </h2>
            <p className="hme-lead" data-up style={v({ '--d': '.1s' })}>
              {t.introLine}
            </p>
            <ul className="hme-facts" data-up style={v({ '--d': '.14s' })}>
              <li id="hme-price">
                <b className="num">
                  {PRICE_PER_M2} <small>{t.perM2}</small>
                </b>
                <AmountWords amount={PRICE_PER_M2} locale={locale} />
              </li>
              <li>
                <b>{formatBuildRange(locale)}</b>
                <small>{t.badge}</small>
              </li>
              <li>
                <b className="num">{designs}</b>
                <small>{sizes}</small>
              </li>
            </ul>
            <p className="hme-acts" data-up style={v({ '--d': '.2s' })}>
              <Link href={page} className="btn btn-primary btn-lg" id="hme-go">
                {L('اختار دارك', 'Choisir ma maison')}
                <Ico id="arrow" className="i i-move" />
              </Link>
              <small className="hme-tax">{PRICE_EXCL_TAG[locale]}</small>
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}
