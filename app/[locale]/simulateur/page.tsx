import Link from 'next/link'
import PublicHeader from '@/components/PublicHeader'
import { Banner, Card, Field, Flash, btnGhost, btnGold, btnPrimary, inputCls } from '@/components/ui'
import { saveBoardAction } from '@/lib/actions/board'
import { saveSimulationAction } from '@/lib/actions/citizen-portal'
import { getSession } from '@/lib/auth'
import { pickMethod } from '@/lib/construction'
import { getConstructionMethods } from '@/lib/construction-queries'
import { formatMoney, formatPercent, formatQuantity, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { AREA_MAX, AREA_MIN, FLOORS_MAX, HOUSING_TYPES, STAGE_PARTS, isStage } from '@/lib/simulator'
import { choicesFrom, getSimulatorConfig, readyStages, runSimulation } from '@/lib/simulator-data'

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

/**
 * المحاكي (§6) — على صفحة واحدة: نوع السكن، المساحة والطوابق، طريقة البناء، ثمّ إلى أين
 * يصل البناء (أشغال كبرى · نصف جاهز). النتيجة تعرض المرحلتين معاً، وكلّ سعر فيها شاملٌ
 * الموادّ واليد العاملة. «تشطيب كامل» لا يُعرض: التشطيبات ثمنها من اختيارات صاحب الدار،
 * والنتيجة تأخذه إليها («اختر ما يدخل دارك») بمعطيات داره — المحاكي والاختيارات مربوطان. وتُحسب على الخادم من إعدادات اليوم. النموذج يُرسَل في العنوان (GET): النتيجة تُقرأ، تُعاد،
 * وتُشارَك، ولا شفرة في المتصفّح تحسب رقماً.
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
  const [session, config, methods] = await Promise.all([getSession(), getSimulatorConfig(), getConstructionMethods()])

  // من يدير الإعدادات يعاين قبل النشر؛ غيره لا يرى رقماً قبله
  const preview = !config.settings.published && session?.kind === 'staff' && session.permissions.has('rates.manage')
  const open = config.settings.published || preview
  const stages = readyStages(config, open)
  const options = config.options.filter((o) => o.is_active && o.amount > 0)
  const path = `/${locale}/simulateur`

  const asked = one(sp.area) !== ''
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
  // الخيارات لا تُعرض ما دامت بلا أثمان: النتيجة تأخذ رقم الخطوة التي تليها
  const resultStep = options.length > 0 ? 6 : 5

  // نفس المدخلات، لتُحفظ أو ليرجع إليها بعد الدخول
  const query = new URLSearchParams()
  if (run?.ok) {
    query.set('type', run.type)
    query.set('area', String(run.input.area))
    query.set('floors', String(run.input.floors))
    query.set('stage', run.stage)
    if (run.method) query.set('method', run.method.code)
    for (const [code, value] of Object.entries(run.input.choices)) query.set(`opt_${code}`, String(value))
  }
  const back = `${path}?${query.toString()}`
  const floorLabel = (n: number) => (n === 1 ? t.sim.floorGround : `${t.sim.floorPlus} ${n - 1}`)

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} session={session} path="/simulateur" />

      <main className="mx-auto max-w-5xl px-4 py-8 sm:py-10">
        <h1 className="display text-2xl font-extrabold text-brand sm:text-3xl">{t.sim.title}</h1>
        <p className="mt-1 mb-6 max-w-2xl text-sm text-muted">{t.sim.lede}</p>
        <Flash ok={one(sp.ok)} err={one(sp.err)} t={t} />
        {preview && (
          <div className="mb-4">
            <Banner tone="warn">{t.sim.previewNote}</Banner>
          </div>
        )}

        {stages.length === 0 ? (
          <Card title={t.sim.closedTitle}>
            <p className="text-sm text-muted">{t.sim.closedBody}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link href={session?.kind === 'citizen' ? `/${locale}/citoyen/demandes/nouvelle` : `/${locale}/citoyen/inscription`} className={btnPrimary}>
                {t.space.deposit}
              </Link>
            </div>
          </Card>
        ) : (
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
            <form method="get" action={path} className="grid gap-4">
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

              <div>
                <button type="submit" className={btnPrimary}>
                  {t.sim.calculate}
                </button>
              </div>
            </form>

            <div id="resultat" className="grid scroll-mt-4 gap-4">
              {run && !run.ok && <Banner tone="bad">{run.reason === 'unpublished' ? t.err.simulator_closed : t.err.simulator_invalid}</Banner>}

              <Card title={`${resultStep} · ${t.sim.step5}`} className={run?.ok ? 'border-gold-light' : ''}>
                {!run?.ok ? (
                  <p className="text-sm text-muted">{t.sim.lede}</p>
                ) : (
                  <>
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
                        {session?.kind === 'citizen' ? (
                          // داره كما حسبها هنا تُكتب في لوحته، ثمّ يُفتح الكاتالوج: لا يعيد كتابة شيء
                          <form action={saveBoardAction}>
                            <input type="hidden" name="locale" value={locale} />
                            <input type="hidden" name="housing_type" value={run.type} />
                            <input type="hidden" name="area_m2" value={String(run.input.area)} />
                            <input type="hidden" name="floors" value={String(run.input.floors)} />
                            {run.method && <input type="hidden" name="construction_method" value={run.method.code} />}
                            <input type="hidden" name="then" value="choix" />
                            <button type="submit" className={btnGold}>
                              {t.build.chooseFinishes}
                            </button>
                          </form>
                        ) : (
                          <Link href={`/${locale}/choix`} className={btnGold}>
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
                            <li
                              key={x.stage}
                              className={`rounded-xl border px-3 py-2.5 ${x.stage === run.stage ? 'border-gold bg-gold-soft' : 'border-line bg-surface'}`}
                            >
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
                      {session?.kind === 'citizen' ? (
                        <form action={saveSimulationAction} className="flex flex-wrap gap-2">
                          <input type="hidden" name="locale" value={locale} />
                          {[...query.entries()].map(([key, value]) => (
                            <input key={key} type="hidden" name={key} value={value} />
                          ))}
                          <button type="submit" name="then" value="request" className={btnGold}>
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
                            <Link href={`/${locale}/citoyen/inscription?next=${encodeURIComponent(back)}`} className={btnGold}>
                              {t.home.citizenSignup}
                            </Link>
                            <Link href={`/${locale}/connexion?next=${encodeURIComponent(back)}`} className={btnGhost}>
                              {t.common.login}
                            </Link>
                          </div>
                        </>
                      )}
                    </div>
                  </>
                )}
              </Card>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
