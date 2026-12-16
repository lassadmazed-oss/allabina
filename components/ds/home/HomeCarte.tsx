import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import { CardPromo, CardPromoBack } from '@/components/carte/CardFace'
import HcStage from '@/components/ds/home/HcStage'
import { Ic3d, Ico, v } from '@/components/ds/parts'
import { CARD_MONTHS, CARD_PRICE_TTC, cardDiscountLabel } from '@/lib/carte'
import { currencyLabel, fillText, formatNumber } from '@/lib/format'
import type { Locale } from '@/lib/i18n'
import { carteText } from '@/lib/i18n/carte'
import { SITE_URL } from '@/lib/seo'
import '@/styles/ds-carte.css'
import '@/styles/v4/home-carte.css'

/**
 * «بطاقة اللّبنة» في الصفحة الأولى (Saif 11/12/2026: «in the landing page create a new section presenting the card, and a
 * one page he can open from that section to understand more»). لوحة كحلة على ورق، البطاقة الذهبية جنب الكلام: الشعار،
 * ثلاث نقاط، السوم بحروفو، و«اعرف أكثر على البطاقة» ← /carte-labina (الصفحة اللي تشرح كلّ شي) و«نحبّ البطاقة» ← الطلب.
 * قدّاش من شريك حقيقي (موش «مثال») يعطي تخفيض وأكبر تخفيض: كان فمّا برك.
 * البلاصة: بعد «قصص النجاح» (اللي تقعد تحت «شركاؤنا» طول، tests/home-nijah).
 *
 * Saif 16/12/2026 («ديزاين احلى… قاعدة تقول لك كحله في كحله… تتحرك شويه… ظهر كود كير»): اللوحة ولّات فاتحة بضوء
 * ذهبي ورا البطاقة، والبطاقة الكحلة هي النجمة: تطلع وتهبط، تلمع، تتقلب وحدها وتوري ظهرها برمز QR حقيقي يحلّ صفحة
 * البطاقة، وبالفأرة تميل معاك (HcStage). تحتها «كيفاش تخدم؟» في ثلاث خطوات.
 */
const POINT_ICONS = ['handshake', 'phone', 'coins'] as const
const STEP_ICONS = ['wallet', 'phone', 'pricetag'] as const

export default function HomeCarte({ locale, count, best }: { locale: Locale; count: number; best: number }) {
  const c = carteText(locale)
  const h = c.home
  const page = `/${locale}/carte-labina`
  return (
    <section className="hc" id="carte-labina" aria-labelledby="hc-title" data-animate>
      <div className="container">
        <div className="hc-panel">
          <div className="hc-text">
            <p className="hc-pill" data-up>
              <Ic3d name="key-gold" size={30} />
              {c.name}
            </p>
            <h2 id="hc-title" className="hc-h2" data-up style={v({ '--d': '.06s' })}>
              {c.slogan1}{' '}
              <span className="hc-gold">
                {c.slogan2}
                <svg viewBox="0 0 200 24" preserveAspectRatio="none" aria-hidden="true">
                  <path d="M4 17C60 5 140 3 196 12" />
                </svg>
              </span>
            </h2>
            <p className="hc-lead" data-up style={v({ '--d': '.1s' })}>
              {c.pub.lead}
            </p>
            <ul className="hc-points">
              {h.points.map((p, k) => (
                <li key={p.t} data-up style={v({ '--d': `${0.14 + k * 0.04}s` })}>
                  <Ic3d name={POINT_ICONS[k] ?? 'handshake'} size={44} />
                  <span>
                    <b>{p.t}</b>
                    <small>{p.d}</small>
                  </span>
                </li>
              ))}
            </ul>
            <div className="hc-buy" data-up style={v({ '--d': '.26s' })}>
              <p className="hc-price" id="hc-price">
                <b className="num">
                  {formatNumber(CARD_PRICE_TTC)} <small>{currencyLabel(locale)}</small>
                </b>
                <span>
                  {c.pub.perYear} · {c.pub.ttc}
                </span>
                <AmountWords amount={CARD_PRICE_TTC} locale={locale} />
              </p>
              <p className="hc-acts">
                <Link href={page} className="btn btn-primary btn-lg" id="hc-more">
                  {h.more}
                  <Ico id="arrow" className="i i-move" />
                </Link>
                <Link href={`${page}/demande`} className="btn btn-outline-dark btn-lg" id="hc-ask">
                  {c.pub.cta}
                </Link>
              </p>
            </div>
          </div>
          <div className="hc-visual" data-up style={v({ '--d': '.12s' })}>
            <HcStage>
              <div className="hc-float">
                <div className="hc-tiltbox">
                  <div className="hc-flip">
                    <div className="hc-face hc-face--front">
                      <CardPromo locale={locale} valid={fillText(c.pub.mockValid, { n: CARD_MONTHS })} id="hc-card-gold" className="hc-promo" />
                    </div>
                    {/* الظهر: نفس الرابط متاع «اعرف أكثر»، فقارئ الشاشة يخطفو */}
                    <div className="hc-face hc-face--back" aria-hidden="true">
                      <CardPromoBack locale={locale} qr={`${SITE_URL}${page}`} scan={h.scan} id="hc-card-back" />
                    </div>
                  </div>
                </div>
              </div>
              <span className="hc-floor" aria-hidden="true" />
            </HcStage>
            <ol className="hc-steps" aria-label={h.stepsTitle}>
              {h.steps.map((s, k) => (
                <li key={s}>
                  <span className="hc-step-ic">
                    <Ic3d name={STEP_ICONS[k] ?? 'wallet'} size={34} />
                  </span>
                  <b>{s}</b>
                </li>
              ))}
            </ol>
            {count > 0 && (
              <p className="hc-stats" id="hc-stats">
                <span>{fillText(h.count, { n: count })}</span>
                {best > 0 && (
                  <span>
                    {h.best} <b dir="ltr">{cardDiscountLabel(best)}</b>
                  </span>
                )}
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
