import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import { Ic3d, Ico, pick, v } from '@/components/ds/parts'
import { adHref, type ShownAd } from '@/lib/ads'
import type { CatalogueArticle } from '@/lib/choice-queries'
import { articleSlug, type ChoiceCategory } from '@/lib/choices'
import { companyPhoneHref, companyPhoneLabel } from '@/lib/company'
import { sizedFile } from '@/lib/file-image'
import { formatNumber } from '@/lib/format'
import { inLocale } from '@/lib/french-text'
import type { Locale } from '@/lib/i18n'

/**
 * آخر الصفحة الأولى = index.html في التصميم كيما هو: «واجهة الشركاء» (القطع بالمساحات، تتبدّل وحدها)، و«عندك مشروع؟».
 * شريط «شركاء اللَّبنة» اللي كان هنا ولّى «شركاؤنا»، القسم الثاني (components/ds/home/HomeShuraka.tsx، أمر صاحب المشروع
 * 07/12/2026؛ التصميم خبّاه هو زادة) — الشركاء ما يتعاودوش مرّتين في الصفحة.
 *
 * المعطيات حقيقية عوض أمثلة التصميم: القطع من الكاتالوج المنشور (choice_catalogue)، والإعلان أوّل إعلان «الواجهة الكبيرة».
 * زدنا (القطع الناقصة): المبلغ بالحروف تحت كلّ ثمن، وصورة بديلة كي القطعة ما عندهاش تصويرة.
 */

const ARROW = <Ico id="arrow" className="i" />

/** مساحات «واجهة الشركاء» كيما في التصميم (data-k والأيقونة)، مربوطة بأصناف الكاتالوج */
const OFFER_TABS: { k: string; code: string; ic: string }[] = [
  { k: 'bath', code: 'sanitaire', ic: 'bathtub' },
  { k: 'furniture', code: 'mobilier', ic: 'sofa' },
  { k: 'kitchen', code: 'cuisine', ic: 'faucet' },
  { k: 'light', code: 'eclairage', ic: 'bulb' },
  { k: 'paint', code: 'peinture', ic: 'paint' },
  { k: 'garden', code: 'jardin', ic: 'olive' },
  { k: 'doors', code: 'portes', ic: 'door' },
  { k: 'windows', code: 'fenetres', ic: 'house' },
  { k: 'floors', code: 'revetement-sol', ic: 'floor' },
  { k: 'tiles', code: 'faience', ic: 'wall' },
]
/** كم قطعة في كلّ مساحة (التصميم: ثمانية)، وكم مساحة تبان في «الكلّ» (التصميم: ثمانية، أوّل قطعة من كلّ وحدة) */
const PER_TAB = 8
const ALL_PICKS = 8

export function HomeOffers({
  locale,
  articles,
  categories,
  stageOf,
  ad,
}: {
  locale: Locale
  articles: CatalogueArticle[]
  categories: ChoiceCategory[]
  /** المرحلة متاع كلّ صنف في «لبنة بلبنة» (فارغة كي البرنامج مسكّر) */
  stageOf: Map<string, number>
  ad: ShownAd | null
}) {
  const L = pick(locale)
  const to = (p: string) => `/${locale}${p}`
  const dt = L('د.ت', 'DT')
  // المساحات اللي فيها قطع برك، بترتيب التصميم؛ صنف جديد من الإدارة يتزاد في الآخر بأيقونة السوم
  const known = new Map(OFFER_TABS.map((x) => [x.code, x]))
  const codes = [...new Set(articles.map((a) => a.category_code))]
  const tabs = [...OFFER_TABS.filter((x) => codes.includes(x.code)), ...codes.filter((c) => !known.has(c)).map((c) => ({ k: c, code: c, ic: 'pricetag' }))]
  const nameOf = (code: string) => {
    const c = categories.find((x) => x.code === code)
    return c ? L(c.name_ar, c.name_fr) : code
  }
  const items = tabs.flatMap((tab, n) =>
    articles
      .filter((a) => a.category_code === tab.code)
      .slice(0, PER_TAB)
      .map((a, i) => ({ tab, a: inLocale(locale, a, ['name', 'company_name']), first: i === 0 && n < ALL_PICKS }))
  )
  const link = ad ? adHref(ad, locale) : null

  return (
    <section className="offers" id="offers" aria-labelledby="offers-title" data-animate>
      <div className="container">
        <div className="of-head">
          <div className="of-copy">
            <p className="of-kicker" data-up>
              <span className="of-disc">
                <Ic3d name="palette" size={28} />
              </span>
              {L('واجهة الشركاء', 'La vitrine des partenaires')}
            </p>
            <h2 id="offers-title" data-up style={v({ '--d': '.06s' })}>
              {L('أفكار أكثر، وخيارات ', 'Plus d’idées, et des choix plus ')}
              <span className="mark">
                {L('أوسع', 'larges')}
                <svg viewBox="0 0 200 24" preserveAspectRatio="none" aria-hidden="true">
                  <path pathLength={1} d="M3 15C50 6 140 4 197 11" />
                </svg>
              </span>
            </h2>
            <p className="of-lead" data-up style={v({ '--d': '.12s' })}>
              {L('منتجات وعروض من شركاء اللَّبنة. اكتشف عروض شركائنا وابدأ مشروعك بأفضل الحلول.', 'Des produits et des offres des partenaires Al Labina. Découvrez leurs offres et lancez votre projet avec les meilleures solutions.')}
            </p>
          </div>
          {items.length > 0 && (
            <div className="of-tabs" role="tablist" aria-label={L('واجهة الشركاء', 'La vitrine des partenaires')} data-up style={v({ '--d': '.18s' })}>
              <button className="of-tab is-on" type="button" role="tab" aria-selected="true" aria-controls="of-board" data-k="all">
                <span className="of-tab-ic">
                  <Ic3d name="pricetag" size={28} />
                </span>
                {L('الكلّ', 'Tout')}
              </button>
              {tabs.map((tab) => (
                <button key={tab.k} className="of-tab" type="button" role="tab" aria-selected="false" aria-controls="of-board" data-k={tab.k} tabIndex={-1}>
                  <span className="of-tab-ic">
                    <Ic3d name={tab.ic} size={28} />
                  </span>
                  {nameOf(tab.code)}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="of-body">
          <div className="of-board" id="of-board" role="tabpanel" aria-label={L('منتجات وعروض من شركاء اللَّبنة', 'Produits et offres des partenaires Al Labina')}>
            <ul className="of-grid" data-peek>
              {items.map(({ tab, a, first }) => {
                const stage = stageOf.get(a.category_code)
                const photo = a.cover ? `/api/files/partner/${a.cover}` : null
                return (
                  <li key={a.article_id} className="of-item" data-k={tab.k} data-pick={first ? '1' : undefined}>
                    <Link className="of-card" href={to(`/choix/${articleSlug(a.ref)}`)}>
                      <span className="of-ph">
                        {photo ? (
                          // eslint-disable-next-line @next/next/no-img-element -- الصورة تتقرا من /api/files بعد فحص الظهور
                          <img src={sizedFile(photo, 640)} srcSet={`${sizedFile(photo, 320)} 320w, ${sizedFile(photo, 640)} 640w`} sizes="(max-width: 760px) 46vw, 240px" width={640} height={480} alt="" loading="lazy" decoding="async" />
                        ) : (
                          <span className="ds-ph-ic" aria-hidden="true">
                            <Ic3d name={tab.ic} size={96} />
                          </span>
                        )}
                        {stage && (
                          <span className="of-st">
                            {L('المرحلة', 'Étape')} <bdi>{stage}</bdi>
                          </span>
                        )}
                      </span>
                      <span className="of-info">
                        <small className="of-shop">{a.company_name}</small>
                        <b className="of-name">{a.name}</b>
                        <span className="of-price">
                          <bdi>{formatNumber(a.price, 3)}</bdi> {dt}
                        </span>
                        <AmountWords amount={a.price} locale={locale} className="ds-words" />
                      </span>
                      <span className="of-go" aria-hidden="true">
                        {ARROW}
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ul>
            <p className="of-foot">
              <span>
                {/* no partner count here: it counted the «مثال» examples and said 26 next to «11 شريك» above (audit 17/12/2026) */}
                <b>{articles.length}</b> {L('قطعة في الكاتالوج، بالأسعار المرجعية', 'pièces au catalogue, aux prix de référence')}
              </span>
              <Link href={to('/partenaires')}>
                {L('شركاء اللَّبنة', 'Les partenaires Al Labina')} {ARROW}
              </Link>
            </p>
          </div>

          <aside className="of-side" data-up style={v({ '--d': '.2s' })}>
            <div className="of-ad">
              <div className="of-ad-card">
                <span className="of-ad-ph">
                  {ad ? (
                    // eslint-disable-next-line @next/next/no-img-element -- تتقرا من /api/files بعد فحص أنّ الإعلان ظاهر
                    <img className="ds-ad-img" src={sizedFile(`/api/files/ad/${ad.id}`, 160)} alt="" loading="lazy" decoding="async" />
                  ) : (
                    <Ic3d name="paint" size={65} />
                  )}
                </span>
                <span className="of-ad-txt">
                  <span className="of-ad-tag">{ad && !ad.is_test ? L('إعلان', 'Publicité') : L('تجربة · TEST', 'Essai · TEST')}</span>
                  {ad && link ? (
                    link.external ? (
                      <a href={link.href} target="_blank" rel="noopener sponsored">
                        <b>{ad.title}</b>
                      </a>
                    ) : (
                      <Link href={link.href}>
                        <b>{ad.title}</b>
                      </Link>
                    )
                  ) : (
                    <b>{ad ? ad.title : L('دهن داخلي أبيض مطفي', 'Peinture intérieure blanc mat')}</b>
                  )}
                  <small>{ad ? (ad.subtitle ?? ad.advertiser_name) : L('بطاقة تجربة: هكذا يظهر إعلانك', 'Carte d’essai : voici comment s’affiche votre publicité')}</small>
                </span>
              </div>
              <div className="of-ad-acts">
                <Link className="btn-hero magnetic" href={to('/publicite')}>
                  <span>{L('أعلن هنا', 'Annoncez ici')}</span>
                  <span className="arrow-swap arrow-swap--3d" aria-hidden="true">
                    <Ic3d name="megaphone" size={30} />
                    <Ic3d name="megaphone" size={30} />
                  </span>
                </Link>
                {/* «شوف الباكات» في بلايص أكثر (Saif 10/12/2026) */}
                <span className="of-ad-more">
                  <Link className="of-ad-packs" href={to('/packs')}>
                    <Ic3d name="coins" size={24} />
                    {L('شوف الباكات', 'Voir les packs')}
                  </Link>
                  <Link className="of-ad-link" href={to('/fournisseur/inscription')}>
                    {L('سجّل شركتك', 'Inscrivez votre entreprise')} {ARROW}
                  </Link>
                </span>
              </div>
            </div>
            <nav className="of-tools" aria-label={L('اكتشف', 'Découvrir')}>
              {[
                { href: '/prix', ic: 'pricetag', ar: 'مرصد الأسعار', fr: 'L’observatoire des prix' },
                { href: '/annuaire', ic: 'addressbook', ar: 'دليل الشركات', fr: 'L’annuaire des entreprises' },
                { href: '/modeles', ic: 'blueprint', ar: 'نماذج', fr: 'Modèles' },
                { href: '/partenaires', ic: 'handshake', ar: 'الشركاء', fr: 'Les partenaires' },
              ].map((x) => (
                <Link key={x.href} className="of-tool" href={to(x.href)}>
                  <span className="of-tool-ic">
                    <Ic3d name={x.ic} size={38} />
                  </span>
                  {L(x.ar, x.fr)}
                </Link>
              ))}
            </nav>
          </aside>
        </div>
      </div>
    </section>
  )
}

export function HomeCta({ locale }: { locale: Locale }) {
  const L = pick(locale)
  return (
    <section className="cta-band" aria-labelledby="cta-title">
      <svg className="cta-bricks" aria-hidden="true">
        <rect width="100%" height="100%" fill="url(#bricks-dark)" />
      </svg>
      <div className="container cta-grid">
        <div className="cta-inner" data-reveal>
          <h2 id="cta-title">{L('عندك مشروع؟ نحسبوه معاك قبل ما تبني.', 'Un projet ? On le calcule avec vous avant de construire.')}</h2>
          <p>{L('تبني، تكمّل ولا تجدّد: احكيلنا على مشروعك وفريقنا يرجعلك.', 'Construire, terminer ou rénover : parlez-nous de votre projet et notre équipe vous rappelle.')}</p>
          <div className="cta-actions">
            <Link className="btn btn-dark btn-lg magnetic" href={`/${locale}/simulateur?kind=construction`}>
              {L('قدّر كلفة مشروعك', 'Estimez le coût de votre projet')} <Ico id="arrow" className="i i-move" />
            </Link>
            <a className="btn btn-outline-dark btn-lg btn-call" href={companyPhoneHref()}>
              <span className="btn-ic3d">
                <Ic3d name="phone" size={32} />
              </span>
              <span dir="ltr">{companyPhoneLabel()}</span>
            </a>
          </div>
        </div>
        <div className="cta-stage" aria-hidden="true">
          <span className="cta-sun" />
          <span className="cta-orbit" />
          <svg className="cta-seal" viewBox="0 0 120 120">
            <path id="cta-arc" d="M60 60m-46 0a46 46 0 1 1 92 0a46 46 0 1 1-92 0" fill="none" />
            <text>
              <textPath href="#cta-arc" textLength={286} lengthAdjust="spacing">
                AL LABINA • AL LABINA • AL LABINA •
              </textPath>
            </text>
          </svg>
          {/* eslint-disable-next-line @next/next/no-img-element -- صور التصميم بنسخها، كيما هي */}
          <img className="cta-hero" src="/ds/icons/ai/scene-engineer.webp" srcSet="/ds/icons/ai/scene-engineer-460.webp 460w, /ds/icons/ai/scene-engineer.webp 760w" sizes="(max-width: 900px) 260px, 360px" width={760} height={1013} alt="" loading="lazy" decoding="async" />
          <span className="cta-float cta-float--a">
            <Ic3d name="coins" size={23} />
          </span>
          <span className="cta-float cta-float--b">
            <Ic3d name="blueprint" size={23} />
          </span>
          <span className="cta-float cta-float--c">
            <Ic3d name="magnifier" size={23} />
          </span>
        </div>
      </div>
    </section>
  )
}
