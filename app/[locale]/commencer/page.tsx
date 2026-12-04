import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import Icon, { type IconName } from '@/components/Icon'
import JourneySteps from '@/components/JourneySteps'
import PublicHeader from '@/components/PublicHeader'
import { Field, btnGhost, btnGold, btnPrimary, inputCls } from '@/components/ui'
import { getSession } from '@/lib/auth'
import { formatMoney, formatQuantity, parseDecimal } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { journeySteps } from '@/lib/journey'
import { BUDGET_MAX, PLAN_WORK_KINDS, WORK_KINDS, asksFloors, isPlanWorkKind, type PlanWorkKind, type WorkKind } from '@/lib/work-kinds'
import { publicGovernorates } from '@/lib/public-cache'
import { pageSeo } from '@/lib/seo'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/commencer', t), title: t.journey.title }
}

const CALC_ICONS: Record<WorkKind, IconName> = { construction: 'home', cloture: 'bricks', amenagement: 'store' }
const PLAN_ICONS: Record<PlanWorkKind, IconName> = { immeuble: 'building', usine: 'box', extension: 'plus', existant: 'helmet' }

const one = (v: string | string[] | undefined): string => (Array.isArray(v) ? (v[0] ?? '') : (v ?? '')).trim()

/**
 * «ابدأ مشروعك» — مسار الحريف (صاحب المشروع، 20/11/2026): «تحبّ تبني، تكمّل ولا تجدّد؟ مع اللَّبنة تبدأ
 * تتصوّر مشروعك وتعرف الخطوات اللي تستنّاك».
 *
 * مسار واحد (21/11/2026): هذه بابه الوحيد — «تحبّ تبني، تكمّل ولا تجدّد؟ وبعد تظهر عنده هذه الكلّها:
 * بناء، سور، تهيئة، عمارة، مصنع». كلّ الأنواع في شبكة واحدة، وشريط الخطوات نفسه إلى «ابعثلنا».
 *
 * - المحسوب (دار، سور، تهيئة): إلى المحاكي كما هو («المحاكي هذاك يقعد»).
 * - على البلان (عمارة، مصنع، توسعة، بناء موجود): وين، قدّاش عندك، عندك بلان؟ ← الملخّص ← «ابعثلنا».
 * لا شيء يُحفظ قبل الإرسال: المعطيات تمشي في العنوان، والحساب يتعمل وقت «ابعثلنا» («قدّاش عندك …
 * قبل ما يعمل كونت»). الإرسال نفسه في فضاء الحريف: النموذج معمّر، فيه رفع البلان واختيار المعماري.
 */
export default async function StartPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const j = t.journey
  const w = t.works
  const [session, governorates] = await Promise.all([getSession(), publicGovernorates()])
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
  const sendHref = citizen ? target : `/${locale}/citoyen/inscription?next=${encodeURIComponent(target)}`
  const loginHref = `/${locale}/connexion?next=${encodeURIComponent(target)}`
  // «بدّل»: نفس المعطيات في نموذج الخطوة 2 (travaux ← type)
  const editHref = `${path}?${new URLSearchParams([...carry.entries()].map(([k, v]) => [k === 'travaux' ? 'type' : k, v])).toString()}`

  // كلّ الأنواع في شبكة واحدة: المحسوبة تمشي للمحاكي، والتي على البلان للخطوة الثانية هنا
  const kinds: { key: string; href: string; icon: IconName; title: string; hint: string; calc: boolean }[] = [
    ...WORK_KINDS.map((k) => ({ key: k, href: `/${locale}/simulateur?kind=${k}`, icon: CALC_ICONS[k], title: w.kinds[k], hint: w.kindHints[k], calc: true })),
    ...PLAN_WORK_KINDS.map((k) => ({ key: k, href: `${path}?type=${k}`, icon: PLAN_ICONS[k], title: w.planKinds[k], hint: w.planKindHints[k], calc: false })),
  ]
  const steps = journeySteps(kind)

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} session={session} path="/commencer" />
      <main className="mx-auto max-w-5xl px-4 py-5 sm:py-12">
        {kind === null ? (
          <>
            {/* ── 1. اختار مشروعك ── */}
            <h1 className="display text-2xl font-extrabold text-brand sm:text-4xl">{j.headline}</h1>
            <p className="mt-2 hidden max-w-3xl leading-7 text-ink-soft sm:block">{j.lede}</p>
            <JourneySteps t={t} steps={steps} current="project" />

            {/* الهاتف: بلاطات بعمودين (الأيقونة، الاسم، وكيف يُحسب)؛ الشرح من اللوحة فما فوق */}
            <ul id="project-kinds" className="mt-5 grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-3">
              {kinds.map((x) => (
                <li key={x.key}>
                  <Link
                    href={x.href}
                    className="flex h-full flex-col items-center gap-2 rounded-2xl border border-line bg-surface p-3.5 text-center transition hover:border-brand sm:flex-row sm:items-start sm:gap-4 sm:p-5 sm:text-start"
                  >
                    <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand">
                      <Icon name={x.icon} className="size-7" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="display block text-base font-bold text-brand sm:text-lg">{x.title}</span>
                      <span className="mt-0.5 hidden text-sm leading-6 text-ink-soft sm:block">{x.hint}</span>
                      <span className={`mt-1.5 inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${x.calc ? 'bg-gold-soft text-gold' : 'bg-brand-soft text-brand'}`}>{x.calc ? j.tagCalc : j.tagPlan}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        ) : recap ? (
          <>
            {/* ── 3. الملخّص ثمّ «ابعثلنا» ── */}
            <h1 className="display text-3xl font-extrabold text-brand">{j.recapTitle}</h1>
            <p className="mt-2 max-w-3xl leading-7 text-ink-soft">{j.recapLede}</p>
            <JourneySteps t={t} steps={steps} current="recap" hrefs={{ project: path, data: editHref }} />
            <section id="recap" className="mt-6 rounded-2xl border border-gold-light bg-surface p-5">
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
                  <div key={label}>
                    <dt className="text-xs text-muted">{label}</dt>
                    <dd className="font-semibold text-ink">{value}</dd>
                    {/* «أيّ رقم، تحت منه … بلسان القلم» (21/11/2026) */}
                    {label === w.budget && budget !== null && (
                      <dd>
                        <AmountWords amount={budget} locale={locale} />
                      </dd>
                    )}
                  </div>
                ))}
              </dl>
              <div className="mt-5 flex flex-wrap gap-2">
                <Link id="journey-send" href={sendHref} className={`${btnGold} min-h-12 px-6 text-base`}>
                  {j.send}
                </Link>
                {!citizen && (
                  <Link href={loginHref} className={`${btnGhost} min-h-12`}>
                    {j.haveAccount}
                  </Link>
                )}
                <Link href={editHref} className={`${btnGhost} min-h-12`}>
                  {j.edit}
                </Link>
              </div>
              {plan === 'non' && (
                <p className="mt-4 text-sm text-ink-soft">
                  {w.chooseArchitectHint}{' '}
                  <Link href={`/${locale}/architectes`} className="font-semibold text-brand underline underline-offset-4">
                    {w.seeArchitects}
                  </Link>
                </p>
              )}
            </section>
          </>
        ) : (
          <>
            {/* ── 2. وين، قدّاش عندك، عندك بلان؟ ── */}
            <p className="text-sm font-semibold text-gold">{w.planKinds[kind]}</p>
            <h1 className="display mt-1 text-3xl font-extrabold text-brand">{j.detailsTitle}</h1>
            <p className="mt-2 max-w-3xl leading-7 text-ink-soft">{w.planKindHints[kind]}</p>
            <JourneySteps t={t} steps={steps} current="data" hrefs={{ project: path }} />
            <form method="get" action={path} className="mt-6 grid gap-4 rounded-2xl border border-line bg-surface p-5 sm:grid-cols-2">
              <input type="hidden" name="type" value={kind} />
              <input type="hidden" name="etape" value="recap" />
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
              <Field label={w.city} hint={w.cityHint} optional={t.common.optional}>
                <input id="j-city" name="ville" maxLength={120} defaultValue={city} className="ui-input" />
              </Field>
              <Field label={w.areaApprox} optional={t.common.optional}>
                <input id="j-surface" name="surface" inputMode="decimal" dir="ltr" defaultValue={surface ?? ''} className={`${inputCls} num`} />
              </Field>
              {asksFloors(kind) && (
                <Field label={w.floors} hint={w.floorsHint} optional={t.common.optional}>
                  <input id="j-floors" name="etages" type="number" min={1} max={50} dir="ltr" defaultValue={floors ?? ''} className={`${inputCls} num`} />
                </Field>
              )}
              <div className="sm:col-span-2">
                <Field label={w.budget} hint={w.budgetHint} optional={t.common.optional}>
                  <input id="j-budget" name="budget" inputMode="decimal" dir="ltr" defaultValue={budget ?? ''} className={`${inputCls} num`} />
                </Field>
              </div>
              <fieldset className="sm:col-span-2">
                <legend className="mb-2 text-sm font-semibold text-ink">{w.hasPlan}</legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  {(['oui', 'non'] as const).map((v) => (
                    <label key={v} className="flex items-center gap-3 rounded-xl border border-line p-3 has-[:checked]:border-brand has-[:checked]:bg-brand-soft">
                      <input type="radio" name="plan" value={v} required defaultChecked={plan === v} className="accent-brand" />
                      <span className="text-sm font-semibold">{v === 'oui' ? w.planYes : w.planNo}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <div className="flex flex-wrap gap-2 sm:col-span-2">
                <button type="submit" className={`${btnPrimary} min-h-12 px-6`}>
                  {j.next}
                </button>
                <Link href={path} className={`${btnGhost} min-h-12`}>
                  {j.otherProject}
                </Link>
              </div>
            </form>
          </>
        )}

        {/* ── كيفاش تمشي الحكاية: من الفكرة للتسليم ── */}
        <section id="journey-how" className="mt-12">
          <h2 className="display text-2xl font-bold text-brand">{j.howTitle}</h2>
          <ol className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {j.how.map((s, i) => (
              <li key={s.title} className="rounded-2xl border border-line bg-surface p-4">
                <span className="num grid size-8 place-items-center rounded-full bg-brand text-sm font-bold text-white">{formatQuantity(i + 1)}</span>
                <h3 className="display mt-2 font-bold text-brand">{s.title}</h3>
                <p className="mt-1 text-sm leading-6 text-ink-soft">{s.body}</p>
              </li>
            ))}
          </ol>
          <p className="mt-6 text-center font-semibold text-ink-soft">{j.closing}</p>
        </section>
      </main>
    </div>
  )
}
