import Link from 'next/link'
import Icon, { type IconName } from '@/components/Icon'
import PublicHeader from '@/components/PublicHeader'
import { Banner, Card, Field, Flash, btnGhost, btnGold, btnPrimary, inputCls } from '@/components/ui'
import { saveBoardAction } from '@/lib/actions/board'
import { saveSimulationAction } from '@/lib/actions/citizen-portal'
import { getSession } from '@/lib/auth'
import { pickMethod } from '@/lib/construction'
import { getConstructionMethods } from '@/lib/construction-queries'
import { formatMoney, formatPercent, formatQuantity, ltr, parseDecimal } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { AREA_MAX, AREA_MIN, FLOORS_MAX, HOUSING_TYPES, STAGE_PARTS, isStage } from '@/lib/simulator'
import { choicesFrom, getSimulatorConfig, readyStages, runSimulation } from '@/lib/simulator-data'
import { AMENAGEMENT_AREA, CLOTURE_LENGTH, SPACE_KINDS, WORK_KINDS, clotureCost, isSpaceKind, isWorkKind, type WorkKind } from '@/lib/work-kinds'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).sim.title }
}

const one = (v: string | string[] | undefined): string => (typeof v === 'string' ? v : '')

const choiceCls =
  'flex cursor-pointer items-center gap-2 rounded-xl border border-line-strong bg-surface px-4 py-3 text-sm font-semibold text-ink transition has-[:checked]:border-brand has-[:checked]:bg-brand-soft has-[:checked]:text-brand'

/** اختيار صغير: عدّة اختيارات في سطر واحد (نوع السكن، الطوابق) */
const chipCls =
  'flex cursor-pointer items-center gap-2 rounded-full border border-line-strong bg-surface px-3.5 py-2 text-sm font-semibold text-ink transition has-[:checked]:border-brand has-[:checked]:bg-brand-soft has-[:checked]:text-brand'

const AREA_PRESETS = [50, 80, 100, 120, 150, 200, 250, 300]
const KIND_ICONS: Record<WorkKind, IconName> = { construction: 'home', cloture: 'bricks', amenagement: 'store' }
/** الأمتار المقترحة للسور: من سور صغير إلى «380 متراً» مثال صاحب المشروع */
const LENGTH_PRESETS = [20, 40, 60, 100, 150, 200, 380]

/**
 * المحاكي (§6) — شاشة بشاشة: «كلّ بوطون نزلو عليه يهزّنا لانترفاس أخرى، مش لازمني نهبط لوطة باش
 * نفهم شنوّة اللي صار … الكو يهزّني للريزلتا، والريزلتا تهزّني لريزلتا أخرى» (صاحب المشروع، 20/11/2026).
 *
 *   1. النوع: بناء دار · سور · تهيئة محلّ («هم حاجتين مهمّين برشا: السور والأميناجمون»).
 *   2. المعطيات: نموذج النوع وحده.
 *   3. النتيجة: في أعلى الشاشة، والنموذج لا يُعاد عرضه («عدّل المعطيات» يرجع إليه).
 *   4. ما بعدها: الاختيارات، المعماري، أو المطلب.
 *
 * الدار كما كانت: أشغال كبرى ونصف جاهز، و«تشطيب كامل» من اختيارات صاحبها. السور بالمتر الطولي
 * (ثمنه من الإدارة؛ صفر = لا رقم). التهيئة بلا أشغال كبرى: كلفتها اختياراته، ومعه المعماري الداخلي.
 * كلّ شيء في العنوان (GET) ويُحسب على الخادم: النتيجة تُقرأ، تُعاد، وتُشارَك.
 *
 * «Le résultat du simulateur est indicatif» (§6.3): يُعرض مدىً، ومعه التنبيه.
 */
export default async function SimulatorPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const w = t.works
  const [session, config, methods] = await Promise.all([getSession(), getSimulatorConfig(), getConstructionMethods()])

  // من يدير الإعدادات يعاين قبل النشر؛ غيره لا يرى رقماً قبله
  const preview = !config.settings.published && session?.kind === 'staff' && session.permissions.has('rates.manage')
  const open = config.settings.published || preview
  const stages = readyStages(config, open)
  const options = config.options.filter((o) => o.is_active && o.amount > 0)
  const path = `/${locale}/simulateur`
  const citizen = session?.kind === 'citizen'

  // النوع: ما في العنوان؛ وروابط قديمة (?type=…، ?method=bloc) تعني الدار
  const legacy = ['type', 'area', 'floors', 'stage', 'method'].some((k) => one(sp[k]) !== '')
  const kind: WorkKind | null = isWorkKind(one(sp.kind)) ? (one(sp.kind) as WorkKind) : legacy ? 'construction' : null
  const editing = one(sp.edit) === '1'

  // ── الدار
  const asked = kind === 'construction' && one(sp.area) !== ''
  const run = asked && stages.length > 0 ? await runSimulation({ type: sp.type, stage: sp.stage, area: sp.area, floors: sp.floors, choices: choicesFrom(sp), method: one(sp.method) }, preview) : null
  // الطريقة المعلَّمة في النموذج: ما حُسب به، أو ما في العنوان، أو التقليدي
  const method = (run?.ok ? run.method : pickMethod(methods, one(sp.method)))?.code ?? ''
  const type = (HOUSING_TYPES as readonly string[]).includes(one(sp.type)) ? one(sp.type) : 'maison'
  // بلا اختيار: أتمّ مرحلة — المجموع الكامل أوّل ما يُسأل عنه
  const asking = one(sp.stage)
  const stage = isStage(asking) && stages.includes(asking) ? asking : stages[stages.length - 1]
  const area = one(sp.area) || '120'
  // بعد الحساب نعرض ما حُسب فعلاً (الدوبلكس طابقان على الأقلّ)، لا ما كُتب في العنوان
  const floors = run?.ok ? String(run.input.floors) : one(sp.floors) || '1'

  // نفس المدخلات، لتُحفظ أو ليرجع إليها بعد الدخول أو ليعدّلها
  const query = new URLSearchParams()
  if (run?.ok) {
    query.set('kind', 'construction')
    query.set('type', run.type)
    query.set('area', String(run.input.area))
    query.set('floors', String(run.input.floors))
    query.set('stage', run.stage)
    if (run.method) query.set('method', run.method.code)
    for (const [code, value] of Object.entries(run.input.choices)) query.set(`opt_${code}`, String(value))
  }
  const back = `${path}?${query.toString()}`
  const floorLabel = (n: number) => (n === 1 ? t.sim.floorGround : `${t.sim.floorPlus} ${n - 1}`)

  // ── السور: الطول بالمتر الطولي × ثمن المتر (من الإدارة، ومنشوراً)
  const lengthRaw = one(sp.ml)
  const lengthValue = lengthRaw ? parseDecimal(lengthRaw) : null
  const lengthOk = lengthValue !== null && lengthValue >= CLOTURE_LENGTH.min && lengthValue <= CLOTURE_LENGTH.max
  const clotureRate = open ? config.cloture_ml_rate : 0
  const clotureTotal = lengthOk ? clotureCost(lengthValue, clotureRate) : null

  // ── التهيئة: نوع المحلّ والمساحة — بلا رقم: كلفتها اختياراته
  const space = isSpaceKind(one(sp.espace)) ? one(sp.espace) : ''
  const surfaceRaw = one(sp.surface)
  const surfaceValue = surfaceRaw ? parseDecimal(surfaceRaw) : null
  const surfaceOk = surfaceValue !== null && surfaceValue >= AMENAGEMENT_AREA.min && surfaceValue <= AMENAGEMENT_AREA.max

  const done = (kind === 'construction' && !!run?.ok) || (kind === 'cloture' && lengthOk) || (kind === 'amenagement' && !!space && surfaceOk)
  const view: 'kinds' | 'form' | 'result' = kind === null ? 'kinds' : done && !editing ? 'result' : 'form'
  // مدخلات غير صالحة: الرجوع إلى النموذج بتنبيه، لا نتيجة فارغة
  const invalid = !editing && ((kind === 'cloture' && lengthRaw !== '' && !lengthOk) || (kind === 'amenagement' && (surfaceRaw !== '' || one(sp.espace) !== '') && !(space && surfaceOk)))

  const kindQuery =
    kind === 'cloture' && lengthOk
      ? `kind=cloture&ml=${lengthValue}`
      : kind === 'amenagement' && space && surfaceOk
        ? `kind=amenagement&espace=${space}&surface=${surfaceValue}`
        : kind === 'construction'
          ? query.toString()
          : `kind=${kind ?? ''}`
  const editHref = `${path}?${kindQuery}&edit=1#sim-steps`
  // المطلب بنفس المعطيات؛ ومن لم يدخل يمرّ بالتسجيل ثمّ يصل إليه
  const requestHref = (q: string) => `/${locale}/citoyen/demandes/nouvelle?${q}`
  const viaSignup = (target: string) => `/${locale}/citoyen/inscription?next=${encodeURIComponent(target)}`

  const steps = kind === 'cloture' ? (['kind', 'data', 'result'] as const) : (['kind', 'data', 'result', 'next'] as const)
  const currentStep = view === 'kinds' ? 'kind' : view === 'form' ? 'data' : 'result'

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} session={session} path="/simulateur" />

      <main className="mx-auto max-w-3xl px-4 py-5 sm:py-10">
        <h1 className="display text-2xl font-extrabold text-brand sm:text-3xl">{t.sim.title}</h1>
        <Flash ok={one(sp.ok)} err={one(sp.err)} t={t} />
        {preview && (
          <div className="mt-3">
            <Banner tone="warn">{t.sim.previewNote}</Banner>
          </div>
        )}

        {/* أين هو: النوع › المعطيات › النتيجة › الاختيارات — وما سبق يُرجع إليه بضغطة */}
        {kind !== null && (
          <ol id="sim-steps" className="mt-3 flex scroll-mt-20 flex-wrap items-center gap-1.5 text-xs font-semibold">
            {steps.map((s, i) => {
              const on = s === currentStep
              const href = s === 'kind' ? path : s === 'data' && view === 'result' ? editHref : null
              const body = (
                <>
                  <span className="num">{ltr(String(i + 1))}</span> {w.steps[s]}
                </>
              )
              const cls = `inline-flex min-h-8 items-center gap-1 rounded-full border px-3 ${on ? 'border-brand bg-brand text-white' : 'border-line bg-surface text-muted'}`
              return (
                <li key={s} aria-current={on ? 'step' : undefined}>
                  {href ? (
                    <Link href={href} className={`${cls} hover:border-brand hover:text-brand`}>
                      {body}
                    </Link>
                  ) : (
                    <span className={cls}>{body}</span>
                  )}
                </li>
              )
            })}
          </ol>
        )}

        {/* ── 1. النوع ── */}
        {view === 'kinds' && (
          <section id="sim-kinds" className="mt-4">
            <h2 className="display text-lg font-bold text-brand">{w.chooseTitle}</h2>
            <p className="mt-1 text-sm text-muted">{w.chooseLede}</p>
            <ul className="mt-4 grid gap-3">
              {WORK_KINDS.map((k) => (
                <li key={k}>
                  <Link href={`${path}?kind=${k}#sim-steps`} className="flex items-center gap-4 rounded-2xl border border-line bg-surface p-4 transition hover:border-brand sm:p-5">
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
          </section>
        )}

        {/* ── 2. المعطيات ── */}
        {view === 'form' && (
          <section id="sim-form" className="mt-4 scroll-mt-20">
            <h2 className="display mb-3 flex items-center gap-2 text-lg font-bold text-brand">
              <Icon name={KIND_ICONS[kind!]} className="size-6" />
              {w.kinds[kind!]}
            </h2>
            {(invalid || (run && !run.ok)) && (
              <div className="mb-3">
                <Banner tone="bad">{run && !run.ok && run.reason === 'unpublished' ? t.err.simulator_closed : t.err.simulator_invalid}</Banner>
              </div>
            )}

            {kind === 'construction' &&
              (stages.length === 0 ? (
                <Card title={t.sim.closedTitle}>
                  <p className="text-sm text-muted">{t.sim.closedBody}</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Link href={citizen ? requestHref('travaux=construction') : viaSignup(requestHref('travaux=construction'))} className={btnPrimary}>
                      {t.space.deposit}
                    </Link>
                  </div>
                </Card>
              ) : (
                <form method="get" action={`${path}#sim-steps`} className="grid gap-4">
                  <input type="hidden" name="kind" value="construction" />
                  <Card title={`1 · ${t.sim.step1}`}>
                    <div className="flex flex-wrap gap-2">
                      {HOUSING_TYPES.map((x) => (
                        <label key={x} className={chipCls}>
                          <input type="radio" name="type" value={x} defaultChecked={x === type} className="accent-brand" />
                          {t.requests.types[x]}
                        </label>
                      ))}
                    </div>
                  </Card>

                  <Card title={`2 · ${t.sim.step2}`}>
                    <div className="grid gap-4">
                      <Field label={t.sim.area} hint={t.sim.areaHint}>
                        <input id="sim-area" name="area" type="number" dir="ltr" required min={AREA_MIN} max={AREA_MAX} step="any" list="sim-area-presets" defaultValue={area} className={inputCls} />
                        <datalist id="sim-area-presets">
                          {AREA_PRESETS.map((n) => (
                            <option key={n} value={n} />
                          ))}
                        </datalist>
                      </Field>
                      {/* العمارات والمشاريع الكبرى: الحدّ الأقصى يُقال، فلا يكتشفه الباعث العقاري برسالة خطأ */}
                      <p className="-mt-2 text-xs text-muted">
                        {t.sim.areaBig} <span className="num font-semibold text-ink-soft">{formatQuantity(AREA_MAX)}</span> {t.projects.squareMeters}.
                      </p>
                      <fieldset id="sim-floors">
                        <legend className="mb-1.5 text-sm font-semibold text-ink">{t.sim.floors}</legend>
                        <div className="flex flex-wrap gap-2">
                          {Array.from({ length: FLOORS_MAX }, (_, i) => i + 1).map((n) => (
                            <label key={n} className={chipCls}>
                              <input type="radio" name="floors" value={n} defaultChecked={String(n) === floors} className="accent-brand" />
                              <span className="num">{floorLabel(n)}</span>
                            </label>
                          ))}
                        </div>
                        <p className="mt-1.5 text-xs text-muted">{t.sim.floorsHint}</p>
                      </fieldset>
                    </div>
                  </Card>

                  {/* «عندنا زوز طرق في البناء»: التقليدي والبلوك — والبلوك أقلّ بالنسبة المكتوبة في اللوحة */}
                  <Card title={`3 · ${t.build.label}`}>
                    <div id="sim-methods" className="grid gap-2">
                      {methods.map((x) => (
                        <label key={x.code} className={`${choiceCls} items-start`}>
                          <input type="radio" name="method" value={x.code} defaultChecked={x.code === method} className="mt-1 accent-brand" />
                          <span>
                            <span className="block">
                              {nameOf(locale, x)}
                              {x.discount_rate > 0 && (
                                <span className="ms-2 rounded-full bg-gold-soft px-2 py-0.5 text-[11px] font-bold text-gold">
                                  {t.build.cheaper} <span className="num">{formatPercent(x.discount_rate)}</span>
                                </span>
                              )}
                            </span>
                            <span className="mt-0.5 block text-xs font-normal text-muted">{locale === 'fr' ? x.summary_fr : x.summary_ar}</span>
                          </span>
                        </label>
                      ))}
                    </div>
                    <p className="mt-3 text-xs">
                      <Link href={`/${locale}/methodes`} className="font-semibold text-brand underline underline-offset-4">
                        {t.build.compare}
                      </Link>
                    </p>
                  </Card>

                  <Card title={`4 · ${t.sim.step3}`}>
                    <div className="grid gap-2">
                      {stages.map((x) => (
                        <label key={x} className={`${choiceCls} items-start`}>
                          <input type="radio" name="stage" value={x} defaultChecked={x === stage} className="mt-1 accent-brand" />
                          <span>
                            <span className="block">{t.sim.stages[x].name}</span>
                            <span className="mt-0.5 block text-xs font-normal text-muted">{t.sim.stages[x].hint}</span>
                          </span>
                        </label>
                      ))}
                    </div>
                    <p className="mt-3 text-xs font-semibold text-ink-soft">{t.sim.laborIncluded}</p>
                  </Card>

                  {options.length > 0 && (
                    <Card title={`5 · ${t.sim.step4}`}>
                      <div className="grid gap-3 sm:grid-cols-2">
                        {options.map((o) =>
                          o.input === 'count' ? (
                            <Field key={o.code} label={nameOf(locale, o)} hint={`${t.sim.includedNote} ${formatQuantity(o.included)}`}>
                              <input
                                id={`sim-${o.code}`}
                                name={`opt_${o.code}`}
                                type="number"
                                dir="ltr"
                                min={0}
                                max={o.max_count}
                                step={1}
                                defaultValue={one(sp[`opt_${o.code}`]) || String(o.included)}
                                className={inputCls}
                              />
                            </Field>
                          ) : (
                            <label key={o.code} className={`${choiceCls} self-end`}>
                              <input type="checkbox" name={`opt_${o.code}`} defaultChecked={one(sp[`opt_${o.code}`]) !== ''} className="accent-brand" />
                              {nameOf(locale, o)}
                            </label>
                          )
                        )}
                      </div>
                    </Card>
                  )}

                  <button type="submit" className={`${btnGold} min-h-12 w-full text-base sm:w-auto`}>
                    {t.sim.calculate}
                  </button>
                </form>
              ))}

            {kind === 'cloture' && (
              <form method="get" action={`${path}#sim-steps`} className="grid gap-4">
                <input type="hidden" name="kind" value="cloture" />
                <Card>
                  <Field label={w.length} hint={w.lengthHint}>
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
                      defaultValue={lengthRaw || '100'}
                      className={inputCls}
                    />
                    <datalist id="sim-ml-presets">
                      {LENGTH_PRESETS.map((n) => (
                        <option key={n} value={n} />
                      ))}
                    </datalist>
                  </Field>
                </Card>
                <button type="submit" className={`${btnGold} min-h-12 w-full text-base sm:w-auto`}>
                  {t.sim.calculate}
                </button>
              </form>
            )}

            {kind === 'amenagement' && (
              <form method="get" action={`${path}#sim-steps`} className="grid gap-4">
                <input type="hidden" name="kind" value="amenagement" />
                <Card title={`1 · ${w.space}`}>
                  <div id="sim-spaces" className="flex flex-wrap gap-2">
                    {SPACE_KINDS.map((x, i) => (
                      <label key={x} className={chipCls}>
                        <input type="radio" name="espace" value={x} required defaultChecked={space ? x === space : i === 0} className="accent-brand" />
                        {w.spaces[x]}
                      </label>
                    ))}
                  </div>
                </Card>
                <Card title={`2 · ${w.surface}`}>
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
                    defaultValue={surfaceRaw || '100'}
                    className={inputCls}
                  />
                </Card>
                <button type="submit" className={`${btnGold} min-h-12 w-full text-base sm:w-auto`}>
                  {t.sim.calculate}
                </button>
              </form>
            )}
          </section>
        )}

        {/* ── 3. النتيجة: في أعلى الشاشة ── */}
        {view === 'result' && (
          <section id="resultat" className="mt-4 grid scroll-mt-20 gap-4">
            {kind === 'construction' && run?.ok && (
              <Card title={t.sim.step5} className="border-gold-light">
                <p className="text-sm text-ink-soft">
                  {t.sim.project}: {t.requests.types[run.type]} · <span className="num">{formatQuantity(run.input.area)}</span> {t.projects.squareMeters} ·{' '}
                  <span className="num">{floorLabel(run.input.floors)}</span> · {t.sim.stages[run.stage].name}
                  {run.method && ` · ${nameOf(locale, run.method)}`}
                </p>

                <p className="mt-4 text-xs font-semibold text-muted">{t.sim.total}</p>
                <p id="sim-range" className="display mt-1 text-xl font-extrabold text-brand sm:text-2xl">
                  {t.sim.between} <span className="num">{formatMoney(run.result.low, locale)}</span> {t.sim.and}{' '}
                  <span className="num">{formatMoney(run.result.high, locale)}</span>
                </p>
                <p className="mt-1 text-xs text-muted">
                  {config.settings.tax_mode === 'ttc' ? t.sim.taxTtc : t.sim.taxHt} · {t.sim.perM2}: <span className="num font-semibold text-ink">{formatMoney(run.result.perM2, locale)}</span>
                </p>

                <p className="mt-1 text-xs font-semibold text-ink-soft">{t.sim.laborIncluded}</p>
                {run.method && run.saving > 0 && (
                  <p id="sim-saving" className="mt-3 rounded-xl border border-gold-light bg-gold-soft px-3 py-2 text-sm text-brand-deep">
                    <strong>{nameOf(locale, run.method)}</strong>: {t.build.cheaper} <span className="num font-bold">{formatPercent(run.method.discount_rate)}</span> — {t.build.saving}{' '}
                    <span className="num font-bold">{formatMoney(run.saving, locale)}</span>
                  </p>
                )}

                {/* «قبل ما يختار … ما نجّموش نحسبو له الكو الكلّي»: التشطيبات من اختياراته، والمجموع في «مشروعي» */}
                <div id="sim-finish" className="mt-4 rounded-xl border border-brand bg-brand-soft p-4">
                  <p className="display text-sm font-bold text-brand">{t.sim.finishTitle}</p>
                  <p className="mt-1 text-xs leading-6 text-ink-soft">{t.sim.finishBody}</p>
                  <p className="mt-1 text-xs leading-6 text-ink-soft">{t.sim.finishWhy}</p>
                  <div className="mt-3">
                    {citizen ? (
                      // داره كما حسبها هنا تُكتب في لوحته، ثمّ يُفتح الكاتالوج: لا يعيد كتابة شيء
                      <form action={saveBoardAction}>
                        <input type="hidden" name="locale" value={locale} />
                        <input type="hidden" name="housing_type" value={run.type} />
                        <input type="hidden" name="area_m2" value={String(run.input.area)} />
                        <input type="hidden" name="floors" value={String(run.input.floors)} />
                        {run.method && <input type="hidden" name="construction_method" value={run.method.code} />}
                        <input type="hidden" name="then" value="choix" />
                        <button type="submit" className={`${btnGold} min-h-12 w-full sm:w-auto`}>
                          {t.build.chooseFinishes}
                        </button>
                      </form>
                    ) : (
                      <Link href={`/${locale}/choix`} className={`${btnGold} min-h-12 w-full sm:w-auto`}>
                        {t.build.chooseFinishes}
                      </Link>
                    )}
                  </div>
                </div>

                {/* «نجّم نشوف لحدّ الأشغال الكبرى قدّاش تتكلّف لي»: المراحل الثلاث لنفس المشروع */}
                <div className="mt-4 border-t border-line pt-4">
                  <p className="text-xs font-semibold text-muted">{t.sim.ladderTitle}</p>
                  <ol id="sim-stages" className="mt-2 grid gap-2">
                    {run.result.stages
                      .filter((x) => stages.includes(x.stage))
                      .map((x) => (
                        <li key={x.stage} className={`rounded-xl border px-3 py-2.5 ${x.stage === run.stage ? 'border-gold bg-gold-soft' : 'border-line bg-surface'}`}>
                          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                            <span className="text-sm font-bold text-brand">
                              {t.sim.stages[x.stage].name}
                              {x.stage === run.stage && <span className="ms-2 rounded-full bg-brand px-2 py-0.5 text-[11px] font-semibold text-white">{t.sim.yourChoice}</span>}
                            </span>
                            <span className="text-sm font-semibold text-ink">
                              {t.sim.between} <span className="num">{formatMoney(x.low, locale)}</span> {t.sim.and} <span className="num">{formatMoney(x.high, locale)}</span>
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-muted">{t.sim.stages[x.stage].hint}</p>
                        </li>
                      ))}
                  </ol>
                </div>

                <p className="mt-4 text-xs font-semibold text-muted">{t.sim.detailTitle}</p>
                <dl className="mt-2 grid gap-1.5 text-sm">
                  {(
                    [
                      ['gros_oeuvre', t.sim.grosOeuvre, run.result.gros_oeuvre],
                      ['second_oeuvre', t.sim.secondOeuvre, run.result.second_oeuvre],
                      ['finitions', t.sim.finitions, run.result.finitions],
                      ['extras', t.sim.extras, run.result.extras],
                    ] as const
                  )
                    // القسم الذي لم تبلغه المرحلة لا يُعرض؛ والخيارات التكميلية تُعرض إن اختير منها شيء
                    .filter(([part, , amount]) => (part === 'extras' ? amount > 0 : (STAGE_PARTS[run.stage] as readonly string[]).includes(part)))
                    .map(([, label, amount]) => (
                      <div key={label} className="flex items-baseline justify-between gap-4">
                        <dt className="text-ink-soft">{label}</dt>
                        <dd className="num font-semibold">{formatMoney(amount, locale)}</dd>
                      </div>
                    ))}
                  <div className="mt-1 flex items-baseline justify-between gap-4 border-t border-line pt-2">
                    <dt className="font-bold text-brand">{t.sim.total}</dt>
                    <dd id="sim-total" className="num font-extrabold text-brand">
                      {formatMoney(run.result.total, locale)}
                    </dd>
                  </div>
                </dl>

                {run.result.optionLines.length > 0 && (
                  <div className="mt-4 border-t border-line pt-3">
                    <p className="text-xs font-semibold text-muted">{t.sim.optionsDetail}</p>
                    <ul className="mt-1 grid gap-1 text-sm">
                      {run.result.optionLines.map((line) => (
                        <li key={line.code} className="flex items-baseline justify-between gap-4">
                          <span className="text-ink-soft">
                            {nameOf(locale, line)}
                            {/* العدّاد: كم وحدة فوق المتضمَّنة */}
                            {line.input === 'count' && <span className="num ms-1 text-xs text-faint">{ltr(`+${line.quantity}`)}</span>}
                          </span>
                          <span className="num">{formatMoney(line.amount, locale)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <p className="mt-4 rounded-lg bg-surface-2 px-3 py-2 text-xs leading-6 text-ink-soft">{t.sim.disclaimer}</p>

                {/* ── «transmettre son projet à AL LABINA pour étude technique» (§6.3) ── */}
                <div className="mt-4">
                  {citizen ? (
                    <form action={saveSimulationAction} className="flex flex-wrap gap-2">
                      <input type="hidden" name="locale" value={locale} />
                      {[...query.entries()].map(([key, value]) => (
                        <input key={key} type="hidden" name={key} value={value} />
                      ))}
                      <button type="submit" name="then" value="request" className={btnPrimary}>
                        {t.sim.sendProject}
                      </button>
                      <button type="submit" name="then" value="" className={btnGhost}>
                        {t.sim.save}
                      </button>
                    </form>
                  ) : session ? (
                    <p className="text-xs text-muted">{t.sim.staffNote}</p>
                  ) : (
                    <>
                      <p className="mb-2 text-xs text-muted">{t.sim.loginToSave}</p>
                      <div className="flex flex-wrap gap-2">
                        <Link href={`/${locale}/citoyen/inscription?next=${encodeURIComponent(back)}`} className={btnPrimary}>
                          {t.home.citizenSignup}
                        </Link>
                        <Link href={`/${locale}/connexion?next=${encodeURIComponent(back)}`} className={btnGhost}>
                          {t.common.login}
                        </Link>
                      </div>
                    </>
                  )}
                </div>
              </Card>
            )}

            {kind === 'cloture' && lengthOk && (
              <Card title={w.clotureTotal} className="border-gold-light">
                <p className="text-sm text-ink-soft">
                  {w.kinds.cloture} · <span className="num">{formatQuantity(lengthValue)}</span> {w.mlUnit}
                </p>
                {clotureTotal !== null ? (
                  <>
                    <p id="sim-cloture-total" className="display mt-3 text-2xl font-extrabold text-brand">
                      <span className="num">{formatMoney(clotureTotal, locale)}</span>
                    </p>
                    <p className="mt-1 text-xs text-muted">
                      {config.settings.tax_mode === 'ttc' ? t.sim.taxTtc : t.sim.taxHt} · {w.perMl}: <span className="num font-semibold text-ink">{formatMoney(clotureRate, locale)}</span>
                    </p>
                    <p className="mt-3 rounded-lg bg-surface-2 px-3 py-2 text-xs leading-6 text-ink-soft">{w.clotureNote}</p>
                  </>
                ) : (
                  <p id="sim-cloture-norate" className="mt-3 rounded-xl border border-brand bg-brand-soft px-3 py-2.5 text-sm leading-7 text-ink">
                    {w.clotureNoRate}
                  </p>
                )}
                <div className="mt-4 flex flex-wrap gap-2">
                  {session && !citizen ? (
                    <p className="text-xs text-muted">{t.sim.staffNote}</p>
                  ) : (
                    <Link
                      href={citizen ? requestHref(`travaux=cloture&ml=${lengthValue}`) : viaSignup(requestHref(`travaux=cloture&ml=${lengthValue}`))}
                      className={`${btnGold} min-h-12 w-full sm:w-auto`}
                    >
                      {w.depositCloture}
                    </Link>
                  )}
                </div>
              </Card>
            )}

            {kind === 'amenagement' && space && surfaceOk && (
              <Card title={w.kinds.amenagement} className="border-gold-light">
                <p className="text-sm text-ink-soft">
                  {w.spaces[space as keyof typeof w.spaces]} · <span className="num">{formatQuantity(surfaceValue)}</span> {t.projects.squareMeters}
                </p>
                <p id="sim-amenagement" className="mt-3 rounded-xl border border-brand bg-brand-soft px-3 py-2.5 text-sm leading-7 text-ink">
                  {w.noStructure}
                </p>
                <div className="mt-4 grid gap-2 sm:flex sm:flex-wrap">
                  {citizen ? (
                    // المحلّ يُكتب في لوحته (تهيئة، بلا أشغال كبرى)، ثمّ يُفتح الكاتالوج
                    <form action={saveBoardAction} className="grid sm:block">
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="work_kind" value="amenagement" />
                      <input type="hidden" name="space_kind" value={space} />
                      <input type="hidden" name="housing_type" value="autre" />
                      <input type="hidden" name="area_m2" value={String(surfaceValue)} />
                      <input type="hidden" name="floors" value="1" />
                      <input type="hidden" name="then" value="choix" />
                      <button type="submit" className={`${btnGold} min-h-12 w-full sm:w-auto`}>
                        {w.chooseForShop}
                      </button>
                    </form>
                  ) : (
                    <Link href={`/${locale}/choix`} className={`${btnGold} min-h-12`}>
                      {w.chooseForShop}
                    </Link>
                  )}
                  <Link href={`/${locale}/architectes?type=interieur`} className={`${btnPrimary} min-h-12`}>
                    {w.interiorArchitect}
                  </Link>
                  <Link href={`/${locale}/architectes`} className={`${btnGhost} min-h-12`}>
                    {w.architect}
                  </Link>
                  {!(session && !citizen) && (
                    <Link
                      href={
                        citizen
                          ? requestHref(`travaux=amenagement&espace=${space}&surface=${surfaceValue}`)
                          : viaSignup(requestHref(`travaux=amenagement&espace=${space}&surface=${surfaceValue}`))
                      }
                      className={`${btnGhost} min-h-12`}
                    >
                      {w.depositAmenagement}
                    </Link>
                  )}
                </div>
              </Card>
            )}

            <div className="flex flex-wrap gap-2">
              <Link href={editHref} className={btnGhost}>
                {w.edit}
              </Link>
              <Link href={path} className={btnGhost}>
                {w.otherKind}
              </Link>
            </div>
          </section>
        )}
      </main>
    </div>
  )
}
