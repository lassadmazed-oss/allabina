import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import Icon, { type IconName } from '@/components/Icon'
import { Card, Field, Flash, PageHeader, btnGhost, btnGold, inputCls } from '@/components/ui'
import { depositRequestAction } from '@/lib/actions/citizen-portal'
import { requireCitizen } from '@/lib/auth'
import { HOUSING_TYPES } from '@/lib/citizens'
import { formatMoney, parseDecimal } from '@/lib/format'
import { getDirectory } from '@/lib/partner-queries'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getGovernorates } from '@/lib/queries'
import { sb } from '@/lib/supabase'
import {
  AMENAGEMENT_AREA,
  BUDGET_MAX,
  CLOTURE_LENGTH,
  PLAN_WORK_KINDS,
  SPACE_KINDS,
  WORK_KINDS,
  asksFloors,
  isPlanWorkKind,
  isRequestWorkKind,
  isSpaceKind,
  type PlanWorkKind,
  type RequestWorkKind,
  type WorkKind,
} from '@/lib/work-kinds'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).citizens.newRequest }
}

type Simulation = { id: string; housing_type: string; area_m2: number; finishing_level_code: string; result: { low?: number; high?: number } }

const KIND_ICONS: Record<WorkKind, IconName> = { construction: 'home', cloture: 'bricks', amenagement: 'store' }
const PLAN_ICONS: Record<PlanWorkKind, IconName> = { immeuble: 'building', usine: 'box', extension: 'plus', existant: 'helmet' }
const decimal = (n: number | null | undefined) => (n ? String(Number(n)).replace('.', ',') : '')

/**
 * «Déposer une demande» (§12.1) — بناء دار، سور، أو تهيئة محلّ («كيف كيف ينجم يكون عنده مطلب»،
 * صاحب المشروع، 20/11/2026). أوّلاً النوع (شاشة)، ثمّ نموذجه وحده (شاشة أخرى).
 *
 * من المحاكي: المعطيات تصل في العنوان (?travaux=cloture&ml=380، ?travaux=amenagement&espace=cafe&surface=120)
 * أو محاكاة محفوظة (?simulation=…)، فلا يعيد كتابة شيء. ومن عرضٍ أو نموذجٍ: دار.
 *
 * مسار الحريف (20/11/2026): ومن «ابدأ مشروعك» (?travaux=immeuble&gov=…&budget=…&plan=oui) — أشغال على
 * البلان: عمارة، مصنع، توسعة، بناء موجود. يرفع البلان أو يختار معمارياً. و«قدّاش عندك للبداية؟» لكلّ نوع.
 */
export default async function NewRequestPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{
    simulation?: string
    offre?: string
    modele?: string
    travaux?: string
    ml?: string
    espace?: string
    surface?: string
    gov?: string
    ville?: string
    etages?: string
    budget?: string
    plan?: string
    ok?: string
    err?: string
  }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const w = t.works
  const session = await requireCitizen(locale)
  const base = `/${locale}/citoyen`
  const page = `${base}/demandes/nouvelle`

  const simulationId = sp.simulation && isUuid(sp.simulation) ? sp.simulation : null
  const offerId = sp.offre && isUuid(sp.offre) ? sp.offre : null
  const modelId = sp.modele && isUuid(sp.modele) ? sp.modele : null
  // من محاكاة دار، عرض أو نموذج: دار، بلا سؤال
  const kind: RequestWorkKind | null = simulationId || offerId || modelId ? 'construction' : sp.travaux && isRequestWorkKind(sp.travaux) ? sp.travaux : null
  const planKind = kind && isPlanWorkKind(kind) ? kind : null

  const [{ data: citizen }, governorates, { data: simulationData }, { data: offerData }, { data: modelData }, architects] = await Promise.all([
    sb().from('citizens').select('governorate_code').eq('id', session.citizenId).maybeSingle(),
    getGovernorates(),
    simulationId
      ? // محاكاته هو: محاكاة غيره لا تُقرأ ولو كُتب معرّفها في العنوان
        sb().from('housing_simulations').select('id, housing_type, area_m2, finishing_level_code, result').eq('id', simulationId).eq('citizen_id', session.citizenId).maybeSingle()
      : Promise.resolve({ data: null }),
    offerId
      ? sb().from('housing_offers').select('id, title_ar, title_fr, housing_type, governorate_code, area_m2, finishing_level_code').eq('id', offerId).eq('status', 'published').maybeSingle()
      : Promise.resolve({ data: null }),
    modelId ? sb().from('house_models').select('id, title_ar, title_fr, housing_type, area_m2').eq('id', modelId).eq('status', 'published').maybeSingle() : Promise.resolve({ data: null }),
    // على البلان: معماري من الدليل يعمل البلان والتصوّر
    planKind ? getDirectory({ trade: 'architecte' }) : Promise.resolve([]),
  ])
  const model = modelData as { id: string; title_ar: string; title_fr: string; housing_type: string; area_m2: number } | null
  const simulation = simulationData as Simulation | null
  const offer = offerData as { id: string; title_ar: string; title_fr: string; housing_type: string; governorate_code: string; area_m2: number | null; finishing_level_code: string | null } | null

  // ما جاء من المحاكي، إن كان صالحاً
  const ml = sp.ml ? parseDecimal(sp.ml) : null
  const surface = sp.surface ? parseDecimal(sp.surface) : null
  const space = sp.espace && isSpaceKind(sp.espace) ? sp.espace : SPACE_KINDS[0]
  // ما جاء من «ابدأ مشروعك»
  const budgetIn = sp.budget ? parseDecimal(sp.budget) : null
  const budget = budgetIn !== null && budgetIn >= 0 && budgetIn <= BUDGET_MAX ? budgetIn : null
  const floorsIn = sp.etages ? Number.parseInt(sp.etages, 10) : NaN
  const planAnswer = sp.plan === 'oui' || sp.plan === 'non' ? sp.plan : ''

  const governorateField = (
    <Field label={t.requests.governorate}>
      <select id="nr-gov" name="governorate_code" required defaultValue={offer?.governorate_code ?? (sp.gov && governorates.some((g) => g.code === sp.gov) ? sp.gov : null) ?? citizen?.governorate_code ?? ''} className={inputCls}>
        {governorates.map((g) => (
          <option key={g.code} value={g.code}>
            {nameOf(locale, g)}
          </option>
        ))}
      </select>
    </Field>
  )
  const descriptionField = (
    <div className="sm:col-span-2">
      <Field label={t.requests.description} optional={t.common.optional}>
        <textarea id="nr-description" name="description" rows={4} maxLength={1000} className={inputCls} />
      </Field>
    </div>
  )
  // «قدّاش عندك للبداية؟» — لكلّ نوع («مهمّة برشا»، 20/11/2026)
  const budgetField = (
    <div className="sm:col-span-2">
      <Field label={w.budget} hint={w.budgetHint} optional={t.common.optional}>
        <input id="nr-budget" name="budget_amount" inputMode="decimal" dir="ltr" defaultValue={budget !== null ? decimal(budget) : ''} className={`${inputCls} num`} />
      </Field>
    </div>
  )
  const submit = (label: string) => (
    <div className="sm:col-span-2">
      <button type="submit" className={`${btnGold} min-h-12 w-full sm:w-auto`}>
        {label}
      </button>
    </div>
  )

  return (
    <>
      <PageHeader
        // «مطلب سكن» للدار؛ السور والتهيئة «مطلب جديد»
        title={
          kind === null
            ? t.nav.newRequest
            : planKind
              ? `${t.nav.newRequest} · ${w.planKinds[planKind]}`
              : kind === 'construction'
                ? `${t.citizens.newRequest} · ${w.kinds[kind as WorkKind]}`
                : `${t.nav.newRequest} · ${w.kinds[kind as WorkKind]}`
        }
        lede={t.space.requestNewLede}
        action={
          <Link href={kind && !simulationId && !offerId && !modelId ? page : base} className={btnGhost}>
            {t.common.back}
          </Link>
        }
      />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      {/* ── 1. النوع ── */}
      {kind === null && (
        <section id="nr-kinds">
          <h2 className="display text-lg font-bold text-brand">{w.requestChooseTitle}</h2>
          <ul className="mt-3 grid gap-3">
            {WORK_KINDS.map((k) => (
              <li key={k}>
                <Link href={`${page}?travaux=${k}`} className="flex items-center gap-4 rounded-2xl border border-line bg-surface p-4 transition hover:border-brand sm:p-5">
                  <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand">
                    <Icon name={KIND_ICONS[k]} className="size-7" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="display block text-lg font-bold text-brand">{w.kinds[k]}</span>
                    <span className="mt-0.5 block text-sm leading-6 text-ink-soft">{w.kindHints[k]}</span>
                  </span>
                  <Icon name="chevron" className="size-5 shrink-0 text-faint rtl:-scale-x-100" />
                </Link>
              </li>
            ))}
          </ul>
          <h2 className="display mt-6 text-lg font-bold text-brand">{t.journey.groupPlan}</h2>
          <ul className="mt-3 grid gap-3">
            {PLAN_WORK_KINDS.map((k) => (
              <li key={k}>
                <Link href={`${page}?travaux=${k}`} className="flex items-center gap-4 rounded-2xl border border-line bg-surface p-4 transition hover:border-brand sm:p-5">
                  <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand">
                    <Icon name={PLAN_ICONS[k]} className="size-7" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="display block text-lg font-bold text-brand">{w.planKinds[k]}</span>
                    <span className="mt-0.5 block text-sm leading-6 text-ink-soft">{w.planKindHints[k]}</span>
                  </span>
                  <Icon name="chevron" className="size-5 shrink-0 text-faint rtl:-scale-x-100" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* ── 2. نموذج النوع ── */}
      {kind === 'construction' && (
        <Card>
          <form action={depositRequestAction} className="grid gap-4 sm:grid-cols-2">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="work_kind" value="construction" />
            {simulation && <input type="hidden" name="simulation_id" value={simulation.id} />}
            {offer && <input type="hidden" name="offer_id" value={offer.id} />}
            {model && <input type="hidden" name="model_id" value={model.id} />}

            {model && (
              <p className="rounded-lg border border-gold-light bg-gold-soft px-3 py-2 text-sm text-ink sm:col-span-2">
                <span className="font-semibold">{t.models.attached}:</span> {locale === 'fr' ? model.title_fr : model.title_ar}
              </p>
            )}

            {offer && (
              <p className="rounded-lg border border-gold-light bg-gold-soft px-3 py-2 text-sm text-ink sm:col-span-2">
                <span className="font-semibold">{t.offers.attached}:</span> {locale === 'fr' ? offer.title_fr : offer.title_ar}
              </p>
            )}

            {simulation && (
              <p className="rounded-lg border border-gold-light bg-gold-soft px-3 py-2 text-sm text-ink sm:col-span-2">
                <span className="font-semibold">{t.space.attachedSimulation}:</span> {t.sim.between}{' '}
                <span className="num font-semibold">{formatMoney(Number(simulation.result.low ?? 0), locale)}</span>
                <AmountWords amount={Number(simulation.result.low ?? 0)} locale={locale} className="mb-1 text-ink-soft" />
                {t.sim.and} <span className="num font-semibold">{formatMoney(Number(simulation.result.high ?? 0), locale)}</span>
                <AmountWords amount={Number(simulation.result.high ?? 0)} locale={locale} className="text-ink-soft" />
              </p>
            )}

            <Field label={t.requests.housingType}>
              <select id="nr-type" name="housing_type" required defaultValue={simulation?.housing_type ?? offer?.housing_type ?? model?.housing_type ?? 'maison'} className={inputCls}>
                {HOUSING_TYPES.map((x) => (
                  <option key={x} value={x}>
                    {t.requests.types[x]}
                  </option>
                ))}
              </select>
            </Field>
            {governorateField}
            <Field label={t.requests.area} optional={t.common.optional} hint={t.projects.areaHint}>
              <input
                id="nr-area"
                name="desired_area_m2"
                inputMode="decimal"
                dir="ltr"
                placeholder="120"
                defaultValue={simulation ? decimal(simulation.area_m2) : offer?.area_m2 ? decimal(offer.area_m2) : model ? decimal(model.area_m2) : ''}
                className={inputCls}
              />
            </Field>
            {/* «اقتصادي / متوسّط / رفيع» لم يعد يُسأل عنه المواطن (18/11/2026). عرضٌ له مستوى يحمله إلى المطلب بلا سؤال */}
            {offer?.finishing_level_code && <input type="hidden" name="finishing_level_code" value={offer.finishing_level_code} />}
            {budgetField}
            {descriptionField}
            {submit(w.depositConstruction)}
          </form>
        </Card>
      )}

      {kind === 'cloture' && (
        <Card>
          <form action={depositRequestAction} className="grid gap-4 sm:grid-cols-2">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="work_kind" value="cloture" />
            <Field label={w.linearMeters} hint={w.lengthHint}>
              <input id="nr-ml" name="linear_meters" type="number" dir="ltr" required min={CLOTURE_LENGTH.min} max={CLOTURE_LENGTH.max} step="any" defaultValue={ml ? String(ml) : ''} className={inputCls} />
            </Field>
            {governorateField}
            {budgetField}
            {descriptionField}
            {submit(w.depositCloture)}
          </form>
        </Card>
      )}

      {kind === 'amenagement' && (
        <Card>
          <form action={depositRequestAction} className="grid gap-4 sm:grid-cols-2">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="work_kind" value="amenagement" />
            <Field label={w.space}>
              <select id="nr-space" name="space_kind" required defaultValue={space} className={inputCls}>
                {SPACE_KINDS.map((x) => (
                  <option key={x} value={x}>
                    {w.spaces[x]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={w.surface}>
              <input id="nr-surface" name="desired_area_m2" type="number" dir="ltr" required min={AMENAGEMENT_AREA.min} max={AMENAGEMENT_AREA.max} step="any" defaultValue={surface ? String(surface) : ''} className={inputCls} />
            </Field>
            {governorateField}
            {budgetField}
            {descriptionField}
            {submit(w.depositAmenagement)}
          </form>
        </Card>
      )}

      {/* ── على البلان: عمارة، مصنع، توسعة، بناء موجود ── */}
      {planKind && (
        <Card>
          <form action={depositRequestAction} className="grid gap-4 sm:grid-cols-2">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="work_kind" value={planKind} />
            <p className="text-sm leading-6 text-ink-soft sm:col-span-2">{w.planKindHints[planKind]}</p>
            {governorateField}
            <Field label={w.city} hint={w.cityHint} optional={t.common.optional}>
              <input id="nr-city" name="city" maxLength={120} defaultValue={sp.ville ?? ''} className={inputCls} />
            </Field>
            <Field label={w.areaApprox} optional={t.common.optional}>
              <input id="nr-area" name="desired_area_m2" inputMode="decimal" dir="ltr" defaultValue={surface ? decimal(surface) : ''} className={`${inputCls} num`} />
            </Field>
            {asksFloors(planKind) && (
              <Field label={w.floors} hint={w.floorsHint} optional={t.common.optional}>
                <input id="nr-floors" name="floors" type="number" min={1} max={50} dir="ltr" defaultValue={Number.isFinite(floorsIn) ? String(floorsIn) : ''} className={`${inputCls} num`} />
              </Field>
            )}
            {budgetField}
            <fieldset className="sm:col-span-2">
              <legend className="mb-2 text-sm font-semibold text-ink">{w.hasPlan}</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {(['oui', 'non'] as const).map((v) => (
                  <label key={v} className="flex items-center gap-3 rounded-xl border border-line p-3 has-[:checked]:border-brand has-[:checked]:bg-brand-soft">
                    <input type="radio" name="has_plan" value={v} required defaultChecked={planAnswer === v} className="accent-brand" />
                    <span className="text-sm font-semibold">{v === 'oui' ? w.planYes : w.planNo}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <Field label={w.planFile} hint={w.planFileHint} optional={t.common.optional}>
              <input id="nr-plan" name="plan_file" type="file" accept="application/pdf,image/jpeg,image/png" className={inputCls} />
            </Field>
            <Field label={w.chooseArchitect} hint={w.chooseArchitectHint} optional={t.common.optional}>
              <select id="nr-architect" name="architect_id" defaultValue="" className={inputCls}>
                <option value="">{w.noArchitect}</option>
                {architects.map((a) => (
                  <option key={a.supplier_id} value={a.supplier_id}>
                    {a.company_name}
                  </option>
                ))}
              </select>
            </Field>
            <p className="text-sm sm:col-span-2">
              <Link href={`/${locale}/architectes`} target="_blank" className="font-semibold text-brand underline underline-offset-4">
                {w.seeArchitects}
              </Link>
            </p>
            {descriptionField}
            {submit(w.depositPlan)}
          </form>
        </Card>
      )}
    </>
  )
}
