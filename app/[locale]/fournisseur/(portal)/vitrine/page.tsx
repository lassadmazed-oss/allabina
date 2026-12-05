import Link from 'next/link'
import { Banner, Card, Field, Flash, PageHeader, Pill, btnDanger, btnGhost, btnPrimary, btnSmall, inputCls } from '@/components/ui'
import { PartnerFrenchInputs } from '@/components/SupplierFields'
import MapPicker from '@/components/MapPicker'
import { addPartnerBranchAction, removePartnerBranchAction, removePartnerLogoAction, removePartnerPhotoAction, saveBannerSloganAction, savePartnerProfileAction, uploadPartnerLogoAction, uploadPartnerPhotoAction } from '@/lib/actions/partners'
import { BANNER_STRIP_VISIBLE } from '@/lib/ads'
import { requireSupplier } from '@/lib/auth'
import AmountWords from '@/components/AmountWords'
import { formatMoney, formatQuantity } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { BRANCHES_MAX, BRANCH_ADDRESS_MAX, BRANCH_LABEL_MAX, HOURS_MAX, TAGLINE_MAX } from '@/lib/partner-profile'
import { getMyLogo, getPackSettings, getPartnerBranches, getPartnerMedia, getRunningPack } from '@/lib/partner-queries'
import { getGovernorates } from '@/lib/queries'
import { MISSION_TYPES, AVAILABILITY } from '@/lib/prospects'
import { SIGNUP_KINDS, SPECIALTIES, SUPPLIER_CATEGORIES, isSupplierCategory, partnerSlug, photoAllowance, signupKindOf, tradeHasBranches, tradeLocked } from '@/lib/partners'
import { sb } from '@/lib/supabase'
import { fileImage, gridSizes } from '@/lib/file-image'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).partners.vitrineTitle }
}

/**
 * «صفحتي للعموم» — الشريك يكتب مهنته وتعريفه ويرفع صور أعماله.
 * الصفحة تظهر للحريف متى كان الحساب مفعَّلاً وله باك جارٍ؛ قبلها يحضّرها بعدد قليل من الصور.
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
  const session = await requireSupplier(locale)

  const [{ data: supplier }, media, pack, logo, packSettings] = await Promise.all([
    sb().from('suppliers').select('ref, company_name, trade, presentation, website, status, specialties, experience_years, order_number, banner_text, banner_status, banner_refuse_reason, tagline, tags, opening_hours, maps_url, lat, lng, zones, mission_types, availability, company_name_fr, tagline_fr, presentation_fr').eq('id', session.supplierId).maybeSingle(),
    getPartnerMedia(session.supplierId),
    getRunningPack(session.supplierId),
    getMyLogo(session.supplierId),
    getPackSettings(),
  ])
  // صفحة الشركة (23/11/2026): فروعه، والولايات لاختيار ولاية الفرع
  const [branches, governorates] = await Promise.all([getPartnerBranches(session.supplierId), getGovernorates()])
  const f = t.fiche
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

  return (
    <>
      <PageHeader
        title={p.vitrineTitle}
        lede={p.vitrineLede}
        action={
          visible && supplier ? (
            <Link href={`/${locale}/partenaires/${partnerSlug(supplier.ref)}`} className={btnGhost}>
              {p.viewPage}
            </Link>
          ) : undefined
        }
      />
      <Flash ok={sp.ok} err={sp.err} t={t} />
      <div className="mb-5">
        <Banner tone={visible ? 'ok' : 'warn'}>{visible ? p.visible : p.notVisible}</Banner>
        {pack?.is_free && (
          <p id="free-level" className="mt-2 text-sm text-ink-soft">
            {p.freeYours}{' '}
            <Link href={`/${locale}/fournisseur/abonnement`} className="font-semibold text-brand underline underline-offset-4">
              {p.freeUpgrade}
            </Link>
          </p>
        )}
        {!visible && (
          <p className="mt-2">
            <Link href={`/${locale}/fournisseur/abonnement`} className="text-sm font-semibold text-brand underline underline-offset-4">
              {p.subscriptionTitle}
            </Link>
          </p>
        )}
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-2 lg:items-start">
        <Card title={supplier?.company_name ?? p.vitrineTitle}>
          <form action={savePartnerProfileAction} className="grid gap-3">
            <input type="hidden" name="locale" value={locale} />
            {/* نوع الحساب لا المهنة (24/11/2026)؛ بعد القبول يبدّلو الفريق وحده (lib/partners.ts tradeLocked) */}
            {tradeLocked(supplier?.status as string | undefined) ? (
              <Field label={p.kind} hint={p.tradeLockedHint}>
                <p id="v-trade-locked" className="rounded-lg border border-line bg-surface-2 px-3 py-2 text-sm font-semibold">
                  {p.trades[signupKindOf(supplier?.trade as string | undefined)]}
                  {isSupplierCategory(supplier?.trade as string | undefined) && ` · ${p.trades[supplier?.trade as keyof typeof p.trades]}`}
                </p>
              </Field>
            ) : (
              <Field label={p.kind}>
                <select id="v-trade" name="trade" required defaultValue={signupKindOf(supplier?.trade as string | undefined)} className="ui-input">
                  {SIGNUP_KINDS.map((x) => (
                    <option key={x} value={x}>
                      {p.trades[x]}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            {/* صنف المزوّد: يختارو هو ما دام حسابه في الانتظار (24/11/2026، «يختارو هو») */}
            {!tradeLocked(supplier?.status as string | undefined) && signupKindOf(supplier?.trade as string | undefined) === 'fournisseur' && (
              <Field label={p.trade}>
                <select id="v-category" name="category" required defaultValue={isSupplierCategory(supplier?.trade as string | undefined) ? (supplier?.trade as string) : ''} className="ui-input">
                  <option value="">—</option>
                  {SUPPLIER_CATEGORIES.map((x) => (
                    <option key={x} value={x}>
                      {p.trades[x]}
                    </option>
                  ))}
                </select>
              </Field>
            )}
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
            <div id="fiche" className="grid scroll-mt-4 gap-3 rounded-xl border border-gold-light bg-gold-soft/40 p-3">
              <p className="text-sm font-bold text-brand">{f.cardTitle}</p>
              <p className="-mt-2 text-xs leading-6 text-ink-soft">{f.cardLede}</p>
              <Field label={f.tagline} optional={t.common.optional} hint={f.taglineHint}>
                <input id="v-tagline" name="tagline" maxLength={TAGLINE_MAX} defaultValue={(supplier?.tagline as string | null) ?? ''} className="ui-input" />
              </Field>
              <Field label={f.tags} optional={t.common.optional} hint={f.tagsHint}>
                <input id="v-tags" name="tags" maxLength={300} defaultValue={((supplier?.tags as string[] | null) ?? []).join('، ')} className="ui-input" />
              </Field>
              <Field label={f.openingHours} optional={t.common.optional} hint={f.openingHoursHint}>
                <input id="v-hours" name="opening_hours" maxLength={HOURS_MAX} defaultValue={(supplier?.opening_hours as string | null) ?? ''} className="ui-input" />
              </Field>
              <Field label={f.mapsUrl} optional={t.common.optional} hint={f.mapsUrlHint}>
                <input id="v-maps" name="maps_url" type="url" dir="ltr" maxLength={300} defaultValue={(supplier?.maps_url as string | null) ?? ''} className="ui-input" />
              </Field>
              {/* «شركاء اللّبنة» (05/12/2026): دبّوس المقرّ على خريطة الدليل */}
              <div id="pin" className="grid scroll-mt-4 gap-1.5">
                <p className="text-sm font-bold text-brand">{t.shuraka.pin.title}</p>
                <p className="-mt-1 text-xs leading-6 text-ink-soft">{t.shuraka.pin.lede}</p>
                <MapPicker idPrefix="v-pin" lat={supplier?.lat == null ? null : Number(supplier.lat)} lng={supplier?.lng == null ? null : Number(supplier.lng)} labels={t.shuraka.pin} />
              </div>
            </div>
            <Field label={p.website} optional={t.common.optional} hint={p.websiteHint}>
              <input id="v-website" name="website" type="url" dir="ltr" maxLength={200} defaultValue={supplier?.website ?? ''} className="ui-input" />
            </Field>
            <PartnerFrenchInputs t={t} values={{ company_name_fr: supplier?.company_name_fr as string | null, tagline_fr: supplier?.tagline_fr as string | null, presentation_fr: supplier?.presentation_fr as string | null }} />
            <div>
              <button type="submit" className={btnPrimary}>
                {t.common.save}
              </button>
            </div>
          </form>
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
                    <form action={removePartnerBranchAction}>
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="branch_id" value={b.id} />
                      <button type="submit" className={`${btnDanger} ${btnSmall}`}>
                        {f.branchRemove}
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
            {branches.length < BRANCHES_MAX && (
              <form action={addPartnerBranchAction} className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-2">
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
              </form>
            )}
          </Card>
        </div>
        )}

        <Card title={p.logo} hint={p.logoHint}>
          <div id="logo" className="flex scroll-mt-4 flex-wrap items-center gap-4">
            {logo ? (
              // eslint-disable-next-line @next/next/no-img-element -- شعار صاحبه، يُقرأ من /api/files بعد فحص الجلسة
              <img {...fileImage(`/api/files/partner/${logo}`, 'thumb')} alt={p.logo} className="size-20 rounded-xl border border-line bg-white object-contain p-1" />
            ) : (
              <span className="grid size-20 place-items-center rounded-xl border border-dashed border-line-strong bg-canvas text-xs text-faint">{p.logo}</span>
            )}
            <form action={uploadPartnerLogoAction} className="flex min-w-0 flex-1 flex-wrap items-end gap-2">
              <input type="hidden" name="locale" value={locale} />
              <input id="v-logo" name="logo" type="file" required accept="image/jpeg,image/png,image/webp" aria-label={p.logo} className={`${inputCls} min-w-0 flex-1 basis-48`} />
              <button type="submit" className={btnPrimary}>
                {p.addLogo}
              </button>
            </form>
            {logo && (
              <form action={removePartnerLogoAction}>
                <input type="hidden" name="locale" value={locale} />
                <button type="submit" className={`${btnDanger} ${btnSmall}`}>
                  {p.removeLogo}
                </button>
              </form>
            )}
          </div>
        </Card>

        <Card title={p.photos}>
          <p className="mb-3 text-sm text-ink-soft">
            {p.photosCount}: <span className="num font-bold">{formatQuantity(media.length)}</span> · {p.photosAllowed}: <span className="num font-bold">{formatQuantity(allowed)}</span>
          </p>
          {media.length > 0 && (
            <ul id="my-photos" className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {media.map((m, index) => (
                <li key={m.id} className={`overflow-hidden rounded-xl border bg-surface ${index >= allowed ? 'border-warn opacity-60' : 'border-line'}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- صورة صاحبها، تُقرأ من /api/files بعد فحص الجلسة */}
                  <img {...fileImage(`/api/files/partner/${m.id}`, 'card', gridSizes({ base: 2, sm: 3 }))} alt={m.caption ?? ''} loading="lazy" className="aspect-square w-full object-cover" />
                  <div className="flex items-center justify-between gap-2 px-2 py-1.5">
                    <span className="min-w-0 truncate text-xs text-ink-soft">{m.caption ?? ''}</span>
                    <form action={removePartnerPhotoAction}>
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="media_id" value={m.id} />
                      <button type="submit" className={`${btnDanger} ${btnSmall}`}>
                        {p.remove}
                      </button>
                    </form>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {media.length < allowed ? (
            <form action={uploadPartnerPhotoAction} className="grid gap-3 border-t border-line pt-4">
              <input type="hidden" name="locale" value={locale} />
              <Field label={p.addPhoto} hint={t.materials.photosHint}>
                <input id="v-photo" name="photo" type="file" required accept="image/jpeg,image/png,image/webp" className="ui-input" />
              </Field>
              <Field label={p.caption} optional={t.common.optional}>
                <input id="v-caption" name="caption" maxLength={120} className="ui-input" />
              </Field>
              <div>
                <button type="submit" className={btnPrimary}>
                  {p.addPhoto}
                </button>
              </div>
            </form>
          ) : (
            <Banner tone="info">{t.err.photo_limit}</Banner>
          )}
        </Card>

        {/* «بانيير إشهاري يعرّف بيه»: شعاره واسمه يدوران وحدهما؛ الجملة اختيارية وتنتظر المصادقة.
            الشريط مخبّى (24/11/2026) والجملة لا تظهر إلّا فيه: لا نطلبها من الشريك ما دام كذلك */}
        {BANNER_STRIP_VISIBLE && (
        <div id="banniere" className="scroll-mt-4">
          <Card title={p.sloganTitle} hint={p.sloganHint}>
            <p className="mb-3 flex flex-wrap items-center gap-2 text-sm">
              <Pill tone={sloganTone[sloganStatus]}>{p.sloganStatus[sloganStatus]}</Pill>
              {sloganStatus === 'refused' && supplier?.banner_refuse_reason && <span className="text-xs text-ink-soft">{supplier.banner_refuse_reason as string}</span>}
            </p>
            <form action={saveBannerSloganAction} className="grid gap-3">
              <input type="hidden" name="locale" value={locale} />
              <input id="v-slogan" name="banner_text" maxLength={80} defaultValue={(supplier?.banner_text as string | null) ?? ''} aria-label={p.sloganTitle} className="ui-input" />
              <div className="flex flex-wrap gap-2">
                <button type="submit" className={btnPrimary}>
                  {p.sloganSave}
                </button>
              </div>
            </form>
            {!pack || pack.is_free ? <p className="mt-3 text-xs text-muted">{p.sloganNoBanner}</p> : null}
          </Card>
        </div>
        )}
      </div>
    </>
  )
}
