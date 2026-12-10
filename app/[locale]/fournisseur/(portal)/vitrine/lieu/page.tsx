import AmountWords from '@/components/AmountWords'
import MapPicker from '@/components/MapPicker'
import { StayForm, StayToast } from '@/components/PartnerPageLive'
import { Sheet, SheetOpen } from '@/components/espaces/Sheet'
import StepHead from '@/components/partenaire/StepHead'
import { StickySave } from '@/components/partenaire/PartnerParts'
import { Field, Flash, btnDanger, btnPrimary, btnSmall } from '@/components/ui'
import { savePageStepAction, stayEspaceAction } from '@/lib/actions/esp-partenaire'
import { addPartnerBranchAction, removePartnerBranchAction } from '@/lib/actions/partners'
import { requireSupplier } from '@/lib/auth'
import { nextAfterStep, stepsDone } from '@/lib/esp-partenaire'
import { getPartnerState } from '@/lib/esp-partenaire-queries'
import { formatMoney, formatNumber, formatQuantity, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { ep, withEspMessages } from '@/lib/i18n/esp-partenaire'
import { fill } from '@/lib/lbina-text'
import { pageStateOf } from '@/lib/partner-page'
import { BRANCHES_MAX, BRANCH_ADDRESS_MAX, BRANCH_LABEL_MAX, HOURS_MAX } from '@/lib/partner-profile'
import { getPacks, getPartnerBranches } from '@/lib/partner-queries'
import { branchState, partnerSlug, tradeHasBranches } from '@/lib/partners'
import { packOfferText } from '@/lib/i18n/v4/pack-offer'
import { AVAILABILITY, MISSION_TYPES } from '@/lib/prospects'
import { getGovernorates } from '@/lib/queries'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: ep(toLocale((await params).locale)).page.steps.s2 }
}

const FORM = 'page-step-2'
const BRANCH = 'lieu-branch-sheet'
const big = 'ui-input min-h-12 text-[15px]'

/**
 * P2 — الخطوة 2 من 3: أوقات العمل والموقع. وقتاش يخدم ووين يلقاه الحريف: العنوان، الدبّوس على الخريطة، الأوقات،
 * رابط الخريطة؛ والمعماري مناطق تدخّلو وطريقة استقبال المهام. الفروع (للشركات والبنوك) في نفس الشاشة، كلّ فرع
 * باستمارتو. الزرّ الذهبي يحفظ ويعدّي.
 */
export default async function PartnerPageStepTwo({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const k = t.safhati
  const f = t.fiche
  const e = ep(locale)
  const d = e.page
  const session = await requireSupplier(locale)
  const base = `/${locale}/fournisseur`

  const [st, { data: supplier }, governorates, branches, allPacks] = await Promise.all([
    getPartnerState(session.supplierId, base),
    sb().from('suppliers').select('trade, address, lat, lng, opening_hours, maps_url, zones, mission_types, availability').eq('id', session.supplierId).maybeSingle(),
    getGovernorates(),
    getPartnerBranches(session.supplierId),
    getPacks(false),
  ])
  // owner 10/12/2026: the branches follow the running pack — the ones it includes, then so much a month (or none more)
  const bs = branchState(allPacks, st.pack?.pack_code, branches.length)
  const po = packOfferText(locale)
  const trade = (supplier?.trade as string | undefined) ?? null
  const takesMissions = trade === 'architecte' || trade === 'architecteinterieur'
  const myZones = new Set((supplier?.zones as string[] | undefined) ?? [])
  const myMissions = new Set((supplier?.mission_types as string[] | undefined) ?? [])

  const done = stepsDone(st.completion)
  const next = nextAfterStep(2, done, base, st.space, st.trade)
  const saveLabel = next.step ? fill(d.saveNext, { n: String(next.step) }) : st.space === 'bank' ? d.toPack : st.space === 'architect' ? (trade === 'architecte' ? d.toModels : d.toPortfolio) : d.toItems
  const state = pageStateOf({ visible: st.visible, requested: !!st.requestedPack })
  const stateTone = { draft: 'gray', waiting: 'amber', live: 'green' } as const
  const lat = supplier?.lat == null ? null : Number(supplier.lat)
  const lng = supplier?.lng == null ? null : Number(supplier.lng)

  return (
    <div className="safhati">
      <StepHead base={base} current={2} done={done} d={d} lede={d.s2Lede} state={{ label: k.state[state], tone: stateTone[state] }} publicHref={`/${locale}/partenaires/${partnerSlug(st.ref)}`} />
      <Flash ok={sp.ok} err={sp.err} t={withEspMessages(t, locale)} />

      {/* compact (manager 09/12/2026): the hours and the address open; the pin and the maps link fold under one line with
          the pin's place, the architect's zones under one line with their count; the branches: their list, and «add a
          branch» → sheet (styles/v4/company-space.css, .cs-fold) */}
      <section id="lieu" className="safhati-card scroll-mt-28">
        <StayForm id={FORM} name="step" stay={stayEspaceAction} action={savePageStepAction} className="grid gap-3">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="step" value="2" />
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={d.hours} hint={d.hoursHint}>
              <input id="v-hours" name="opening_hours" maxLength={HOURS_MAX} defaultValue={(supplier?.opening_hours as string | null) ?? ''} className={big} />
            </Field>
            <Field label={d.address} optional={t.common.optional}>
              <input id="v-address" name="address" maxLength={200} defaultValue={(supplier?.address as string | null) ?? ''} className={big} />
            </Field>
          </div>

          {/* «شركاء اللّبنة» (05/12/2026): دبّوس المقرّ على خريطة الدليل */}
          <details id="pin" className="cs-fold scroll-mt-28" open={sp.err === 'pin_invalid' || sp.err === 'maps_invalid'}>
            <summary>
              <span>
                {t.shuraka.pin.title} <small className="num">{lat !== null && lng !== null ? ltr(`${lat.toFixed(5)}, ${lng.toFixed(5)}`) : '—'}</small>
              </span>
            </summary>
            <div className="cs-fold-body grid gap-3">
              <p className="text-xs font-semibold text-ink-soft">{k.who.map}</p>
              <MapPicker idPrefix="v-pin" lat={lat} lng={lng} labels={t.shuraka.pin} />
              <Field label={f.mapsUrl} optional={t.common.optional} hint={f.mapsUrlHint}>
                <input id="v-maps" name="maps_url" type="url" dir="ltr" maxLength={300} defaultValue={(supplier?.maps_url as string | null) ?? ''} className={big} />
              </Field>
            </div>
          </details>

          {/* مناطق التدخّل وطريقة استقبال المهام: للمعماري وللمعماري الداخلي (خطّة الشركاء، 25/11/2026) */}
          {takesMissions && (
            <details id="missions" className="cs-fold scroll-mt-4">
              <summary>
                <span>
                  {t.archi.zonesLabel} <small className="num">({formatNumber(myZones.size)})</small>
                </span>
              </summary>
              <div className="cs-fold-body grid gap-4">
                <input type="hidden" name="missions" value="1" />
                <fieldset>
                  <legend className="mb-1 block text-xs font-semibold text-ink-soft">{t.archi.zonesLabel}</legend>
                  <div className="flex flex-wrap gap-x-3 gap-y-1.5 text-sm">
                    {governorates.map((g) => (
                      <label key={g.code} className="flex min-h-9 items-center gap-1.5">
                        <input type="checkbox" name="zones" value={g.code} defaultChecked={myZones.has(g.code)} className="accent-ink" />
                        {nameOf(locale, g)}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <fieldset>
                  <legend className="mb-1 block text-xs font-semibold text-ink-soft">{t.archi.missionsLabel}</legend>
                  <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm">
                    {MISSION_TYPES.map((m) => (
                      <label key={m} className="flex min-h-9 items-center gap-1.5">
                        <input type="checkbox" name="mission_types" value={m} defaultChecked={myMissions.has(m)} className="accent-ink" />
                        {t.archi.missions[m]}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <Field label={t.archi.availabilityLabel}>
                  <select id="v-availability" name="availability" defaultValue={(supplier?.availability as string | null) ?? ''} className={big}>
                    <option value="">—</option>
                    {AVAILABILITY.map((a) => (
                      <option key={a} value={a}>
                        {t.archi.availabilities[a]}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
            </details>
          )}
        </StayForm>
      </section>

      {/* الفروع للشركات والبنوك برك (04/12/2026): المعماري «يخدم بالسافوار فير نتاعو» */}
      {tradeHasBranches(trade) && (
        <section id="branches" className="safhati-card scroll-mt-28">
          <div className="flex items-center justify-between gap-2">
            <h2 className="display text-base font-bold text-ink">
              {f.branchesTitle} <small className="num font-normal text-muted">({formatNumber(branches.length)})</small>
            </h2>
            {branches.length < BRANCHES_MAX && bs.can && (
              <SheetOpen target={BRANCH} id="branch-add-open" className="es-btn es-btn-ink es-btn-sm">
                {f.branchAdd}
              </SheetOpen>
            )}
          </div>
          {branches.length === 0 ? (
            <p className="mt-1 text-sm text-muted">{f.noBranches}</p>
          ) : (
            <ul className="mt-2 grid gap-2">
              {branches.map((b) => (
                <li key={b.id} className="flex flex-wrap items-start justify-between gap-2 rounded-[16px] border border-line p-3">
                  <div className="min-w-0 text-sm">
                    <p className="font-bold text-ink">{b.label}</p>
                    <p className="text-xs leading-6 text-ink-soft">
                      {[
                        b.address,
                        nameOf(
                          locale,
                          governorates.find((g) => g.code === b.governorate_code),
                        ),
                        b.phone,
                        b.opening_hours,
                      ]
                        .filter((x) => x && x !== '—')
                        .join(' · ')}
                    </p>
                  </div>
                  <StayForm name="branch_remove" stay={stayEspaceAction} action={removePartnerBranchAction}>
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
        </section>
      )}
      {tradeHasBranches(trade) && !bs.can && bs.others.length > 0 && (
        <p id="branches-closed" className="mt-3 rounded-[14px] bg-ground px-3 py-2 text-xs leading-6 text-ink-soft">
          {po.branchesClosed(bs.others.map((x) => nameOf(locale, x)).join(' / '))}
        </p>
      )}
      {tradeHasBranches(trade) && branches.length < BRANCHES_MAX && bs.can && (
        <Sheet id={BRANCH} title={f.branchesTitle} kicker={f.branchesLede} closeLabel={t.v4espaces.frame.close}>
          {/* السوم: الباك فيه المقرّ الرئيسي والفروع المحسوبة؛ الزايد يتزاد في فاتورة الباك الجاية */}
          {bs.pack && ((bs.pack.branches_included ?? 0) > 0 || (bs.pack.branch_monthly_price ?? 0) > 0) && (
            <p id="branches-price" className="mb-3 rounded-[14px] bg-ground px-3 py-2 text-xs leading-6 text-ink-soft">
              {f.branchesIncluded}: <span className="num font-semibold text-ink">{formatQuantity(bs.pack.branches_included ?? 0)}</span>
              {(bs.pack.branch_monthly_price ?? 0) > 0 && (
                <>
                  {' '}· {f.branchExtraPrice}: <span className="num font-semibold text-ink">{formatMoney(bs.pack.branch_monthly_price ?? 0, locale)}</span>
                  <AmountWords amount={bs.pack.branch_monthly_price ?? 0} locale={locale} />
                  {f.branchNextInvoice}
                </>
              )}
            </p>
          )}
          <StayForm name="branch" stay={stayEspaceAction} action={addPartnerBranchAction} reset className="grid gap-3 sm:grid-cols-2">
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
        </Sheet>
      )}

      <StickySave id="step-save" form={FORM} label={saveLabel} side={<span>{fill(d.stepOf, { n: '2' })}</span>} />
      <StayToast close={k.packs.close} />
    </div>
  )
}
