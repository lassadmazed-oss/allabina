import Link from 'next/link'
import PartnersBack from '@/components/ds/partenaires/PartnersBack'
import TopRibbon from '@/components/ds/partenaires/TopRibbon'
import { metierIcon } from '@/components/ds/partenaires/metiers'
import { Ic3d, Ico, v } from '@/components/ds/parts'
import PublicHeader from '@/components/PublicHeader'
import { fileImage, sizedFile } from '@/lib/file-image'
import { partnerIn } from '@/lib/french-text'
import { getDict, nameOf, type Locale } from '@/lib/i18n'
import { isExampleName } from '@/lib/opening'
import { TRIAL_PACK, partnerSlug } from '@/lib/partners'
import { publicCatalogue, publicDesignCounts, publicDirectory, publicGalleryHeads, publicGovernorates } from '@/lib/public-cache'
import { FAMILY_ART, FAMILY_ICON, PARTNER_FAMILIES, familyOf, type PartnerFamily } from '@/lib/shuraka'
import '@/styles/ds/partenaires.css'
import '@/styles/ds/partners-home.css'
import '@/styles/ds-v4.css'
import '@/styles/v4/partners-families.css'

/** قسم طويل: 8 بطاقات، والباقي يوصّلو «شوف الـN الكلّ» للدليل الكامل (موش يرسمو في الـHTML — وزن الصفحة، #6، 11/12/2026) */
export const FAMILY_FIRST = 8
/** العائلة → مجموعة الدليل (الفرز) لرابط «شوف الكلّ»: المعماريون والتمويل مجموعتهم، والعائلتان متاع المزوّدين ← مجموعة المزوّدين */
const FAMILY_GROUP: Record<PartnerFamily, string> = { architectes: 'architectes', materiaux: 'fournisseurs', ateliers: 'fournisseurs', financement: 'banques' }
/** «من خدمة شركائنا»: صورة لكلّ شريك، 16 على الأكثر */
export const WORK_MAX = 16

/** عرض البطاقة (partners-home.css): زوز في السطر حتّى 820، ومن بعد أربعة، والحاوية 1200 */
const CARD_SIZES = '(max-width: 640px) calc(50vw - 23px), (max-width: 820px) calc(50vw - 36px), (max-width: 1240px) calc(25vw - 26px), 284px'
/** عرض تصويرة الشريط (partners-families.css) */
const SHOT_SIZES = '(max-width: 640px) 62vw, 280px'
const BANNER_ICONS = ['shop', 'upload', 'phone']

type Card = {
  id: string
  slug: string
  name: string
  trade: string
  tradeName: string
  city: string
  photo: string | null
  logo: string | null
  featured: boolean
  /** «شريك اللَّبنة» (24/12/2026): ثبّتو الفريق — الأوّل في عائلتو، وبطاقتو بشريطة */
  top: boolean
  example: boolean
  family: PartnerFamily
}
type Shot = { card: Card; src: string }

/** «… (مثال)» ← الاسم بلا العلامة (العلامة تبان وحدها على البطاقة) */
const withoutExample = (name: string): string => name.replace(/\s*\((مثال|exemple)\)\s*$/i, '')

/**
 * «شركاؤنا» (/partenaires، صاحب المشروع 09/12/2026: «you summed up everything, I don't like that. I want you to separate the
 * partners: the architects, the …, different sections, or like our partners, some of the work of our partners»):
 *   1. الرأس: «شركاؤنا» وسطرو (نفس كلام القسم في الصفحة الأولى).
 *   2. أزرار العائلات بأعدادها (lib/shuraka.ts familyOf، العائلة الفارغة ما تبانش): كلّ زرّ ينزل لقسمو في نفس الصفحة؛
 *      و«فرز» صغير ← الدليل بالفرز والخريطة (/partenaires/filtre، كيف قبل، ما تنحّى منو شيء).
 *   3. «من خدمة شركائنا»: شريط تصاور حقيقية من خدمتهم (تصاميم المعماريين، قطعهم، صورهم)، بالاسم والصنعة، والتصويرة
 *      ← صفحة الشريك. شريك بلا تصويرة ما يدخلش؛ وشركات «مثال» ما تدخلش (موش خدمة حقيقية).
 *   4. قسم لكلّ عائلة بعنوانها وعددها: البطاقة بالتصويرة، الشعار، الاسم، الصنعة، المدينة؛ المميّز في الأوّل داخل قسمو
 *      بـ«شريك مميّز». كلّ شريك يبان مرّة وحدة. 2 في السطر في التليفون، 4 في الكمبيوتر؛ أكثر من 8 ← «شوف الـN الكلّ».
 *   5. «عندك شركة؟ اعرضها معانا» في الآخر (نفس الشريط متاع الصفحة الأولى).
 * البطاقة والشريط بكلاسات «شركاؤنا» في الصفحة الأولى (partners-home.css، ds-v4.css). صفحة مخبّية: بلا جلسة.
 */
export default async function FamiliesView({ locale }: { locale: Locale }) {
  const t = getDict(locale)
  const x = t.v4public.home
  const w = t.v4public.partnersPage
  const to = (path: string) => `/${locale}${path}`
  const [directory, governorates, catalogue] = await Promise.all([publicDirectory(undefined, undefined, undefined), publicGovernorates(), publicCatalogue(undefined, undefined)])
  const ids = directory.map((p) => p.supplier_id)
  const [designs, galleries] = await Promise.all([
    publicDesignCounts(directory.filter((p) => familyOf(p.trade) === 'architectes').map((p) => p.supplier_id)),
    publicGalleryHeads(ids),
  ])
  // صور القطع لكلّ شريك (الكاتالوج مرتّب: المميّز ثمّ الأجدد)
  const pieces = new Map<string, string[]>()
  for (const a of catalogue) if (a.cover) pieces.set(a.supplier_id, [...(pieces.get(a.supplier_id) ?? []), a.cover])

  const cityOf = (code: string | null): string => {
    const g = code ? governorates.find((z) => z.code === code) : undefined
    return g ? nameOf(locale, g) : ''
  }

  const shots: Shot[] = []
  const cards: Card[] = directory.map((row, i) => {
    const p = partnerIn(locale, row)
    // صور الباك برك (max_photos)، كيما صفحتو
    const gallery = (galleries.get(row.supplier_id) ?? []).slice(0, Math.max(0, row.max_photos ?? 0)).map((id) => `/api/files/partner/${id}`)
    const design = designs.get(row.supplier_id)?.cover
    const designPhoto = design ? `/api/files/model/${design}` : null
    const piecePhotos = (pieces.get(row.supplier_id) ?? []).map((id) => `/api/files/partner/${id}`)
    // البطاقة: صورتو، ولّا تصميم منشور (المعماري)، ولّا قطعة من كتالوجو — نفس الدليل
    const photo = (row.cover ? `/api/files/partner/${row.cover}` : null) ?? designPhoto ?? piecePhotos[0] ?? null
    const example = isExampleName(row.company_name)
    const card: Card = {
      id: row.supplier_id,
      slug: partnerSlug(row.ref),
      name: withoutExample(p.company_name),
      trade: row.trade,
      tradeName: t.partners.trades[row.trade] ?? row.trade,
      city: cityOf(row.governorate_code),
      photo,
      logo: row.logo_media_id ? `/api/files/partner/${row.logo_media_id}` : null,
      featured: row.featured,
      top: !!row.pinned_at,
      example,
      family: familyOf(row.trade),
    }
    // الشريط: خدمة حقيقية، تصويرة غير اللي على بطاقتو كي تكون (التصميم، القطعة، صورة أخرى)
    if (!example && photo) {
      const work = [designPhoto, ...piecePhotos, ...gallery].filter((s): s is string => !!s)
      shots[i] = { card, src: work.find((s) => s !== photo) ?? photo }
    }
    return card
  })

  // «شريك اللَّبنة» في الأوّل (24/12/2026)، ثمّ المميّز، ثمّ الحقيقي قبل «مثال»، ثمّ ترتيب الدليل (المثبّتين بدورهم)
  const rank = (c: Card): number => (c.top ? 0 : 4) + (c.featured ? 0 : 2) + (c.example ? 1 : 0)
  const order = new Map(cards.map((c, i) => [c.id, i]))
  const byRank = (a: Card, b: Card) => rank(a) - rank(b) || (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0)
  const families = PARTNER_FAMILIES.map((f) => ({ f, list: cards.filter((c) => c.family === f).sort(byRank) })).filter((g) => g.list.length > 0)

  // الشريط: عائلة بعائلة بالدور (معماري، موادّ، ورشة…)، باش ما يبداش بعشرة من نفس الصنعة
  const byFamily = PARTNER_FAMILIES.map((f) => shots.filter((s): s is Shot => !!s && s.card.family === f).sort((a, b) => byRank(a.card, b.card)))
  const strip: Shot[] = []
  for (let r = 0; strip.length < WORK_MAX && byFamily.some((l) => l.length > r); r++) for (const l of byFamily) if (l[r] && strip.length < WORK_MAX) strip.push(l[r])

  return (
    <>
      <PublicHeader locale={locale} t={t} path="/partenaires" overlay solid />
      <div className="ds ds-c-partenaires">
        <main id="main" className="pf">
          <section className="pp-hero pf-hero" aria-labelledby="pf-title" data-animate>
            <span className="pt-sun" aria-hidden="true" />
            <span className="pt-dotgrid" aria-hidden="true" />
            <span className="pt-hands" aria-hidden="true">
              <Ic3d name="handshake" size={382} eager className="" />
            </span>
            <div className="container pp-hero-in">
              <p className="pt-chip" data-up>
                <Ic3d name="handshake" size={36} eager />
                {x.kicker}
              </p>
              <h1 id="pf-title" data-up style={v({ '--d': '.06s' })}>
                <span className="pt-gold">
                  {x.title}
                  <svg className="pt-swoosh" viewBox="0 0 300 40" preserveAspectRatio="none" aria-hidden="true">
                    <path d="M2 31C70 14 170 7 298 15c-120 1-214 9-290 24Z" />
                  </svg>
                </span>
              </h1>
              <p className="pt-lead" data-up style={v({ '--d': '.12s' })}>
                {x.lead}
              </p>
              <nav className="pf-chips" id="partner-families" aria-label={w.familiesLabel} data-up style={v({ '--d': '.18s' })}>
                {families.map(({ f, list }) => (
                  <a key={f} className="pf-chip" href={`#famille-${f}`}>
                    <Ic3d name={FAMILY_ICON[f]} size={26} eager />
                    <span>{w.families[f]}</span>
                    <b className="pf-chip-n num">{list.length}</b>
                  </a>
                ))}
                <Link className="pf-sort" href={to('/partenaires/filtre')} title={w.sortHint}>
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
                    <circle cx="16" cy="7" r="2" />
                    <circle cx="10" cy="17" r="2" />
                  </svg>
                  {w.sort}
                </Link>
              </nav>
            </div>
          </section>

          {strip.length > 0 && (
            <section className="pf-work" aria-labelledby="pf-work-title">
              <div className="container">
                <div className="pf-head">
                  <h2 id="pf-work-title">{w.work}</h2>
                  <p>{w.workLine}</p>
                </div>
              </div>
              <ul className="pf-strip" id="partner-work">
                {strip.map(({ card, src }) => (
                  <li key={card.id}>
                    <Link className="pf-shot" href={to(`/partenaires/${card.slug}`)}>
                      {/* eslint-disable-next-line @next/next/no-img-element -- تتقرا من /api/files بعد فحص الظهور */}
                      <img {...fileImage(src, 'card', SHOT_SIZES)} width={640} height={800} alt="" loading="lazy" decoding="async" />
                      <span className="pf-shot-cap">
                        <b dir="auto">{card.name}</b>
                        <small>{card.tradeName}</small>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {families.map(({ f, list }) => (
            <section key={f} className="pf-fam" id={`famille-${f}`} aria-labelledby={`famille-${f}-title`}>
              <div className="container">
                <div className="pf-head pf-fam-head">
                  <span className="pf-fam-ic" aria-hidden="true">
                    <Ic3d name={FAMILY_ICON[f]} size={44} />
                  </span>
                  <div>
                    <h2 id={`famille-${f}-title`}>
                      {w.families[f]} <span className="pf-n num">{list.length}</span>
                    </h2>
                    <p>{w.familyLines[f]}</p>
                  </div>
                </div>
                <ul className="pn-grid">
                  {list.slice(0, FAMILY_FIRST).map((c) => (
                    <FamilyCard key={c.id} card={c} href={to(`/partenaires/${c.slug}`)} featured={x.featured} top={x.top} exampleLabel={w.example} />
                  ))}
                </ul>
                {list.length > FAMILY_FIRST && (
                  // الباقي ما يترسمش في الـHTML (وزن الصفحة): «شوف الـN الكلّ» ← الدليل الكامل بالفرز والخريطة (#6، 11/12/2026)
                  <div className="pf-more">
                    <Link className="pf-more-btn" href={to(`/partenaires/filtre?groupe=${FAMILY_GROUP[f]}`)}>
                      {w.seeAll.replace('{n}', String(list.length))}
                      <Ico id="arrow" className="i" />
                    </Link>
                  </div>
                )}
              </div>
            </section>
          ))}

          <section className="pf-join" aria-labelledby="pn-banner-t">
            <div className="container">
              {/* «عندك شركة؟ اعرضها معانا»: نفس الشريط اللي في آخر «شركاؤنا» في الصفحة الأولى */}
              <aside className="pn-banner">
                <span className="pn-banner-ic" aria-hidden="true">
                  <Ic3d name="handshake" size={88} />
                </span>
                <div className="pn-banner-copy">
                  <h2 id="pn-banner-t">{x.join}</h2>
                  <p>{x.bannerText}</p>
                  <ul>
                    {x.bannerPoints.map((point, i) => (
                      <li key={point}>
                        <Ic3d name={BANNER_ICONS[i] ?? 'medal'} size={28} />
                        {point}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="pn-banner-go">
                  <Link className="pn-banner-btn" href={to(`/fournisseur/inscription?pack=${TRIAL_PACK}`)}>
                    <span>{x.bannerCta}</span>
                    <span className="pn-banner-btn-ic" aria-hidden="true">
                      <Ico id="arrow" className="i" />
                    </span>
                  </Link>
                  <small>{x.bannerNote}</small>
                </div>
              </aside>
            </div>
          </section>

          {/* جاي من التقدير ولّا من طلب مشروع (?from=…): كبسولة ترجّعك لمشروعك */}
          <PartnersBack locale={locale} />
        </main>
      </div>
    </>
  )
}

/**
 * بطاقة الشريك: نفس بطاقة «شركاؤنا» في الصفحة الأولى (pn-card)، و«مثال» على الشركات المصنوعة للتجربة. بلا تصويرة ← تصويرة
 * عائلتو، وبلا شعار ← أيقونة صنعتو (المنسّق 10/12/2026: «the financing card shows an empty grey photo… any partner without
 * a photo should get its family's picture, not a blank»).
 */
function FamilyCard({ card: c, href, featured, top, exampleLabel }: { card: Card; href: string; featured: string; top: string; exampleLabel: string }) {
  return (
    <li>
      <Link className={`pn-card${c.top ? ' pn-card--top' : c.featured ? ' pn-card--star' : ''}`} href={href}>
        <span className={`pn-ph${c.photo ? '' : ' pn-ph--art'}`}>
          {c.photo ? (
            // eslint-disable-next-line @next/next/no-img-element -- تتقرا من /api/files بعد فحص الظهور
            <img {...fileImage(c.photo, 'card', CARD_SIZES)} width={640} height={480} alt="" loading="lazy" decoding="async" />
          ) : (
            // تصويرة العائلة (من تصاور الموقع، موش خدمة الشريك)
            // eslint-disable-next-line @next/next/no-img-element -- صورة ثابتة من public/ds
            <img src={FAMILY_ART[c.family]} width={480} height={320} alt="" loading="lazy" decoding="async" />
          )}
          {c.featured && !c.top && <span className="pn-flag">{featured}</span>}
          {c.example && <span className="pf-ex">{exampleLabel}</span>}
          {c.top && <TopRibbon label={top} />}
        </span>
        <span className={`pn-logo${c.logo ? '' : ' pn-logo--trade'}`}>
          {c.logo ? (
            // eslint-disable-next-line @next/next/no-img-element -- الشعار من /api/files
            <img src={sizedFile(c.logo, 160)} srcSet={`${sizedFile(c.logo, 320)} 2x`} width={160} height={160} alt="" loading="lazy" decoding="async" />
          ) : (
            <Ic3d name={metierIcon(c.trade)} size={40} />
          )}
        </span>
        <span className="pn-body">
          <b className="pn-name" dir="auto">
            {c.name}
          </b>
          <span className="pn-trade">
            <Ic3d name={metierIcon(c.trade)} size={22} />
            {c.tradeName}
          </span>
          {c.city && (
            <span className="pn-city">
              <Ic3d name="pin" size={16} />
              {c.city}
            </span>
          )}
        </span>
      </Link>
    </li>
  )
}
