import Link from 'next/link'
import PublicHeader from '@/components/PublicHeader'
import { Banner, Card, Field, Flash, btnGhost, btnGold, btnPrimary, inputCls } from '@/components/ui'
import { saveSimulationAction } from '@/lib/actions/citizen-portal'
import { getSession } from '@/lib/auth'
import { formatMoney, formatQuantity, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { AREA_MAX, AREA_MIN, FLOORS_MAX, HOUSING_TYPES, canSimulate } from '@/lib/simulator'
import { choicesFrom, getSimulatorConfig, runSimulation } from '@/lib/simulator-data'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).sim.title }
}

const one = (v: string | string[] | undefined): string => (typeof v === 'string' ? v : '')

const choiceCls =
  'flex cursor-pointer items-center gap-2 rounded-xl border border-line-strong bg-surface px-4 py-3 text-sm font-semibold text-ink transition has-[:checked]:border-brand has-[:checked]:bg-brand-soft has-[:checked]:text-brand'

const AREA_PRESETS = [50, 80, 100, 120, 150, 200, 250, 300]

/**
 * المحاكي (§6) — خمس خطوات على صفحة واحدة، والنتيجة تُحسب على الخادم من
 * إعدادات اليوم. النموذج يُرسَل في العنوان (GET): النتيجة تُقرأ، تُعاد،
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
  const [session, config] = await Promise.all([getSession(), getSimulatorConfig()])

  // من يدير الإعدادات يعاين قبل النشر؛ غيره لا يرى رقماً قبله
  const preview = !config.settings.published && session?.kind === 'staff' && session.permissions.has('rates.manage')
  const open = config.settings.published || preview
  const levels = config.levels.filter((level) => canSimulate(open, config.rates.find((r) => r.finishing_level_code === level.code) ?? null))
  const options = config.options.filter((o) => o.is_active && o.amount > 0)
  const path = `/${locale}/simulateur`

  const asked = one(sp.area) !== ''
  const run = asked && levels.length > 0 ? await runSimulation({ type: sp.type, level: sp.level, area: sp.area, floors: sp.floors, choices: choicesFrom(sp) }, preview) : null

  const type = (HOUSING_TYPES as readonly string[]).includes(one(sp.type)) ? one(sp.type) : 'maison'
  const level = levels.some((l) => l.code === one(sp.level)) ? one(sp.level) : (levels.find((l) => l.code === 'standard') ?? levels[0])?.code
  const area = one(sp.area) || '120'
  const floors = one(sp.floors) || '1'

  // نفس المدخلات، لتُحفظ أو ليرجع إليها بعد الدخول
  const query = new URLSearchParams()
  if (run?.ok) {
    query.set('type', run.type)
    query.set('area', String(run.input.area))
    query.set('floors', String(run.input.floors))
    query.set('level', run.level)
    for (const [code, value] of Object.entries(run.input.choices)) query.set(`opt_${code}`, String(value))
  }
  const back = `${path}?${query.toString()}`
  const levelRow = run?.ok ? config.levels.find((l) => l.code === run.level) : null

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

        {levels.length === 0 ? (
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
                <div className="grid gap-2 sm:grid-cols-3">
                  {HOUSING_TYPES.map((x) => (
                    <label key={x} className={choiceCls}>
                      <input type="radio" name="type" value={x} defaultChecked={x === type} className="accent-brand" />
                      {t.requests.types[x]}
                    </label>
                  ))}
                </div>
              </Card>

              <Card title={`2 · ${t.sim.step2}`}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={t.sim.area} hint={t.sim.areaHint}>
                    <input id="sim-area" name="area" type="number" dir="ltr" required min={AREA_MIN} max={AREA_MAX} step="any" list="sim-area-presets" defaultValue={area} className={inputCls} />
                    <datalist id="sim-area-presets">
                      {AREA_PRESETS.map((n) => (
                        <option key={n} value={n} />
                      ))}
                    </datalist>
                  </Field>
                  <Field label={t.sim.floors} hint={t.sim.floorsHint}>
                    <select id="sim-floors" name="floors" dir="ltr" defaultValue={floors} className={inputCls}>
                      {Array.from({ length: FLOORS_MAX }, (_, i) => i + 1).map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
              </Card>

              <Card title={`3 · ${t.sim.step3}`}>
                <div className="grid gap-2 sm:grid-cols-3">
                  {levels.map((l) => (
                    <label key={l.code} className={choiceCls}>
                      <input type="radio" name="level" value={l.code} defaultChecked={l.code === level} className="accent-brand" />
                      {nameOf(locale, l)}
                    </label>
                  ))}
                </div>
              </Card>

              {options.length > 0 && (
                <Card title={`4 · ${t.sim.step4}`}>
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

              <Card title={`5 · ${t.sim.step5}`} className={run?.ok ? 'border-gold-light' : ''}>
                {!run?.ok ? (
                  <p className="text-sm text-muted">{t.sim.lede}</p>
                ) : (
                  <>
                    <p className="text-sm text-ink-soft">
                      {t.sim.project}: {t.requests.types[run.type]} · <span className="num">{formatQuantity(run.input.area)}</span> {t.projects.squareMeters} ·{' '}
                      {t.sim.floors}: <span className="num">{formatQuantity(run.input.floors)}</span> · {nameOf(locale, levelRow)}
                    </p>

                    <p className="mt-4 text-xs font-semibold text-muted">{t.sim.total}</p>
                    <p id="sim-range" className="display mt-1 text-xl font-extrabold text-brand sm:text-2xl">
                      {t.sim.between} <span className="num">{formatMoney(run.result.low, locale)}</span> {t.sim.and}{' '}
                      <span className="num">{formatMoney(run.result.high, locale)}</span>
                    </p>
                    <p className="mt-1 text-xs text-muted">
                      {config.settings.tax_mode === 'ttc' ? t.sim.taxTtc : t.sim.taxHt} · {t.sim.perM2}: <span className="num font-semibold text-ink">{formatMoney(run.result.perM2, locale)}</span>
                    </p>

                    <dl className="mt-4 grid gap-1.5 border-t border-line pt-4 text-sm">
                      {(
                        [
                          [t.sim.grosOeuvre, run.result.gros_oeuvre],
                          [t.sim.secondOeuvre, run.result.second_oeuvre],
                          [t.sim.finitions, run.result.finitions],
                          [t.sim.labor, run.result.labor],
                          [t.sim.extras, run.result.extras],
                        ] as const
                      ).map(([label, amount]) => (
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
