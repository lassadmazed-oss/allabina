import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import Icon, { type IconName } from '@/components/Icon'
import MapPicker from '@/components/MapPicker'
import PackBenefits from '@/components/PackBenefits'
import PackChoicePrice from '@/components/PackChoicePrice'
import PartnerLogo from '@/components/PartnerLogo'
import { AutoFile, LivePreview, PackStudio, StayForm, StayToast, TagChips, type PackOption } from '@/components/PartnerPageLive'
import { PartnerFrenchInputs } from '@/components/SupplierFields'
import { Banner, Card, Field, Flash, Pill, btnDanger, btnGhost, btnGold, btnPrimary, btnSmall } from '@/components/ui'
import { publishPartnerPageAction, quickArticleAction, savePartnerPageAction, stayPartnerPageAction } from '@/lib/actions/partner-page'
import { addPartnerBranchAction, removePartnerBranchAction, removePartnerLogoAction, removePartnerPhotoAction, saveBannerSloganAction, savePartnerProfileAction, uploadPartnerLogoAction, uploadPartnerPhotoAction } from '@/lib/actions/partners'
import { BANNER_STRIP_VISIBLE } from '@/lib/ads'
import { requireSupplier } from '@/lib/auth'
import { TRADE_ICONS } from '@/lib/catalogue'
import { getChoiceCategories, getMyArticles } from '@/lib/choice-queries'
import { articleAllowance } from '@/lib/choices'
import { companyPhoneHref, companyPhoneLabel, companyWhatsappHref } from '@/lib/company'
import { fileImage, gridSizes } from '@/lib/file-image'
import { formatDate, formatMoney, formatNumber, formatQuantity, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { fill, tpl } from '@/lib/lbina-text'
import { isPaymentPref, pageStateOf, pageSteps, recommendPack } from '@/lib/partner-page'
import { BRANCHES_MAX, BRANCH_ADDRESS_MAX, BRANCH_LABEL_MAX, HOURS_MAX, TAGLINE_MAX, TAGS_MAX, TAG_MAX, TAG_MIN } from '@/lib/partner-profile'
import { getLaunchOffer, getMyLogo, getPackSettings, getPacks, getPartnerBranches, getPartnerMedia, getRequestedPayments, getRunningPack, getSubscriptions } from '@/lib/partner-queries'
import { SIGNUP_KINDS, SPECIALTIES, SUPPLIER_CATEGORIES, isPeriod, isSupplierCategory, isUnlimited, launchLeft, launchOpen, packAudience, packFits, packPeriods, partnerSlug, partnerSpaceOf, photoAllowance, signupKindOf, tradeHasBranches, tradeLocked } from '@/lib/partners'
import { AVAILABILITY, MISSION_TYPES } from '@/lib/prospects'
import { getGovernorates } from '@/lib/queries'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).partners.vitrineTitle }
}

const FORM = 'safhati-form'

/** «{company}» في جملة: الاسم معزول (`bdi`) — اسم بحروف لاتينية ما يقلبش الجملة العربية */
function withName(template: string, vars: Record<string, string>): React.ReactNode[] {
  return template.split(/(\{\w+\})/).map((part, i) => {
    const key = /^\{(\w+)\}$/.exec(part)?.[1]
    return key && key in vars ? <bdi key={i}>{vars[key]}</bdi> : part
  })
}

/**
 * «صفحتي للعموم» كيما بعثها صاحب المشروع (05/12/2026، ملفّو al_labina (2).html): الشريك يعمّر صفحتو في شاشة
 * وحدة — شكونو وتصاورو، قطعو بأسوامها، وفي الآخر يختار الباك اللي يخرّجو للعموم — وبطاقتو في «شركاء اللّبنة»
 * تتبدّل قدّامو وهو يكتب.
 *
 * الصفحة تظهر للحريف متى كان الحساب مفعَّلاً وله باك جارٍ؛ قبلها يحضّرها بعدد قليل من الصور والقطع.
 * الأثمان وعدد الصور والقطع من الباكات كيما كتبتها الإدارة. الباك يتطلب، والفريق يقبل ويخرّج الفاتورة:
 * لا خلاص على المنصّة. التفاصيل الأخرى (تعريف طويل، أوقات، فروع…) تقعد تحت، كلّ وحدة باستمارتها.
 */
export default async function PartnerVitrinePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const p = t.partners
  const k = t.safhati
  const session = await requireSupplier(locale)
  const base = `/${locale}/fournisseur`

  const [{ data: supplier }, media, pack, logo, packSettings, allPacks, offer, subscriptions, payments] = await Promise.all([
    sb().from('suppliers').select('ref, company_name, governorate_code, phone, address, trade, presentation, website, status, specialties, experience_years, order_number, banner_text, banner_status, banner_refuse_reason, tagline, tags, opening_hours, maps_url, lat, lng, zones, mission_types, availability, company_name_fr, tagline_fr, presentation_fr, requested_pack, requested_period').eq('id', session.supplierId).maybeSingle(),
    getPartnerMedia(session.supplierId),
    getRunningPack(session.supplierId),
    getMyLogo(session.supplierId),
    getPackSettings(),
    getPacks(false),
    getLaunchOffer(),
    getSubscriptions(session.supplierId),
    getRequestedPayments(session.supplierId),
  ])
  // صفحة الشركة (23/11/2026): فروعه، والولايات لاختيار ولاية الفرع
  const [branches, governorates] = await Promise.all([getPartnerBranches(session.supplierId), getGovernorates()])
  const f = t.fiche
  const trade = (supplier?.trade as string | undefined) ?? 'fournisseur'
  const space = partnerSpaceOf(trade)
  const audience = packAudience(trade)
  const sells = space === 'supplier'
  // القطع والأصناف للّي يبيع في الكاتالوج برك: المعماري والبنك ما يقراوهمش
  const [articles, categories] = sells ? await Promise.all([getMyArticles(session.supplierId), getChoiceCategories(false)]) : [[], []]
  const isArchitect = supplier?.trade === 'architecte'
  // مناطق التدخّل وطريقة استقبال المهام: للمعماري وللمعماري الداخلي (خطّة الشركاء، 25/11/2026)
  const takesMissions = isArchitect || supplier?.trade === 'architecteinterieur'
  const myZones = new Set((supplier?.zones as string[] | undefined) ?? [])
  const myMissions = new Set((supplier?.mission_types as string[] | undefined) ?? [])
  const mySpecialties = new Set((supplier?.specialties as string[] | undefined) ?? [])
  const allowed = photoAllowance(pack, packSettings.free_photos)
  const sloganStatus = (['none', 'pending', 'published', 'refused'] as const).find((x) => x === supplier?.banner_status) ?? 'none'
  const sloganTone = { none: 'gray', pending: 'amber', published: 'green', refused: 'red' } as const
  const visible = !!pack

  const company = (supplier?.company_name as string | undefined) ?? ''
  const myTags = (supplier?.tags as string[] | null) ?? []
  const kind = signupKindOf(trade)
  const tradeLabel = p.trades[trade as keyof typeof p.trades] ?? p.trades[kind]
  const where = nameOf(locale, governorates.find((g) => g.code === supplier?.governorate_code)) ?? ''

  // القطع: المسحوبة ما تتحسبش (نفس حساب «قطعي في الكاتالوج»)
  const shownArticles = articles.filter((a) => a.status !== 'archived')
  const articlesAllowed = articleAllowance(pack, packSettings.free_articles)
  const published = articles.filter((a) => a.status === 'published').length
  const category = (code: string) => categories.find((x) => x.code === code)
  const articleTone = { pending: 'amber', published: 'green', refused: 'red', archived: 'gray' } as const

  // الباكات المعروضة لمهنتو، من الأرخص. المجّاني لا يُطلب.
  const offered = allPacks.filter((x) => x.is_active && !x.is_free && packFits(x, trade)).sort((a, b) => a.monthly_price - b.monthly_price)
  const requested = offered.find((x) => x.code === supplier?.requested_pack) ?? null
  const requestedPeriod = isPeriod(supplier?.requested_period as string | null) ? (supplier?.requested_period as 'month' | 'year') : null
  const requestedPayment = payments.get(session.supplierId)
  const fit = recommendPack(offered, media.length, sells ? shownArticles.length : null)
  // وصل لحدّ الصور وثمّة باك يحلّلو أكثر: نقرة «زيد تصويرة» تحلّ الباكات
  const biggerPhotos = offered.filter((x) => x.max_photos > allowed)
  const atPhotoLimit = media.length >= allowed
  // باك جاري: النافذة تعرض الباكات الأكبر في الصور برك (ترقية)؛ بلا باك: الكلّ
  const choices = pack && !pack.is_free ? biggerPhotos : offered
  const firstTime = subscriptions.length === 0
  const state = pageStateOf({ visible, requested: !!supplier?.requested_pack })
  const steps = pageSteps({ name: company.length >= 2, governorate: !!supplier?.governorate_code, phone: !!supplier?.phone, photos: media.length, articles: sells ? shownArticles.length : null, pack: visible && !pack?.is_free })
  const stepHref = { identity: '#identite', catalogue: '#catalogue', pack: '#packs' } as const
  const stateTone = { draft: 'gray', waiting: 'amber', live: 'green' } as const

  const options: PackOption[] = choices.map((x) => {
    const periods = packPeriods(x)
    return {
      code: x.code,
      name: nameOf(locale, x) ?? x.code,
      badge: x.code === fit ? 'fit' : x.featured ? 'top' : null,
      featured: x.featured,
      month: periods.includes('month') ? <PackChoicePrice pack={x} period="month" annualRate={packSettings.annual_discount_rate} locale={locale} t={t} /> : null,
      year: periods.includes('year') ? <PackChoicePrice pack={x} period="year" annualRate={packSettings.annual_discount_rate} locale={locale} t={t} /> : null,
      perks: <PackBenefits pack={x} audience={audience} t={t} dense />,
    }
  })
  const firstChoice = options.find((x) => x.code === requested?.code) ?? options.find((x) => x.code === fit) ?? options[0]
  const cycleLabel = (period: 'month' | 'year' | null) => (period === 'year' ? k.packs.byYear : k.packs.byMonth)
  const names = { company: company || p.vitrineTitle }
  const icons = { pin: <Icon name="pin" className="size-4 shrink-0" />, chevron: <Icon name="chevron" className="size-3.5 rtl:-scale-x-100" /> }

  return (
    <div className="safhati">
      <header className="safhati-head">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-muted">{p.vitrineTitle}</span>
              <span id="page-state">
                <Pill tone={stateTone[state]}>{k.state[state]}</Pill>
              </span>
            </p>
            <h1 className="display mt-1 text-2xl leading-tight font-extrabold text-ink sm:text-3xl">{k.headline}</h1>
            <p className="mt-1.5 max-w-2xl text-sm leading-7 text-muted">{sells ? k.lede : k.ledeNoCatalogue}</p>
          </div>
          {visible && supplier && (
            <Link href={`/${locale}/partenaires/${partnerSlug(supplier.ref)}`} className={btnGhost}>
              {p.viewPage}
            </Link>
          )}
        </div>
        <ol id="page-steps" aria-label={k.steps.label} className="safhati-steps">
          {steps.map((s, index) => (
            <li key={s.key} className={`is-${s.state}`} aria-current={s.state === 'now' ? 'step' : undefined}>
              <a href={stepHref[s.key]}>
                <span className="safhati-step-n">{s.state === 'done' ? <Icon name="check" className="size-3.5" /> : <span className="num">{formatNumber(index + 1)}</span>}</span>
                <span className="min-w-0">
                  <span className="block truncate">{k.steps[s.key]}</span>
                  {s.state !== 'todo' && <span className="safhati-step-s">{s.state === 'done' ? k.steps.done : k.steps.now}</span>}
                </span>
              </a>
            </li>
          ))}
        </ol>
      </header>

      <Flash ok={sp.ok} err={sp.err} t={t} />
      <p id="page-state-hint" className="mb-4 text-sm text-ink-soft">
        {k.stateHint[state]}
      </p>
      {pack?.is_free && (
        <p id="free-level" className="mb-4 text-sm text-ink-soft">
          {p.freeYours}{' '}
          <Link href={`${base}/abonnement`} className="font-semibold text-brand underline underline-offset-4">
            {p.freeUpgrade}
          </Link>
        </p>
      )}

      {/* بعد التأكيد: «مبروك» بالملخّص، الفاتورة الأولية، وواتساب الفريق — الطلب نفسو عند الإدارة في «طلبات الباكات» */}
      {requested && (
        <section id="merci" className="safhati-thanks scroll-mt-28">
          <span className="safhati-thanks-icon">
            <Icon name="check" className="size-6" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="display text-lg font-extrabold text-ink">{withName(k.thanks.title, { pack: nameOf(locale, requested) ?? requested.code })}</h2>
            <p className="mt-1 text-sm leading-7 text-ink-soft">
              {k.thanks.text} {k.thanks.call}{' '}
              <a href={companyPhoneHref()} className="num font-bold text-ink underline underline-offset-4">
                {ltr(companyPhoneLabel())}
              </a>
            </p>
            <p className="mt-1 text-xs font-semibold text-ink-soft">
              {cycleLabel(requestedPeriod)}
              {isPaymentPref(requestedPayment) && (
                <>
                  {' · '}
                  {k.thanks.payment}: {k.packs.pay[requestedPayment]}
                </>
              )}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link id="proforma-link" href={`${base}/abonnement/proforma`} className={btnPrimary}>
                <Icon name="file" className="size-4" />
                {k.thanks.proforma}
              </Link>
              <a
                id="whatsapp-team"
                href={companyWhatsappHref(fill(k.thanks.waText, { company, pack: nameOf(locale, requested) ?? requested.code, cycle: cycleLabel(requestedPeriod) }))}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className={btnGhost}
              >
                <Icon name="chat" className="size-4" />
                {k.thanks.whatsapp}
              </a>
            </div>
          </div>
        </section>
      )}

      <div className="safhati-grid">
        <div className="safhati-main">
          {/* ───────────── 1. شكونك وشنوّة تخدم؟ ───────────── */}
          <section id="identite" className="safhati-card scroll-mt-28">
            <div className="safhati-card-head">
              <span className="safhati-card-icon">
                <Icon name="building" className="size-5" />
              </span>
              <div className="min-w-0">
                <h2 className="display text-base font-extrabold text-ink sm:text-lg">{k.who.title}</h2>
                <p className="text-xs leading-6 text-muted">{k.who.lede}</p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-start">
              {/* الشعار: نقرة على المربّع تختار الصورة وتبعثها — خارج عدد صور الباك */}
              <div id="logo" className="scroll-mt-28">
                <StayForm name="logo" stay={stayPartnerPageAction} action={uploadPartnerLogoAction} reset>
                  <input type="hidden" name="locale" value={locale} />
                  <AutoFile id="v-logo" name="logo" accept="image/jpeg,image/png,image/webp" busy={k.who.uploading} className="safhati-logo">
                    {logo ? (
                      // eslint-disable-next-line @next/next/no-img-element -- شعار صاحبه، يُقرأ من /api/files بعد فحص الجلسة
                      <img {...fileImage(`/api/files/partner/${logo}`, 'thumb')} alt={p.logo} className="size-full rounded-[inherit] bg-white object-contain p-1" />
                    ) : (
                      <Icon name="camera" className="size-6" />
                    )}
                    <span className="safhati-logo-label">{logo ? k.who.logoChange : k.who.logoAdd}</span>
                  </AutoFile>
                </StayForm>
                {logo && (
                  <StayForm name="logo_remove" stay={stayPartnerPageAction} action={removePartnerLogoAction} className="mt-1.5 text-center">
                    <input type="hidden" name="locale" value={locale} />
                    <button type="submit" className="text-xs font-semibold text-bad underline underline-offset-4">
                      {p.removeLogo}
                    </button>
                  </StayForm>
                )}
              </div>

              <StayForm id={FORM} name="save" stay={stayPartnerPageAction} action={savePartnerPageAction} className="grid gap-3">
                <input type="hidden" name="locale" value={locale} />
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={k.who.name}>
                    <input id="v-name" name="company_name" required minLength={2} maxLength={120} defaultValue={company} data-live="name" className="ui-input" />
                  </Field>
                  <Field label={k.who.governorate}>
                    <select id="v-governorate" name="governorate_code" required defaultValue={(supplier?.governorate_code as string | null) ?? ''} data-live="governorate" className="ui-input">
                      <option value="">{k.who.choose}</option>
                      {governorates.map((g) => (
                        <option key={g.code} value={g.code}>
                          {nameOf(locale, g)}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>

                {/* نوع الحساب لا المهنة (24/11/2026)؛ بعد القبول يبدّلو الفريق وحده (lib/partners.ts tradeLocked) */}
                {tradeLocked(supplier?.status as string | undefined) ? (
                  <Field label={p.kind} hint={p.tradeLockedHint}>
                    <p id="v-trade-locked" className="rounded-lg border border-line bg-surface-2 px-3 py-2 text-sm font-semibold">
                      {p.trades[kind]}
                      {isSupplierCategory(trade) && ` · ${p.trades[trade as keyof typeof p.trades]}`}
                    </p>
                  </Field>
                ) : (
                  <div className="safhati-trade grid gap-3">
                    <Field label={p.kind}>
                      <select id="v-trade" name="trade" required defaultValue={kind} data-live="kind" className="ui-input">
                        {SIGNUP_KINDS.map((x) => (
                          <option key={x} value={x}>
                            {p.trades[x]}
                          </option>
                        ))}
                      </select>
                    </Field>
                    {/* صنف المزوّد: يختارو هو ما دام حسابه في الانتظار (24/11/2026، «يختارو هو») — بنقرة على الصنف */}
                    <fieldset id="v-category" className="safhati-cats">
                      <legend className="mb-1.5 block text-xs font-semibold text-ink-soft">{k.who.category}</legend>
                      <div className="safhati-cat-list">
                        {SUPPLIER_CATEGORIES.map((x) => (
                          <label key={x} className="cursor-pointer">
                            <input type="radio" name="category" value={x} defaultChecked={trade === x} data-live="category" data-live-label={p.trades[x]} className="peer sr-only" />
                            <span className="safhati-cat">
                              <Icon name={(TRADE_ICONS[x] ?? 'store') as IconName} className="size-4 shrink-0" />
                              {p.trades[x]}
                            </span>
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  </div>
                )}

                <div id="fiche" className="grid scroll-mt-28 gap-3">
                  <Field label={k.who.pitch}>
                    <textarea id="v-tagline" name="tagline" rows={2} maxLength={TAGLINE_MAX} defaultValue={(supplier?.tagline as string | null) ?? ''} placeholder={k.who.pitchExample[audience]} data-live="tagline" className="ui-input" />
                  </Field>
                  <div>
                    <p className="mb-1 block text-xs font-semibold text-ink-soft">{k.who.tags}</p>
                    <TagChips formId={FORM} initial={myTags} suggestions={[...k.who.quick[audience]]} max={TAGS_MAX} minLength={TAG_MIN} maxLength={TAG_MAX} labels={{ add: k.who.tagAdd, input: k.who.tagInput, remove: k.who.tagRemove }} />
                    <p className="mt-1 text-xs leading-5 text-faint">{k.who.tagsHint}</p>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={k.who.phone} hint={k.who.phoneHint}>
                    <input id="v-phone" name="phone" type="tel" inputMode="tel" dir="ltr" required maxLength={20} defaultValue={(supplier?.phone as string | null) ?? ''} className="ui-input" />
                  </Field>
                  <Field label={k.who.address} optional={t.common.optional}>
                    <input id="v-address" name="address" maxLength={200} defaultValue={(supplier?.address as string | null) ?? ''} data-live="address" className="ui-input" />
                  </Field>
                </div>

                {/* «شركاء اللّبنة» (05/12/2026): دبّوس المقرّ على خريطة الدليل */}
                <div id="pin" className="grid scroll-mt-28 gap-1.5">
                  <p className="text-xs font-semibold text-ink-soft">{k.who.map}</p>
                  <MapPicker idPrefix="v-pin" lat={supplier?.lat == null ? null : Number(supplier.lat)} lng={supplier?.lng == null ? null : Number(supplier.lng)} labels={t.shuraka.pin} />
                </div>

                <div>
                  <button type="submit" id="save-identity" className={btnPrimary}>
                    {k.who.save}
                  </button>
                </div>
              </StayForm>
            </div>
          </section>

          {/* ───────────── صور من أعمالك وسلعتك ───────────── */}
          <section id="photos" className="safhati-card scroll-mt-28">
            <div className="safhati-card-head">
              <span className="safhati-card-icon">
                <Icon name="camera" className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="display text-base font-extrabold text-ink sm:text-lg">{k.photos.title}</h2>
                <p className="text-xs leading-6 text-muted">{k.photos.coverHint}</p>
              </div>
              <p id="photos-quota" className={`safhati-quota ${atPhotoLimit ? 'is-full' : ''}`}>
                {k.photos.quota}: <span className="num font-extrabold">{ltr(`${formatQuantity(media.length)} / ${formatQuantity(allowed)}`)}</span>
                {!pack && <span className="font-normal"> ({k.photos.beforePack})</span>}
              </p>
            </div>

            <ul id="my-photos" className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {media.map((m, index) => (
                <li key={m.id} className={`safhati-photo ${index >= allowed ? 'is-over' : ''}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- صورة صاحبها، تُقرأ من /api/files بعد فحص الجلسة */}
                  <img {...fileImage(`/api/files/partner/${m.id}`, 'card', gridSizes({ base: 2, sm: 3 }))} alt={m.caption ?? ''} loading="lazy" className="aspect-square w-full object-cover" />
                  {index === 0 && <span className="safhati-cover">{k.photos.cover}</span>}
                  <StayForm name="photo_remove" stay={stayPartnerPageAction} action={removePartnerPhotoAction} className="safhati-photo-x">
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="media_id" value={m.id} />
                    <button type="submit" aria-label={k.photos.remove} title={k.photos.remove}>
                      <Icon name="close" className="size-4" />
                    </button>
                  </StayForm>
                  {(m.caption || index >= allowed) && <span className="safhati-photo-cap">{index >= allowed ? k.photos.over : m.caption}</span>}
                </li>
              ))}
              {/* مربّع «أضف صورة»: يرفع بنقرة؛ وقت يوفى الحدّ يحلّ الباكات اللي تحلّل أكثر */}
              {!atPhotoLimit ? (
                <li>
                  <StayForm name="photo" stay={stayPartnerPageAction} action={uploadPartnerPhotoAction} className="h-full" reset>
                    <input type="hidden" name="locale" value={locale} />
                    <AutoFile id="v-photo" name="photo" accept="image/jpeg,image/png,image/webp" busy={k.who.uploading} className="safhati-add">
                      <Icon name="plus" className="size-7" />
                      <span>{k.photos.add}</span>
                    </AutoFile>
                    <input id="v-caption" name="caption" maxLength={120} aria-label={k.photos.caption} placeholder={`${k.photos.caption} (${t.common.optional})`} className="ui-input mt-2 text-xs" />
                  </StayForm>
                </li>
              ) : (
                biggerPhotos.length > 0 && (
                  <li>
                    <a href="#packs" data-open-packs="photos" id="photos-more" className="safhati-add is-locked">
                      <Icon name="lock" className="size-6" />
                      <span>{k.photos.more}</span>
                    </a>
                  </li>
                )
              )}
            </ul>
            {atPhotoLimit && biggerPhotos.length === 0 && <Banner tone="info">{t.err.photo_limit}</Banner>}

            {/* عدد الصور في كلّ باك، من الباكات نفسها — موش أرقام مكتوبة */}
            {biggerPhotos.length > 0 && (
              <div id="photos-upsell" className="safhati-upsell">
                <div className="min-w-0">
                  <p className="text-sm font-extrabold text-ink">{tpl(k.photos.upsellTitle, { n: formatNumber(allowed) })}</p>
                  <p className="text-xs leading-6 text-ink-soft">{tpl(k.photos.upsellText, { list: biggerPhotos.map((x) => formatNumber(x.max_photos)).join(` ${k.photos.or} `) })}</p>
                </div>
                <a href="#packs" data-open-packs="photos" className={`${btnPrimary} ${btnSmall} shrink-0`}>
                  {k.photos.upsellCta}
                </a>
              </div>
            )}
          </section>

          {/* ───────────── 2. منتجاتك وأسعارك ───────────── */}
          {sells && (
            <section id="catalogue" className="safhati-card scroll-mt-28">
              <div className="safhati-card-head">
                <span className="safhati-card-icon">
                  <Icon name="tag" className="size-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="display text-base font-extrabold text-ink sm:text-lg">{k.cat.title}</h2>
                  <p className="text-xs leading-6 text-muted">{k.cat.lede}</p>
                </div>
                <p id="articles-quota" className={`safhati-quota ${shownArticles.length >= articlesAllowed ? 'is-full' : ''}`}>
                  {k.cat.count}: <span className="num font-extrabold">{isUnlimited(articlesAllowed) ? formatQuantity(shownArticles.length) : ltr(`${formatQuantity(shownArticles.length)} / ${formatQuantity(articlesAllowed)}`)}</span>
                </p>
              </div>

              {shownArticles.length >= articlesAllowed ? (
                <Banner tone="info">{t.err.article_limit}</Banner>
              ) : (
                <StayForm id="quick-article" name="article" stay={stayPartnerPageAction} action={quickArticleAction} className="safhati-adder" reset>
                  <input type="hidden" name="locale" value={locale} />
                  <input id="q-name" name="name" required minLength={2} maxLength={120} aria-label={k.cat.name} placeholder={k.cat.nameExample} className="ui-input" />
                  <select id="q-category" name="category_code" required defaultValue="" aria-label={k.cat.category} className="ui-input">
                    <option value="" disabled>
                      {k.cat.category}
                    </option>
                    {categories
                      .filter((x) => x.is_active)
                      .map((x) => (
                        <option key={x.code} value={x.code}>
                          {`${nameOf(locale, x)} — ${t.choices.unit[x.quantity_mode]}`}
                        </option>
                      ))}
                  </select>
                  <input id="q-price" name="price" required inputMode="decimal" dir="ltr" aria-label={k.cat.price} placeholder={k.cat.price} className="ui-input" />
                  <button type="submit" className={btnPrimary}>
                    <Icon name="plus" className="size-4" />
                    {k.cat.add}
                  </button>
                </StayForm>
              )}

              {shownArticles.length === 0 ? (
                <p className="mt-4 rounded-lg border border-dashed border-line-strong bg-canvas px-4 py-5 text-center text-sm text-muted">{k.cat.empty}</p>
              ) : (
                <ul id="my-articles" className="mt-4 grid gap-2">
                  {shownArticles.slice(0, 5).map((a) => {
                    const cat = category(a.category_code)
                    return (
                      <li key={a.id} className="safhati-item">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-ink">
                            <bdi>{a.name}</bdi>
                          </p>
                          <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                            <span>{nameOf(locale, cat)}</span>
                            <Pill tone={articleTone[a.status]}>{t.choices.statuses[a.status]}</Pill>
                          </p>
                        </div>
                        <div className="text-end">
                          <p className="num text-sm font-extrabold text-ink">
                            {formatMoney(a.price, locale)} <span className="text-xs font-normal text-muted">{cat ? t.choices.unit[cat.quantity_mode] : ''}</span>
                          </p>
                          <AmountWords amount={a.price} locale={locale} />
                          <Link href={`${base}/articles/${a.id}`} className="text-xs font-semibold text-brand underline underline-offset-4">
                            {k.cat.details}
                          </Link>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
              {shownArticles.length > 0 && (
                <p className="mt-3">
                  <Link href={`${base}/articles`} className="text-sm font-semibold text-brand underline underline-offset-4">
                    {k.cat.all}
                  </Link>
                </p>
              )}
            </section>
          )}
          {isArchitect && (
            <section id="catalogue" className="safhati-card scroll-mt-28">
              <div className="safhati-card-head">
                <span className="safhati-card-icon">
                  <Icon name="plan" className="size-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="display text-base font-extrabold text-ink sm:text-lg">{k.cat.designsTitle}</h2>
                  <p className="text-xs leading-6 text-muted">{k.cat.designsLede}</p>
                </div>
              </div>
              <Link href={`${base}/modeles`} className={btnGhost}>
                {k.cat.designsLink}
              </Link>
            </section>
          )}

          {/* ───────────── 3. اختار الباك وانشر للعموم ───────────── */}
          {options.length > 0 && firstChoice ? (
            <PackStudio
              formId={FORM}
              action={publishPartnerPageAction}
              packs={options}
              initial={{ pack: firstChoice.code, period: requestedPeriod ?? (firstChoice.month !== null ? 'month' : 'year'), payment: isPaymentPref(requestedPayment) ? requestedPayment : 'transfer' }}
              inline={!pack || pack.is_free}
              head={{
                inline: { title: withName(k.packs.title, names), lede: k.packs.lede },
                publish: { title: withName(k.packs.publishTitle, names), lede: k.packs.publishLede },
                photos: { title: withName(k.packs.photosTitle, names), lede: k.packs.photosLede },
              }}
              note={
                firstTime && launchOpen(offer) ? (
                  <p id="launch-offer" className="rounded-lg bg-gold-soft px-3 py-2 text-xs font-semibold text-ink">
                    {p.launchTitle}: {p.launchRate} <span className="num font-extrabold">{ltr(`${formatQuantity(offer.rate)} %`)}</span> {p.launchMonths} <span className="num font-extrabold">{formatQuantity(offer.months)}</span> · {p.launchLeft}:{' '}
                    <span className="num font-extrabold">{formatQuantity(launchLeft(offer))}</span>
                  </p>
                ) : null
              }
              labels={{
                badge: k.packs.badge,
                byMonth: k.packs.byMonth,
                byYear: k.packs.byYear,
                cycle: k.packs.cycle,
                fit: k.packs.fit,
                top: k.packs.top,
                selected: k.packs.selected,
                payTitle: k.packs.payTitle,
                pay: k.packs.pay,
                payNote: k.packs.payNote,
                confirm: pack && !pack.is_free ? k.packs.confirmChange : k.packs.confirm,
                sending: k.packs.sending,
                later: k.packs.later,
                close: k.packs.close,
              }}
            />
          ) : (
            !pack && (
              <section id="packs" className="safhati-card scroll-mt-28">
                <Banner tone="info">{k.packs.none}</Banner>
              </section>
            )
          )}
          {pack && !pack.is_free && (
            <section id="packs" className="safhati-card scroll-mt-28">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-ink-soft">
                  {k.packs.current}: <span className="font-extrabold text-ink">{nameOf(locale, allPacks.find((x) => x.code === pack.pack_code)) ?? pack.pack_code}</span>
                  {pack.ends_on && (
                    <>
                      {' · '}
                      {k.packs.until} <span className="num font-bold text-ink">{formatDate(pack.ends_on)}</span>
                    </>
                  )}
                </p>
                <Link href={`${base}/abonnement`} className={btnGhost}>
                  {k.packs.change}
                </Link>
              </div>
            </section>
          )}
        </div>

        {/* ───────────── المعاينة الحيّة ───────────── */}
        <aside className="safhati-side" aria-labelledby="preview-title">
          <div className="safhati-preview">
            <p id="preview-title" className="safhati-preview-title">
              <span aria-hidden="true" className="safhati-live-dot" />
              {k.preview.title}
            </p>
            <p className="mb-3 text-xs leading-6 text-muted">{k.preview.hint}</p>
            <LivePreview
              initial={{ name: company, tagline: (supplier?.tagline as string | null) ?? '', address: (supplier?.address as string | null) ?? '', where, kind, kindLabel: p.trades[kind], category: isSupplierCategory(trade) ? tradeLabel : '' }}
              tags={myTags}
              featured={!!allPacks.find((x) => x.code === pack?.pack_code)?.featured}
              cover={
                media[0] ? (
                  // eslint-disable-next-line @next/next/no-img-element -- صورة صاحبها، تُقرأ من /api/files بعد فحص الجلسة
                  <img {...fileImage(`/api/files/partner/${media[0].id}`, 'thumb')} alt="" className="size-16 rounded-2xl border border-line object-cover" />
                ) : (
                  <PartnerLogo id={logo} name={company || p.vitrineTitle} size="lg" />
                )
              }
              count={
                sells && published > 0 ? (
                  <p className="mt-3 flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface-2 px-2.5 py-1 text-[11px] font-bold text-ink">
                      <Icon name="choices" className="size-3.5 text-gold" />
                      <span className="num">{formatNumber(published)}</span> {t.shuraka.card.items}
                    </span>
                  </p>
                ) : null
              }
              icons={icons}
              labels={{ name: k.preview.name, tagline: k.preview.tagline, featured: p.featured, address: t.shuraka.card.address, see: sells && published > 0 ? t.shuraka.card.see : t.shuraka.card.seePage, tags: k.preview.tags }}
            />

            {sells && (
              <div id="preview-devis" className="safhati-devis">
                <p className="flex items-center gap-1.5 text-xs font-extrabold text-ink">
                  <Icon name="calc" className="size-4 text-gold" />
                  {k.preview.devisTitle}
                </p>
                {shownArticles.length === 0 ? (
                  <p className="mt-2 text-xs leading-6 text-muted">{k.preview.devisEmpty}</p>
                ) : (
                  <ul className="mt-2 grid gap-1.5">
                    {shownArticles.slice(0, 3).map((a) => (
                      <li key={a.id} className="flex items-start justify-between gap-2 text-xs">
                        <span className="min-w-0 truncate font-semibold text-ink-soft">
                          <bdi>{a.name}</bdi>
                        </span>
                        <span className="shrink-0 text-end">
                          <span className="num font-extrabold text-ink">{formatMoney(a.price, locale)}</span>
                          <AmountWords amount={a.price} locale={locale} />
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="mt-2 text-[11px] leading-5 text-muted">{k.preview.devisNote}</p>
              </div>
            )}

            {/* بلا باك ولا طلب: «انشر» يحلّ اختيار الباك (والتأكيد يحفظ المعطيات معاه). غيرها: حفظ عادي */}
            {!pack && !requested && options.length > 0 ? (
              <a href="#packs" data-open-packs="publish" id="publish" className={`${btnGold} mt-4 w-full`}>
                {k.preview.publish}
              </a>
            ) : (
              <button type="submit" form={FORM} id="save-side" className={`${btnPrimary} mt-4 w-full`}>
                {k.preview.save}
              </button>
            )}
            {visible && supplier && (
              <Link href={`/${locale}/partenaires/${partnerSlug(supplier.ref)}`} className="mt-2 block text-center text-xs font-semibold text-brand underline underline-offset-4">
                {k.view}
              </Link>
            )}
          </div>
        </aside>
      </div>

      {/* ───────────── تفاصيل أخرى: كلّ وحدة باستمارتها، كيما قبل ───────────── */}
      <div className="mt-10 mb-4 border-t border-line pt-6">
        <h2 className="display text-lg font-extrabold text-ink">{k.more.title}</h2>
        <p className="mt-0.5 text-sm text-muted">{k.more.lede}</p>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-2 lg:items-start">
        <Card>
          <StayForm name="profile" stay={stayPartnerPageAction} action={savePartnerProfileAction} className="grid gap-3">
            <input type="hidden" name="locale" value={locale} />
            {isArchitect && (
              <>
                <fieldset>
                  <legend className="mb-1 block text-xs font-semibold text-ink-soft">{t.archi.specialtiesLabel}</legend>
                  <div className="flex flex-wrap gap-2">
                    {SPECIALTIES.map((x) => (
                      <label key={x} className="cursor-pointer">
                        <input type="checkbox" name="specialties" value={x} defaultChecked={mySpecialties.has(x)} className="peer sr-only" />
                        <span className="inline-flex min-h-9 items-center rounded-full border border-line-strong bg-surface px-3 text-sm font-medium text-ink transition peer-checked:border-brand peer-checked:bg-brand peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-brand">
                          {t.archi.specialties[x]}
                        </span>
                      </label>
                    ))}
                  </div>
                  <span className="mt-1 block text-xs leading-5 text-faint">{t.archi.specialtiesHint}</span>
                </fieldset>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={t.archi.experience} optional={t.common.optional}>
                    <input id="v-experience" name="experience_years" type="number" min={0} max={80} dir="ltr" defaultValue={supplier?.experience_years ?? ''} className="ui-input" />
                  </Field>
                  <Field label={t.archi.orderNumber} optional={t.common.optional} hint={t.archi.orderHint}>
                    <input id="v-order" name="order_number" dir="ltr" maxLength={40} defaultValue={supplier?.order_number ?? ''} className="ui-input" />
                  </Field>
                </div>
              </>
            )}
            {takesMissions && (
              <div id="missions" className="grid scroll-mt-4 gap-3">
                <fieldset>
                  <legend className="mb-1 block text-xs font-semibold text-ink-soft">{t.archi.zonesLabel}</legend>
                  <div className="flex flex-wrap gap-x-3 gap-y-1.5 text-sm">
                    {governorates.map((g) => (
                      <label key={g.code} className="flex items-center gap-1.5">
                        <input type="checkbox" name="zones" value={g.code} defaultChecked={myZones.has(g.code)} className="accent-brand" />
                        {nameOf(locale, g)}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <fieldset>
                  <legend className="mb-1 block text-xs font-semibold text-ink-soft">{t.archi.missionsLabel}</legend>
                  <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm">
                    {MISSION_TYPES.map((m) => (
                      <label key={m} className="flex items-center gap-1.5">
                        <input type="checkbox" name="mission_types" value={m} defaultChecked={myMissions.has(m)} className="accent-brand" />
                        {t.archi.missions[m]}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <Field label={t.archi.availabilityLabel}>
                  <select id="v-availability" name="availability" defaultValue={(supplier?.availability as string | null) ?? ''} className="ui-input">
                    <option value="">—</option>
                    {AVAILABILITY.map((a) => (
                      <option key={a} value={a}>
                        {t.archi.availabilities[a]}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
            )}
            <Field label={p.presentation} hint={p.presentationHint}>
              <textarea id="v-presentation" name="presentation" rows={6} maxLength={1500} defaultValue={supplier?.presentation ?? ''} className="ui-input" />
            </Field>
            <Field label={f.openingHours} optional={t.common.optional} hint={f.openingHoursHint}>
              <input id="v-hours" name="opening_hours" maxLength={HOURS_MAX} defaultValue={(supplier?.opening_hours as string | null) ?? ''} className="ui-input" />
            </Field>
            <Field label={f.mapsUrl} optional={t.common.optional} hint={f.mapsUrlHint}>
              <input id="v-maps" name="maps_url" type="url" dir="ltr" maxLength={300} defaultValue={(supplier?.maps_url as string | null) ?? ''} className="ui-input" />
            </Field>
            <Field label={p.website} optional={t.common.optional} hint={p.websiteHint}>
              <input id="v-website" name="website" type="url" dir="ltr" maxLength={200} defaultValue={supplier?.website ?? ''} className="ui-input" />
            </Field>
            <PartnerFrenchInputs t={t} values={{ company_name_fr: supplier?.company_name_fr as string | null, tagline_fr: supplier?.tagline_fr as string | null, presentation_fr: supplier?.presentation_fr as string | null }} />
            <div>
              <button type="submit" className={btnPrimary}>
                {t.common.save}
              </button>
            </div>
          </StayForm>
        </Card>

        {/* الفروع للشركات والبنوك برك (04/12/2026): المعماري «يخدم بالسافوار فير نتاعو» */}
        {tradeHasBranches(supplier?.trade) && (
        <div id="branches" className="scroll-mt-4">
          <Card title={f.branchesTitle} hint={f.branchesLede}>
            {/* السوم: الباك فيه المقرّ الرئيسي والفروع المحسوبة؛ الزايد يتزاد في فاتورة الباك الجاية */}
            {packSettings.branch_monthly_price !== null && packSettings.branch_monthly_price > 0 && (
              <p id="branches-price" className="mb-3 rounded-lg bg-canvas px-3 py-2 text-xs leading-6 text-ink-soft">
                {f.branchesIncluded}: <span className="num font-semibold text-ink">{formatQuantity(packSettings.branches_included)}</span> · {f.branchExtraPrice}:{' '}
                <span className="num font-semibold text-ink">{formatMoney(packSettings.branch_monthly_price, locale)}</span>
                <AmountWords amount={packSettings.branch_monthly_price} locale={locale} />
                {f.branchNextInvoice}
              </p>
            )}
            {branches.length === 0 ? (
              <p className="text-sm text-muted">{f.noBranches}</p>
            ) : (
              <ul className="grid gap-2">
                {branches.map((b) => (
                  <li key={b.id} className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-line p-3">
                    <div className="min-w-0 text-sm">
                      <p className="font-bold text-ink">{b.label}</p>
                      <p className="text-xs leading-6 text-ink-soft">
                        {[b.address, nameOf(locale, governorates.find((g) => g.code === b.governorate_code)), b.phone, b.opening_hours].filter((x) => x && x !== '—').join(' · ')}
                      </p>
                    </div>
                    <StayForm name="branch_remove" stay={stayPartnerPageAction} action={removePartnerBranchAction}>
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="branch_id" value={b.id} />
                      <button type="submit" className={`${btnDanger} ${btnSmall}`}>
                        {f.branchRemove}
                      </button>
                    </StayForm>
                  </li>
                ))}
              </ul>
            )}
            {branches.length < BRANCHES_MAX && (
              <StayForm name="branch" stay={stayPartnerPageAction} action={addPartnerBranchAction} reset className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-2">
                <input type="hidden" name="locale" value={locale} />
                <Field label={f.branchLabel} hint={f.branchLabelHint}>
                  <input id="b-label" name="label" required minLength={2} maxLength={BRANCH_LABEL_MAX} className="ui-input" />
                </Field>
                <Field label={t.suppliers.governorate} optional={t.common.optional}>
                  <select id="b-gov" name="governorate_code" defaultValue="" className="ui-input">
                    <option value="">—</option>
                    {governorates.map((g) => (
                      <option key={g.code} value={g.code}>
                        {nameOf(locale, g)}
                      </option>
                    ))}
                  </select>
                </Field>
                <div className="sm:col-span-2">
                  <Field label={f.address} optional={t.common.optional}>
                    <input id="b-address" name="address" maxLength={BRANCH_ADDRESS_MAX} className="ui-input" />
                  </Field>
                </div>
                <Field label={f.phone} optional={t.common.optional}>
                  <input id="b-phone" name="phone" type="tel" dir="ltr" maxLength={30} className="ui-input" />
                </Field>
                <Field label={f.openingHours} optional={t.common.optional}>
                  <input id="b-hours" name="opening_hours" maxLength={HOURS_MAX} className="ui-input" />
                </Field>
                <div className="sm:col-span-2">
                  <Field label={f.mapsUrl} optional={t.common.optional} hint={f.mapsUrlHint}>
                    <input id="b-maps" name="maps_url" type="url" dir="ltr" maxLength={300} className="ui-input" />
                  </Field>
                </div>
                <div className="sm:col-span-2">
                  <button type="submit" className={btnPrimary}>
                    {f.branchAdd}
                  </button>
                </div>
              </StayForm>
            )}
          </Card>
        </div>
        )}

        {/* «بانيير إشهاري يعرّف بيه»: شعاره واسمه يدوران وحدهما؛ الجملة اختيارية وتنتظر المصادقة.
            الشريط مخبّى (24/11/2026) والجملة لا تظهر إلّا فيه: لا نطلبها من الشريك ما دام كذلك */}
        {BANNER_STRIP_VISIBLE && (
        <div id="banniere" className="scroll-mt-4">
          <Card title={p.sloganTitle} hint={p.sloganHint}>
            <p className="mb-3 flex flex-wrap items-center gap-2 text-sm">
              <Pill tone={sloganTone[sloganStatus]}>{p.sloganStatus[sloganStatus]}</Pill>
              {sloganStatus === 'refused' && supplier?.banner_refuse_reason && <span className="text-xs text-ink-soft">{supplier.banner_refuse_reason as string}</span>}
            </p>
            <StayForm name="slogan" stay={stayPartnerPageAction} action={saveBannerSloganAction} className="grid gap-3">
              <input type="hidden" name="locale" value={locale} />
              <input id="v-slogan" name="banner_text" maxLength={80} defaultValue={(supplier?.banner_text as string | null) ?? ''} aria-label={p.sloganTitle} className="ui-input" />
              <div className="flex flex-wrap gap-2">
                <button type="submit" className={btnPrimary}>
                  {p.sloganSave}
                </button>
              </div>
            </StayForm>
            {!pack || pack.is_free ? <p className="mt-3 text-xs text-muted">{p.sloganNoBanner}</p> : null}
          </Card>
        </div>
        )}
      </div>
      {/* رسالة كلّ فعل في الشاشة: ما يخرجش منها، وما يتمحى حتى شيء مكتوب */}
      <StayToast close={k.packs.close} />
    </div>
  )
}
