import { Suspense } from 'react'
import { Skel, Stat, Stats } from '@/components/admin/kit'
import { NowBody, PayLineView } from '@/components/admin/today/Now'
import { getSaturdayPay, getTodayNumbers, type SaturdayPay, type TodayNumbers } from '@/components/admin/today/queries'
import { requireStaff } from '@/lib/auth'
import { formatNumber } from '@/lib/format'
import { getDict, toLocale, type Dict, type Locale } from '@/lib/i18n'
import { PIPELINE_STAGES } from '@/lib/pipeline'
import { tunisToday } from '@/lib/sites'
import { prospectsFollow } from '@/lib/esp-admin-queries'
import { espAdmin } from '@/lib/i18n/esp-admin'
import { fill } from '@/lib/lbina-text'
import { todayBoard, type TodayBoard } from '@/lib/today-queue'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).v4admin.nav.today }
}

/**
 * «توّا» (order F, owner 07/12/2026: "10 or 100 times easier"; rule F6.1): one list of what waits for me
 * (components/admin/today/Now.tsx draws it). This page only reads: my lines (lib/today-queue.ts, my permissions only),
 * and streams the two slow parts, Saturday's pay (a line, money people) and the old numbers (folded at the bottom).
 */
export default async function TodayPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const session = await requireStaff(locale)
  const has = (p: string) => session.permissions.has(p)
  const base = `/${locale}/admin`
  // speed (09/12/2026, owner: "the admin is so so slow"): Saturday's pay and the folded numbers start with the list, not
  // after it (they were one more round at the end). The pay is read for money people even when the list has it site by
  // site (shown only when it doesn't); a read nobody waits for is caught so it can't fail the page.
  const payRead = has('budgets.read') ? getSaturdayPay(tunisToday()) : null
  const numbersRead = has('catalog.read') ? getTodayNumbers(has) : null
  payRead?.catch(() => null)
  numbersRead?.catch(() => null)
  // the list = lib/today-queue.ts (with origin/v1's A1 lines: Saturday's pay per site and the partners due today)
  const [board, follow] = await Promise.all([todayBoard(session, t, locale), has('suppliers.read') ? prospectsFollow() : Promise.resolve(null)])
  const tasks = board.tasks
  // the pay is already in the list site by site (A1, those who pay on a site): then no second, all-sites pay line
  const payInList = tasks.some((x) => x.key.startsWith('pay-'))
  // the search opens «الملفّات» (projects; clients for an account without projects)
  const searchIn = has('projects.read') ? `${base}/projets` : has('citizens.read') ? `${base}/citoyens` : null
  const kpis = <Counters board={board} follow={follow} locale={locale} base={base} />

  return (
    <NowBody
      tasks={tasks}
      today={tunisToday()}
      t={t}
      locale={locale}
      searchIn={searchIn}
      pay={
        payRead && !payInList ? (
          <Suspense fallback={null}>
            <PayLine payRead={payRead} t={t} base={base} />
          </Suspense>
        ) : null
      }
      numbers={
        numbersRead ? (
          <>
            {kpis}
            <Suspense fallback={<Skel h="5rem" />}>
              <Numbers numbersRead={numbersRead} locale={locale} t={t} base={base} />
            </Suspense>
          </>
        ) : board.awaiting !== null || board.sites || follow ? (
          kpis
        ) : null
      }
    />
  )
}

/**
 * The three counters of «استوديو التصميم» A1 (origin/v1, 07/12): files waiting for a quote · sites being built (and how many
 * have no report today) · partners to follow. Order F keeps the first screen to the one list, so they live in the fold
 * (and the page's one gold is the first line's button: «warn» marks the files waiting).
 */
function Counters({ board, follow, locale, base }: { board: TodayBoard; follow: { follow: number; near: number } | null; locale: Locale; base: string }) {
  const e = espAdmin(locale)
  const o = e.today.kpi
  const n = (v: number) => formatNumber(v)
  const s = board.sites
  if (board.awaiting === null && !s && !follow) return null
  return (
    <div id="today-kpis">
      <Stats label={e.doors.today}>
        {board.awaiting !== null ? (
          <Stat
            value={n(board.awaiting)}
            label={o.files}
            hint={board.awaiting > 0 ? o.filesUrgent : o.filesNone}
            href={`${base}/projets`}
            tone={board.awaiting > 0 ? 'warn' : undefined}
            ai="calculator"
          />
        ) : null}
        {s ? (
          <Stat
            value={n(s.active)}
            label={o.sites}
            hint={s.active === 0 ? o.sitesNone : s.noReport > 0 ? fill(o.sitesNoReport, { n: n(s.noReport) }) : o.sitesAll}
            href={`${base}/chantiers`}
            tone={s.noReport > 0 ? 'warn' : undefined}
            ai="hardhat"
          />
        ) : null}
        {follow ? (
          <Stat
            value={n(follow.follow)}
            label={o.partners}
            hint={follow.near > 0 ? fill(o.partnersNear, { n: n(follow.near) }) : o.partnersNone}
            href={`${base}/prospection`}
            ai="handshake"
          />
        ) : null}
      </Stats>
    </div>
  )
}

/** Saturday's pay, all sites together (streams in; its read starts with the list) */
async function PayLine({ payRead, t, base }: { payRead: Promise<SaturdayPay>; t: Dict; base: string }) {
  const pay = await payRead
  return <PayLineView pay={pay} t={t} href={`${base}/kashf`} />
}

/** the old dashboard numbers: clients by stage, catalogue, partners, open projects (folded, streamed; read from the start) */
async function Numbers({ numbersRead, locale, t, base }: { numbersRead: Promise<TodayNumbers>; locale: Locale; t: Dict; base: string }) {
  const n = await numbersRead
  return (
    <>
      {n.stages ? (
        <Stats label={t.nav.pipeline}>
          {PIPELINE_STAGES.map((s) => (
            <Stat key={s} value={formatNumber(n.stages?.[s] ?? 0)} label={t.pipeline.stages[s]} href={`${base}/suivi#stage-${s}`} />
          ))}
        </Stats>
      ) : null}
      <Stats label={t.admin3.today.numbers}>
        <Stat value={formatNumber(n.materials)} label={t.dashboard.materials} href={`${base}/materiaux`} ai="bricks" />
        <Stat value={formatNumber(n.categories)} label={t.dashboard.categories} href={`${base}/categories`} ai="palette" />
        <Stat value={formatNumber(n.suppliers)} label={t.dashboard.suppliers} href={`${base}/fournisseurs`} ai="shop" />
        {n.projects !== null ? <Stat value={formatNumber(n.projects)} label={t.dashboard.projectsActive} href={`${base}/projets`} ai="factory" /> : null}
        {n.requests !== null ? <Stat value={formatNumber(n.requests)} label={t.dashboard.housingRequests} href={`${base}/demandes`} ai="addressbook" /> : null}
      </Stats>
      <span hidden>{locale}</span>
    </>
  )
}
