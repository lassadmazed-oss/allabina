import { Ic3d, pick, v } from '@/components/ds/parts'
import { iconHref } from '@/components/ds/sprite-url'
import { getDict, type Locale } from '@/lib/i18n'
import type { Craft } from '@/lib/pros'
import '@/styles/v4/home-hirafiyin.css'

/** The crafts shown as chips on the home section (the page /professionnels lists all fifteen). */
const HOME_CRAFTS: { c: Craft; ic: string }[] = [
  { c: 'macon', ic: 'bricks' },
  { c: 'electricien', ic: 'bulb' },
  { c: 'plombier', ic: 'faucet' },
  { c: 'peintre', ic: 'paint' },
  { c: 'carreleur', ic: 'floor' },
  { c: 'menuisier', ic: 'door' },
  { c: 'transporteur', ic: 'roadmap' },
  { c: 'chefchantier', ic: 'hardhat' },
]

/** Three worksite photos of the design (public/ds/images/px), each with the craft it shows. */
const PHOTOS: { src: string; c: Craft; cls: string }[] = [
  { src: '/ds/images/px/chantier-2-480.webp', c: 'macon', cls: 'hhf-ph--a' },
  { src: '/ds/images/px/chantier-1-480.webp', c: 'electricien', cls: 'hhf-ph--b' },
  { src: '/ds/images/px/chantier-4-480.webp', c: 'carreleur', cls: 'hhf-ph--c' },
]

/**
 * «تخدم بيديك؟» on the home page, after «فريق اللّبنة» (Saif 19/12/2026: take the craftsmen band off the partners page
 * and the packs page, «createa seprete section in the landing page and create its seprtate page»). A dark band: the
 * chip, the title with the gold word, the line (packs are not for craftsmen), eight crafts as chips with their icons,
 * «ابعثلنا شنوّة تتقن» straight to the form and «اعرف أكثر» to the craftsmen page /professionnels, and three worksite
 * photos with their craft. The photos are illustrations, never presented as the team. Prefix hhf- (home hirafiyin).
 */
export default function HomeHirafiyin({ locale }: { locale: Locale }) {
  const L = pick(locale)
  const crafts = getDict(locale).pros.crafts
  const page = `/${locale}/professionnels`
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
    <section className="hhf" id="hirafiyin" aria-labelledby="hhf-title" data-animate>
      <div className="container hhf-in">
        <div className="hhf-txt">
          <p className="hhf-chip" data-up>
            <Ic3d name="hardhat" size={34} />
            {L('الحرفيّين', 'Artisans')}
          </p>
          <h2 id="hhf-title" data-up style={v({ '--d': '.06s' })}>
            {L('تخدم ', 'Vous travaillez ')}
            <span className="hhf-gold">{L('بيديك', 'de vos mains')}</span>
            {L('؟', ' ?')}
          </h2>
          <p className="hhf-lead" data-up style={v({ '--d': '.12s' })}>
            {L(
              'بنّاء، كهربائي، سبّاك، ناقل… الباكات موش ليك. ابعثلنا شنوّة تتقن وشنوّة خدمت، وكي تناسب خدمتك مشاريعنا نكلّموك.',
              'Maçon, électricien, plombier, transporteur… les packs ne sont pas pour vous. Dites-nous ce que vous savez faire et ce que vous avez réalisé : si votre travail correspond à nos chantiers, on vous appelle.'
            )}
          </p>
          <ul className="hhf-crafts" data-up style={v({ '--d': '.18s' })} aria-label={L('الحرف', 'Les métiers')}>
            {HOME_CRAFTS.map(({ c, ic }) => (
              <li key={c}>
                <Ic3d name={ic} size={26} />
                {crafts[c]}
              </li>
            ))}
            <li className="hhf-more">{L('وحرف أخرى', 'et d’autres métiers')}</li>
          </ul>
          <div className="hhf-cta" data-up style={v({ '--d': '.24s' })}>
            <a className="hhf-btn hhf-btn--go" href={`${page}#form`}>
              {L('ابعثلنا شنوّة تتقن', 'Dites-nous ce que vous savez faire')}
              {arrow}
            </a>
            <a className="hhf-btn hhf-btn--line" href={page}>
              {L('اعرف أكثر', 'En savoir plus')}
            </a>
          </div>
          <p className="hhf-free" data-up style={v({ '--d': '.3s' })}>
            <Ic3d name="shield" size={24} />
            {L('ببلاش وبلا حساب: طلبك يوصل لفريق اللّبنة برك.', 'Gratuit et sans compte : votre demande arrive à l’équipe Al Labina seule.')}
          </p>
        </div>
        <a className="hhf-art" href={page} aria-label={L('صفحة الحرفيّين', 'La page des artisans')}>
          {PHOTOS.map((p) => (
            <figure key={p.c} className={`hhf-ph ${p.cls}`}>
              {/* eslint-disable-next-line @next/next/no-img-element -- صورة التصميم كيما هي */}
              <img src={p.src} alt="" width={480} height={480} loading="lazy" decoding="async" />
              <figcaption>
                <i aria-hidden="true" />
                {crafts[p.c]}
              </figcaption>
            </figure>
          ))}
        </a>
      </div>
    </section>
  )
}
