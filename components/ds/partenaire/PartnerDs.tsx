import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Suspense, type ReactNode } from 'react'
import AmountWords from '@/components/AmountWords'
import PartnersMap from '@/components/PartnersMap'
import { WhenParam } from '@/components/UrlFlash'
import PartnerAsk from '@/components/ds/partenaire/PartnerAsk'
import PartnerLive, { type PvPhoto } from '@/components/ds/partenaire/PartnerLive'
import { PvAdd, PvBasket } from '@/components/ds/partenaire/PartnerPick'
import { PartnerPortfolio, PartnerReferences, PartnerServices } from '@/components/ds/partenaire/PartnerSlots'
import { metierIcon } from '@/components/ds/partenaires/metiers'
import { Ic3d, Ico, pick, v } from '@/components/ds/parts'
import { TRADE_ICONS } from '@/lib/catalogue'
import { articleSlug } from '@/lib/choices'
import { displayPhone } from '@/lib/citizens'
import { companyPhoneHref, companyPhoneLabel, companyWhatsappHref } from '@/lib/company'
import { sizedFile, type ImageWidth } from '@/lib/file-image'
import { architectWorks, referenceWorks } from '@/lib/ds/portfolio'
import { flashTexts } from '@/lib/form'
import { currencyLabel, formatNumber } from '@/lib/format'
import { articleIn, hasArabic, partnerIn, tagsIn } from '@/lib/french-text'
import { getDict, nameOf, type Locale } from '@/lib/i18n'
import { firstModels, type HouseModel } from '@/lib/model-queries'
import { coverOf } from '@/lib/models'
import { isExampleName } from '@/lib/opening'
import { taglineOf } from '@/lib/partner-profile'
import { ARCHITECT_TRADES, LOAN_YEARS, leadKindOf, partnerSlug, refFromSlug } from '@/lib/partners'
import { publicCatalogue, publicChoiceCategories, publicDirectory, publicGovernorates, publicLbina, publicModelSettings, publicModelsOf, publicPartner, publicPartnerMeta } from '@/lib/public-cache'
import { directionsHref, localDigits, perkIn, stagesForCategory, stagesForTrade, whatsappOf, type MapPin } from '@/lib/shuraka'
import '@/styles/ds/partenaire.css'
import '@/styles/ds/gallery.css'
import '@/styles/ds-b2/partenaire.css'

/**
 * صفحة الشريك = partenaire.html متاع التصميم كيما هو (07/12/2026، «use every design I made exactly… a full remake»):
 * الغلاف بتصاورهم (هو العارض)، بطاقة الهويّة على طرفو، المنتجات والأسعار و«سلّتي»، تصاميمهم، «عن الشركة» والمربّعات،
 * شركاء آخرين في نفس الولاية، وبطاقة الطلب اللي تتبعك؛ وفي التليفون شريط «اتّصل / اطلب». التصميم يبنيها في المتصفّح
 * من معطيات مكتوبة (partenaire.js)؛ هنا تترسم في الخادم من القاعدة، والحركة في PartnerLive وgallery.ts.
 * للمزوّد، المصنع، البنك والمعماري الداخلي؛ المعماري عندو صفحتو (components/ds/architecte/ArchitectDs.tsx).
 *
 * زدنا (كانو في الصفحة القديمة، بلغة التصميم): المرجع و«موثّق»، الامتياز والكلمات، واتساب والموقع، «اطبع»،
 * «وين تلقاهم» بالخريطة الحقيقية (Leaflet/OSM، PartnersMap) والطريق والفروع والولايات، المرحلة والوحدة والمبلغ بالحروف
 * تحت كلّ ثمن، «+» على السلّة الحقيقية (PartnerPick)، الفورم على الفعل الحقيقي مع المبلغ والمدّة للبنك وTurnstile
 * و?modele= و?ok/?err (PartnerAsk)، تصاميم المعماري الداخلي بالعدد من الإدارة و«شوف الكلّ»، والفرنسية بالمراية.
 * بلايص Packs v2 (فارغين حتّى يتدمج main): PartnerSlots.tsx.
 *
 * الصفحة مخبّية لكلّ زائر: ما تقراش الجلسة؛ الحساب، السلّة و?… يجيو في المتصفّح.
 */

/** صورة من /api/files بنسخها (التصميم: ?w=160|320|640|960|1280) */
function Pic({ kind, id, ws = [320, 640], sizes, eager = false, first = false, alt = '' }: { kind: 'partner' | 'model'; id: string; ws?: ImageWidth[]; sizes: string; eager?: boolean; first?: boolean; alt?: string }) {
  const url = `/api/files/${kind}/${id}`
  return (
    // eslint-disable-next-line @next/next/no-img-element -- الصورة تتقرا من /api/files بعد فحص الظهور
    <img
      src={sizedFile(url, ws[ws.length - 1])}
      srcSet={ws.map((x) => `${sizedFile(url, x)} ${x}w`).join(', ')}
      sizes={eager ? sizes : `auto, ${sizes}`}
      alt={alt}
      width={640}
      height={480}
      loading={eager ? 'eager' : 'lazy'}
      fetchPriority={first ? 'high' : undefined}
      decoding="async"
    />
  )
}

/** «شركة مثال» (صنعناها للتجربة): الاسم بلا «(مثال)»، والعلامة «مثال» ظاهرة كيما التصميم */
const withoutExample = (name: string): string => name.replace(/\s*\((مثال|exemple)\)\s*$/i, '')
const arabic = (s: string) => /[؀-ۿ]/.test(s)
/** القطع اللي تبان في الصفحة؛ الباقي في الكتالوج الكامل */
const ITEMS_SHOWN = 24
/** التصاور في العارض: الغلاف + «كلّ الصور» */
const PHOTOS_MAX = 40

const SWAP = (
  <span className="arrow-swap" aria-hidden="true">
    <Ico id="arrow" className="i" />
    <Ico id="arrow" className="i" />
  </span>
)

export default async function PartnerDs({ locale, slug }: { locale: Locale; slug: string }) {
  const t = getDict(locale)
  const L = pick(locale)
  const fr = locale === 'fr'
  const to = (p: string) => `/${locale}${p}`
  const ref = refFromSlug(slug)
  if (!ref) notFound()
  const [raw, governorates, categories, lbina, directory, modelSettings] = await Promise.all([
    publicPartner(ref),
    publicGovernorates(),
    publicChoiceCategories(),
    publicLbina(),
    publicDirectory(undefined, undefined, undefined),
    publicModelSettings(),
  ])
  if (!raw) notFound()

  // الصفحة الفرنسية والنصّ مازال بالعربي: قارئ الشاشة يقراه بالعربي، والتعاليق العربية ما تبانش
  const textLang = (text: string | null) => (fr && hasArabic(text) ? 'ar' : undefined)
  const arText = (text: string | null) => (textLang(text) ? { lang: 'ar', dir: 'rtl' as const } : {})
  const localized = partnerIn(locale, raw)
  const partner = fr ? { ...localized, tags: tagsIn(locale, localized.tags), media: localized.media.map((m) => ({ ...m, caption: textLang(m.caption) ? null : m.caption })) } : localized
  const kind = leadKindOf(partner.trade)
  const arch = (ARCHITECT_TRADES as readonly string[]).includes(partner.trade)
  const example = isExampleName(raw.company_name)
  const name = withoutExample(partner.company_name)
  const latin = !fr && !arabic(name)
  const nameNode: ReactNode = latin ? (
    <bdi lang="en" dir="ltr">
      {name}
    </bdi>
  ) : (
    <span {...arText(name)}>{name}</span>
  )
  const here = to(`/partenaires/${partnerSlug(partner.ref)}`)
  const catalogueHref = to(`/choix?partenaire=${partnerSlug(partner.ref)}`)
  const zoneOf = (code: string | null) => {
    const n = nameOf(locale, governorates.find((g) => g.code === code))
    return n === '—' ? '' : n
  }
  const zone = zoneOf(partner.governorate_code)
  const trade = t.partners.trades[partner.trade]
  const icon = metierIcon(partner.trade)

  // Packs v2 (lib/ds/portfolio.ts): المعماري الداخلي ← الخدمات وملفّ الأعمال؛ الشركات الأخرى (موش البنك) ← المشاريع المرجعية
  const [catalogue, designs, meta, works] = await Promise.all([
    publicCatalogue(undefined, partner.supplier_id),
    arch ? publicModelsOf(partner.supplier_id) : Promise.resolve([] as HouseModel[]),
    publicPartnerMeta([partner.supplier_id]),
    arch ? architectWorks(partner, locale, t, zoneOf) : kind !== 'financing' ? referenceWorks(partner, locale, t, zoneOf).then((projects) => ({ services: [], collections: [], projects })) : Promise.resolve({ services: [], collections: [], projects: [] }),
  ])
  const { services, collections, projects } = works
  const articles = catalogue.slice(0, partner.max_articles).map((a) => articleIn(locale, a))
  const verified = meta.get(partner.supplier_id)?.verified ?? false
  const tagline = taglineOf(partner)
  const perk = perkIn(locale, partner)
  const logo = partner.logo_media_id

  // الهاتف: رقمهم كي يكون (والمثال ما عندوش رقم حقيقي: اللّبنة)؛ واتساب للجوّال برك
  const phone = example ? null : localDigits(partner.phone)
  const telHref = phone ? `tel:+216${phone}` : example ? companyPhoneHref() : null
  const telLabel = phone ? displayPhone(phone) : example ? companyPhoneLabel() : null
  const whatsapp = example ? null : whatsappOf(partner.phone)
  const waText = L(`السلام، لقيت «${name}» في اللّبنة ونحبّ نسأل على عرض.`, `Bonjour, j’ai trouvé « ${name} » sur Al Labina et je voudrais une offre.`)
  const waHref = whatsapp ? `https://wa.me/${whatsapp}?text=${encodeURIComponent(waText)}` : example ? companyWhatsappHref(waText) : null
  const website = example ? null : partner.website

  // «لبنة بلبنة» (كي البرنامج محلول): مراحل صنف الشركة، ومرحلة كلّ قطعة من صنفها في الكاتالوج
  const stages = lbina.enabled ? lbina.params.stages : []
  const stageIds = stagesForTrade(partner.trade, stages)
  const pad = (n: number) => String(n).padStart(2, '0')
  const stageOf = (category: string) => stagesForCategory(category, stages)[0]

  // تصاميم المعماري الداخلي: العدد من الإدارة (0 = الكلّ)، و«شوف الكلّ» (?tous=1) يحلّ الباقي في المتصفّح
  const shownDesigns = firstModels(designs, modelSettings.architect_designs_count)
  const moreDesigns = designs.slice(shownDesigns.length)
  const titleOf = (m: HouseModel) => (fr ? m.title_fr : m.title_ar)
  const designTitles = designs.map((m) => ({ slug: m.slug, title: titleOf(m) }))

  // التصاور: أعمالهم بتعاليقها، ثمّ صور القطع، ثمّ واجهات التصاميم — بلا تكرار (كيما PIC.all في التصميم)
  type Ph = { kind: 'partner' | 'model'; id: string; cap: string }
  const pics: Ph[] = []
  const seen = new Set<string>()
  const add = (p: Ph) => {
    if (seen.has(p.id) || pics.length >= PHOTOS_MAX) return
    seen.add(p.id)
    pics.push(p)
  }
  for (const m of partner.media) add({ kind: 'partner', id: m.id, cap: m.caption ?? '' })
  for (const a of articles) if (a.cover) add({ kind: 'partner', id: a.cover, cap: a.name })
  for (const m of designs) {
    const c = coverOf(m.images)
    if (c) add({ kind: 'model', id: c.id, cap: titleOf(m) })
  }
  const photos: PvPhoto[] = pics.map((p) => ({ src: sizedFile(`/api/files/${p.kind}/${p.id}`, 1280), thumb: sizedFile(`/api/files/${p.kind}/${p.id}`, 320), cap: p.cap, alt: p.cap || name }))
  const cover = pics.slice(0, 3)

  // «عن الشركة»: التعريف (والمثال: سطرو، والعلامة تقول البقيّة)؛ ما يتعاودش كي هو نفس السطر
  const about = example ? tagline : partner.presentation
  const showAbout = !!about && about !== tagline

  // «وين تلقاهم»: المقرّ على الخريطة، الطريق، الفروع والولايات
  const directions = directionsHref(partner)
  const coverage = [...new Set([zone, ...partner.branches.map((b) => zoneOf(b.governorate_code))].filter(Boolean))]
  const pin: MapPin[] =
    partner.lat !== null && partner.lng !== null
      ? [{ slug: partnerSlug(partner.ref), name, trade, icon: TRADE_ICONS[partner.trade] ?? 'store', lat: partner.lat, lng: partner.lng, place: zone, address: partner.address, phone: telLabel, href: directions ?? `${here}#location` }]
      : []
  const showWhere = pin.length > 0 || partner.branches.length > 0 || !!directions

  // «شركاء آخرين في <الولاية>»: نفس الولاية (كيما التصميم)، وإلّا أيّ شريك
  const rest = directory.filter((x) => x.supplier_id !== partner.supplier_id)
  const sameZone = partner.governorate_code ? rest.filter((x) => x.governorate_code === partner.governorate_code) : []
  const others = (sameZone.length > 0 ? sameZone : rest).slice(0, 4).map((x) => partnerIn(locale, x))

  // نصوص بطاقة الطلب: كيما التصميم، والبنك بنصوصو
  const ask = arch ? L('احكي مع المعماري', 'Parler à l’architecte') : kind === 'financing' ? t.bank.requestTitle : L('اطلب عرض سعر', 'Demander un devis')
  const lead = arch
    ? L('اكتب اسمك ورقمك، والمعماري يكلّمك باش تحكيو على مشروعك.', 'Laissez votre nom et votre numéro : l’architecte vous appelle pour parler de votre projet.')
    : kind === 'financing'
      ? t.bank.requestLede
      : L(`اكتب اسمك ورقمك، و${name} يكلّمك ويعطيك العرض.`, `Laissez votre nom et votre numéro : ${name} vous appelle avec son offre.`)
  const texts = flashTexts(
    t,
    ['choice_saved', 'lead_sent', 'consult_sent', 'financing_sent'],
    ['choice_client_only', 'not_found', 'article_gone', 'basket_full', 'citizen_name', 'phone_invalid', 'loan_amount', 'loan_duration', 'human_check', 'form_busy', 'form_too_many', 'generic'],
  )

  const cur = currencyLabel(locale)
  const m2 = L('م²', 'm²')
  const TYPES: Record<string, string> = { villa: L('فيلا', 'Villa'), maison: L('دار', 'Maison'), duplex: L('دوبلكس', 'Duplex'), appartement: L('شقّة', 'Appartement'), autre: L('نوع آخر', 'Autre') }
  const rooms = (n: number) => (fr ? `${n} chambre${n > 1 ? 's' : ''}` : `${n} ${n === 1 ? 'غرفة' : 'غرف'}`)
  const levels = (n: number) => (fr ? (n === 1 ? 'Un niveau' : `${n} niveaux`) : n === 1 ? 'طابق واحد' : `${n} طوابق`)
  const catName = (code: string) => {
    const n = nameOf(locale, categories.find((c) => c.code === code))
    return n === '—' ? '' : n
  }

  const modelCard = (m: HouseModel, k: number) => {
    const c = coverOf(m.images)
    const title = titleOf(m)
    return (
      <li key={m.id} style={v({ '--k': k })}>
        <Link className="pv-model" href={to(`/modeles/${m.slug}`)}>
          <span className="pv-model-ph">
            {c && <Pic kind="model" id={c.id} sizes="(max-width: 760px) 46vw, 260px" alt={title} />}
            <span className="pv-m2">
              <bdi dir="ltr">{formatNumber(m.area_m2)}</bdi> {m2}
            </span>
          </span>
          <b>{title}</b>
          <small>{[TYPES[m.housing_type] ?? m.housing_type, m.bedrooms !== null ? rooms(m.bedrooms) : '', levels(m.floors)].filter(Boolean).join(' · ')}</small>
        </Link>
      </li>
    )
  }
  const seeAll =
    moreDesigns.length > 0 ? (
      <p className="ds-pv-allrow">
        <Link id="architect-designs-all" className="pv-more" href={`${here}?tous=1#architect-designs`}>
          {L('شوف الكلّ', 'Tout voir')} · <bdi dir="ltr">{formatNumber(designs.length)}</bdi> <Ico id="arrow" className="i" />
        </Link>
      </p>
    ) : null

  return (
    <div className="ds ds-c-partenaire ds-c-gallery">
      <main id="main" className="pv">
        {/* ============ الشريك: تصاورهم غلاف (هو العارض)، وبطاقة الهويّة على طرفو ============ */}
        <section className="pv-hero" aria-labelledby="pv-name" data-animate>
          <span className="pv-sun" aria-hidden="true" />
          <div className="container">
            <div className="ds-pv-top" data-up>
              <nav className="pv-bc" aria-label={L('مسار الصفحة', 'Fil d’Ariane')}>
                <Link href={to('/partenaires')}>{L('الشركاء', 'Partenaires')}</Link>
                <Ico id="chev" className="i" />
                <Link href={to(`/partenaires?metier=${partner.trade}`)}>{trade}</Link>
              </nav>
              <button className="ds-pv-print" type="button" data-print>
                <Ic3d name="laptop" size={22} eager />
                {L('اطبع', 'Imprimer')}
              </button>
            </div>

            <div className={`pv-cover pv-cover--${cover.length || 1}`} id="works" data-cover data-up style={v({ '--d': '.05s' })}>
              {cover.length > 0 ? (
                <>
                  {cover.map((x, k) => (
                    <button key={x.id} className="pv-cv" type="button" data-photo={k} aria-label={L(`كبّر الصورة ${k + 1}`, `Agrandir la photo ${k + 1}`)}>
                      {k === 0 ? <Pic kind={x.kind} id={x.id} ws={[640, 960, 1280]} sizes="(max-width: 760px) 100vw, 820px" eager first alt={x.cap || name} /> : <Pic kind={x.kind} id={x.id} sizes="(max-width: 760px) 50vw, 420px" alt={x.cap} />}
                      {x.cap && <span className="pv-cv-t">{x.cap}</span>}
                    </button>
                  ))}
                  {pics.length > 1 && (
                    <button className="gv-more" type="button" data-photo={0}>
                      <span className="gv-more-fan" aria-hidden="true">
                        {[0, 1, 2].map((k) => {
                          const x = pics[k % pics.length]
                          return (
                            // eslint-disable-next-line @next/next/no-img-element -- الصورة تتقرا من /api/files بعد فحص الظهور
                            <img key={k} src={sizedFile(`/api/files/${x.kind}/${x.id}`, 160)} alt="" width={28} height={26} loading="lazy" decoding="async" />
                          )
                        })}
                      </span>
                      {L('كلّ الصور', 'Toutes les photos')}
                      <b dir="ltr">{pics.length}</b>
                    </button>
                  )}
                </>
              ) : (
                <span className="pv-cv-empty">
                  <Ic3d name={icon} size={150} eager />
                </span>
              )}
            </div>

            <div className="pv-id" id="partner-head" data-up style={v({ '--d': '.14s' })}>
              <span className="pv-logo">{logo ? <Pic kind="partner" id={logo} ws={[320]} sizes="128px" eager alt={name} /> : <Ic3d name={icon} size={128} eager />}</span>
              <div className="pv-id-txt">
                <h1 id="pv-name">{nameNode}</h1>
                <p className="pv-meta">
                  <span className="pv-meta-cat">
                    <span className="pv-ic">
                      <Ic3d name={icon} size={26} eager />
                    </span>
                    <span>{trade}</span>
                  </span>
                  {zone && (
                    <span>
                      <span className="pv-ic">
                        <Ic3d name="pin" size={26} eager />
                      </span>
                      <span>{zone}</span>
                    </span>
                  )}
                  {partner.pinned_at && (
                    <span className="pv-top">
                      <Ico id="check" className="i" />
                      {L('شريك اللَّبنة', 'Partenaire Al Labina')}
                    </span>
                  )}
                  {partner.featured && !partner.pinned_at && (
                    <span className="pv-star">
                      <Ico id="star" className="i" />
                      {L('مميَّز', 'À la une')}
                    </span>
                  )}
                </p>
                {tagline && (
                  <p className="pv-tagline" id="partner-tagline" {...arText(tagline)}>
                    {tagline}
                  </p>
                )}
                {(perk.label || perk.text) && (
                  <p className="ds-pv-perk" id="partner-perk">
                    <Ic3d name="pricetag" size={28} />
                    <span>
                      <b dir="auto">{perk.label || L('امتياز لحرفاء اللّبنة', 'Avantage clients Al Labina')}</b>
                      {perk.text && perk.text !== perk.label && <span dir="auto">{perk.text}</span>}
                    </span>
                  </p>
                )}
                {partner.tags.length > 0 && (
                  <ul className="ds-pv-tags" id="partner-tags" aria-label={t.fiche.keywords}>
                    {partner.tags.map((x) => (
                      <li key={x}>{x}</li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="pv-acts" id="partner-actions">
                <a className="btn-hero magnetic pv-ask" href="#contact" data-ask-btn>
                  <span>{ask}</span>
                  {SWAP}
                </a>
                {telHref && telLabel && (
                  <a className="pv-call" href={telHref}>
                    <span className="pv-call-ic">
                      <Ic3d name="phone" size={30} eager />
                    </span>
                    <bdi dir="ltr">{telLabel}</bdi>
                  </a>
                )}
              </div>
              {example && (
                <p className="pv-sample">
                  <b>{L('مثال', 'Exemple')}</b>
                  {/* an architect's example is an office, not a company (10/12/2026) */}
                  {arch
                    ? L('مكتب تجريبي حضّرتو اللّبنة، باش تشوف كيفاش تبان صفحة المعماري.', 'Un cabinet d’exemple préparé par Al Labina, pour voir à quoi ressemble la page d’un architecte.')
                    : L('شركة تجريبية حضّرتها اللّبنة، باش تشوف كيفاش تبان صفحة الشريك.', 'Une entreprise d’exemple préparée par Al Labina, pour voir à quoi ressemble la page d’un partenaire.')}
                </p>
              )}
            </div>
          </div>
        </section>

        <section className="pv-body" aria-label={L('تفاصيل الشريك', 'Le partenaire en détail')}>
          <div className="container pv-grid">
            <div className="pv-main">
              {/* المنتجات بأسعار مرجعية + السلّة الحقيقية («سلّتي»، نفسها في الكتالوج) */}
              {articles.length > 0 && (
                <section className="pv-sec" id="partner-articles" aria-labelledby="pv-items-t">
                  <header className="pv-head">
                    <div>
                      <h2 id="pv-items-t">
                        {L('المنتجات والأسعار', 'Produits et prix')} <em>{articles.length}</em>
                      </h2>
                      <p>{L('أسعار مرجعية للوحدة، من غير الأداءات.', 'Prix de référence à l’unité, hors taxes.')}</p>
                    </div>
                    <Link className="pv-more" id="partner-catalogue-link" href={catalogueHref}>
                      {L('الكتالوج الكامل', 'Tout le catalogue')} <Ico id="arrow" className="i" />
                    </Link>
                  </header>
                  <PvBasket locale={locale} name={name} items={articles.map((a) => ({ id: a.article_id, price: a.price }))} flash={texts} />
                  <ul className="pv-items">
                    {articles.slice(0, ITEMS_SHOWN).map((a, k) => {
                      const href = to(`/choix/${articleSlug(a.ref)}`)
                      const stage = stageOf(a.category_code)
                      const small = [catName(a.category_code), a.family, stage ? `${L('المرحلة', 'Étape')} ${pad(stage.id)}` : ''].filter(Boolean).join(' · ')
                      return (
                        <li key={a.article_id} className="pv-item" style={v({ '--k': k })}>
                          <Link className="pv-item-ph" href={href} tabIndex={-1} aria-hidden="true">
                            {a.cover ? <Pic kind="partner" id={a.cover} sizes="(max-width: 760px) 46vw, 200px" /> : <Ic3d name={icon} size={96} />}
                          </Link>
                          <div className="pv-item-b">
                            {small && <small {...arText(small)}>{small}</small>}
                            <Link className="pv-item-n" href={href} {...arText(a.name)}>
                              {a.name}
                            </Link>
                            {a.description && <p {...arText(a.description)}>{a.description}</p>}
                            <div className="pv-item-f">
                              <span className="pv-price">
                                <span>
                                  <bdi dir="ltr">{formatNumber(a.price, 3)}</bdi> {cur}
                                </span>
                                <i>{t.choices.unit[a.quantity_mode]}</i>
                                <AmountWords amount={a.price} locale={locale} className="ds-words" />
                              </span>
                              <PvAdd locale={locale} articleId={a.article_id} back={here} name={a.name} />
                            </div>
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                  {articles.length > ITEMS_SHOWN && (
                    <p className="ds-pv-allrow">
                      <Link className="pv-more" href={catalogueHref}>
                        {L('شوف الكلّ في الكتالوج', 'Tout voir dans le catalogue')} · <bdi dir="ltr">{formatNumber(articles.length)}</bdi> <Ico id="arrow" className="i" />
                      </Link>
                    </p>
                  )}
                </section>
              )}

              {/* تصاميمهم (المعماري الداخلي) — أعمالهم هي الغلاف */}
              {designs.length > 0 && (
                <section className="pv-sec" aria-labelledby="pv-models-t">
                  <header className="pv-head">
                    <div>
                      <h2 id="pv-models-t">
                        {L('تصاميمهم', 'Leurs conceptions')} <em>{designs.length}</em>
                      </h2>
                      <p>{L('مخطّطات ديار جاهزة، تنجّم تبدأ منها.', 'Des plans de maisons prêts, pour partir de l’un d’eux.')}</p>
                    </div>
                  </header>
                  <ul className="pv-models" id="architect-designs">
                    {shownDesigns.map(modelCard)}
                    {moreDesigns.length > 0 && (
                      <Suspense fallback={null}>
                        <WhenParam name="tous" value="1">
                          {moreDesigns.map((m, k) => modelCard(m, shownDesigns.length + k))}
                        </WhenParam>
                      </Suspense>
                    )}
                  </ul>
                  {/* «شوف الكلّ» يتحضّر مع الصفحة، ويتخبّى في المتصفّح كي يكون ?tous=1 */}
                  {seeAll && (
                    <Suspense fallback={seeAll}>
                      <WhenParam name="tous" value="1" otherwise={seeAll}>
                        {null}
                      </WhenParam>
                    </Suspense>
                  )}
                </section>
              )}

              {arch ? (
                <>
                  <PartnerServices locale={locale} services={services} />
                  <PartnerPortfolio locale={locale} collections={collections} projects={projects} />
                </>
              ) : (
                kind !== 'financing' && <PartnerReferences locale={locale} projects={projects} />
              )}

              <section className="pv-sec pv-info" aria-labelledby={showAbout ? 'pv-info-t' : undefined} aria-label={showAbout ? undefined : L('معلومات', 'Informations')}>
                {showAbout && (
                  <div className="pv-about" id="partner-about">
                    <span className="pv-disc">
                      <Ic3d name="addressbook" size={40} />
                    </span>
                    <div>
                      <h2 id="pv-info-t">{L('عن الشركة', 'L’entreprise')}</h2>
                      <p {...arText(about)}>{about}</p>
                    </div>
                  </div>
                )}
                <dl className="pv-facts" id="trust">
                  <div>
                    <dt>
                      <span className="pv-disc">
                        <Ic3d name="pin" size={40} />
                      </span>
                      {L('وين', 'Où')}
                    </dt>
                    <dd>
                      {zone ? <b>{zone}</b> : <b className="pv-wait">{L('مازال', 'Pas encore')}</b>}
                      {partner.address && <small {...arText(partner.address)}>{partner.address}</small>}
                      {coverage.length > 1 && (
                        <small>
                          {L('يخدمو في', 'Présents à')}: {coverage.join(fr ? ', ' : '، ')}
                        </small>
                      )}
                      {pin.length > 0 ? (
                        <a className="ds-pv-maplink" href="#location">
                          {L('على الخريطة', 'Sur la carte')} <Ico id="arrow" className="i" />
                        </a>
                      ) : (
                        <small>{L('البلاصة على الخريطة مازالت ما تحطّتش.', 'L’emplacement sur la carte n’est pas encore indiqué.')}</small>
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt>
                      <span className="pv-disc">
                        <Ic3d name="phone" size={40} />
                      </span>
                      {L('الهاتف', 'Téléphone')}
                    </dt>
                    <dd>
                      {telHref && telLabel ? (
                        <a href={telHref}>
                          <bdi dir="ltr">{telLabel}</bdi>
                        </a>
                      ) : (
                        <b>{L('مازال ما تحطّش', 'Pas encore indiqué')}</b>
                      )}
                      <small {...arText(partner.opening_hours)}>
                        {partner.opening_hours ? `${L('أوقات العمل', 'Horaires')}: ${partner.opening_hours}` : L('أوقات العمل: مازالت ما تكتبتش.', 'Horaires : pas encore indiqués.')}
                      </small>
                      {(waHref || website) && (
                        <span className="ds-pv-links">
                          {waHref && (
                            <a href={waHref} target="_blank" rel="noopener noreferrer nofollow">
                              <Ico id="chat" className="i" />
                              {L('واتساب', 'WhatsApp')}
                            </a>
                          )}
                          {website && (
                            <a href={website} target="_blank" rel="noopener noreferrer nofollow">
                              <Ico id="globe" className="i" />
                              <bdi dir="ltr">{website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}</bdi>
                            </a>
                          )}
                        </span>
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt>
                      <span className="pv-disc">
                        <Ic3d name="shield" size={40} />
                      </span>
                      {L('التحقّق', 'Vérification')}
                    </dt>
                    <dd>
                      {verified ? (
                        <b id="partner-verified" title={t.cat.verifiedHint}>
                          {L('موثّق', 'Vérifié')}
                        </b>
                      ) : (
                        <b className="pv-wait">{L('مازال', 'Pas encore')}</b>
                      )}
                      <small>{verified ? L('فريق اللّبنة ثبّت في معطياتهم.', 'L’équipe Al Labina a vérifié leurs informations.') : L('فريق اللّبنة ما ثبّتش في معطياتهم بعد.', 'L’équipe Al Labina n’a pas encore vérifié leurs informations.')}</small>
                      <small>
                        {L('المرجع', 'Référence')} <bdi dir="ltr">{partner.ref}</bdi>
                      </small>
                    </dd>
                  </div>
                  <div>
                    <dt>
                      <span className="pv-disc">
                        <Ic3d name="medal" size={40} />
                      </span>
                      {L('آراء الحرفاء', 'Avis des clients')}
                    </dt>
                    <dd>
                      <b className="pv-wait">{L('مازال', 'Pas encore')}</b>
                      {/* a bank does not «finish a project» with the client: it finances it (10/12/2026) */}
                      <small>
                        {kind === 'financing'
                          ? L('الآراء تجي كي يتعامل الحريف معاهم في تمويل مشروعه.', 'Les avis arrivent quand un client a financé son projet avec eux.')
                          : L('الآراء تجي كي يكمّل الحريف مشروعه معاهم.', 'Les avis arrivent quand un client termine son projet avec eux.')}
                      </small>
                    </dd>
                  </div>
                  {stageIds.length > 0 && (
                    <div className="pv-facts-wide">
                      <dt>
                        <span className="pv-disc">
                          <Ic3d name="bricks" size={40} />
                        </span>
                        {L('«لبنة بلبنة»', '« Brique par brique »')}
                      </dt>
                      <dd>
                        <b>
                          {stageIds.length > 1 ? L('تبان في المراحل', 'Présent aux étapes') : L('تبان في المرحلة', 'Présent à l’étape')}{' '}
                          <bdi dir="ltr">{stageIds.map(pad).join(fr ? ', ' : ' و')}</bdi>
                        </b>
                        <Link id="partner-stages" href={to('/brique-par-brique')}>
                          {L('شنوّة «لبنة بلبنة»؟', 'C’est quoi « Brique par brique » ?')} <Ico id="arrow" className="i" />
                        </Link>
                      </dd>
                    </div>
                  )}
                </dl>
              </section>

              {/* وين تلقاهم: الخريطة الحقيقية، الطريق والفروع (كانو في الصفحة القديمة) */}
              {showWhere && (
                <section className="pv-sec" id="location" aria-labelledby="pv-where-t">
                  <header className="pv-head">
                    <div>
                      <h2 id="pv-where-t">
                        {L('وين تلقاهم', 'Où les trouver')} {partner.branches.length > 0 && <em>{partner.branches.length + 1}</em>}
                      </h2>
                      <p {...arText(partner.address)}>{[zone, partner.address].filter(Boolean).join(' — ') || L('المقرّ', 'Le siège')}</p>
                    </div>
                    {directions && (
                      <a className="pv-more" href={directions} target="_blank" rel="noopener noreferrer nofollow">
                        {L('الطريق', 'L’itinéraire')} <Ico id="arrow" className="i" />
                      </a>
                    )}
                  </header>
                  {pin.length > 0 && (
                    <div className="ds-pv-map">
                      <PartnersMap pins={pin} mode="single" className="ds-pv-leaflet" labels={{ open: t.shuraka.location.directions, loading: t.shuraka.map.loading, empty: t.shuraka.map.notOnMap }} />
                    </div>
                  )}
                  {partner.branches.length > 0 && (
                    <ul className="ds-pv-branches" aria-label={L('الفروع', 'Les agences')}>
                      {partner.branches.map((b) => {
                        const where = zoneOf(b.governorate_code)
                        const bPhone = localDigits(b.phone)
                        return (
                          <li key={b.id}>
                            <span className="pv-disc">
                              <Ic3d name="shop" size={40} />
                            </span>
                            <div>
                              <b {...arText(b.label)}>
                                {b.label}
                                {where && ` — ${where}`}
                              </b>
                              {b.address && <small {...arText(b.address)}>{b.address}</small>}
                              {(bPhone || b.opening_hours) && (
                                <small>
                                  {bPhone && (
                                    <a href={`tel:+216${bPhone}`}>
                                      <bdi dir="ltr">{displayPhone(bPhone)}</bdi>
                                    </a>
                                  )}
                                  {bPhone && b.opening_hours && ' · '}
                                  {b.opening_hours && <span {...arText(b.opening_hours)}>{b.opening_hours}</span>}
                                </small>
                              )}
                              {b.maps_url && (
                                <a className="ds-pv-maplink" href={b.maps_url} target="_blank" rel="noopener noreferrer nofollow">
                                  {L('على الخريطة', 'Sur la carte')} <Ico id="arrow" className="i" />
                                </a>
                              )}
                            </div>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </section>
              )}

              {others.length > 0 && (
                <section className="pv-sec" aria-labelledby="pv-others-t">
                  <header className="pv-head">
                    <div>
                      <h2 id="pv-others-t">{sameZone.length > 0 && zone ? L(`شركاء آخرين في ${zone}`, `Autres partenaires à ${zone}`) : L('شركاء آخرين', 'Autres partenaires')}</h2>
                    </div>
                    <Link className="pv-more" href={sameZone.length > 0 ? to(`/partenaires?zone=${partner.governorate_code}`) : to('/partenaires')}>
                      {L('الكلّ', 'Tous')} <Ico id="arrow" className="i" />
                    </Link>
                  </header>
                  <ul className="pv-others">
                    {others.map((x) => {
                      const xi = metierIcon(x.trade)
                      const xn = withoutExample(x.company_name)
                      return (
                        <li key={x.supplier_id}>
                          <Link className="pv-other" href={to(`/partenaires/${partnerSlug(x.ref)}`)}>
                            <span className="pv-other-cv">{x.cover ? <Pic kind="partner" id={x.cover} sizes="(max-width: 760px) 46vw, 200px" /> : <Ic3d name={xi} size={96} />}</span>
                            <span className="pv-other-lg">{x.logo_media_id ? <Pic kind="partner" id={x.logo_media_id} ws={[160]} sizes="46px" /> : <Ic3d name={xi} size={46} />}</span>
                            <b {...(!fr && !arabic(xn) ? { lang: 'en', dir: 'ltr' as const } : arText(xn))}>{xn}</b>
                            <small>
                              {t.partners.trades[x.trade]}
                              {isExampleName(x.company_name) && <i className="ds-pv-ex">{L('مثال', 'Exemple')}</i>}
                            </small>
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                </section>
              )}
            </div>

            {/* بطاقة الطلب تتبعك في الشاشات الكبار */}
            <aside className="pv-side" id="contact" aria-labelledby="pv-ask-title">
              <div className="pv-card">
                <div className="pv-card-head">
                  <span className="pv-card-logo">{logo ? <Pic kind="partner" id={logo} ws={[160]} sizes="54px" /> : <Ic3d name={icon} size={54} />}</span>
                  <div>
                    <h2 id="pv-ask-title">{ask}</h2>
                    <p>
                      {nameNode}
                      {zone && ` · ${zone}`}
                    </p>
                  </div>
                </div>
                <PartnerAsk locale={locale} partner={partnerSlug(partner.ref)} kind={kind} name={name} latin={latin} example={example} lead={lead} years={LOAN_YEARS} designs={designTitles} texts={texts} />
                {kind === 'financing' && <p className="ds-pv-note">{t.bank.notAdvice}</p>}
              </div>
              <Link className="pv-start" href={to('/commencer')}>
                <span className="pv-disc">
                  <Ic3d name="house" size={46} />
                </span>
                <span>
                  <b>{L('عندك مشروع كامل؟', 'Vous avez un projet complet ?')}</b>
                  <small>{L('اللّبنة تجمعلك الشركاء الكلّ في مشروع واحد.', 'Al Labina réunit tous les partenaires dans un seul projet.')}</small>
                </span>
                <Ico id="arrow" className="i" />
              </Link>
            </aside>
          </div>
        </section>

        {/* التليفون: الفعلين ديما قريبين */}
        <div className="pv-dock" data-dock aria-hidden="true">
          {telHref && (
            <a className="pv-dock-call" href={telHref} tabIndex={-1} aria-label={L('اتّصل', 'Appeler')}>
              <Ic3d name="phone" size={34} eager />
            </a>
          )}
          <a className="pv-dock-ask" href="#contact" data-ask-btn tabIndex={-1}>
            <span>{ask}</span>
            <Ico id="arrow" className="i" />
          </a>
        </div>
        <PartnerLive title={name} photos={photos} />
      </main>
    </div>
  )
}
