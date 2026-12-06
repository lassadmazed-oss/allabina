import Link from 'next/link'
import HasibaForm from '@/components/HasibaForm'
import Icon, { type IconName } from '@/components/Icon'
import JourneySteps from '@/components/JourneySteps'
import PublicHeader from '@/components/PublicHeader'
import StepForm, { QuickChips } from '@/components/StepForm'
import { Card, Field, btnGold, btnPrimary } from '@/components/ui'
import { isFaster, isSameCost, pickMethod } from '@/lib/construction'
import { formatPercent, formatQuantity } from '@/lib/format'
import { choicesFromRecord, wilayaChoices } from '@/lib/hasiba'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { journeySteps } from '@/lib/journey'
import { publicGovernorates, publicHasiba, publicMethods, publicSimulatorConfig } from '@/lib/public-cache'
import { pageSeo } from '@/lib/seo'
import { readyStages } from '@/lib/simulator-data'
import { AMENAGEMENT_AREA, CLOTURE_LENGTH, SPACE_KINDS, WORK_KINDS, isWorkKind, type WorkKind } from '@/lib/work-kinds'

/**
 * نسخة مخبّأة على الـ CDN لنموذج المحاكي الأولي (?kind=construction|cloture|amenagement) للزائر بلا جلسة.
 * الـmiddleware يبعث الطلب لهنا بلا تغيير العنوان في المتصفّح، فتهبط سرعة الاستجابة من >1.4ث إلى ~100ms.
 * عند الضغط على «احسب» (معطيات إضافية في العنوان) يمرّ الطلب لـ/simulateur/page.tsx كالعادة.
 */
export const revalidate = 300
export const dynamicParams = false

export function generateStaticParams() {
  return WORK_KINDS.map((kind) => ({ kind }))
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string; kind: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/simulateur', t), title: t.sim.title }
}

const KIND_ICONS: Record<WorkKind, IconName> = { construction: 'home', cloture: 'bricks', amenagement: 'store' }
const LENGTH_PRESETS = [20, 40, 60, 100, 150, 200, 380]

export default async function CachedSimulatorForm({ params }: { params: Promise<{ locale: string; kind: string }> }) {
  const { locale: rawLocale, kind: rawKind } = await params
  const locale = toLocale(rawLocale)
  const kind: WorkKind = isWorkKind(rawKind) ? rawKind : 'construction'
  const t = getDict(locale)
  const w = t.works
  const j = t.journey
  const [config, methods, hasiba, governorates] = await Promise.all([publicSimulatorConfig(), publicMethods(), publicHasiba(), publicGovernorates()])

  const open = config.settings.published
  const smart = hasiba.enabled
  const stages = readyStages(config, open, hasiba)
  const path = `/${locale}/simulateur`
  const start = `/${locale}/commencer`
  const method = pickMethod(methods, '')?.code ?? ''
  const stage = stages[stages.length - 1]
  const wide = kind === 'construction' && stages.length > 0 && smart

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} path="/simulateur" />

      <main className={`mx-auto max-w-3xl px-4 py-5 sm:py-10 ${wide ? 'lg:max-w-6xl' : ''}`}>
        <h1 className="display text-2xl font-extrabold text-brand sm:text-3xl">{t.sim.title}</h1>
        <JourneySteps id="sim-steps" t={t} steps={journeySteps(kind)} current="data" hrefs={{ project: start, data: null }} />

        <section id="sim-form" className="mt-4 scroll-mt-20">
          <h2 className="display mb-3 flex items-center gap-2 text-lg font-bold text-brand">
            <Icon name={KIND_ICONS[kind]} className="size-6" />
            {w.kinds[kind]}
          </h2>

          {kind === 'construction' &&
            (stages.length === 0 ? (
              <Card title={t.sim.closedTitle}>
                <p className="text-sm text-muted">{t.sim.closedBody}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Link href={`/${locale}/citoyen/entrer?next=${encodeURIComponent(`/${locale}/citoyen/demandes/nouvelle?travaux=construction`)}`} className={btnPrimary}>
                    {t.space.deposit}
                  </Link>
                </div>
              </Card>
            ) : (
              <HasibaForm
                locale={locale}
                action={`${path}#sim-steps`}
                params={hasiba.params}
                vatRate={config.settings.vat_rate}
                taxMode={config.settings.tax_mode}
                initial={{
                  ...choicesFromRecord({}, hasiba.params),
                  type: 'maison',
                  area: 120,
                  floors: 1,
                  method,
                  stage,
                }}
                governorates={wilayaChoices(governorates).map((g) => ({ code: g.code, name: nameOf(locale, g) }))}
                methods={methods.map((x) => ({
                  code: x.code,
                  name: nameOf(locale, x),
                  summary: (locale === 'fr' ? x.summary_fr : x.summary_ar) ?? '',
                  badge: x.discount_rate > 0 ? null : isSameCost(x) ? (isFaster(x) ? 'same_faster' : 'same') : null,
                  cheaper: x.discount_rate > 0 ? `${t.build.cheaper} ${formatPercent(x.discount_rate)}` : null,
                }))}
                stages={stages}
                text={{
                  h: t.hasiba,
                  types: t.requests.types,
                  stages: t.sim.stages,
                  wizard: j.wizard,
                  squareMeters: t.projects.squareMeters,
                  floorGround: t.sim.floorGround,
                  floorPlus: t.sim.floorPlus,
                  taxHt: t.sim.taxHt,
                  taxTtc: t.sim.taxTtc,
                  vatRate: t.sim.vatRate,
                  methodTitle: t.build.label,
                  sameCost: t.build.sameCost,
                  faster: t.build.faster,
                }}
              />
            ))}

          {kind === 'cloture' && (
            <form method="get" action={`${path}#sim-steps`} className="grid gap-4">
              <input type="hidden" name="kind" value="cloture" />
              <div className="wiz-shell rounded-3xl border border-line bg-surface p-5 shadow-[var(--shadow-sm)] sm:p-7">
                <Field label={w.length}>
                  <input
                    id="sim-ml"
                    name="ml"
                    type="number"
                    dir="ltr"
                    required
                    min={CLOTURE_LENGTH.min}
                    max={CLOTURE_LENGTH.max}
                    step="any"
                    list="sim-ml-presets"
                    defaultValue="100"
                    className="ui-input num text-lg font-bold"
                  />
                  <datalist id="sim-ml-presets">
                    {LENGTH_PRESETS.map((n) => (
                      <option key={n} value={n} />
                    ))}
                  </datalist>
                </Field>
                <QuickChips
                  targetId="sim-ml"
                  options={LENGTH_PRESETS.map((n) => ({ value: String(n), label: `${formatQuantity(n)} ${w.mlUnit}` }))}
                />
                <div className="mt-6 flex justify-end border-t border-line pt-5">
                  <button type="submit" className={`${btnGold} min-h-12 w-full gap-2 px-6 text-base sm:w-auto`}>
                    {t.sim.calculate}
                    <Icon name="chevron" className="size-4 rtl:-scale-x-100" />
                  </button>
                </div>
              </div>
            </form>
          )}

          {kind === 'amenagement' && (
            <form method="get" action={`${path}#sim-steps`} className="grid gap-4">
              <input type="hidden" name="kind" value="amenagement" />
              <StepForm
                steps={[
                  { id: 'space', label: j.wizard.stepSpace, required: ['espace'] },
                  { id: 'surface', label: j.wizard.stepSurface, required: ['surface'] },
                ]}
                labels={{ back: j.wizard.back, next: j.wizard.next, skip: j.wizard.skip, submit: t.sim.calculate }}
                cancelHref={start}
                cancelLabel={j.otherProject}
              >
                <fieldset className="grid gap-3">
                  <legend className="display text-xl font-extrabold text-ink">{w.space}</legend>
                  <div id="sim-spaces" className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {SPACE_KINDS.map((x, i) => (
                      <label key={x} className="sim-choice sim-choice-card justify-between">
                        <input type="radio" name="espace" value={x} required defaultChecked={i === 0} className="sr-only" />
                        <span>{w.spaces[x]}</span>
                        <span className="sim-tick" aria-hidden="true">
                          <Icon name="check" className="size-3.5" />
                        </span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <div className="grid gap-3">
                  <h3 className="display text-xl font-extrabold text-ink">{w.surface}</h3>
                  <input
                    id="sim-surface"
                    name="surface"
                    type="number"
                    dir="ltr"
                    required
                    min={AMENAGEMENT_AREA.min}
                    max={AMENAGEMENT_AREA.max}
                    step="any"
                    aria-label={w.surface}
                    defaultValue="100"
                    className="ui-input num text-lg font-bold"
                  />
                  <QuickChips
                    targetId="sim-surface"
                    options={[40, 80, 120, 200, 350].map((n) => ({ value: String(n), label: `${formatQuantity(n)} ${t.projects.squareMeters}` }))}
                  />
                </div>
              </StepForm>
            </form>
          )}
        </section>
      </main>
    </div>
  )
}
