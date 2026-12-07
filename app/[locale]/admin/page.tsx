import { Suspense } from 'react'
import { Skel, Stat, Stats } from '@/components/admin/kit'
import { NowBody, PayLineView } from '@/components/admin/today/Now'
import { getSaturdayPay, getTodayNumbers } from '@/components/admin/today/queries'
import { requireStaff } from '@/lib/auth'
import { formatNumber } from '@/lib/format'
import { getDict, toLocale, type Dict, type Locale } from '@/lib/i18n'
import { PIPELINE_STAGES } from '@/lib/pipeline'
import { tunisToday } from '@/lib/sites'
import { todayTasks } from '@/lib/today-queue'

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
  const tasks = await todayTasks(session, t, locale)
  // the search opens «الملفّات» (projects; clients for an account without projects)
  const searchIn = has('projects.read') ? `${base}/projets` : has('citizens.read') ? `${base}/citoyens` : null

  return (
    <NowBody
      tasks={tasks}
      today={tunisToday()}
      t={t}
      locale={locale}
      searchIn={searchIn}
      pay={
        has('budgets.read') ? (
          <Suspense fallback={null}>
            <PayLine t={t} base={base} />
          </Suspense>
        ) : null
      }
      numbers={
        has('catalog.read') ? (
          <Suspense fallback={<Skel h="5rem" />}>
            <Numbers has={has} locale={locale} t={t} base={base} />
          </Suspense>
        ) : null
      }
    />
  )
}

/** Saturday's pay, all sites together (streams in) */
async function PayLine({ t, base }: { t: Dict; base: string }) {
  const pay = await getSaturdayPay(tunisToday())
  return <PayLineView pay={pay} t={t} href={`${base}/kashf`} />
}

/** the old dashboard numbers: clients by stage, catalogue, partners, open projects (folded, streamed) */
async function Numbers({ has, locale, t, base }: { has: (p: string) => boolean; locale: Locale; t: Dict; base: string }) {
  const n = await getTodayNumbers(has)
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
