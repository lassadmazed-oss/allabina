import Link from 'next/link'
import Icon, { type IconName } from '@/components/Icon'
import { SpaceIcon } from '@/components/SpaceIcon'
import SubmitOnChange from '@/components/SubmitOnChange'
import { Stat, btnGhost, btnPrimary, btnSmall } from '@/components/ui'
import { requireStaff } from '@/lib/auth'
import { OPEN_PROJECT_STATUSES } from '@/lib/estimate-rules'
import { formatDate, formatNumber, ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { PIPELINE_STAGES } from '@/lib/pipeline'
import { countByStage } from '@/lib/pipeline-queries'
import { sb } from '@/lib/supabase'
import { BUCKETS, TEAMS, todayTasks, type Bucket, type Team, type TodayTask } from '@/lib/today-queue'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).admin3.doors.today }
}

/** منشئ فلتر PostgREST — بلا أنواع مولَّدة للقاعدة بعد، فنوعه مفتوح */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Filter = any

const count = async (table: string, filter: (q: Filter) => Filter): Promise<number> => {
  const { count: n } = await filter(sb().from(table).select('id', { count: 'exact', head: true }))
  return n ?? 0
}

// لغة التصميم (الدفعة 5): للمصادقة قرص أصفر، يلزم يتعمل قرص فحمي بأيقونة صفراء، والانتظار قرص ورقي
const BUCKET_TILE: Record<Bucket, string> = {
  review: 'bg-gold-light text-ink',
  todo: 'bg-ink text-gold-light',
  wait: 'bg-ground text-muted',
}

/**
 * «اليوم» (النموذج V3، صاحب المشروع، 02/12/2026: «التجربة متاع الإدارة تكون هكا وإلا أسهل»): بلاصة لوحة القيادة،
 * قائمة خدمة وحدة. فوق: كم حاجة تستنّى تدخّل. تحتها الفرز (الكلّ · يلزم يتعمل · للمصادقة · في الانتظار) و«منظور
 * الفريق»، وكلّ سطر بزرّ واحد يحلّ الشاشة. الأرقام اللي كانت في اللوحة (الحرفاء والكاتالوج) ما تنحّاتش: تحت، مطويّة.
 * الميزانيات مشات للمالية.
 */
export default async function TodayPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ f?: string; v?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const y = t.admin3.today
  const session = await requireStaff(locale)
  const has = (p: string) => session.permissions.has(p)
  const base = `/${locale}/admin`
  const numbersOn = has('catalog.read')

  const [tasks, numbers] = await Promise.all([
    todayTasks(session, t, locale),
    numbersOn
      ? Promise.all([
          count('materials', (q) => q.eq('status', 'validated')),
          count('material_categories', (q) => q.eq('is_active', true)),
          count('suppliers', (q) => q.eq('status', 'active')),
          has('projects.read') ? count('projects', (q) => q.in('status', [...OPEN_PROJECT_STATUSES])) : Promise.resolve(0),
          has('citizens.read') ? count('housing_requests', (q) => q.not('status', 'in', '(refused,completed)')) : Promise.resolve(0),
          has('citizens.read') ? countByStage() : Promise.resolve(null),
        ])
      : Promise.resolve(null),
  ])

  // «منظور الفريق»: الفرق اللي عندها سطور عند صاحب الحساب برك — كلّ واحد يشوف فريقو
  const teams = TEAMS.filter((team) => tasks.some((x) => x.team === team))
  const view: Team | 'all' = teams.includes(sp.v as Team) ? (sp.v as Team) : 'all'
  const inView = view === 'all' ? tasks : tasks.filter((x) => x.team === view)
  const counts = { all: inView.length, todo: 0, review: 0, wait: 0 } as Record<Bucket | 'all', number>
  for (const x of inView) counts[x.bucket]++
  const bucket: Bucket | 'all' = (BUCKETS as readonly string[]).includes(sp.f ?? '') ? (sp.f as Bucket) : 'all'
  const shown = bucket === 'all' ? inView : inView.filter((x) => x.bucket === bucket)
  const toAct = counts.todo + counts.review
  const hrefOf = (f: Bucket | 'all') => {
    const q = new URLSearchParams()
    if (f !== 'all') q.set('f', f)
    if (view !== 'all') q.set('v', view)
    const s = q.toString()
    return s ? `${base}?${s}#today-list` : `${base}#today-list`
  }

  // مسار العمل السريع حسب صلاحيات صاحب الحساب: كلّ واحد يبدا من مهمّتو المخصّصة فقط بضغطة وحدة، حاجة تعدّي لحاجة
  const fs = y.flowSteps
  const flowSteps: { href: string; label: string; icon: IconName; accent?: boolean }[] = [
    { href: `/${locale}/tache`, label: t.tache.openTaskMode, icon: 'grid', accent: true },
  ]
  if (has('suppliers.read')) {
    flowSteps.push(
      { href: `${base}/prospection/presentation`, label: fs.pitch, icon: 'star' },
      { href: `${base}/prospection`, label: fs.prospects, icon: 'phone' },
    )
    if (has('suppliers.subscribe') || has('suppliers.packs')) {
      flowSteps.push({ href: `${base}/abonnements`, label: fs.subs, icon: 'store' })
    }
    if (has('suppliers.ads')) {
      flowSteps.push({ href: `${base}/publicite`, label: fs.ads, icon: 'megaphone' })
    }
  }
  if (has('media.publish')) {
    flowSteps.push({ href: `${base}/montage`, label: t.nav.montage, icon: 'camera', accent: flowSteps.length === 0 })
  }
  if (has('citizens.read')) {
    flowSteps.push(
      { href: `${base}/demandes`, label: fs.requests, icon: 'file' },
      { href: `${base}/suivi`, label: fs.pipeline, icon: 'kanban' },
    )
  }
  if (has('estimates.read') && !has('citizens.read')) {
    flowSteps.push({ href: `${base}/devis`, label: t.nav.estimates, icon: 'calc', accent: flowSteps.length === 0 })
  }
  if (has('purchases.read') && !has('budgets.read')) {
    flowSteps.push({ href: `${base}/achats`, label: t.nav.purchases, icon: 'basket', accent: flowSteps.length === 0 })
  }
  if (has('projects.read')) {
    flowSteps.push({ href: `${base}/projets`, label: fs.projects, icon: 'building' })
  }
  if (has('sites.work')) {
    flowSteps.push({ href: `${base}/chantiers`, label: fs.sites, icon: 'helmet', accent: flowSteps.length === 0 })
  }
  if (has('budgets.read')) {
    flowSteps.push(
      { href: `${base}/finances`, label: fs.finance, icon: 'coins' },
      { href: `${base}/kashf`, label: fs.statement, icon: 'file' },
    )
  }

  return (
    <>
      <header className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          {/* التصميم: لبنة صفراء صغيرة فوق العنوان (.brick) */}
          <span className="mb-3 block h-[9px] w-4 rounded-[2px] bg-gold-light" aria-hidden="true" />
          <h1 className="display text-3xl font-extrabold text-ink sm:text-4xl">{t.admin3.doors.today}</h1>
          <p className="mt-2 max-w-[72ch] text-muted">{y.lede}</p>
        </div>
        {teams.length > 1 && (
          <form id="today-view" className="grid min-w-44 gap-1.5 font-display text-[0.8125rem] font-medium text-ink">
            <label htmlFor="today-view-select">{y.view}</label>
            {bucket !== 'all' && <input type="hidden" name="f" value={bucket} />}
            <SubmitOnChange id="today-view-select" name="v" defaultValue={view} label={y.view} submitLabel={y.viewSave} className="ui-input h-11 font-semibold">
              <option value="all">{y.teams.all}</option>
              {teams.map((team) => (
                <option key={team} value={team}>
                  {y.teams[team]}
                </option>
              ))}
            </SubmitOnChange>
          </form>
        )}
      </header>

      {/* ── مسار العمل السريع حسب الدور: حاجة تعدّي لحاجة ── */}
      {flowSteps.length > 0 && (
        <nav id="today-flow" aria-label={y.flowLabel} className="mb-4 flex gap-2 overflow-x-auto pb-1">
          {flowSteps.map((step, i) => (
            <Link
              key={step.href}
              href={step.href}
              className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border-[1.5px] px-4 font-display text-sm font-medium transition ${
                step.accent
                  ? 'border-gold-light bg-gold-light text-ink hover:bg-[#ffd54a]'
                  : 'border-line bg-white text-ink hover:border-ink'
              }`}
            >
              <Icon name={step.icon} className="size-4 shrink-0" />
              <span>{step.label}</span>
              {i < flowSteps.length - 1 && <Icon name="chevron" className="size-3.5 opacity-45 rtl:-scale-x-100" />}
            </Link>
          ))}
        </nav>
      )}

      {/* ── الإشارة: كم حاجة تستنّى تدخّل ── */}
      {/* التصميم (.dd-feature / .m-dark): بطاقة فحمية، الأيقونة على قرص أبيض، والرقم كبير بالأصفر */}
      <section id="today-signal" className="relative mb-4 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3.5 overflow-hidden rounded-[24px] bg-[linear-gradient(155deg,#14171a_0%,#23282d_100%)] px-4 py-4 text-white shadow-[0_30px_60px_-40px_rgb(20_23_26/0.7)] sm:px-5">
        <span className="grid size-12 place-items-center rounded-full bg-white">
          <SpaceIcon name={toAct > 0 ? 'clock' : 'star'} size={32} />
        </span>
        <div className="min-w-0">
          <strong className="display block text-[1.05rem] font-semibold text-white">{toAct > 0 ? y.signalOn : y.signalOff}</strong>
          <p className="mt-0.5 text-sm text-[#b4bac1]">{y.signalHint}</p>
        </div>
        <span id="today-count" className="num display border-s border-white/15 ps-4 text-4xl leading-none font-bold text-gold-light">
          {formatNumber(toAct)}
        </span>
      </section>

      {/* ── قائمة العمل ── */}
      <section id="today-list" className="scroll-mt-24 overflow-hidden rounded-[22px] border border-line bg-surface">
        <div className="px-4 pt-4 pb-2.5 sm:px-5">
          <h2 className="text-lg font-extrabold text-ink">{y.list}</h2>
        </div>
        <nav aria-label={y.filters} className="border-b border-line px-4 pb-3.5 sm:px-5">
          <ul id="today-buckets" className="flex flex-wrap gap-1.5">
            {(['all', ...BUCKETS] as const).map((k) => {
              const on = k === bucket
              return (
                <li key={k}>
                  <Link
                    href={hrefOf(k)}
                    aria-current={on ? 'page' : undefined}
                    data-bucket={k}
                    className={`inline-flex min-h-10 items-center gap-2 rounded-full border-[1.5px] ps-4 pe-2 font-display text-sm font-medium transition ${on ? 'border-ink bg-ink text-white' : 'border-line bg-white text-ink hover:border-ink'}`}
                  >
                    {y.buckets[k]}
                    <span className={`num min-w-6 rounded-full px-1.5 text-center text-xs font-bold ${on ? 'bg-gold-light text-ink' : 'bg-ground text-ink-soft'}`}>{formatNumber(counts[k])}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>
        {shown.length === 0 ? (
          <p className="flex items-center gap-2.5 px-4 py-6 text-muted">
            <SpaceIcon name="star" size={28} />
            {y.empty}
          </p>
        ) : (
          <ul id="today-tasks">
            {shown.map((x) => (
              <TaskRow key={x.key} x={x} since={y.since} />
            ))}
          </ul>
        )}
      </section>

      {/* ── الأرقام اللي كانت في اللوحة: مطويّة، ما تنحّاتش ── */}
      {numbers && (
        <details id="today-numbers" className="mt-5 rounded-[22px] border border-line bg-surface">
          <summary className="cursor-pointer px-4 py-3.5 font-display font-medium text-ink sm:px-5">{y.numbers}</summary>
          <div className="grid gap-4 px-4 pb-4">
            {numbers[5] && (
              <ol id="dashboard-pipeline" className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-8">
                {PIPELINE_STAGES.map((s) => (
                  <li key={s}>
                    <Link href={`${base}/suivi#stage-${s}`} className="flex h-full flex-col rounded-[14px] border border-line px-3 py-2 transition hover:border-ink">
                      <span className="text-xs text-muted">{t.pipeline.stages[s]}</span>
                      <span className="num display text-xl font-bold text-ink">{formatNumber(numbers[5]?.[s] ?? 0)}</span>
                    </Link>
                  </li>
                ))}
              </ol>
            )}
            <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-5">
              <Stat value={formatNumber(numbers[0])} label={t.dashboard.materials} href={`${base}/materiaux`} />
              <Stat value={formatNumber(numbers[1])} label={t.dashboard.categories} href={`${base}/categories`} />
              <Stat value={formatNumber(numbers[2])} label={t.dashboard.suppliers} href={`${base}/fournisseurs`} />
              {has('projects.read') && <Stat value={formatNumber(numbers[3])} label={t.dashboard.projectsActive} href={`${base}/projets`} tone="gold" />}
              {has('citizens.read') && <Stat value={formatNumber(numbers[4])} label={t.dashboard.housingRequests} href={`${base}/demandes`} tone="gold" />}
            </div>
          </div>
        </details>
      )}
    </>
  )
}

/** سطر في قائمة العمل: الإيكونة حسب الحالة، شنوّة وعلاش، المرجع وشكون، والزرّ */
function TaskRow({ x, since }: { x: TodayTask; since: string }) {
  return (
    <li data-task={x.key} data-bucket={x.bucket} data-team={x.team} className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2.5 border-t border-line px-4 py-3.5 transition first:border-t-0 hover:bg-[#fbf8ef] sm:px-5 @xl:grid-cols-[auto_minmax(0,1fr)_auto]">
      <span className={`grid size-10 place-items-center rounded-full ${BUCKET_TILE[x.bucket]}`}>
        <Icon name={x.icon} className="size-5" />
      </span>
      <div className="min-w-0">
        <h3 className="text-base leading-6 font-bold text-ink">
          {x.title}
          {x.n !== null && <span className="num ms-2 rounded-full bg-gold-light px-2 text-sm font-bold text-ink">{formatNumber(x.n)}</span>}
        </h3>
        {x.reason && <p className="mt-0.5 text-sm leading-6 text-muted">{x.reason}</p>}
        <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
          {x.ref && <span className="num rounded-full bg-ground px-2 py-0.5 font-display font-medium text-ink-soft">{ltr(x.ref)}</span>}
          <span>{x.who}</span>
          {x.since && (
            <span>
              {since} <span className="num">{formatDate(x.since)}</span>
            </span>
          )}
        </p>
      </div>
      <Link href={x.href} className={`${x.bucket === 'review' ? btnPrimary : btnGhost} ${btnSmall} col-span-2 justify-self-start @xl:col-span-1 @xl:justify-self-end`}>
        {x.cta}
      </Link>
    </li>
  )
}
