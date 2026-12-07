import Link from 'next/link'
import Icon, { type IconName } from '@/components/Icon'
import PartnerLogo from '@/components/PartnerLogo'
import { AutoFile, LivePreview, StayForm, StayToast, TagChips } from '@/components/PartnerPageLive'
import StepHead from '@/components/partenaire/StepHead'
import { StickySave } from '@/components/partenaire/PartnerParts'
import { PartnerFrenchInputs } from '@/components/SupplierFields'
import { Field, Flash } from '@/components/ui'
import { savePageStepAction, stayEspaceAction } from '@/lib/actions/esp-partenaire'
import { removePartnerLogoAction, uploadPartnerLogoAction } from '@/lib/actions/partners'
import { requireSupplier } from '@/lib/auth'
import { TRADE_ICONS } from '@/lib/catalogue'
import { nextAfterStep, stepsDone } from '@/lib/esp-partenaire'
import { getPartnerState } from '@/lib/esp-partenaire-queries'
import { fileImage } from '@/lib/file-image'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { ep, withEspMessages } from '@/lib/i18n/esp-partenaire'
import { fill } from '@/lib/lbina-text'
import { pageStateOf } from '@/lib/partner-page'
import { TAGLINE_MAX, TAGS_MAX, TAG_MAX, TAG_MIN } from '@/lib/partner-profile'
import { getMyLogo, getPartnerMedia, getPacks } from '@/lib/partner-queries'
import { SIGNUP_KINDS, SPECIALTIES, SUPPLIER_CATEGORIES, isSupplierCategory, packAudience, partnerSlug, signupKindOf, tradeLocked } from '@/lib/partners'
import { getGovernorates } from '@/lib/queries'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: ep(toLocale((await params).locale)).page.title }
}

const FORM = 'page-step-1'
const big = 'ui-input min-h-12 text-[15px]'

/**
 * P2 «صفحتي وواجهتي» — الخطوة 1 من 3: المعطيات والشعار (07/12/2026، «استوديو التصميم»). خانات كبيرة، الشعار
 * بنقرة، والبطاقة في «شركاء اللّبنة» تتبدّل وهو يكتب. الزرّ الذهبي الثابت يحفظ ويعدّي للخطوة الناقصة الجاية —
 * ولّا مباشرة للمنتجات كي تكون الصفحة كاملة («احفظ وتعدّى للمنتجات ←» كيما في الماكيتة).
 *
 * الأوقات والعنوان والدبّوس في الخطوة 2 (/vitrine/lieu)، التصاور في الخطوة 3 (/vitrine/photos)، الباك في
 * «الباك والفواتير» (/abonnement). المعطيات الرسمية (المعرّف الجبائي، الأصناف، مناطق التسليم) في /entreprise.
 */
export default async function PartnerPageStepOne({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const p = t.partners
  const k = t.safhati
  const e = ep(locale)
  const d = e.page
  const session = await requireSupplier(locale)
  const base = `/${locale}/fournisseur`

  const [st, { data: supplier }, logo, media, allPacks, governorates] = await Promise.all([
    getPartnerState(session.supplierId, base),
    sb()
      .from('suppliers')
      .select('ref, company_name, governorate_code, phone, address, trade, status, presentation, website, specialties, experience_years, order_number, tagline, tags, company_name_fr, tagline_fr, presentation_fr')
      .eq('id', session.supplierId)
      .maybeSingle(),
    getMyLogo(session.supplierId),
    getPartnerMedia(session.supplierId),
    getPacks(false),
    getGovernorates(),
  ])
  const trade = (supplier?.trade as string | undefined) ?? 'fournisseur'
  const audience = packAudience(trade)
  const kind = signupKindOf(trade)
  const isArchitect = trade === 'architecte'
  const company = (supplier?.company_name as string | undefined) ?? ''
  const myTags = (supplier?.tags as string[] | null) ?? []
  const mySpecialties = new Set((supplier?.specialties as string[] | undefined) ?? [])
  const where = nameOf(locale, governorates.find((g) => g.code === supplier?.governorate_code)) ?? ''
  const tradeLabel = p.trades[trade as keyof typeof p.trades] ?? p.trades[kind]

  const done = stepsDone(st.completion)
  const next = nextAfterStep(1, done, base, st.space, st.trade)
  const saveLabel = next.step ? fill(d.saveNext, { n: String(next.step) }) : st.space === 'bank' ? d.toPack : st.space === 'architect' ? (isArchitect ? d.toModels : d.toPortfolio) : d.toItems
  const state = pageStateOf({ visible: st.visible, requested: !!st.requestedPack })
  const stateTone = { draft: 'gray', waiting: 'amber', live: 'green' } as const

  return (
    <div className="safhati">
      <StepHead base={base} current={1} done={done} d={d} lede={d.s1Lede} state={{ label: k.state[state], tone: stateTone[state] }} publicHref={`/${locale}/partenaires/${partnerSlug(st.ref)}`} />
      <Flash ok={sp.ok} err={sp.err} t={withEspMessages(t, locale)} />

      <div className="safhati-grid">
        <div className="safhati-main">
          <section id="identite" className="safhati-card scroll-mt-28">
            <div className="grid gap-5 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-start">
              {/* الشعار: نقرة على المربّع تختار الصورة وتبعثها — خارج عدد صور الباك */}
              <div id="logo" className="scroll-mt-28">
                <StayForm name="logo" stay={stayEspaceAction} action={uploadPartnerLogoAction} reset>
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
                  <StayForm name="logo_remove" stay={stayEspaceAction} action={removePartnerLogoAction} className="mt-1.5 text-center">
                    <input type="hidden" name="locale" value={locale} />
                    <button type="submit" className="text-xs font-semibold text-bad underline underline-offset-4">
                      {p.removeLogo}
                    </button>
                  </StayForm>
                )}
              </div>

              <StayForm id={FORM} name="step" stay={stayEspaceAction} action={savePageStepAction} className="grid gap-4">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="step" value="1" />
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={k.who.name}>
                    <input id="v-name" name="company_name" required minLength={2} maxLength={120} defaultValue={company} data-live="name" className={big} />
                  </Field>
                  <Field label={k.who.governorate}>
                    <select id="v-governorate" name="governorate_code" required defaultValue={(supplier?.governorate_code as string | null) ?? ''} data-live="governorate" className={big}>
                      <option value="">{k.who.choose}</option>
                      {governorates.map((g) => (
                        <option key={g.code} value={g.code}>
                          {nameOf(locale, g)}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>

                {/* النشاط الرئيسي: النوع والصنف، يختارهم ما دام حسابو في الانتظار (lib/partners.ts tradeLocked) */}
                {tradeLocked(supplier?.status as string | undefined) ? (
                  <Field label={p.kind} hint={p.tradeLockedHint}>
                    <p id="v-trade-locked" className="rounded-[14px] border border-line bg-surface-2 px-3 py-3 text-sm font-semibold">
                      {p.trades[kind]}
                      {isSupplierCategory(trade) && ` · ${p.trades[trade as keyof typeof p.trades]}`}
                    </p>
                  </Field>
                ) : (
                  <div className="safhati-trade grid gap-3">
                    <Field label={p.kind}>
                      <select id="v-trade" name="trade" required defaultValue={kind} data-live="kind" className={big}>
                        {SIGNUP_KINDS.map((x) => (
                          <option key={x} value={x}>
                            {p.trades[x]}
                          </option>
                        ))}
                      </select>
                    </Field>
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

                <Field label={k.who.phone} hint={k.who.phoneHint}>
                  <input id="v-phone" name="phone" type="tel" inputMode="tel" dir="ltr" required maxLength={20} defaultValue={(supplier?.phone as string | null) ?? ''} className={big} />
                </Field>

                <div id="fiche" className="grid scroll-mt-28 gap-4">
                  <Field label={k.who.pitch}>
                    <textarea id="v-tagline" name="tagline" rows={2} maxLength={TAGLINE_MAX} defaultValue={(supplier?.tagline as string | null) ?? ''} placeholder={k.who.pitchExample[audience]} data-live="tagline" className={big} />
                  </Field>
                  <div>
                    <p className="mb-1 block text-xs font-semibold text-ink-soft">{k.who.tags}</p>
                    <TagChips formId={FORM} initial={myTags} suggestions={[...k.who.quick[audience]]} max={TAGS_MAX} minLength={TAG_MIN} maxLength={TAG_MAX} labels={{ add: k.who.tagAdd, input: k.who.tagInput, remove: k.who.tagRemove }} />
                    <p className="mt-1 text-xs leading-5 text-faint">{k.who.tagsHint}</p>
                  </div>
                  <Field label={p.presentation} hint={p.presentationHint} optional={t.common.optional}>
                    <textarea id="v-presentation" name="presentation" rows={4} maxLength={1500} defaultValue={(supplier?.presentation as string | null) ?? ''} className={big} />
                  </Field>
                </div>

                {/* المعماري: اختصاصاتو، خبرتو، رقم ترسيمو */}
                {isArchitect && (
                  <div id="craft" className="grid gap-4">
                    <input type="hidden" name="craft" value="1" />
                    <fieldset>
                      <legend className="mb-1 block text-xs font-semibold text-ink-soft">{t.archi.specialtiesLabel}</legend>
                      <div className="flex flex-wrap gap-2">
                        {SPECIALTIES.map((x) => (
                          <label key={x} className="cursor-pointer">
                            <input type="checkbox" name="specialties" value={x} defaultChecked={mySpecialties.has(x)} className="peer sr-only" />
                            <span className="inline-flex min-h-10 items-center rounded-full border-[1.5px] border-line bg-white px-3.5 text-sm font-medium text-ink transition peer-checked:border-ink peer-checked:bg-ink peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-gold">
                              {t.archi.specialties[x]}
                            </span>
                          </label>
                        ))}
                      </div>
                      <span className="mt-1 block text-xs leading-5 text-faint">{t.archi.specialtiesHint}</span>
                    </fieldset>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field label={t.archi.experience} optional={t.common.optional}>
                        <input id="v-experience" name="experience_years" type="number" min={0} max={80} dir="ltr" defaultValue={(supplier?.experience_years as number | null) ?? ''} className={big} />
                      </Field>
                      <Field label={t.archi.orderNumber} optional={t.common.optional} hint={t.archi.orderHint}>
                        <input id="v-order" name="order_number" dir="ltr" maxLength={40} defaultValue={(supplier?.order_number as string | null) ?? ''} className={big} />
                      </Field>
                    </div>
                  </div>
                )}

                <Field label={p.website} optional={t.common.optional} hint={p.websiteHint}>
                  <input id="v-website" name="website" type="url" dir="ltr" maxLength={200} defaultValue={(supplier?.website as string | null) ?? ''} className={big} />
                </Field>
                <PartnerFrenchInputs
                  t={t}
                  values={{ company_name_fr: supplier?.company_name_fr as string | null, tagline_fr: supplier?.tagline_fr as string | null, presentation_fr: supplier?.presentation_fr as string | null }}
                />
              </StayForm>
            </div>
          </section>

          {/* المعطيات الرسمية: صفحة «شركتي» كيما هي */}
          <Link id="to-official" href={`${base}/entreprise`} className="safhati-card flex items-center justify-between gap-3 transition hover:border-ink">
            <span className="min-w-0">
              <span className="block text-sm font-bold text-ink">{d.official}</span>
              <span className="block text-xs leading-6 text-muted">{d.officialLede}</span>
            </span>
            <Icon name="chevron" className="size-4 shrink-0 rtl:-scale-x-100" />
          </Link>
        </div>

        {/* المعاينة الحيّة: بطاقتو في «شركاء اللّبنة» */}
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
              featured={!!allPacks.find((x) => x.code === st.pack?.pack_code)?.featured}
              cover={
                media[0] ? (
                  // eslint-disable-next-line @next/next/no-img-element -- صورة صاحبها، تُقرأ من /api/files بعد فحص الجلسة
                  <img {...fileImage(`/api/files/partner/${media[0].id}`, 'thumb')} alt="" className="size-16 rounded-2xl border border-line object-cover" />
                ) : (
                  <PartnerLogo id={logo} name={company || p.vitrineTitle} size="lg" />
                )
              }
              count={null}
              icons={{ pin: <Icon name="pin" className="size-4 shrink-0" />, chevron: <Icon name="chevron" className="size-3.5 rtl:-scale-x-100" /> }}
              labels={{ name: k.preview.name, tagline: k.preview.tagline, featured: p.featured, address: t.shuraka.card.address, see: t.shuraka.card.seePage, tags: k.preview.tags }}
            />
          </div>
        </aside>
      </div>

      <StickySave
        id="step-save"
        form={FORM}
        label={saveLabel}
        side={
          <>
            <span id="logo-state">{logo ? d.logoReady : d.logoMissing}</span>
            {' · '}
            <span id="cover-state">{media.length > 0 ? d.coverReady : d.coverMissing}</span>
          </>
        }
      />
      <StayToast close={k.packs.close} />
    </div>
  )
}
