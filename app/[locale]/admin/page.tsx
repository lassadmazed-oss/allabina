import Link from 'next/link'
import { Suspense } from 'react'
import { Btn, Card, Chips, Count, Empty, Grid, MoreItem, Money, PageHead, Section, Skel, Stat, Stats, Table, withN, type Col, type Row } from '@/components/admin/kit'
import { getSaturdayPay, getTodayNumbers } from '@/components/admin/today/queries'
import { requireStaff } from '@/lib/auth'
import { formatDate, formatNumber, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale, type Dict, type Locale } from '@/lib/i18n'
import { PIPELINE_STAGES } from '@/lib/pipeline'
import { STAFF_ROLES } from '@/lib/rbac'
import { tunisToday } from '@/lib/sites'
import { sb } from '@/lib/supabase'
import { BUCKETS, TEAMS, todayTasks, type Bucket, type Team, type TodayTask } from '@/lib/today-queue'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).v4admin.doors.today }
}

/**
 * «اليوم» (V4, 07/12/2026; PLAN A-series: the role's sentence, 3 counters, the line for Saturday's pay and the partners).
 * One work list for the whole team (lib/today-queue.ts): each line says what to do, why, who, and opens the screen.
 * - Top: hello + the sentence for this account; the one main action is the task mode (/tache).
 * - The 3 counters ARE the filters of the list (to do · for approval · waiting); the team view is one row of chips.
 * - Saturday's pay (money people) and the partners waiting (partner people) stream in under it, without blocking the list.
 * - The old dashboard numbers stay, folded at the bottom (streamed too). The old "quick path" links went into "more".
 */
export default async function TodayPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ f?: string; v?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const v = t.v4admin
  const w = v.today
  const y = t.admin3.today
  const session = await requireStaff(locale)
  const has = (p: string) => session.permissions.has(p)
  const base = `/${locale}/admin`
  const staffRoles = session.roles.filter((r) => (STAFF_ROLES as readonly string[]).includes(r))

  const [tasks, roleName] = await Promise.all([
    todayTasks(session, t, locale),
    staffRoles.length
      ? Promise.resolve(sb().from('roles').select('name_ar, name_fr, sort').in('code', staffRoles).order('sort').limit(1)).then(({ data }) => (data?.[0] ? nameOf(locale, data[0]) : null))
      : Promise.resolve(null),
  ])

  // «منظور الفريق»: الفرق اللي عندها سطور عند صاحب الحساب برك
  const teams = TEAMS.filter((team) => tasks.some((x) => x.team === team))
  const view: Team | 'all' = teams.includes(sp.v as Team) ? (sp.v as Team) : 'all'
  const inView = view === 'all' ? tasks : tasks.filter((x) => x.team === view)
  const counts = { todo: 0, review: 0, wait: 0 } as Record<Bucket, number>
  for (const x of inView) counts[x.bucket]++
  const bucket: Bucket | 'all' = (BUCKETS as readonly string[]).includes(sp.f ?? '') ? (sp.f as Bucket) : 'all'
  const shown = bucket === 'all' ? inView : inView.filter((x) => x.bucket === bucket)
  const hrefOf = (f: Bucket | 'all', team: Team | 'all' = view) => {
    const q = new URLSearchParams()
    if (f !== 'all') q.set('f', f)
    if (team !== 'all') q.set('v', team)
    const s = q.toString()
    return s ? `${base}?${s}` : base
  }

  // hello + the sentence for this account
  const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Africa/Tunis' }).format(new Date()))
  const first = session.fullName.trim().split(/\s+/)[0] ?? ''
  const all = counts.todo + counts.review + counts.wait
  const sentence = all === 0 ? w.sentenceNone : counts.review > 0 ? withN(w.sentenceSome, all).replace('{r}', String(counts.review)) : withN(w.sentenceTodo, all)
  const dateLabel = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-TN-u-nu-latn' : 'fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Africa/Tunis' }).format(new Date())

  // the old "quick path" of each role, now behind "more"
  const fs = y.flowSteps
  const shortcuts: { href: string; label: string; ai: string }[] = []
  if (has('suppliers.read')) {
    shortcuts.push({ href: `${base}/prospection/presentation`, label: fs.pitch, ai: 'megaphone' }, { href: `${base}/prospection`, label: fs.prospects, ai: 'phone' })
    if (has('suppliers.subscribe') || has('suppliers.packs')) shortcuts.push({ href: `${base}/abonnements`, label: fs.subs, ai: 'medal' })
    if (has('suppliers.ads')) shortcuts.push({ href: `${base}/publicite`, label: fs.ads, ai: 'megaphone' })
  }
  if (has('media.publish')) shortcuts.push({ href: `${base}/montage`, label: t.nav.montage, ai: 'site-mini' })
  if (has('citizens.read')) shortcuts.push({ href: `${base}/demandes`, label: fs.requests, ai: 'addressbook' }, { href: `${base}/suivi`, label: fs.pipeline, ai: 'roadmap' })
  if (has('estimates.read') && !has('citizens.read')) shortcuts.push({ href: `${base}/devis`, label: t.nav.estimates, ai: 'calculator' })
  if (has('purchases.read') && !has('budgets.read')) shortcuts.push({ href: `${base}/achats`, label: t.nav.purchases, ai: 'shop' })
  if (has('projects.read')) shortcuts.push({ href: `${base}/projets`, label: fs.projects, ai: 'factory' })
  if (has('sites.work')) shortcuts.push({ href: `${base}/chantiers`, label: fs.sites, ai: 'hardhat' })
  if (has('budgets.read')) shortcuts.push({ href: `${base}/finances`, label: fs.finance, ai: 'coins' }, { href: `${base}/kashf`, label: fs.statement, ai: 'addressbook' })

  const partnerTasks = tasks.filter((x) => x.team === 'partners' && x.n)
  const showPay = has('budgets.read')
  const showPartners = has('suppliers.read')

  const cols: Col[] = [
    { key: 'task', label: w.task, phone: 'title' },
    { key: 'ref', label: w.ref, phone: 'meta', width: '8rem' },
    { key: 'who', label: w.who, phone: 'meta', width: '10rem' },
    { key: 'since', label: w.since, phone: 'meta', width: '7rem', num: true },
  ]
  const rows: Row[] = shown.map((x) => ({
    key: x.key,
    href: x.href,
    tone: x.bucket === 'review' ? 'gold' : undefined,
    cells: {
      task: <TaskCell x={x} />,
      ref: x.ref ? <bdi className="num">{ltr(x.ref)}</bdi> : null,
      who: x.who,
      since: x.since ? formatDate(x.since) : null,
    },
    actions: (
      <Btn href={x.href} size="sm" kind={x.bucket === 'review' ? 'primary' : 'line'} prefetch={false}>
        {x.cta}
      </Btn>
    ),
  }))

  return (
    <>
      <PageHead
        kicker={dateLabel}
        title={`${hour < 13 ? w.morning : w.evening}${first ? `${locale === 'ar' ? '،' : ','} ${first}` : ''}`}
        sub={`${roleName ?? w.roleFallback} · ${sentence}`}
        action={
          <Btn href={`/${locale}/tache`} kind="gold" ai="toolbox">
            {t.tache.openTaskMode}
          </Btn>
        }
        more={
          shortcuts.length > 0 ? (
            <>
              {shortcuts.map((s) => (
                <MoreItem key={s.href} href={s.href} ai={s.ai} label={s.label} />
              ))}
            </>
          ) : undefined
        }
        moreLabel={w.shortcuts}
        closeLabel={v.close}
      >
        {teams.length > 1 ? (
          <Chips
            label={y.view}
            items={[{ href: hrefOf(bucket, 'all'), label: y.teams.all, count: tasks.length, on: view === 'all' }, ...teams.map((team) => ({ href: hrefOf(bucket, team), label: y.teams[team], count: tasks.filter((x) => x.team === team).length, on: view === team }))]}
          />
        ) : null}
      </PageHead>

      <Stats label={w.counters}>
        <Stat value={formatNumber(counts.review)} label={y.buckets.review} hint={w.reviewHint} tone={counts.review > 0 ? 'gold' : undefined} ai="medal" href={hrefOf(bucket === 'review' ? 'all' : 'review')} on={bucket === 'review'} />
        <Stat value={formatNumber(counts.todo)} label={y.buckets.todo} hint={w.todoHint} ai="toolbox" href={hrefOf(bucket === 'todo' ? 'all' : 'todo')} on={bucket === 'todo'} />
        <Stat value={formatNumber(counts.wait)} label={y.buckets.wait} hint={w.waitHint} ai="stopwatch" href={hrefOf(bucket === 'wait' ? 'all' : 'wait')} on={bucket === 'wait'} />
      </Stats>

      {showPay || showPartners ? (
        <Grid kind="wide">
          {showPay ? (
            <Suspense fallback={<Skel h="8.5rem" r="20px" />}>
              <PayCard locale={locale} t={t} base={base} />
            </Suspense>
          ) : null}
          {showPartners ? (
            <Card title={w.partners} ai="handshake" action={<Btn href={`${base}/fournisseurs`} size="sm" kind="line">{w.partnersOpen}</Btn>}>
              {partnerTasks.length === 0 ? (
                <p className="ak-sub">{w.partnersNone}</p>
              ) : (
                <ul className="ak-today-chips">
                  {partnerTasks.map((x) => (
                    <li key={x.key}>
                      <Link href={x.href}>
                        <span>{x.title}</span>
                        <Count n={x.n} />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          ) : null}
        </Grid>
      ) : null}

      <Section id="today-list" title={bucket === 'all' ? y.list : `${y.list} · ${y.buckets[bucket]}`}>
        <Table cols={cols} rows={rows} caption={y.list} actionsLabel={v.kit.actions} empty={<Empty ai="medal" title={y.empty} />} />
      </Section>

      {has('catalog.read') ? (
        <details id="today-numbers" className="ak-fold">
          <summary>{y.numbers}</summary>
          <div>
            <Suspense fallback={<Skel h="5rem" />}>
              <Numbers has={has} locale={locale} t={t} base={base} />
            </Suspense>
          </div>
        </details>
      ) : null}
    </>
  )
}

/** a line of the work list: what, the count, and why */
function TaskCell({ x }: { x: TodayTask }) {
  return (
    <span className="ak-task" data-task={x.key} data-bucket={x.bucket} data-team={x.team}>
      <b>
        {x.title}
        <Count n={x.n} />
      </b>
      {x.reason ? <small>{x.reason}</small> : null}
    </span>
  )
}

/** Saturday's pay, all sites together (streams in) */
async function PayCard({ locale, t, base }: { locale: Locale; t: Dict; base: string }) {
  const w = t.v4admin.today
  const pay = await getSaturdayPay(tunisToday())
  return (
    <Card title={withN(w.pay, formatDate(pay.saturday))} sub={pay.workers > 0 ? withN(w.payWho, pay.workers).replace('{s}', String(pay.sites)) : undefined} ai="wallet" action={<Btn href={`${base}/kashf`} size="sm" kind="line">{w.payOpen}</Btn>}>
      {pay.workers === 0 ? (
        <p className="ak-sub">{w.payNone}</p>
      ) : (
        <div className="ak-today-money">
          <span>
            <small className="ak-stat-l">{w.payEarned}</small>
            <br />
            <Money value={pay.earned} locale={locale} size="lg" />
          </span>
          <span>
            <small className="ak-stat-l">{w.payPaid}</small>
            <br />
            <Money value={pay.paid} locale={locale} words={false} />
          </span>
          {pay.pending > 0 ? (
            <span>
              <small className="ak-stat-l">{w.payPending}</small>
              <br />
              <Money value={pay.pending} locale={locale} words={false} size="sm" />
            </span>
          ) : null}
        </div>
      )}
    </Card>
  )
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
