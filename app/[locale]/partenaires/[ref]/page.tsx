import Link from 'next/link'
import { Suspense } from 'react'
import AmountWords from '@/components/AmountWords'
import { notFound } from 'next/navigation'
import { HeaderBasket } from '@/components/HeaderAccount'
import Icon from '@/components/Icon'
import ModelCard from '@/components/ModelCard'
import OpenOnHash from '@/components/OpenOnHash'
import PartnerLogo from '@/components/PartnerLogo'
import PartnersMap from '@/components/PartnersMap'
import PrintButton from '@/components/PrintButton'
import PublicHeader from '@/components/PublicHeader'
import { ArchitectChoice, CardPick, CitizenNameInput, PickedCard } from '@/components/PublicPicks'
import { ConsultAbout, UrlFlash, WhenParam } from '@/components/UrlFlash'
import { Field, Pill, btnGhost, btnPrimary, btnSmall, inputCls } from '@/components/ui'
import { sendPartnerLeadAction } from '@/lib/actions/partners'
import { flashTexts } from '@/lib/form'
import { byFamily } from '@/lib/choice-queries'
import { articleSlug } from '@/lib/choices'
import { TRADE_ICONS } from '@/lib/catalogue'
import { displayPhone } from '@/lib/citizens'
import { formatMoney, formatNumber, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { taglineOf } from '@/lib/partner-profile'
import { ARCHITECT_TRADES, LOAN_YEARS, leadKindOf, partnerSlug, refFromSlug } from '@/lib/partners'
import { getArchitectCollections, getPartnerProjects } from '@/lib/portfolio-queries'
import { pageSeo, partnerDescription } from '@/lib/seo'
import Turnstile from '@/components/Turnstile'
import { fileImage, gridSizes } from '@/lib/file-image'
import {
  publicCatalogue,
  publicChoiceCategories,
  publicDirectory,
  publicGovernorates,
  publicLbina,
  publicModelSettings,
  publicModelsOf,
  publicPartner,
  publicPartnerMeta,
} from '@/lib/public-cache'
import { articleIn, frenchMeta, hasArabic, partnerIn, partnerReadyInFrench, tagsIn } from '@/lib/french-text'
import { firstModels } from '@/lib/model-queries'
import { directionsHref, perkIn, stageList, stagesForCategory, stagesForTrade, whatsappOf, type MapPin } from '@/lib/shuraka'
import DirArrow from '@/components/DirArrow'

/**
 * صفحة عمومية مخبّية (04/12/2026، «سرعة الصفحات العمومية»، المرحلة 2): ما تقراش الجلسة ولا الطلب، فتتحضّر مرّة
 * وتتبعث جاهزة؛ تتجدّد كي الإدارة تبدّل (revalidatePublic) وإلّا كلّ خمس دقايق. الحساب واللي اختارو (القطع،
 * المعماري) يجيو في المتصفّح (components/PublicPicks.tsx)، و`?ok=` و`?modele=` و`?tous=` يتقراو فيه
 * (components/UrlFlash.tsx).
 */
export const revalidate = 300

/** ولا شريك يتحضّر في البناء: كلّ واحد يتحضّر أوّل ما يتطلب، ويقعد */
export function generateStaticParams(): { ref: string }[] {
  return []
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string; ref: string }> }) {
  const { locale: rawLocale, ref } = await params
  const locale = toLocale(rawLocale)
  const t = getDict(locale)
  const raw = refFromSlug(ref) ? await publicPartner(refFromSlug(ref) as string) : null
  if (!raw) return { ...pageSeo(locale, `/partenaires/${ref}`, t), title: t.partners.title }
  // النصوص بالفرنسية (04/12/2026): الاسم والسطر بالفرنسية كي يكونو، والنسخة اللي مازالت بالعربي ما تتفهرسش
  const partner = partnerIn(locale, raw)
  // وصفها هي (أوديت 04/12/2026): الاسم، المهنة، الولاية، وسطرها
  const governorates = await publicGovernorates()
  const governorate = governorates.find((g) => g.code === partner.governorate_code)
  const description = partnerDescription(t.seo.detail, {
    company: partner.company_name,
    trade: t.partners.trades[partner.trade],
    place: governorate ? nameOf(locale, governorate) : null,
    tagline: taglineOf(partner),
  })
  // frenchMeta بعد pageSeo: كي الفرنسية مازالت بالعربي، قاعدتها (noindex، بلا hreflang fr) هي اللي تغلب
  return { ...pageSeo(locale, `/partenaires/${partnerSlug(raw.ref)}`, t), title: partner.company_name, description, ...frenchMeta(locale, `/partenaires/${partnerSlug(raw.ref)}`, partnerReadyInFrench(raw)) }
}

/**
 * صفحة شريك — ما يراه الحريف عنه.
 *
 * من 05/12/2026 الواجهة هي «الواجهة الفرعية» في ملفّ صاحب المشروع (code_artifact.html) على معطياتنا:
 *   · بطاقة الرأس: شريط داكن («شريك موثّق لدى اللّبنة» كي يكون موثّق، المرجع، ومراحل «لبنة بلبنة» اللي يخدم فيها
 *     صنفو)، الشعار، الصنف، «مميّز»، الامتياز، الاسم، سطرو، العنوان والأوقات؛ وعلى الجنب صندوق: الامتياز بالشرح،
 *     «اطلب أن يتّصلوا بك / عرض سعر»، الهاتف وواتساب (الجوّال برك) والموقع.
 *   · ثلاث تبويبات بلا جافاسكريبت (راديو + CSS): الكاتالوج (ولّا التصاميم للمعماري)، العنوان والخريطة والفروع،
 *     والاعتماد — بلا تقييمات (قرارو 05/12/2026: ما نكتبو حتّى تقييم قبل ما يكون عندنا حرفاء حقيقيين).
 *   · «شركاء آخرين» في الآخر، ونافذة «اطلب أن يتّصلوا بك» (popover — النموذج القديم بيدو، #contact).
 * الشركة ما تبانش كان بباك جارٍ: غير الظاهر = صفحة غير موجودة.
 *
 * حسب المهنة (19/11/2026): المعماري — اختصاصاته، خبرته، تصاميمه، «استشر المعماري» و«اختاره لمشروعي»؛ البنك — «اطلب
 * تمويل»؛ غيرهما — الكاتالوج بمجموعاته، وكلّ قطعة تُزاد للسلّة من هنا (الحريف في لوحته، والزائر في بانيه).
 */
export default async function PartnerPage({ params }: { params: Promise<{ locale: string; ref: string }> }) {
  const { locale: rawLocale, ref: slug } = await params
  const locale = toLocale(rawLocale)
  const t = getDict(locale)
  const p = t.partners
  const f = t.fiche
  const s = t.shuraka
  const ref = refFromSlug(slug)
  if (!ref) notFound()

  const [raw, governorates, categories, lbina, directory] = await Promise.all([publicPartner(ref), publicGovernorates(), publicChoiceCategories(), publicLbina(), publicDirectory(undefined, undefined, undefined)])
  if (!raw) notFound()
  // الصفحة الفرنسية والنصّ مازال بالعربي: قارئ الشاشة يقراه بالعربي
  const textLang = (text: string | null) => (locale === 'fr' && hasArabic(text) ? 'ar' : undefined)
  // الكلمات وتعاليق الصور ما عندهاش نسخة فرنسية: على الصفحة الفرنسية تبان الفرنسية منها برك
  const frenchOnly = (text: string | null) => (textLang(text) ? null : text)
  const localized = partnerIn(locale, raw)
  const partner =
    locale === 'fr'
      ? { ...localized, tags: tagsIn(locale, localized.tags), media: localized.media.map((m) => ({ ...m, caption: frenchOnly(m.caption) })) }
      : localized
  const kind = leadKindOf(partner.trade)
  const isArchitect = partner.trade === 'architecte'
  const isAnyArchitect = (ARCHITECT_TRADES as readonly string[]).includes(partner.trade)
  const [catalogue, designs, meta, portfolioCollections, portfolioProjects, refProjects] = await Promise.all([
    publicCatalogue(undefined, partner.supplier_id),
    isArchitect ? publicModelsOf(partner.supplier_id) : Promise.resolve([]),
    publicPartnerMeta([partner.supplier_id]),
    isAnyArchitect ? getArchitectCollections(partner.supplier_id, partner.max_collections ?? 2) : Promise.resolve([]),
    isAnyArchitect
      ? getPartnerProjects(partner.supplier_id, 'portfolio', {
          maxProjects: partner.max_projects ?? 6,
          maxPhotosPerProject: partner.max_project_photos ?? 8,
        })
      : Promise.resolve([]),
    !isAnyArchitect && kind !== 'financing'
      ? getPartnerProjects(partner.supplier_id, 'reference', {
          maxProjects: partner.max_ref_projects ?? 3,
          maxPhotosPerProject: partner.max_article_photos ?? 4,
        })
      : Promise.resolve([]),
  ])
  const articles = catalogue.slice(0, partner.max_articles).map((a) => articleIn(locale, a))
  const verified = meta.get(partner.supplier_id)?.verified ?? false
  const zoneOf = (code: string | null) => {
    const name = nameOf(locale, governorates.find((g) => g.code === code))
    return name === '—' ? '' : name
  }
  const zone = zoneOf(partner.governorate_code)
  const here = `/${locale}/partenaires/${partnerSlug(partner.ref)}`
  // «تصاميمه»: العدد من الإدارة (04/12/2026، 0 = الكلّ)؛ «شوف الكلّ» (?tous=1) يحلّ الباقي في المتصفّح
  const shownDesigns = isArchitect ? firstModels(designs, (await publicModelSettings()).architect_designs_count) : designs
  const moreDesigns = designs.slice(shownDesigns.length)
  // «استشر المعماري» على تصميم (?modele=): يلقى حتّى التصميم اللي ما بانش في القائمة المقصوصة
  const designTitles = designs.map((m) => ({ slug: m.slug, title: locale === 'fr' ? m.title_fr : m.title_ar }))
  const seeAllDesigns =
    moreDesigns.length > 0 ? (
      <Link id="architect-designs-all" href={`${here}?tous=1#architect-designs`} className={`${btnGhost} mt-4`}>
        {t.fiche.seeAll} · <span className="num">{formatNumber(designs.length)}</span>
      </Link>
    ) : null
  const back = isArchitect ? `/${locale}/architectes` : kind === 'financing' ? `/${locale}/financement` : `/${locale}/partenaires`
  const backLabel = isArchitect ? t.archi.all : kind === 'financing' ? t.bank.title : p.title
  const tagline = taglineOf(partner)
  const perk = perkIn(locale, partner)
  // «لبنة بلبنة» (كي البرنامج محلول): مراحل صنف الشركة، ومرحلة كلّ قطعة من صنفها في الكاتالوج
  const stages = lbina.enabled ? lbina.params.stages : []
  const stageIds = stagesForTrade(partner.trade, stages)
  const stageOf = (category: string) => stagesForCategory(category, stages)[0]
  const emblem = partner.logo_media_id ? null : (partner.media[0]?.id ?? articles.find((a) => a.cover)?.cover ?? null)
  const ctaTitle = kind === 'consultation' ? t.archi.consultTitle : kind === 'financing' ? t.bank.requestTitle : s.callMe
  const formTitle = kind === 'consultation' ? t.archi.consultTitle : kind === 'financing' ? t.bank.requestTitle : t.cat.quote
  const telOf = (phone: string) => `tel:+216${phone.replace(/\D/g, '').slice(-8)}`
  const directions = directionsHref(partner)
  const whatsapp = whatsappOf(partner.phone)
  // الولايات: المقرّ والفروع، بلا تكرار
  const coverage = [...new Set([zone, ...partner.branches.map((b) => zoneOf(b.governorate_code))].filter(Boolean))]
  const pin: MapPin[] =
    partner.lat !== null && partner.lng !== null
      ? [
          {
            slug: partnerSlug(partner.ref),
            name: partner.company_name,
            trade: p.trades[partner.trade],
            icon: TRADE_ICONS[partner.trade] ?? 'store',
            lat: partner.lat,
            lng: partner.lng,
            place: zone,
            address: partner.address,
            phone: partner.phone ? displayPhone(partner.phone) : null,
            // النافذة على الدبّوس في صفحة الشركة نفسها: «الطريق» (Google Maps)، موش رابط للصفحة
            href: directions ?? `${here}#location`,
          },
        ]
      : []
  // التبويب الأوّل حسب المهنة: الكاتالوج، التصاميم، ولّا الأعمال والتعريف
  const mainTab = articles.length > 0 ? { label: s.tabs.catalogue, count: articles.length } : isArchitect ? { label: s.tabs.designs, count: designs.length } : { label: kind === 'financing' ? s.tabs.financing : s.tabs.works, count: partner.media.length }
  // «شركاء آخرين»: نفس الولاية وصنف آخر أوّلاً (المميّز قبل)، وإلّا أيّ شريك
  const others = directory.filter((x) => x.supplier_id !== partner.supplier_id)
  const sameZone = others.filter((x) => x.governorate_code && x.governorate_code === partner.governorate_code && x.trade !== partner.trade)
  const related = (sameZone.length > 0 ? sameZone : others).slice(0, 3).map((x) => partnerIn(locale, x))

  /** سطر من «الإحداثيات»: تسمية على اليمين وقيمة على اليسار (ملفّو) */
  const row = (label: string, value: React.ReactNode) => (
    <div className="flex items-start justify-between gap-3">
      <span className="shrink-0 text-muted">{label}</span>
      <span lang={typeof value === 'string' ? textLang(value) : undefined} className="min-w-0 text-end font-bold break-words text-ink">
        {value}
      </span>
    </div>
  )
  const phoneLink = (phone: string) => (
    <a href={telOf(phone)} className="tap num font-bold text-brand underline-offset-4 hover:underline">
      {ltr(displayPhone(phone))}
    </a>
  )

  return (
    <div className="shuraka-bg min-h-dvh">
      <PublicHeader locale={locale} t={t} path={`/partenaires/${partnerSlug(partner.ref)}`} />
      <OpenOnHash id="contact" />

      <main className="mx-auto grid max-w-[86rem] gap-6 px-4 py-7 sm:px-6 sm:py-9">
        {/* السهم الوحيد للرجوع (قاعدة 26/11/2026) + وين أحنا */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <nav aria-label={p.title} className="flex flex-wrap items-center gap-2 text-xs font-bold text-muted sm:text-sm">
            <Link href={back} className="tap inline-flex items-center gap-1.5 rounded-xl border border-line-strong bg-surface px-3.5 py-2 text-brand transition hover:border-brand">
              <DirArrow /> {backLabel}
            </Link>
            <span aria-hidden="true" className="hidden sm:inline">
              /
            </span>
            <span className="hidden sm:inline">{p.trades[partner.trade]}</span>
            <span aria-hidden="true">/</span>
            <span lang={textLang(partner.company_name)} className="font-extrabold text-brand">
              {partner.company_name}
            </span>
          </nav>
          <PrintButton label={s.print} className="no-print tap inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-bold text-brand hover:border-brand" />
        </div>

        {/* ── بطاقة الرأس ── */}
        <section id="partner-head" className="overflow-hidden rounded-3xl border-2 border-line-strong bg-surface shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b-4 border-gold-light bg-brand px-5 py-4 text-white sm:px-6">
            <p className="flex flex-wrap items-center gap-2.5 text-xs font-bold">
              <span id={verified ? 'partner-verified' : undefined} title={verified ? t.cat.verifiedHint : undefined} className="inline-flex items-center gap-1 rounded-full bg-gold-light px-3 py-1 font-extrabold text-brand-deep">
                <Icon name={verified ? 'shield' : 'store'} className="size-3.5" />
                {verified ? s.verifiedStrip : s.memberStrip}
              </span>
              <span className="num text-white/70">{ltr(partner.ref)}</span>
            </p>
            {stageIds.length > 0 && (
              <Link id="partner-stages" href={`/${locale}/brique-par-brique`} className="inline-flex items-center gap-1.5 text-xs font-bold text-gold-light underline-offset-4 hover:underline">
                <Icon name="layers" className="size-4" />
                {stageIds.length === 1 ? s.stagesLinkOne : s.stagesLink} <span className="num">{stageList(stageIds)}</span>
              </Link>
            )}
          </div>

          <div className="grid items-center gap-6 p-5 sm:p-8 lg:grid-cols-12">
            <div className="flex flex-col items-start gap-5 sm:flex-row lg:col-span-8">
              <span className="grid size-24 shrink-0 place-items-center overflow-hidden rounded-3xl border-2 border-line bg-surface-2 shadow-inner">
                {emblem ? (
                  // eslint-disable-next-line @next/next/no-img-element -- الصورة تُقرأ من /api/files بعد فحص الظهور
                  <img {...fileImage(`/api/files/partner/${emblem}`, 'thumb')} alt="" fetchPriority="high" className="size-full object-cover" />
                ) : (
                  <PartnerLogo id={partner.logo_media_id} name={partner.company_name} size="lg" />
                )}
              </span>
              <div className="min-w-0 flex-1 space-y-2.5">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-line-strong bg-surface-2 px-3 py-1 text-xs font-extrabold text-brand">{p.trades[partner.trade]}</span>
                  {partner.featured && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-gold-light px-2.5 py-1 text-xs font-extrabold text-brand-deep">
                      {p.featured} <Icon name="star" className="size-3.5" />
                    </span>
                  )}
                  {perk.label && <span dir="auto" className="rounded-full border border-ok/30 bg-ok-soft px-3 py-1 text-xs font-extrabold text-ok">{perk.label}</span>}
                </p>
                <h1 lang={textLang(partner.company_name)} className="display text-2xl leading-tight font-extrabold break-words text-brand sm:text-4xl">
                  {partner.company_name}
                </h1>
                {tagline && (
                  <p id="partner-tagline" className="text-sm leading-relaxed text-ink-soft sm:text-base">
                    {tagline}
                  </p>
                )}
                {(zone || partner.address || partner.opening_hours) && (
                  <p className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-xs font-bold text-ink sm:text-sm">
                    {(zone || partner.address) && (
                      <span className="inline-flex items-center gap-1.5">
                        <Icon name="pin" className="size-4.5 text-gold" />
                        <span lang={textLang(partner.address)}>{[zone, partner.address].filter(Boolean).join(' — ')}</span>
                      </span>
                    )}
                    {partner.opening_hours && (
                      <span className="inline-flex items-center gap-1.5">
                        <Icon name="clock" className="size-4.5 text-ok" />
                        <span lang={textLang(partner.opening_hours)}>{partner.opening_hours}</span>
                      </span>
                    )}
                  </p>
                )}
                {partner.tags.length > 0 && (
                  <ul id="partner-tags" aria-label={f.keywords} className="flex flex-wrap gap-1.5 pt-1">
                    {partner.tags.map((tag) => (
                      <li key={tag} className="rounded-full border border-line bg-surface-2 px-2.5 py-0.5 text-[11px] font-semibold text-ink-soft">
                        {tag}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            {/* ── صندوق الأفعال: الامتياز، «اطلب»، الهاتف وواتساب ── */}
            <div id="partner-actions" className="grid gap-3.5 rounded-2xl border border-line-strong bg-surface-2 p-5 lg:col-span-4">
              {(perk.text || perk.label) && (
                <p id="partner-perk" className="rounded-xl border border-gold-light bg-gold-soft p-3 text-xs leading-relaxed text-ink">
                  <strong className="mb-0.5 flex items-center gap-1 text-brand">
                    <Icon name="tag" className="size-4 text-gold" />
                    {s.perkTitle}
                  </strong>
                  <span dir="auto" className="block">{perk.text || perk.label}</span>
                </p>
              )}
              {isArchitect && (
                <ArchitectChoice
                  locale={locale}
                  architectId={partner.supplier_id}
                  back={here}
                  labels={{ chosen: t.archi.chosen, choose: t.archi.choose, forRequest: t.archi.forRequest, loginToChoose: t.archi.loginToChoose, signup: t.auth.citizenSignup, login: t.common.login }}
                />
              )}
              <a href="#contact" className="shuraka-cta">
                <Icon name="phone" className="size-5" />
                {ctaTitle}
              </a>
              {(partner.phone || whatsapp || partner.website) && (
                <div className="grid grid-cols-2 gap-2">
                  {partner.phone && (
                    <a href={telOf(partner.phone)} className={`tap ${whatsapp ? '' : 'col-span-2 '}inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand px-3 py-2.5 text-xs font-bold text-white transition hover:bg-brand-deep`}>
                      <Icon name="phone" className="size-4 text-gold-light" />
                      <span className="num">{ltr(displayPhone(partner.phone))}</span>
                    </a>
                  )}
                  {whatsapp && (
                    <a href={`https://wa.me/${whatsapp}`} target="_blank" rel="noopener noreferrer nofollow" className="tap inline-flex items-center justify-center gap-1.5 rounded-xl bg-ok px-3 py-2.5 text-xs font-bold text-white transition hover:brightness-110">
                      <Icon name="chat" className="size-4" />
                      {s.whatsapp}
                    </a>
                  )}
                  {partner.website && (
                    <a href={partner.website} target="_blank" rel="noopener noreferrer nofollow" className="tap col-span-2 inline-flex min-w-0 items-center justify-center gap-1.5 rounded-xl border border-line-strong bg-surface px-3 py-2.5 text-xs font-bold text-brand transition hover:border-brand">
                      <Icon name="globe" className="size-4 text-gold" />
                      <span dir="ltr" className="truncate">
                        {partner.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}
                      </span>
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* ── التبويبات: راديو + CSS (app/globals.css «.shuraka-tabs») — بلا جافاسكريبت ── */}
          <div className="shuraka-tabbar no-print flex items-center gap-2 overflow-x-auto border-t border-line bg-surface-2 px-5 sm:gap-6 sm:px-8">
            <label htmlFor="tab-main">
              <Icon name={articles.length > 0 ? 'choices' : isArchitect ? 'plan' : 'briefcase'} className="size-5 text-gold" />
              {mainTab.label}
              {mainTab.count > 0 && <span className="num rounded-full bg-brand px-2 py-0.5 text-xs text-gold-light">{formatNumber(mainTab.count)}</span>}
            </label>
            <label htmlFor="tab-location">
              <Icon name="pin" className="size-5" />
              {s.tabs.location}
            </label>
            <label htmlFor="tab-trust">
              <Icon name="shield" className="size-5" />
              {s.tabs.trust}
            </label>
          </div>
        </section>

        <div className="shuraka-tabs grid gap-6">
          {/* الراديو هوما التبويبات للّوحة والقارئ الصوتي؛ الأزرار اللي تتشاف فوق هي «label» متاعهم */}
          <fieldset className="shuraka-tab-radios sr-only">
            <legend>{s.tabsLabel}</legend>
            <input type="radio" name="partner-tab" id="tab-main" value="main" defaultChecked />
            <input type="radio" name="partner-tab" id="tab-location" value="location" />
            <input type="radio" name="partner-tab" id="tab-trust" value="trust" />
          </fieldset>

          {/* ── التبويب 1: الكاتالوج / التصاميم / الأعمال ── */}
          <div data-panel="main" className="grid gap-6">
            {articles.length > 0 && (
              <section id="partner-articles" className="grid scroll-mt-4 gap-5">
                <div className="flex flex-col justify-between gap-3 rounded-2xl border border-line bg-surface p-4 sm:flex-row sm:items-center sm:p-5">
                  <div>
                    <h2 className="display text-xl font-extrabold text-brand">
                      {s.catalogueHead} — <span lang={textLang(partner.company_name)}>{partner.company_name}</span>
                    </h2>
                    <p className="mt-0.5 text-xs text-muted">
                      {s.catalogueLede} {t.sim.taxHt}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <HeaderBasket locale={locale} variant="nav" label={s.basket} />
                    <Link id="partner-catalogue-link" href={`/${locale}/choix?partenaire=${partnerSlug(partner.ref)}`} className="text-sm font-semibold text-brand underline underline-offset-4">
                      {t.cat.itsCatalogue}
                    </Link>
                  </div>
                </div>
                {byFamily(articles).map(([family, list]) => (
                  <div key={family || 'others'}>
                    {(family || byFamily(articles).length > 1) && <h3 className="mb-2 text-sm font-bold text-ink">{family || t.choices.others}</h3>}
                    <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                      {list.map((a) => {
                        const stage = stageOf(a.category_code)
                        return (
                          <PickedCard key={a.article_id} articleId={a.article_id} className="shuraka-item flex flex-col justify-between gap-4 rounded-2xl border bg-surface p-5">
                            <Link href={`/${locale}/choix/${articleSlug(a.ref)}`} className="block">
                              <span className="relative mb-3.5 block overflow-hidden rounded-xl border border-line bg-surface-2">
                                {a.cover ? (
                                  // eslint-disable-next-line @next/next/no-img-element -- الصورة تُقرأ من /api/files بعد فحص الظهور
                                  <img {...fileImage(`/api/files/partner/${a.cover}`, 'card', gridSizes({ base: 1, sm: 2, lg: 4 }))} alt={a.name} loading="lazy" className="aspect-[4/3] w-full object-cover" />
                                ) : (
                                  <span className="grid aspect-[4/3] place-items-center text-gold">
                                    <Icon name="box" className="size-10" />
                                  </span>
                                )}
                                <span className="absolute inset-x-2 top-2 flex items-center justify-between gap-2">
                                  {stage ? (
                                    <span className="rounded-md bg-brand px-2 py-0.5 text-[10px] font-extrabold text-gold-light">
                                      {s.stage} <span className="num">{stageList([stage.id])}</span>
                                    </span>
                                  ) : (
                                    <span />
                                  )}
                                  <span className="rounded-md bg-surface/90 px-2 py-0.5 text-[11px] font-bold text-ink-soft">
                                    {s.unit}: {t.choices.unit[a.quantity_mode]}
                                  </span>
                                </span>
                              </span>
                              <span className="block text-[11px] font-semibold text-muted">{nameOf(locale, categories.find((c) => c.code === a.category_code))}</span>
                              <span className="display mt-0.5 block text-base leading-snug font-extrabold text-brand">{a.name}</span>
                              {a.description && <span className="mt-1 line-clamp-2 block text-xs leading-relaxed text-ink-soft">{a.description}</span>}
                            </Link>
                            <div className="grid gap-3 border-t border-line pt-3">
                              <div className="flex items-baseline justify-between gap-2">
                                <span className="text-[11px] font-bold text-muted">{s.refPrice}</span>
                                <span className="text-end">
                                  <strong className="num rounded-lg border border-gold-light bg-gold-soft px-2.5 py-0.5 text-sm font-extrabold text-brand">{formatMoney(a.price, locale)}</strong>
                                  <AmountWords amount={a.price} locale={locale} />
                                </span>
                              </div>
                              {/* الاختيار من الكاتالوج: الحريف في لوحته، والزائر في بانيه (23/11/2026). غيرهما لا يختار — يتعرف في المتصفّح */}
                              <CardPick locale={locale} articleId={a.article_id} back={here} labels={{ add: t.choices.addToProject, inProject: t.choices.inProject }} />
                            </div>
                          </PickedCard>
                        )
                      })}
                    </ul>
                  </div>
                ))}
              </section>
            )}

            {isArchitect && (partner.specialties.length > 0 || partner.experience_years !== null || partner.order_number) && (
              <dl id="architect-profile" className="grid gap-3 rounded-2xl border border-line bg-surface p-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
                <div>
                  <dt className="text-xs text-muted">{t.archi.specialtiesLabel}</dt>
                  <dd className="mt-1 flex flex-wrap gap-1.5">
                    {partner.specialties.length === 0
                      ? '—'
                      : partner.specialties.map((x) => (
                          <Pill key={x} tone="gold">
                            {(t.archi.specialties as Record<string, string>)[x] ?? x}
                          </Pill>
                        ))}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">{t.archi.experience}</dt>
                  <dd className="num mt-1 text-lg font-extrabold text-brand">{partner.experience_years !== null ? formatNumber(partner.experience_years) : '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">{t.archi.orderNumber}</dt>
                  <dd className="mt-1 text-sm font-semibold text-ink">{partner.order_number ? ltr(partner.order_number) : '—'}</dd>
                </div>
              </dl>
            )}

            {isAnyArchitect && (partner.mission_types?.length ?? 0) > 0 && (
              <section id="architect-services" className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="display text-lg font-bold text-brand">{t.nav.servicesOfferedTitle}</h2>
                  <a href="#contact" className={`${btnPrimary} ${btnSmall}`}>
                    {t.nav.bookMeetingCta}
                  </a>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {(partner.mission_types ?? []).map((mt) => (
                    <Pill key={mt} tone="blue">
                      {(t.archi.missions as Record<string, string>)[mt] ?? mt}
                    </Pill>
                  ))}
                </div>
              </section>
            )}

            {isAnyArchitect && portfolioProjects.length > 0 && (
              <section id="architect-portfolio" className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="display text-lg font-bold text-brand">{t.nav.portfolioTitle}</h2>
                  <a href="#contact" className={`${btnGhost} ${btnSmall}`}>
                    {t.nav.bookMeetingCta}
                  </a>
                </div>
                {portfolioCollections.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {portfolioCollections.map((c) => (
                      <Pill key={c.id} tone="gray">
                        {locale === 'fr' && c.name_fr ? c.name_fr : c.name}
                      </Pill>
                    ))}
                  </div>
                )}
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  {portfolioProjects.map((proj) => {
                    const col = portfolioCollections.find((c) => c.id === proj.collection_id)
                    return (
                      <article key={proj.id} className="overflow-hidden rounded-xl border border-line bg-surface-2">
                        {proj.photos[0] && (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img {...fileImage(`/api/files/partner/${proj.photos[0].id}`, 'card', gridSizes({ base: 1, sm: 2 }))} alt={proj.title} loading="lazy" className="aspect-[16/10] w-full object-cover" />
                        )}
                        <div className="p-3.5">
                          <h3 className="display text-base font-bold text-brand">{locale === 'fr' && proj.title_fr ? proj.title_fr : proj.title}</h3>
                          <p className="mt-0.5 text-xs text-muted">
                            {[col ? (locale === 'fr' && col.name_fr ? col.name_fr : col.name) : null, zoneOf(proj.governorate_code), proj.year ? String(proj.year) : null, proj.area_m2 ? `${formatNumber(proj.area_m2)} m²` : null]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                          {proj.roles.length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-1">
                              {proj.roles.map((r) => (
                                <Pill key={r} tone="gold">
                                  {t.nav.projectRoles[r]}
                                </Pill>
                              ))}
                            </div>
                          )}
                          {proj.summary && <p className="mt-2 line-clamp-3 text-xs leading-6 text-ink-soft">{proj.summary}</p>}
                        </div>
                      </article>
                    )
                  })}
                </div>
              </section>
            )}

            {!isAnyArchitect && refProjects.length > 0 && (
              <section id="supplier-ref-projects" className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
                <h2 className="display text-lg font-bold text-brand">{t.nav.refProjectsTitle}</h2>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  {refProjects.map((proj) => (
                    <article key={proj.id} className="overflow-hidden rounded-xl border border-line bg-surface-2">
                      {proj.photos[0] && (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img {...fileImage(`/api/files/partner/${proj.photos[0].id}`, 'card', gridSizes({ base: 1, sm: 2 }))} alt={proj.title} loading="lazy" className="aspect-[16/10] w-full object-cover" />
                      )}
                      <div className="p-3.5">
                        <h3 className="display text-base font-bold text-brand">{locale === 'fr' && proj.title_fr ? proj.title_fr : proj.title}</h3>
                        <p className="mt-0.5 text-xs text-muted">
                          {[proj.supply_mode ? t.nav.rfqModes[proj.supply_mode] : null, zoneOf(proj.governorate_code), proj.year ? String(proj.year) : null]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                        {proj.summary && <p className="mt-2 line-clamp-3 text-xs leading-6 text-ink-soft">{proj.summary}</p>}
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            )}

            {isArchitect && (
              <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
                <h2 className="display text-lg font-bold text-brand">{t.archi.designs}</h2>
                {designs.length === 0 ? (
                  <p className="mt-2 text-sm text-muted">{t.archi.noDesigns}</p>
                ) : (
                  <>
                    <div id="architect-designs" className="mt-3 grid scroll-mt-4 gap-5 sm:grid-cols-2 xl:grid-cols-3">
                      {shownDesigns.map((m) => (
                        <ModelCard key={m.id} model={m} logo={partner.logo_media_id} locale={locale} t={t} />
                      ))}
                      {moreDesigns.length > 0 && (
                        <Suspense fallback={null}>
                          <WhenParam name="tous" value="1">
                            {moreDesigns.map((m) => (
                              <ModelCard key={m.id} model={m} logo={partner.logo_media_id} locale={locale} t={t} />
                            ))}
                          </WhenParam>
                        </Suspense>
                      )}
                    </div>
                    {/* «شوف الكلّ» يتحضّر مع الصفحة، ويتخبّى في المتصفّح كي يكون ?tous=1 */}
                    {seeAllDesigns && (
                      <Suspense fallback={seeAllDesigns}>
                        <WhenParam name="tous" value="1" otherwise={seeAllDesigns}>
                          {null}
                        </WhenParam>
                      </Suspense>
                    )}
                  </>
                )}
              </section>
            )}

            {/* ── أعماله: الصورة وعليها عنوانها. مزوّدٌ بلا صور أعمال وله كاتالوج: الكاتالوج يكفي ── */}
            {kind !== 'financing' && (partner.media.length > 0 || articles.length === 0) && (
              // `#works`: بطاقة «من أعماله» في «نماذج تعطيك فكرة» تهزّ لهنا (04/12/2026)
              <section id="works" className="scroll-mt-20 rounded-2xl border border-line bg-surface p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="display inline-flex items-center gap-2 text-lg font-bold text-brand">
                    <Icon name="briefcase" className="size-5 text-gold" />
                    {p.works}
                  </h2>
                  {partner.media.length > 0 && <span className="num text-xs font-semibold text-muted">{formatNumber(partner.media.length)}</span>}
                </div>
                {partner.media.length === 0 ? (
                  <p className="mt-2 text-sm text-muted">{p.noWorks}</p>
                ) : (
                  <ul id="partner-photos" className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
                    {partner.media.map((m) => (
                      <li key={m.id} id={`photo-${m.id}`} className="relative scroll-mt-24 overflow-hidden rounded-xl border border-line bg-surface-2">
                        {/* eslint-disable-next-line @next/next/no-img-element -- الصورة تُقرأ من /api/files بعد فحص الظهور */}
                        <img {...fileImage(`/api/files/partner/${m.id}`, 'card', gridSizes({ base: 2, sm: 3, xl: 4 }))} alt={m.caption ?? partner.company_name} loading="lazy" className="aspect-[4/5] w-full object-cover" />
                        {m.caption && <p className="absolute inset-x-0 bottom-0 bg-brand-deep/75 px-2.5 py-2 text-xs leading-5 font-semibold text-white">{m.caption}</p>}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            {partner.presentation && (
              <section id="partner-about" className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
                <h2 className="display inline-flex items-center gap-2 text-lg font-bold text-brand">
                  <Icon name="info" className="size-5 text-gold" />
                  {f.about}
                </h2>
                <p lang={textLang(partner.presentation)} className="mt-2 text-sm leading-7 whitespace-pre-line text-ink-soft">
                  {partner.presentation}
                </p>
              </section>
            )}
          </div>

          {/* ── التبويب 2: العنوان، الخريطة والفروع ── */}
          <div data-panel="location" id="location" className="grid items-start gap-6 lg:grid-cols-12">
            <section id="partner-coordinates" className="grid gap-5 rounded-3xl border border-line-strong bg-surface p-6 lg:col-span-5">
              <div>
                <span className="rounded-full bg-gold-soft px-3 py-1 text-xs font-extrabold text-gold">{s.location.seat}</span>
                <h2 lang={textLang(partner.company_name)} className="display mt-2 text-xl font-extrabold text-brand">
                  {partner.company_name}
                </h2>
                {partner.address && (
                  <p lang={textLang(partner.address)} className="mt-1.5 text-sm leading-relaxed font-semibold text-ink-soft">
                    {partner.address}
                  </p>
                )}
              </div>
              <div className="grid gap-2.5 rounded-2xl border border-line bg-surface-2 p-4 text-xs sm:text-sm">
                {partner.phone && row(s.location.phone, phoneLink(partner.phone))}
                {zone && row(s.location.place, zone)}
                {partner.lat !== null && partner.lng !== null && row(s.location.gps, <span className="num text-xs font-semibold text-ink-soft">{ltr(`${partner.lat.toFixed(4)}, ${partner.lng.toFixed(4)}`)}</span>)}
                {/* «الولايات» كي فمّا فروع في ولايات أخرى برك — وإلّا تعاود «الولاية» */}
                {coverage.length > 1 && row(s.location.coverage, coverage.join('، '))}
                {partner.opening_hours && row(f.hours, partner.opening_hours)}
              </div>
              {partner.branches.length > 0 && (
                <div>
                  <h3 className="mb-2 text-xs font-bold text-muted">{s.location.branches}</h3>
                  <ul className="grid gap-2 text-xs">
                    {partner.branches.map((b) => {
                      const where = zoneOf(b.governorate_code)
                      return (
                        <li key={b.id} className="grid gap-1.5 rounded-xl border border-line bg-surface-2 p-3">
                          <p className="flex items-center gap-2 font-bold text-ink">
                            <Icon name="store" className="size-4 shrink-0 text-gold" />
                            <span className="min-w-0 break-words">
                              {b.label}
                              {where && ` — ${where}`}
                            </span>
                          </p>
                          {b.address && <p className="text-ink-soft">{b.address}</p>}
                          {(b.phone || b.opening_hours) && (
                            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-ink-soft">
                              {b.phone && phoneLink(b.phone)}
                              {b.opening_hours && <span>{b.opening_hours}</span>}
                            </p>
                          )}
                          {b.maps_url && (
                            <a href={b.maps_url} target="_blank" rel="noopener noreferrer nofollow" className="tap inline-block font-semibold text-brand underline underline-offset-4">
                              {f.map}
                            </a>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                </div>
              )}
              {directions && (
                <a href={directions} target="_blank" rel="noopener noreferrer nofollow" className="shuraka-cta is-dark">
                  <Icon name="route" className="size-5" />
                  {s.location.directions}
                </a>
              )}
            </section>
            <div className="rounded-3xl border border-line-strong bg-surface p-3 lg:col-span-7">
              <PartnersMap pins={pin} mode="single" className="h-[26rem]" labels={{ open: s.location.directions, loading: s.map.loading, empty: s.map.notOnMap }} />
            </div>
          </div>

          {/* ── التبويب 3: الاعتماد والتوصيل — بلا تقييمات مكتوبة بالقلم ── */}
          <div data-panel="trust" id="trust" className="grid gap-6 lg:grid-cols-12">
            <section className="grid content-start gap-3 rounded-3xl border border-line-strong bg-surface p-6 text-sm lg:col-span-5">
              <h2 className="display text-lg font-extrabold text-brand">{s.trust.title}</h2>
              <div className={`flex items-start gap-3 rounded-2xl border p-3.5 ${verified ? 'border-ok/30 bg-ok-soft' : 'border-line bg-surface-2'}`}>
                <Icon name={verified ? 'shield' : 'info'} className={`mt-0.5 size-5 ${verified ? 'text-ok' : 'text-muted'}`} />
                <div>
                  <strong className="block text-brand">{verified ? s.trust.verified : s.trust.pending}</strong>
                  <p className="mt-0.5 text-xs text-ink-soft">{verified ? s.trust.verifiedBody : s.trust.pendingBody}</p>
                </div>
              </div>
              {coverage.length > 0 && (
                <div className="flex items-start gap-3 rounded-2xl border border-line bg-surface-2 p-3.5">
                  <Icon name="pin" className="mt-0.5 size-5 text-gold" />
                  <div>
                    <strong className="block text-brand">{s.trust.zones}</strong>
                    <p className="mt-0.5 text-xs text-ink-soft">{coverage.join('، ')}</p>
                  </div>
                </div>
              )}
              {stages.length > 0 && (
                <div className="flex items-start gap-3 rounded-2xl border border-line bg-surface-2 p-3.5">
                  <Icon name="layers" className="mt-0.5 size-5 text-gold" />
                  <div>
                    <strong className="block text-brand">{s.trust.program}</strong>
                    {stageIds.length > 0 ? (
                      <p className="mt-0.5 text-xs text-ink-soft">
                        {s.trust.programBody}{' '}
                        <Link href={`/${locale}/brique-par-brique`} className="num font-bold text-brand underline underline-offset-4">
                          {stageList(stageIds)}
                        </Link>
                      </p>
                    ) : (
                      <p className="mt-0.5 text-xs text-ink-soft">{s.trust.programNone}</p>
                    )}
                  </div>
                </div>
              )}
            </section>
            <section className="grid content-start gap-3 rounded-3xl border border-line-strong bg-surface p-6 text-sm lg:col-span-7">
              <h2 className="display text-lg font-extrabold text-brand">{s.trust.reviews}</h2>
              <p className="rounded-2xl border border-dashed border-line-strong bg-surface-2 p-4 text-xs leading-relaxed text-ink-soft">{s.trust.reviewsSoon}</p>
            </section>
          </div>
        </div>

        {/* ── شركاء آخرين ── */}
        {related.length > 0 && (
          <section className="no-print pt-2">
            <h2 className="display mb-4 text-lg font-extrabold text-brand">{sameZone.length > 0 ? s.related : s.relatedAny}</h2>
            <ul className="grid gap-4 md:grid-cols-3">
              {related.map((x) => (
                <li key={x.supplier_id}>
                  <Link href={`/${locale}/partenaires/${partnerSlug(x.ref)}`} className="flex items-center justify-between gap-3 rounded-2xl border border-line-strong bg-surface p-4 transition hover:border-brand">
                    <span className="flex min-w-0 items-center gap-3">
                      <PartnerLogo id={x.logo_media_id} name={x.company_name} size="md" />
                      <span className="min-w-0">
                        <span className="block text-[10px] font-bold text-muted">
                          {p.trades[x.trade]}
                          {zoneOf(x.governorate_code) && ` • ${zoneOf(x.governorate_code)}`}
                        </span>
                        <span lang={textLang(x.company_name)} className="display block truncate text-sm font-extrabold text-brand">
                          {x.company_name}
                        </span>
                      </span>
                    </span>
                    <Icon name="chevron" className="size-4 shrink-0 text-faint rtl:-scale-x-100" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* ── نافذة «اطلب أن يتّصلوا بك» (popover، #contact): نفس النموذج، والرسالة بعد الإرسال تبان داخلها ── */}
        <aside id="contact" popover="auto" aria-label={formTitle} className="shuraka-dialog scroll-mt-4">
          <div className="flex items-center justify-between gap-3 border-b-4 border-gold-light bg-brand px-5 py-4 text-white">
            <div className="min-w-0">
              <h2 className="display text-lg font-extrabold">{formTitle}</h2>
              <p lang={textLang(partner.company_name)} className="truncate text-xs font-bold text-gold-light">
                {partner.company_name}
                {zone && ` (${zone})`}
              </p>
            </div>
            <button type="button" popoverTarget="contact" popoverTargetAction="hide" aria-label={s.close} className="shuraka-dialog-close grid size-8 shrink-0 place-items-center rounded-full bg-white/10 hover:bg-white/20">
              <Icon name="close" className="size-4" />
            </button>
          </div>
          <div className="p-5">
            <p className="mb-4 text-xs leading-6 text-muted">{kind === 'consultation' ? t.archi.consultLede : kind === 'financing' ? t.bank.requestLede : t.cat.quoteLede}</p>
            <Suspense fallback={null}>
              <UrlFlash
                texts={flashTexts(
                  t,
                  ['choice_saved', 'architect_chosen', 'lead_sent', 'consult_sent', 'financing_sent'],
                  ['choice_client_only', 'not_found', 'article_gone', 'basket_full', 'architect_gone', 'citizen_name', 'phone_invalid', 'loan_amount', 'loan_duration', 'human_check', 'form_busy', 'form_too_many', 'generic'],
                )}
              />
            </Suspense>
            <form action={sendPartnerLeadAction} className="grid gap-3">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="partner" value={partnerSlug(partner.ref)} />
              {/* خانة لا يراها الإنسان: من ملأها روبوت */}
              <div aria-hidden="true" className="hidden">
                <label>
                  Company URL
                  <input name="company_url" tabIndex={-1} autoComplete="off" />
                </label>
              </div>
              {isArchitect && designs.length > 0 && (
                <Suspense fallback={null}>
                  <ConsultAbout designs={designTitles} label={t.archi.consultAbout} />
                </Suspense>
              )}
              <Field label={t.citizens.fullName}>
                <CitizenNameInput id="lead-name" name="full_name" required minLength={2} maxLength={120} autoComplete="name" className="ui-input" />
              </Field>
              <Field label={t.citizens.phone} hint={t.citizens.phoneHint}>
                <input id="lead-phone" name="phone" type="tel" dir="ltr" required inputMode="numeric" autoComplete="tel" className="ui-input" />
              </Field>
              {kind === 'financing' && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={t.bank.amount}>
                    <input id="lead-amount" name="amount" required inputMode="decimal" dir="ltr" className={`${inputCls} num`} />
                  </Field>
                  <Field label={t.bank.duration}>
                    <select id="lead-duration" name="duration_years" required defaultValue="15" dir="ltr" className={`${inputCls} num`}>
                      {LOAN_YEARS.map((y) => (
                        <option key={y} value={y}>
                          {`${y} ${t.bank.years}`}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
              )}
              <Field label={p.message} optional={t.common.optional}>
                <textarea id="lead-message" name="message" rows={3} maxLength={600} className="ui-input" />
              </Field>
              <button type="submit" className={btnPrimary}>
                {kind === 'consultation' ? t.archi.consultSend : kind === 'financing' ? t.bank.send : t.cat.quoteSend}
              </button>
              <Turnstile />
            </form>
            {kind === 'financing' && <p className="mt-3 text-xs leading-6 text-faint">{t.bank.notAdvice}</p>}
            <div className="mt-4 border-t border-line pt-3">
              <Link href={`/${locale}/commencer`} className={`${btnGhost} ${btnSmall}`}>
                {t.journey.title}
              </Link>
            </div>
          </div>
        </aside>
      </main>
    </div>
  )
}
