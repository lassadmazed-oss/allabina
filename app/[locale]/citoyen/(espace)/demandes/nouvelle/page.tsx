import Link from 'next/link'
import { Card, Field, Flash, PageHeader, btnGhost, btnPrimary, inputCls } from '@/components/ui'
import { depositRequestAction } from '@/lib/actions/citizen-portal'
import { requireCitizen } from '@/lib/auth'
import { HOUSING_TYPES } from '@/lib/citizens'
import { formatMoney } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getFinishingLevels } from '@/lib/project-queries'
import { getGovernorates } from '@/lib/queries'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).citizens.newRequest }
}

type Simulation = { id: string; housing_type: string; area_m2: number; finishing_level_code: string; result: { low?: number; high?: number } }

/**
 * «Déposer une demande» (§12.1). إن جاء المواطن من محاكاة محفوظة، يُملأ
 * النموذج منها وتُرفق بالمطلب: فريق اللَّبنة يرى ما حسبه.
 */
export default async function NewRequestPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ simulation?: string; offre?: string; modele?: string; ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireCitizen(locale)
  const base = `/${locale}/citoyen`

  const simulationId = sp.simulation && isUuid(sp.simulation) ? sp.simulation : null
  const offerId = sp.offre && isUuid(sp.offre) ? sp.offre : null
  const modelId = sp.modele && isUuid(sp.modele) ? sp.modele : null
  const [{ data: citizen }, governorates, levels, { data: simulationData }, { data: offerData }, { data: modelData }] = await Promise.all([
    sb().from('citizens').select('governorate_code').eq('id', session.citizenId).maybeSingle(),
    getGovernorates(),
    getFinishingLevels(),
    simulationId
      ? // محاكاته هو: محاكاة غيره لا تُقرأ ولو كُتب معرّفها في العنوان
        sb().from('housing_simulations').select('id, housing_type, area_m2, finishing_level_code, result').eq('id', simulationId).eq('citizen_id', session.citizenId).maybeSingle()
      : Promise.resolve({ data: null }),
    offerId
      ? sb().from('housing_offers').select('id, title_ar, title_fr, housing_type, governorate_code, area_m2, finishing_level_code').eq('id', offerId).eq('status', 'published').maybeSingle()
      : Promise.resolve({ data: null }),
    modelId ? sb().from('house_models').select('id, title_ar, title_fr, housing_type, area_m2').eq('id', modelId).eq('status', 'published').maybeSingle() : Promise.resolve({ data: null }),
  ])
  const model = modelData as { id: string; title_ar: string; title_fr: string; housing_type: string; area_m2: number } | null
  const simulation = simulationData as Simulation | null
  const offer = offerData as { id: string; title_ar: string; title_fr: string; housing_type: string; governorate_code: string; area_m2: number | null; finishing_level_code: string | null } | null

  return (
    <>
      <PageHeader
        title={t.citizens.newRequest}
        lede={t.space.requestNewLede}
        action={
          <Link href={base} className={btnGhost}>
            {t.common.back}
          </Link>
        }
      />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <Card>
        <form action={depositRequestAction} className="grid gap-4 sm:grid-cols-2">
          <input type="hidden" name="locale" value={locale} />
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
              <span className="num font-semibold">{formatMoney(Number(simulation.result.low ?? 0), locale)}</span> {t.sim.and}{' '}
              <span className="num font-semibold">{formatMoney(Number(simulation.result.high ?? 0), locale)}</span>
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
          <Field label={t.requests.governorate}>
            <select id="nr-gov" name="governorate_code" required defaultValue={offer?.governorate_code ?? citizen?.governorate_code ?? ''} className={inputCls}>
              {governorates.map((g) => (
                <option key={g.code} value={g.code}>
                  {nameOf(locale, g)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t.requests.area} optional={t.common.optional} hint={t.projects.areaHint}>
            <input
              id="nr-area"
              name="desired_area_m2"
              inputMode="decimal"
              dir="ltr"
              placeholder="120"
              defaultValue={simulation ? String(Number(simulation.area_m2)).replace('.', ',') : offer?.area_m2 ? String(Number(offer.area_m2)).replace('.', ',') : model ? String(Number(model.area_m2)).replace('.', ',') : ''}
              className={inputCls}
            />
          </Field>
          <Field label={t.requests.level} optional={t.common.optional}>
            <select id="nr-level" name="finishing_level_code" defaultValue={simulation?.finishing_level_code ?? offer?.finishing_level_code ?? ''} className={inputCls}>
              <option value="">—</option>
              {levels.map((l) => (
                <option key={l.code} value={l.code}>
                  {nameOf(locale, l)}
                </option>
              ))}
            </select>
          </Field>
          <div className="sm:col-span-2">
            <Field label={t.requests.description} optional={t.common.optional}>
              <textarea id="nr-description" name="description" rows={4} maxLength={1000} className={inputCls} />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <button type="submit" className={btnPrimary}>
              {t.space.submitRequest}
            </button>
          </div>
        </form>
      </Card>
    </>
  )
}
