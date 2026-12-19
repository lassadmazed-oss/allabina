import Link from 'next/link'
import MapPicker from '@/components/MapPicker'
import PackBenefits from '@/components/PackBenefits'
import PackChoicePrice from '@/components/PackChoicePrice'
import { PackStudio, TagChips, type PackOption } from '@/components/PartnerPageLive'
import { PartnerFrenchInputs } from '@/components/SupplierFields'
import { Ai } from '@/components/espaces/Ai'
import { Sheet, SheetOpen } from '@/components/espaces/Sheet'
import { DoorHead, Empty, Flash, Money, Pill, Row } from '@/components/espaces/kit'
import MediaPick from '@/components/espaces/partner/MediaPick'
import PageTabs from '@/components/espaces/partner/PageTabs'
import { publishPartnerPageAction, requestTrialAction, savePartnerPageAction } from '@/lib/actions/partner-page'
import { addCoverPhotoAction, addPartnerBranchAction, removePartnerBranchAction, removePartnerLogoAction, removePartnerPhotoAction, saveBannerSloganAction, savePartnerProfileAction, setCoverPhotoAction, uploadPartnerLogoAction } from '@/lib/actions/partners'
import { BANNER_STRIP_VISIBLE } from '@/lib/ads'
import { requireSupplier } from '@/lib/auth'
import { getMyArticles } from '@/lib/choice-queries'
import { companyPhoneHref, companyPhoneLabel, companyWhatsappHref } from '@/lib/company'
import { fileImage } from '@/lib/file-image'
import { fillText, formatDate, formatNumber, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { fill, tpl } from '@/lib/lbina-text'
import { isPaymentPref, pageStateOf, recommendPack } from '@/lib/partner-page'
import { BRANCHES_MAX, BRANCH_ADDRESS_MAX, BRANCH_LABEL_MAX, HOURS_MAX, TAGLINE_MAX, TAGS_MAX, TAG_MAX, TAG_MIN } from '@/lib/partner-profile'
import { getLaunchOffer, getMyLogo, getPackSettings, getPacks, getPartnerBranches, getPartnerMedia, getRequestedPayments, getRunningPack, getSubscriptions } from '@/lib/partner-queries'
import { SIGNUP_KINDS, SPECIALTIES, SUPPLIER_CATEGORIES, isPeriod, isSupplierCategory, launchLeft, launchOpen, packAudience, packFits, packPeriods, partnerSlug, partnerSpaceOf, photoAllowance, signupKindOf, tradeHasBranches, tradeLocked, branchState, isTrialCode, trialEligible, trialPackFor } from '@/lib/partners'
import { AVAILABILITY, MISSION_TYPES } from '@/lib/prospects'
import { getGovernorates } from '@/lib/queries'
import { sb } from '@/lib/supabase'
import { addWorkPhotosAction } from '../../_lib/actions'
import { PHOTOS_AT_ONCE } from '../../_lib/state'
import { limitText } from '@/lib/pack-limits'
import { packOfferText } from '@/lib/i18n/v4/pack-offer'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).v4espaces.page.title }
}

/** the card's form: the pack studio's «confirm» sends it too (save the card + ask for the pack) */
const FORM = 'safhati-form'
const CARD = 'page-card-sheet'
const ABOUT = 'page-about-sheet'
const BRANCH = 'page-branch-sheet'
const PHOTOS = 'page-photos-sheet'
const SLOGAN = 'page-slogan-sheet'
const TONE = { draft: undefined, waiting: 'hot', live: 'ok' } as const

/**
 * Partner space, door 4 «My page», tab «my page» (V4). One job: make the public page look right. One main action:
 * add photos of the work (or «publish my page» while it isn't out). The page shows what clients see, built from
 * the saved data like the designed partner page (partenaire.html): cover photos, logo, name, kind and place,
 * tagline, tags. Below: the work photos (2 per row on a phone, 4 on a computer; the first is the cover), the items
 * or designs on the page, the branches. Editing is a side trip: «my card» (name, kind, place, phone, tagline, tags,
 * logo, pin) and «about us» (presentation, hours, links, French, the architect's details) open in sheets; the pack
 * is chosen in the pack studio dialog. The full field map is in docs/v4/2-espaces.md.
 */
export default async function PartnerVitrinePage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const p = t.partners
  const k = t.safhati
  const f = t.fiche
  const v = t.v4espaces
  const w = v.page
  const session = await requireSupplier(locale)
  const base = `/${locale}/fournisseur`
  const here = `${base}/vitrine`

  const [{ data: supplier }, media, pack, logo, packSettings, allPacks, offer, subscriptions, payments, branches, governorates] = await Promise.all([
    sb().from('suppliers').select('ref, company_name, governorate_code, phone, address, trade, presentation, website, status, specialties, experience_years, order_number, banner_text, banner_status, banner_refuse_reason, tagline, tags, opening_hours, maps_url, lat, lng, zones, mission_types, availability, company_name_fr, tagline_fr, presentation_fr, requested_pack, requested_period').eq('id', session.supplierId).maybeSingle(),
    getPartnerMedia(session.supplierId),
    getRunningPack(session.supplierId),
    getMyLogo(session.supplierId),
    getPackSettings(),
    getPacks(false),
    getLaunchOffer(),
    getSubscriptions(session.supplierId),
    getRequestedPayments(session.supplierId),
    getPartnerBranches(session.supplierId),
    getGovernorates(),
  ])
  const trade = (supplier?.trade as string | undefined) ?? 'fournisseur'
  const space = partnerSpaceOf(trade)
  const audience = packAudience(trade)
  const sells = space === 'supplier'
  // items count only for those who sell in the catalogue (the architect and the bank don't read them)
  const articles = sells ? await getMyArticles(session.supplierId) : []
  const isArchitect = supplier?.trade === 'architecte'
  // intervention zones and how missions come: architects and interior architects (partners' plan, 25/11/2026)
  const takesMissions = isArchitect || supplier?.trade === 'architecteinterieur'
  const myZones = new Set((supplier?.zones as string[] | undefined) ?? [])
  const myMissions = new Set((supplier?.mission_types as string[] | undefined) ?? [])
  const mySpecialties = new Set((supplier?.specialties as string[] | undefined) ?? [])
  const allowed = photoAllowance(pack, packSettings.free_photos)
  const sloganStatus = (['none', 'pending', 'published', 'refused'] as const).find((x) => x === supplier?.banner_status) ?? 'none'
  const sloganTone = { none: undefined, pending: 'hot', published: 'ok', refused: 'bad' } as const
  const visible = !!pack

  const company = (supplier?.company_name as string | undefined) ?? ''
  const tagline = (supplier?.tagline as string | null) ?? ''
  const myTags = (supplier?.tags as string[] | null) ?? []
  const kind = signupKindOf(trade)
  const kindLabel = isSupplierCategory(trade) ? (p.trades[trade as keyof typeof p.trades] ?? p.trades[kind]) : p.trades[kind]
  const where = [supplier?.address as string | null, nameOf(locale, governorates.find((g) => g.code === supplier?.governorate_code))].filter(Boolean).join('، ')
  const published = articles.filter((a) => a.status === 'published').length
  const shownArticles = articles.filter((a) => a.status !== 'archived').length

  // the packs offered to this trade, cheapest first; the free one isn't asked for
  const offered = allPacks.filter((x) => x.is_active && !x.is_free && packFits(x, trade)).sort((a, b) => a.monthly_price - b.monthly_price)
  // owner 10/12/2026: the branches follow the running pack — the ones it includes, then so much a month (or none more)
  const bs = branchState(allPacks, pack?.pack_code, branches.length)
  const po = packOfferText(locale)
  const requested = offered.find((x) => x.code === supplier?.requested_pack) ?? null
  const requestedPeriod = isPeriod(supplier?.requested_period as string | null) ? (supplier?.requested_period as 'month' | 'year') : null
  const requestedPayment = payments.get(session.supplierId)
  const fit = recommendPack(offered, media.length, sells ? shownArticles : null)
  // at the photo limit with a pack that allows more: «more photos» opens the packs
  const biggerPhotos = offered.filter((x) => x.max_photos > allowed)
  const atPhotoLimit = media.length >= allowed
  // a running pack: the dialog shows only bigger packs (upgrade); without one: all
  const choices = pack && !pack.is_free ? biggerPhotos : offered
  const firstTime = subscriptions.length === 0
  // owner 10/12/2026: the welcome months are for a first paid subscription (none before but cancelled ones)
  const welcomed = subscriptions.every((s) => s.status === 'cancelled')
  const state = pageStateOf({ visible, requested: !!supplier?.requested_pack })
  // «التجربة 3 شهور ببلاش» (14/12/2026): تعوّض شهور الترحيب — قبل أيّ باك، للمزوّدين برك؛ الفريق ينشر والتجربة تبدا
  const requestedTrial = isTrialCode(supplier?.requested_pack)
  const trialPack = allPacks.find((x) => x.is_trial && x.code === trialPackFor(trade)) ?? null
  const trialOpen = !pack && !requested && !requestedTrial && !!trialPack && trialEligible(trade, subscriptions, packSettings.trial_months)
  const canPublish = !pack && !requested && !requestedTrial && choices.length > 0

  const options: PackOption[] = choices.map((x) => {
    const periods = packPeriods(x)
    return {
      code: x.code,
      name: nameOf(locale, x) ?? x.code,
      badge: x.code === fit ? 'fit' : x.featured ? 'top' : null,
      featured: x.featured,
      month: periods.includes('month') ? <PackChoicePrice pack={x} period="month" annualRate={packSettings.annual_discount_rate} locale={locale} t={t} /> : null,
      year: periods.includes('year') ? <PackChoicePrice pack={x} period="year" annualRate={packSettings.annual_discount_rate} locale={locale} t={t} /> : null,
      perks: <PackBenefits pack={x} audience={audience} t={t} dense locale={locale} welcomed={welcomed} />,
      perksYear: periods.includes('year') ? <PackBenefits pack={x} audience={audience} t={t} dense locale={locale} welcomed={welcomed} year /> : undefined,
    }
  })
  const firstChoice = options.find((x) => x.code === requested?.code) ?? options.find((x) => x.code === fit) ?? options[0]
  const cycleLabel = (period: 'month' | 'year' | null) => (period === 'year' ? k.packs.byYear : k.packs.byMonth)
  const names = { company: company || w.title }
  const quota = `${formatNumber(media.length)} / ${limitText(allowed, '∞', formatNumber)}`
  // the banner on the public page: the first work photo
  const cover = media[0] ?? null
  const hidden = <input type="hidden" name="locale" value={locale} />

  return (
    <>
      <DoorHead title={w.title} lead={state === 'live' ? w.leadLive : w.leadDraft}>
        <span id="page-state">
          <Pill tone={TONE[state]}>{k.state[state]}</Pill>
        </span>
        {canPublish ? (
          <a href="#packs" data-open-packs="publish" id="publish" className="es-btn es-btn-yellow es-btn-sm">
            {w.publish}
          </a>
        ) : visible && supplier ? (
          <Link href={`/${locale}/partenaires/${partnerSlug(supplier.ref)}`} className="es-btn es-btn-line es-btn-sm" id="page-see">
            {p.viewPage}
          </Link>
        ) : null}
      </DoorHead>
      <Flash ok={sp.ok} err={sp.err} t={t} />
      <PageTabs locale={locale} t={t} kind={space} on="page" />

      {/* after a trial request: the team reviews the page and publishes it; the trial starts that day */}
      {requestedTrial && (
        <section id="merci" className="es-note is-ok mb-2 scroll-mt-28">
          <b>
            {po.trialAsked} · {po.trialTitle(packSettings.trial_months)}
          </b>
          <small>{po.trialAskHint}</small>
        </section>
      )}

      {/* after a pack request: the summary, the pro-forma and the team's WhatsApp (the request is with the team) */}
      {requested && (
        <section id="merci" className="es-note is-ok mb-2 scroll-mt-28">
          <b>{tpl(k.thanks.title, { pack: nameOf(locale, requested) ?? requested.code })}</b>
          <span className="es-lead-acts">
            <Link id="proforma-link" href={`${base}/abonnement/proforma`} className="es-btn es-btn-ink es-btn-sm">
              {k.thanks.proforma}
            </Link>
            <a
              id="whatsapp-team"
              href={companyWhatsappHref(fill(k.thanks.waText, { company, pack: nameOf(locale, requested) ?? requested.code, cycle: cycleLabel(requestedPeriod) }))}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="es-btn es-btn-wa es-btn-sm"
            >
              {k.thanks.whatsapp}
            </a>
            <a href={companyPhoneHref()} className="es-btn es-btn-ghost es-btn-sm num" dir="ltr">
              {ltr(companyPhoneLabel())}
            </a>
          </span>
          <small>
            {cycleLabel(requestedPeriod)}
            {isPaymentPref(requestedPayment) && ` · ${k.thanks.payment}: ${k.packs.pay[requestedPayment]}`}
          </small>
        </section>
      )}

      {/* my card as clients see it (partenaire.html's head, compact): the banner, the logo on it, name, kind and place.
          The owner's one way (09/12/2026) for every partner: tap the banner or the logo → pick a photo → see it → save
          (MediaPick). The banner is the first work photo, as on the public page */}
      <section className="es-prow cs-face" aria-labelledby="page-card-name" id="page-card">
        {allowed > 0 && (
          <MediaPick
            id="cover-pick"
            className="cs-face-cover"
            action={addCoverPhotoAction}
            field="cover"
            hidden={{ locale, back: here }}
            label={cover ? w.coverChange : w.coverAdd}
            words={w.pick}
            note={atPhotoLimit ? w.coverReplaces : undefined}
          >
            {cover ? (
              // eslint-disable-next-line @next/next/no-img-element -- the owner's photo
              <img {...fileImage(`/api/files/partner/${cover.id}`, 'card', '(min-width: 900px) 60vw, 100vw')} alt={cover.caption ?? ''} loading="eager" decoding="async" />
            ) : (
              <span className="cs-face-empty">
                <Ai name="upload" size={34} />
                <b>{w.coverAdd}</b>
              </span>
            )}
          </MediaPick>
        )}
        <MediaPick id="logo-pick" className="cs-face-logo" action={uploadPartnerLogoAction} field="logo" hidden={{ locale }} label={logo ? w.logoChange : w.logoAdd} words={w.pick}>
          <span className="es-pcard-logo">
            {logo ? (
              // eslint-disable-next-line @next/next/no-img-element -- the owner's logo
              <img {...fileImage(`/api/files/partner/${logo}`, 'thumb')} alt={p.logo} loading="eager" decoding="async" />
            ) : (
              <Ai name="shop" size={34} />
            )}
          </span>
        </MediaPick>
        <span className="es-row-txt">
          <b id="page-card-name">{company || w.title}</b>
          <small>{[kindLabel, where].filter(Boolean).join(' · ')}</small>
          <small className={tagline ? undefined : 'is-hot'}>{tagline || w.noTagline}</small>
        </span>
        <SheetOpen target={CARD} className="es-btn es-btn-ink es-btn-sm">
          {w.editCard}
        </SheetOpen>
      </section>

      {/* the work photos, the page's main content: the first is the cover; the room where «my photos» (with tags) will grow */}
      <section className="scroll-mt-28" aria-labelledby="photos-title" id="photos">
        <div className="es-sec-h">
          {/* the photos' x/y is said here, on their own page (the door carries no number) */}
          <h2 id="photos-title">
            {space === 'bank' ? w.photosBank : w.photos} <span className="es-words num">{quota}</span>
          </h2>
          {!atPhotoLimit ? (
            <SheetOpen target={PHOTOS} className="es-btn es-btn-yellow es-btn-sm">
              {w.addPhotos}
            </SheetOpen>
          ) : biggerPhotos.length > 0 ? (
            <a href="#packs" data-open-packs="photos" id="photos-more" className="es-btn es-btn-ink es-btn-sm">
              {k.photos.upsellCta}
            </a>
          ) : null}
        </div>
        {media.length === 0 ? (
          <Empty icon="upload" title={w.noPhotos} />
        ) : (
          <ul id="my-photos" className="es-grid">
            {media.map((m, index) => (
              <li key={m.id} className="es-photo is-bare">
                <span className="es-photo-img">
                  {/* eslint-disable-next-line @next/next/no-img-element -- the owner's photo */}
                  <img {...fileImage(`/api/files/partner/${m.id}`, 'card', '(min-width: 900px) 22vw, 46vw')} alt={m.caption ?? ''} loading={index < 4 ? 'eager' : 'lazy'} decoding="async" />
                  {index === 0 ? <Pill tone="ink">{k.photos.cover}</Pill> : index >= allowed ? <Pill tone="bad">{k.photos.over}</Pill> : null}
                </span>
                {/* any photo can be the banner: one tap puts it first (09/12/2026) */}
                {index > 0 && index < allowed && (
                  <form action={setCoverPhotoAction} className="cs-make-cover">
                    {hidden}
                    <input type="hidden" name="back" value={here} />
                    <input type="hidden" name="media_id" value={m.id} />
                    <button type="submit">{w.makeCover}</button>
                  </form>
                )}
                <form action={removePartnerPhotoAction} className="es-photo-x">
                  {hidden}
                  <input type="hidden" name="media_id" value={m.id} />
                  <button type="submit" aria-label={`${k.photos.remove}${m.caption ? ` · ${m.caption}` : ''}`}>
                    {p.remove}
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
        {atPhotoLimit && biggerPhotos.length === 0 && <p className="es-note mt-2">{t.err.photo_limit}</p>}
      </section>

      {/* the rest of the page, one row each: rare things open in sheets or in their door */}
      <div className="es-rows mt-3" id="page-more">
        <SheetOpen target={ABOUT} className="es-row">
          <span className="es-row-ic">
            <Ai name="bulb" size={30} />
          </span>
          <span className="es-row-txt">
            <b>{w.about}</b>
            <small>{(supplier?.opening_hours as string | null) || k.more.lede}</small>
          </span>
        </SheetOpen>
        {sells && (
          <Row href={`${base}/articles`} icon="pricetag" id="page-items" title={w.toCatalogue} sub={published > 0 ? w.items.replace('{n}', formatNumber(published)) : w.noItems} />
        )}
        {isArchitect && <Row href={`${base}/modeles`} icon="blueprint" id="page-designs" title={w.designs} sub={k.cat.designsTitle} />}
        <Row
          href={`${base}/abonnement`}
          icon="medal"
          id="packs"
          title={pack && !pack.is_free ? (nameOf(locale, allPacks.find((x) => x.code === pack.pack_code)) ?? pack.pack_code) : k.packs.current}
          sub={pack && !pack.is_free ? (pack.ends_on ? `${k.packs.until} ${formatDate(pack.ends_on)}` : k.packs.change) : pack?.is_free ? p.freeUpgrade : k.packs.lede}
        />
        {/* branches: companies and banks only (04/12/2026: the architect works on his own know-how) */}
        {tradeHasBranches(supplier?.trade) && (
          <SheetOpen target={BRANCH} className="es-row">
            <span className="es-row-ic">
              <Ai name="pin" size={30} />
            </span>
            <span className="es-row-txt" id="branches">
              <b>{f.branchesTitle}</b>
              <small>{branches.length > 0 ? branches.map((b) => b.label).join(' · ') : w.branchesNone}</small>
            </span>
          </SheetOpen>
        )}
        {/* the banner's line: hidden while the strip is (24/11/2026); the same row when it comes back */}
        {BANNER_STRIP_VISIBLE && (
          <SheetOpen target={SLOGAN} className="es-row">
            <span className="es-row-ic">
              <Ai name="megaphone" size={30} />
            </span>
            <span className="es-row-txt" id="banniere">
              <b>{p.sloganTitle}</b>
              <small>{p.sloganStatus[sloganStatus]}</small>
            </span>
          </SheetOpen>
        )}
      </div>

      {/* ── sheets ── */}
      <Sheet id={PHOTOS} title={w.addPhotos} kicker={k.photos.coverHint} closeLabel={v.frame.close}>
        <form action={addWorkPhotosAction} className="es-form" id="page-photos-form">
          {hidden}
          <input type="hidden" name="back" value={here} />
          <label className="es-field">
            <span>{w.addPhotos}</span>
            <input className="es-input" type="file" name="photos" accept="image/png,image/jpeg,image/webp" multiple required />
            <small className="es-words">
              {fillText(w.atOnce, { n: formatNumber(PHOTOS_AT_ONCE) })} · {quota}
            </small>
          </label>
          <label className="es-field">
            <span>{w.captionAll}</span>
            <input className="es-input" name="caption" maxLength={120} />
          </label>
          <button type="submit" className="es-btn es-btn-yellow es-btn-block">
            {w.addPhotos}
          </button>
        </form>
      </Sheet>

      <Sheet id={CARD} title={w.card} kicker={k.who.lede} closeLabel={v.frame.close} wide>
        {/* the logo changes on the card itself (tap it, 09/12/2026); here only its removal, a rare thing */}
        {logo && (
          <div className="es-logo-row" id="logo">
            <span className="es-pcard-logo">
              {/* eslint-disable-next-line @next/next/no-img-element -- the owner's logo */}
              <img {...fileImage(`/api/files/partner/${logo}`, 'thumb')} alt={p.logo} loading="lazy" decoding="async" />
            </span>
            <form action={removePartnerLogoAction}>
              {hidden}
              <button type="submit" className="es-btn es-btn-ghost es-btn-sm">
                {p.removeLogo}
              </button>
            </form>
          </div>
        )}

        <form id={FORM} action={savePartnerPageAction} className="es-form mt-4">
          {hidden}
          <div className="es-form-row">
            <label className="es-field">
              <span>{space === 'architect' ? v.form.nameOffice : space === 'bank' ? v.form.nameBank : k.who.name}</span>
              <input id="v-name" name="company_name" required minLength={2} maxLength={120} defaultValue={company} className="es-input" />
            </label>
            <label className="es-field">
              <span>{k.who.governorate}</span>
              <select id="v-governorate" name="governorate_code" required defaultValue={(supplier?.governorate_code as string | null) ?? ''} className="es-input">
                <option value="">{k.who.choose}</option>
                {governorates.map((g) => (
                  <option key={g.code} value={g.code}>
                    {nameOf(locale, g)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* the account's kind, not the trade (24/11/2026); after approval only the team changes it (tradeLocked) */}
          {tradeLocked(supplier?.status as string | undefined) ? (
            <div className="es-field">
              <span>{p.kind}</span>
              <p id="v-trade-locked" className="es-note">
                {kindLabel} · {p.tradeLockedHint}
              </p>
            </div>
          ) : (
            <div className="safhati-trade es-form">
              <label className="es-field">
                <span>{p.kind}</span>
                <select id="v-trade" name="trade" required defaultValue={kind} className="es-input">
                  {SIGNUP_KINDS.map((x) => (
                    <option key={x} value={x}>
                      {p.trades[x]}
                    </option>
                  ))}
                </select>
              </label>
              {/* the supplier's category: chosen by the supplier while the account waits (24/11/2026) */}
              <fieldset id="v-category" className="safhati-cats es-field">
                <legend>{k.who.category}</legend>
                <div className="es-picks">
                  {SUPPLIER_CATEGORIES.map((x) => (
                    <label key={x} className="es-pick">
                      <input type="radio" name="category" value={x} defaultChecked={trade === x} className="sr-only" />
                      <span>{p.trades[x]}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>
          )}

          <label className="es-field" id="fiche">
            <span>{k.who.pitch}</span>
            <textarea id="v-tagline" name="tagline" rows={2} maxLength={TAGLINE_MAX} defaultValue={tagline} placeholder={k.who.pitchExample[audience]} className="es-input" />
          </label>
          <div className="es-field">
            <span>{k.who.tags}</span>
            <TagChips formId={FORM} initial={myTags} suggestions={[...k.who.quick[audience]]} max={TAGS_MAX} minLength={TAG_MIN} maxLength={TAG_MAX} labels={{ add: k.who.tagAdd, input: k.who.tagInput, remove: k.who.tagRemove }} />
            <small className="es-words">{k.who.tagsHint}</small>
          </div>
          <div className="es-form-row">
            <label className="es-field">
              <span>{k.who.phone}</span>
              <input id="v-phone" name="phone" type="tel" inputMode="tel" dir="ltr" required maxLength={20} defaultValue={(supplier?.phone as string | null) ?? ''} className="es-input" />
              <small className="es-words">{k.who.phoneHint}</small>
            </label>
            <label className="es-field">
              <span>{k.who.address}</span>
              <input id="v-address" name="address" maxLength={200} defaultValue={(supplier?.address as string | null) ?? ''} className="es-input" />
            </label>
          </div>
          {/* «Al Labina partners» (05/12/2026): the office's pin on the directory map */}
          <div id="pin" className="es-field">
            <span>{k.who.map}</span>
            <MapPicker idPrefix="v-pin" lat={supplier?.lat == null ? null : Number(supplier.lat)} lng={supplier?.lng == null ? null : Number(supplier.lng)} labels={t.shuraka.pin} />
          </div>
          <button type="submit" id="save-identity" className="es-btn es-btn-yellow es-btn-block">
            {k.who.save}
          </button>
        </form>
      </Sheet>

      <Sheet id={ABOUT} title={w.about} kicker={k.more.lede} closeLabel={v.frame.close} wide>
        <form action={savePartnerProfileAction} className="es-form" id="page-about-form">
          {hidden}
          {isArchitect && (
            <>
              <fieldset className="es-field">
                <legend>{t.archi.specialtiesLabel}</legend>
                <div className="es-picks">
                  {SPECIALTIES.map((x) => (
                    <label key={x} className="es-pick">
                      <input type="checkbox" name="specialties" value={x} defaultChecked={mySpecialties.has(x)} className="sr-only" />
                      <span>{t.archi.specialties[x]}</span>
                    </label>
                  ))}
                </div>
                <small className="es-words">{t.archi.specialtiesHint}</small>
              </fieldset>
              <div className="es-form-row">
                <label className="es-field">
                  <span>{t.archi.experience}</span>
                  <input id="v-experience" name="experience_years" type="number" min={0} max={80} dir="ltr" defaultValue={supplier?.experience_years ?? ''} className="es-input" />
                </label>
                <label className="es-field">
                  <span>{t.archi.orderNumber}</span>
                  <input id="v-order" name="order_number" dir="ltr" maxLength={40} defaultValue={supplier?.order_number ?? ''} className="es-input" />
                  <small className="es-words">{t.archi.orderHint}</small>
                </label>
              </div>
            </>
          )}
          {takesMissions && (
            <div id="missions" className="es-form">
              <fieldset className="es-field">
                <legend>{t.archi.zonesLabel}</legend>
                <div className="es-picks">
                  {governorates.map((g) => (
                    <label key={g.code} className="es-pick">
                      <input type="checkbox" name="zones" value={g.code} defaultChecked={myZones.has(g.code)} className="sr-only" />
                      <span>{nameOf(locale, g)}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <fieldset className="es-field">
                <legend>{t.archi.missionsLabel}</legend>
                <div className="es-picks">
                  {MISSION_TYPES.map((m) => (
                    <label key={m} className="es-pick">
                      <input type="checkbox" name="mission_types" value={m} defaultChecked={myMissions.has(m)} className="sr-only" />
                      <span>{t.archi.missions[m]}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <label className="es-field">
                <span>{t.archi.availabilityLabel}</span>
                <select id="v-availability" name="availability" defaultValue={(supplier?.availability as string | null) ?? ''} className="es-input">
                  <option value="">—</option>
                  {AVAILABILITY.map((a) => (
                    <option key={a} value={a}>
                      {t.archi.availabilities[a]}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
          <label className="es-field">
            <span>{p.presentation}</span>
            <textarea id="v-presentation" name="presentation" rows={5} maxLength={1500} defaultValue={supplier?.presentation ?? ''} className="es-input" />
            <small className="es-words">{p.presentationHint}</small>
          </label>
          <div className="es-form-row">
            <label className="es-field">
              <span>{f.openingHours}</span>
              <input id="v-hours" name="opening_hours" maxLength={HOURS_MAX} defaultValue={(supplier?.opening_hours as string | null) ?? ''} className="es-input" />
            </label>
            <label className="es-field">
              <span>{p.website}</span>
              <input id="v-website" name="website" type="url" dir="ltr" maxLength={200} defaultValue={supplier?.website ?? ''} className="es-input" />
            </label>
          </div>
          <label className="es-field">
            <span>{f.mapsUrl}</span>
            <input id="v-maps" name="maps_url" type="url" dir="ltr" maxLength={300} defaultValue={(supplier?.maps_url as string | null) ?? ''} className="es-input" />
            <small className="es-words">{f.mapsUrlHint}</small>
          </label>
          <details className="es-more" open={locale === 'fr'}>
            <summary className="es-btn es-btn-line es-btn-sm">{t.common.frenchVersion.name}</summary>
            <PartnerFrenchInputs t={t} values={{ company_name_fr: supplier?.company_name_fr as string | null, tagline_fr: supplier?.tagline_fr as string | null, presentation_fr: supplier?.presentation_fr as string | null }} />
          </details>
          <button type="submit" className="es-btn es-btn-yellow es-btn-block">
            {t.common.save}
          </button>
        </form>
      </Sheet>

      {tradeHasBranches(supplier?.trade) && (
        <Sheet id={BRANCH} title={f.branchesTitle} kicker={f.branchesLede} closeLabel={v.frame.close}>
          {/* the pack holds the main office and its own branches; more (if it takes them) go on the next pack invoice */}
          {bs.pack && ((bs.pack.branches_included ?? 0) > 0 || (bs.pack.branch_monthly_price ?? 0) > 0) && (
            <p id="branches-price" className="es-note mb-3">
              {f.branchesIncluded}: <span className="num">{formatNumber(bs.pack.branches_included ?? 0)}</span>
              {(bs.pack.branch_monthly_price ?? 0) > 0 && (
                <>
                  {' '}· {f.branchExtraPrice}: <Money amount={bs.pack.branch_monthly_price ?? 0} locale={locale} /> {f.branchNextInvoice}
                </>
              )}
            </p>
          )}
          {!bs.can && bs.others.length > 0 && (
            <p id="branches-closed" className="es-note mb-3">
              {po.branchesClosed(bs.others.map((x) => nameOf(locale, x)).join(locale === 'fr' ? ' / ' : ' / '))}
            </p>
          )}
          {branches.length > 0 && (
            <ul className="es-rows mb-3">
              {branches.map((b) => (
                <li key={b.id} className="es-row" style={{ gridTemplateColumns: '1fr auto' }}>
                  <span className="es-row-txt">
                    <b>{b.label}</b>
                    <small>{[b.address, nameOf(locale, governorates.find((g) => g.code === b.governorate_code)), b.phone, b.opening_hours].filter((x) => x && x !== '—').join(' · ')}</small>
                  </span>
                  <form action={removePartnerBranchAction}>
                    {hidden}
                    <input type="hidden" name="branch_id" value={b.id} />
                    <button type="submit" className="es-btn es-btn-ghost es-btn-sm">
                      {f.branchRemove}
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          )}
          {branches.length < BRANCHES_MAX && bs.can && (
          <form action={addPartnerBranchAction} className="es-form">
            {hidden}
            <label className="es-field">
              <span>{f.branchLabel}</span>
              <input id="b-label" name="label" required minLength={2} maxLength={BRANCH_LABEL_MAX} className="es-input" />
              <small className="es-words">{f.branchLabelHint}</small>
            </label>
            <div className="es-form-row">
              <label className="es-field">
                <span>{t.suppliers.governorate}</span>
                <select id="b-gov" name="governorate_code" defaultValue="" className="es-input">
                  <option value="">—</option>
                  {governorates.map((g) => (
                    <option key={g.code} value={g.code}>
                      {nameOf(locale, g)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="es-field">
                <span>{f.phone}</span>
                <input id="b-phone" name="phone" type="tel" dir="ltr" maxLength={30} className="es-input" />
              </label>
            </div>
            <label className="es-field">
              <span>{f.address}</span>
              <input id="b-address" name="address" maxLength={BRANCH_ADDRESS_MAX} className="es-input" />
            </label>
            <div className="es-form-row">
              <label className="es-field">
                <span>{f.openingHours}</span>
                <input id="b-hours" name="opening_hours" maxLength={HOURS_MAX} className="es-input" />
              </label>
              <label className="es-field">
                <span>{f.mapsUrl}</span>
                <input id="b-maps" name="maps_url" type="url" dir="ltr" maxLength={300} className="es-input" />
              </label>
            </div>
            <button type="submit" className="es-btn es-btn-ink">
              {f.branchAdd}
            </button>
          </form>
          )}
        </Sheet>
      )}

      {BANNER_STRIP_VISIBLE && (
        <Sheet id={SLOGAN} title={p.sloganTitle} kicker={p.sloganHint} closeLabel={v.frame.close}>
          <p className="mb-3 flex flex-wrap items-center gap-2 text-sm">
            <Pill tone={sloganTone[sloganStatus]}>{p.sloganStatus[sloganStatus]}</Pill>
            {sloganStatus === 'refused' && supplier?.banner_refuse_reason && <small>{supplier.banner_refuse_reason as string}</small>}
          </p>
          <form action={saveBannerSloganAction} className="es-form">
            {hidden}
            <input id="v-slogan" name="banner_text" maxLength={80} defaultValue={(supplier?.banner_text as string | null) ?? ''} aria-label={p.sloganTitle} className="es-input" />
            <button type="submit" className="es-btn es-btn-ink">
              {p.sloganSave}
            </button>
          </form>
          {!pack || pack.is_free ? <p className="es-words mt-3">{p.sloganNoBanner}</p> : null}
        </Sheet>
      )}

      {/* the pack studio: its own dialog, opened by «publish my page» or «more photos» */}
      {options.length > 0 && firstChoice && (
        <PackStudio
          formId={FORM}
          action={publishPartnerPageAction}
          packs={options}
          initial={{ pack: firstChoice.code, period: requestedPeriod ?? (firstChoice.month !== null ? 'month' : 'year'), payment: isPaymentPref(requestedPayment) ? requestedPayment : 'transfer' }}
          inline={false}
          head={{
            inline: { title: tpl(k.packs.title, names), lede: k.packs.lede },
            publish: { title: tpl(k.packs.publishTitle, names), lede: k.packs.publishLede },
            photos: { title: tpl(k.packs.photosTitle, names), lede: k.packs.photosLede },
          }}
          note={
            trialOpen && trialPack ? (
              <div id="trial-offer" className="es-note is-ok">
                <b>{po.trialTitle(packSettings.trial_months)}</b>
                <span className="es-words">
                  {trialPack.audience === 'architect' ? po.trialLineOffice(packSettings.trial_months, trialPack.max_photos, trialPack.max_projects ?? 0) : po.trialLine(packSettings.trial_months, trialPack.max_photos, trialPack.max_articles)}
                </span>
                <button type="submit" form={FORM} formAction={requestTrialAction} id="trial-ask" className="es-btn es-btn-yellow es-btn-block">
                  {po.trialAsk}
                </button>
                <small>{po.trialAskHint}</small>
              </div>
            ) : firstTime && launchOpen(offer) ? (
              <p id="launch-offer" className="es-note is-warn">
                {p.launchTitle}: {p.launchRate} <span className="num">{ltr(`${formatNumber(offer.rate)} %`)}</span> {p.launchMonths} <span className="num">{formatNumber(offer.months)}</span> · {p.launchLeft}: <span className="num">{formatNumber(launchLeft(offer))}</span>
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
      )}
    </>
  )
}
