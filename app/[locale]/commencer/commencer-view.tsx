import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import Icon, { type IconName } from '@/components/Icon'
import JourneySteps from '@/components/JourneySteps'
import PublicHeader from '@/components/PublicHeader'
import StepForm, { QuickChips } from '@/components/StepForm'
import { Field, btnGhost, btnGold, inputCls } from '@/components/ui'
import type { Session } from '@/lib/auth'
import { formatMoney, formatQuantity, parseDecimal } from '@/lib/format'
import { getDict, nameOf, type Locale } from '@/lib/i18n'
import { journeySteps } from '@/lib/journey'
import { BUDGET_MAX, PLAN_WORK_KINDS, WORK_KINDS, asksFloors, isPlanWorkKind, type PlanWorkKind, type WorkKind } from '@/lib/work-kinds'
import { publicGovernorates } from '@/lib/public-cache'

const CALC_ICONS: Record<WorkKind, IconName> = { construction: 'home', cloture: 'bricks', amenagement: 'store' }
const PLAN_ICONS: Record<PlanWorkKind, IconName> = { immeuble: 'building', usine: 'box', extension: 'plus', existant: 'helmet' }

const SURFACE_CHIPS = [150, 250, 400, 800]
const FLOOR_CHIPS = [1, 2, 3, 4, 5]
const BUDGET_CHIPS = [100000, 250000, 500000, 1000000]

const one = (v: string | string[] | undefined): string => (Array.isArray(v) ? (v[0] ?? '') : (v ?? '')).trim()

export type StartQuery = Record<string, string | string[] | undefined>

/**
 * «ابدأ مشروعك» — مسار الحريف: واجهة حديثة ومختصرة بأقلّ نصّ ممكن.
 * - المحسوب (دار، سور، تهيئة): إلى المحاكي بخطواته التفاعلية.
 * - على البلان (عمارة، مصنع، توسعة، بناء موجود): معالج من 4 خطوات مركّزة (الموقع ← القياس ← الميزانية ← البلان) ← الملخّص ← «ابعثلنا».
 */
export default async function StartView({ locale, sp, session }: { locale: Locale; sp: StartQuery; session?: Session | null }) {
  const t = getDict(locale)
  const j = t.journey
  const w = t.works
  const wiz = j.wizard
  const governorates = await publicGovernorates()
  const path = `/${locale}/commencer`

  const kind = isPlanWorkKind(one(sp.type)) ? (one(sp.type) as PlanWorkKind) : null
  const gov = governorates.some((g) => g.code === one(sp.gov)) ? one(sp.gov) : ''
  const city = one(sp.ville).slice(0, 120)
  const surfaceValue = parseDecimal(one(sp.surface))
  const surface = surfaceValue !== null && surfaceValue > 0 && surfaceValue <= 100000 ? surfaceValue : null
  const floorsValue = Number.parseInt(one(sp.etages), 10)
  const floors = Number.isFinite(floorsValue) && floorsValue >= 1 && floorsValue <= 50 ? floorsValue : null
  const budgetValue = parseDecimal(one(sp.budget))
  const budget = budgetValue !== null && budgetValue >= 0 && budgetValue <= BUDGET_MAX ? budgetValue : null
  const plan = one(sp.plan) === 'oui' ? 'oui' : one(sp.plan) === 'non' ? 'non' : ''
  const recap = kind !== null && one(sp.etape) === 'recap' && gov !== '' && plan !== ''

  // ما يُبعث إلى نموذج الإرسال في فضاء الحريف (معمّراً)
  const carry = new URLSearchParams({ travaux: kind ?? '' })
  if (gov) carry.set('gov', gov)
  if (city) carry.set('ville', city)
  if (surface !== null) carry.set('surface', String(surface))
  if (floors !== null) carry.set('etages', String(floors))
  if (budget !== null) carry.set('budget', String(budget))
  if (plan) carry.set('plan', plan)
  const target = `/${locale}/citoyen/demandes/nouvelle?${carry.toString()}`
  const citizen = !!session?.citizenId
  const sendHref = citizen ? target : `/${locale}/citoyen/entrer?next=${encodeURIComponent(target)}`
  const loginHref = `/${locale}/connexion?next=${encodeURIComponent(target)}`
  const editHref = `${path}?${new URLSearchParams([...carry.entries()].map(([k, v]) => [k === 'travaux' ? 'type' : k, v])).toString()}`

  // كلّ الأنواع في شبكة واحدة: المحسوبة تمشي للمحاكي، والتي على البلان للخطوة الثانية هنا
  const kinds: { key: string; href: string; icon: IconName; title: string; calc: boolean }[] = [
    ...WORK_KINDS.map((k) => ({ key: k, href: `/${locale}/simulateur?kind=${k}`, icon: CALC_ICONS[k], title: w.kinds[k], calc: true })),
    ...PLAN_WORK_KINDS.map((k) => ({ key: k, href: `${path}?type=${k}`, icon: PLAN_ICONS[k], title: w.planKinds[k], calc: false })),
  ]
  const steps = journeySteps(kind)

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} session={session} path="/commencer" />
      <main className="mx-auto max-w-4xl px-4 py-6 sm:py-12">
        {kind === null ? (
          <>
            {/* ── 1. اختار مشروعك: عنوان واضح وبلا حشو ── */}
            <header className="max-w-2xl">
              <h1 className="display text-2xl font-extrabold tracking-tight text-ink sm:text-4xl">{j.headline}</h1>
              <JourneySteps t={t} steps={steps} current="project" />
            </header>

            <ul id="project-kinds" className="mt-6 grid grid-cols-2 gap-3 sm:mt-8 sm:grid-cols-3 sm:gap-4">
              {kinds.map((x) => (
                <li key={x.key}>
                  <Link href={x.href} className={`wiz-kind-card group ${x.calc ? 'wiz-kind-calc' : ''}`}>
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className={`wiz-kind-icon ${x.calc ? 'wiz-kind-icon-calc' : ''}`}>
                        <Icon name={x.icon} className="size-6 sm:size-7" />
                      </span>
                      <Icon name="chevron" className="size-4 text-muted transition group-hover:text-ink rtl:-scale-x-100" />
                    </div>
                    <span className="display mt-4 block text-base font-extrabold text-ink sm:text-lg">{x.title}</span>
                    <span className={`mt-2 inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ${x.calc ? 'bg-gold-soft text-ink' : 'bg-surface-2 text-ink-soft'}`}>
                      {x.calc ? j.tagCalc : j.tagPlan}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>

            {/* ── كيفاش تمشي الحكاية: مطويّة بأناقة باش الصفحة تقعد خفيفة ── */}
            <details id="journey-how" className="wiz-how mt-10">
              <summary className="wiz-how-summary">
                <span className="flex items-center gap-2.5">
                  <span className="grid size-8 place-items-center rounded-xl bg-surface-2 text-ink">
                    <Icon name="info" className="size-4" />
                  </span>
                  <span className="display text-sm font-bold text-ink sm:text-base">{j.howTitle}</span>
                  <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-[11px] font-bold text-muted">
                    <span className="num">{formatQuantity(j.how.length)}</span> {wiz.howSteps}
                  </span>
                </span>
                <Icon name="chevron" className="wiz-how-arrow size-4 text-muted" />
              </summary>
              <div className="border-t border-line px-4 pt-4 pb-5 sm:px-6">
                <ol className="grid gap-3 sm:grid-cols-2">
                  {j.how.map((s, i) => (
                    <li key={s.title} className="flex items-start gap-3 rounded-xl bg-ground p-3.5">
                      <span className="num grid size-7 shrink-0 place-items-center rounded-lg bg-ink text-xs font-extrabold text-gold-light">{formatQuantity(i + 1)}</span>
                      <div className="min-w-0">
                        <h3 className="display text-sm font-bold text-ink">{s.title}</h3>
                        <p className="mt-0.5 text-xs leading-5 text-ink-soft">{s.body}</p>
                      </div>
                    </li>
                  ))}
                </ol>
                <p className="mt-4 text-center text-xs font-semibold text-muted">{j.closing}</p>
              </div>
            </details>
          </>
        ) : recap ? (
          <div className="mx-auto max-w-2xl">
            {/* ── 3. الملخّص ثمّ «ابعثلنا» ── */}
            <div className="flex items-center gap-2.5">
              <span className="grid size-10 place-items-center rounded-xl bg-ink text-gold-light">
                <Icon name={PLAN_ICONS[kind]} className="size-5" />
              </span>
              <h1 className="display text-2xl font-extrabold text-ink sm:text-3xl">{j.recapTitle}</h1>
            </div>
            <JourneySteps t={t} steps={steps} current="recap" hrefs={{ project: path, data: editHref }} />

            <section id="recap" className="mt-6 rounded-3xl border border-line bg-surface p-5 shadow-[var(--shadow-sm)] sm:p-7">
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                {(
                  [
                    [w.projectKind, w.planKinds[kind]],
                    [t.requests.governorate, nameOf(locale, governorates.find((g) => g.code === gov) ?? { name_ar: gov, name_fr: gov })],
                    [w.city, city || j.notGiven],
                    [w.areaApprox, surface !== null ? `${formatQuantity(surface)} ${t.projects.squareMeters}` : j.notGiven],
                    ...(asksFloors(kind) ? [[w.floors, floors !== null ? formatQuantity(floors) : j.notGiven] as [string, string]] : []),
                    [w.budget, budget !== null ? formatMoney(budget, locale) : j.notGiven],
                    [w.hasPlan, plan === 'oui' ? w.planYes : w.planNo],
                  ] as [string, string][]
                ).map(([label, value]) => (
                  <div key={label} className="rounded-2xl bg-ground px-4 py-3">
                    <dt className="text-[11px] font-semibold text-muted">{label}</dt>
                    <dd className="mt-0.5 font-bold text-ink">{value}</dd>
                    {label === w.budget && budget !== null && (
                      <dd className="mt-0.5">
                        <AmountWords amount={budget} locale={locale} />
                      </dd>
                    )}
                  </div>
                ))}
              </dl>

              <div className="mt-6 flex flex-wrap items-center gap-2.5">
                <Link id="journey-send" href={sendHref} className={`${btnGold} min-h-12 flex-1 gap-2 px-6 text-base sm:flex-none`}>
                  {j.send}
                  <Icon name="chevron" className="size-4 rtl:-scale-x-100" />
                </Link>
                <Link href={editHref} className={`${btnGhost} min-h-12`}>
                  {j.edit}
                </Link>
                {!citizen && (
                  <Link href={loginHref} className={`${btnGhost} min-h-12`}>
                    {j.haveAccount}
                  </Link>
                )}
              </div>

              {plan === 'non' && (
                <p className="mt-4 rounded-xl bg-gold-soft px-4 py-3 text-xs leading-6 text-ink">
                  {w.chooseArchitectHint}{' '}
                  <Link href={`/${locale}/architectes`} className="font-bold text-ink underline underline-offset-4">
                    {w.seeArchitects}
                  </Link>
                </p>
              )}
            </section>
          </div>
        ) : (
          <div className="mx-auto max-w-2xl">
            {/* ── 2. معالج الخطوات (الموقع ← القياس ← الميزانية ← البلان) ── */}
            <div className="flex items-center gap-3">
              <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-ink text-gold-light">
                <Icon name={PLAN_ICONS[kind]} className="size-5" />
              </span>
              <div>
                <h1 className="display text-2xl font-extrabold text-ink sm:text-3xl">{w.planKinds[kind]}</h1>
              </div>
            </div>
            <JourneySteps t={t} steps={steps} current="data" hrefs={{ project: path }} />

            <form method="get" action={path} className="mt-5">
              <input type="hidden" name="type" value={kind} />
              <input type="hidden" name="etape" value="recap" />
              <StepForm
                steps={[
                  { id: 'where', label: wiz.stepLocation, required: ['gov'] },
                  { id: 'size', label: wiz.stepSize, optional: true },
                  { id: 'budget', label: wiz.stepBudget, optional: true },
                  { id: 'plan', label: wiz.stepPlan, required: ['plan'] },
                ]}
                labels={{ back: wiz.back, next: wiz.next, skip: wiz.skip, submit: j.next }}
                cancelHref={path}
                cancelLabel={j.otherProject}
              >
                {/* الخطوة 1: الموقع */}
                <div className="grid gap-4">
                  <h2 className="display text-xl font-extrabold text-ink">{wiz.stepLocation}</h2>
                  <Field label={t.requests.governorate}>
                    <select id="j-gov" name="gov" required defaultValue={gov} className="ui-input">
                      <option value="" disabled>
                        —
                      </option>
                      {governorates.map((g) => (
                        <option key={g.code} value={g.code}>
                          {nameOf(locale, g)}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label={w.city} optional={t.common.optional}>
                    <input id="j-city" name="ville" maxLength={120} defaultValue={city} placeholder={w.cityHint} className="ui-input" />
                  </Field>
                </div>

                {/* الخطوة 2: المساحة والطوابق */}
                <div className="grid gap-5">
                  <h2 className="display text-xl font-extrabold text-ink">{wiz.stepSize}</h2>
                  <div>
                    <Field label={w.areaApprox} optional={t.common.optional}>
                      <input id="j-surface" name="surface" inputMode="decimal" dir="ltr" defaultValue={surface ?? ''} className={`${inputCls} num`} />
                    </Field>
                    <QuickChips
                      targetId="j-surface"
                      options={SURFACE_CHIPS.map((n) => ({ value: String(n), label: `${formatQuantity(n)} ${t.projects.squareMeters}` }))}
                    />
                  </div>
                  {asksFloors(kind) && (
                    <div>
                      <Field label={w.floors} optional={t.common.optional}>
                        <input id="j-floors" name="etages" type="number" min={1} max={50} dir="ltr" defaultValue={floors ?? ''} className={`${inputCls} num`} />
                      </Field>
                      <QuickChips
                        targetId="j-floors"
                        options={FLOOR_CHIPS.map((n) => ({ value: String(n), label: formatQuantity(n) }))}
                      />
                    </div>
                  )}
                </div>

                {/* الخطوة 3: الميزانية */}
                <div className="grid gap-4">
                  <h2 className="display text-xl font-extrabold text-ink">{wiz.stepBudget}</h2>
                  <div>
                    <Field label={w.budget} optional={t.common.optional}>
                      <input id="j-budget" name="budget" inputMode="decimal" dir="ltr" defaultValue={budget ?? ''} className={`${inputCls} num`} />
                    </Field>
                    <QuickChips
                      targetId="j-budget"
                      options={BUDGET_CHIPS.map((n) => ({ value: String(n), label: formatMoney(n, locale) }))}
                    />
                  </div>
                </div>

                {/* الخطوة 4: البلان */}
                <fieldset className="grid gap-4">
                  <legend className="display text-xl font-extrabold text-ink">{w.hasPlan}</legend>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {(['oui', 'non'] as const).map((v) => (
                      <label key={v} className="sim-choice sim-choice-tile min-h-28 justify-between p-5">
                        <input type="radio" name="plan" value={v} required defaultChecked={plan === v} className="sr-only" />
                        <span className="grid size-11 place-items-center rounded-xl bg-surface-2 text-ink">
                          <Icon name={v === 'oui' ? 'plan' : 'architect'} className="size-6" />
                        </span>
                        <span className="text-base font-bold text-ink">{v === 'oui' ? w.planYes : w.planNo}</span>
                        <span className="sim-tick" aria-hidden="true">
                          <Icon name="check" className="size-3.5" />
                        </span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              </StepForm>
            </form>
          </div>
        )}
      </main>
    </div>
  )
}
