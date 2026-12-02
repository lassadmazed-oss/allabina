import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ProgressBar, ReportStatusPill, TaskStatusPill, dayLabel } from '@/components/site'
import { StoryMissionLanding } from '@/components/StoryTeam'
import { MyFloatCard, SiteNeedsCard, SiteTransportsCard } from '@/components/SiteDay'
import { IncomingGoodsCard } from '@/components/SiteReception'
import { ProjectStatusPill } from '@/components/status'
import { Card, Empty, Field, Flash, PageHeader, Pill, btnDanger, btnGhost, btnGold, btnPrimary, btnSmall, inputCls } from '@/components/ui'
import {
  addSiteMemberAction,
  assignSiteTaskAction,
  deleteSiteTaskAction,
  loadPhaseTasksAction,
  removeSiteMemberAction,
  saveSiteTaskAction,
  setPhaseProgressAction,
  setSiteTaskStatusAction,
} from '@/lib/actions/sites'
import { requireStaff } from '@/lib/auth'
import { formatDate, formatMoney, formatNumber, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getAllUnits } from '@/lib/queries'
import { getAdvanceRequests, getFloats, getSiteArrivals, getSiteNeeds, getSiteOrders, getSiteTransports } from '@/lib/site-day-queries'
import { getCosts, getMembers, getPhaseRows, getPhases, getReports, getSiteAccess, getSiteProject, getSiteStaff, getStoryMission, getTasks, type Task } from '@/lib/site-queries'
import { costTotals, currentPhase, defaultSiteRole, isIsoDate, isLate, overallProgress, seesGoods, seesTransports, SITE_ROLES, tunisToday } from '@/lib/sites'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).chantier.title }
}

/**
 * الحضيرة: تقرير اليوم في الأعلى، ثمّ المهامّ، المراحل، الفريق والتقارير.
 * من في الفريق يرى ويكتب؛ من يدير الحضائر يكوّن الفريق ويوزّع المهامّ.
 */
export default async function SitePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>
  searchParams: Promise<{ ok?: string; err?: string; jour?: string }>
}) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireStaff(locale, 'sites.work')
  if (!isUuid(id)) notFound()
  const [access, mission] = await Promise.all([getSiteAccess(session, id), getStoryMission(session.userId, id)])
  if (!access) {
    // قصّة النجاح مهمّة وحدها (25/11/2026): من كُلّف بها وليس في فريق الأشغال لا يرى من الحضيرة غير مهمّته
    if (!mission) notFound()
    const assigned = await getSiteProject(id)
    if (!assigned) notFound()
    return <StoryMissionLanding project={{ name: assigned.name, ref: assigned.ref }} shift={mission} site={`/${locale}/admin/chantiers/${id}`} t={t} />
  }
  // يحضّر القصّة: بعلامته، أو لأنّه كُلّف بقصّة هذه الحضيرة
  const canStory = access.story || mission !== null

  const base = `/${locale}/admin/chantiers`
  const page = `${base}/${id}`
  // «تقرير يوم آخر»: النموذج يرجع إلى هنا بالتاريخ، وهنا يُفتح تقريره
  if (sp.jour && isIsoDate(sp.jour)) redirect(`${page}/rapport/${sp.jour}`)

  const today = tunisToday()
  // طلبات السلعة لمن يطلبها أو يسيّر الحضائر؛ والعهدة لمن يكتب خدّامتها أو مصاريفها (24/11/2026)
  const seesNeeds = access.supply || access.all || access.validator
  // طلبات النقلة (25/11/2026): لمن يطلبها، يسجّل مصاريفها، أو يسيّر الحضائر. «اطلب نقلة» لمن أُعطي ذلك وحده.
  const showTransports = seesTransports(access)
  // السلعة الجاية (25/11/2026): لمن يستلمها، يطلبها، أو يسيّر الحضائر — المزوّد والكمّيات، بلا ثمن ولا مبلغ.
  // «سجّل الاستلام» لمن أُعطي ذلك وحده.
  const showGoods = seesGoods(access)
  // السرعة (25/11/2026): كلّ ما في الصفحة يتقرا مع بعضو بعد ما عرفنا شنوّا يحقّلو — كانت ثمانية رحلات متتابعة.
  // مصاريف التقارير وحدها تستنّى التقارير (تبدا كيف يوصلو، مع الباقي).
  const reportsRead = getReports(id, 30)
  // العهدة في أوّل الصفحة (30/11/2026): لمن يسيّر الحضيرة؛ «اطلب عهدة» لمن هو في فريقها
  const holdsFloat = access.costs && access.member
  const [project, phases, phaseRows, members, tasks, reports, staff, costs, needs, floats, transports, orders, arrivals, units, myRequests] = await Promise.all([
    getSiteProject(id),
    getPhases(),
    getPhaseRows(id),
    getMembers(id),
    getTasks(id),
    reportsRead,
    access.team ? getSiteStaff() : Promise.resolve([]),
    access.costs ? reportsRead.then((list) => getCosts(list.map((r) => r.id))) : Promise.resolve([]),
    seesNeeds ? getSiteNeeds(id) : Promise.resolve([]),
    access.costs ? getFloats(id) : Promise.resolve(new Map()),
    showTransports ? getSiteTransports(id) : Promise.resolve([]),
    showGoods ? getSiteOrders(id) : Promise.resolve([]),
    showGoods ? getSiteArrivals(id) : Promise.resolve([]),
    showGoods ? getAllUnits() : Promise.resolve([]),
    holdsFloat ? getAdvanceRequests(id, session.userId, 5) : Promise.resolve([]),
  ])
  if (!project) notFound()
  const myFloat = floats.get(session.userId) ?? null
  const myPending = myRequests.find((r) => r.status === 'pending') ?? null
  const showFloat = access.costs && (access.member || (myFloat !== null && (myFloat.given > 0 || myFloat.spent > 0 || myFloat.pending > 0)))
  const canReceive = access.receive && project.status !== 'archived'
  const unitName = (code: string) => {
    const u = units.find((x) => x.code === code)
    return u ? nameOf(locale, u) : code
  }

  const phase = currentPhase(phases, phaseRows)
  const todayReport = reports.find((r) => r.report_date === today) ?? null
  const phaseName = (code: string | null) => nameOf(locale, phases.find((p) => p.code === code))
  const taskTitle = (task: Task) => (task.template ? nameOf(locale, task.template) : task.title)

  const open = tasks.filter((x) => x.status !== 'done')
  const mine = open.filter((x) => x.assigned_to === session.userId)
  const others = open.filter((x) => x.assigned_to !== session.userId)
  const done = tasks.filter((x) => x.status === 'done')
  const candidates = staff.filter((u) => !members.some((m) => m.user_id === u.id))
  const canAct = (task: Task) => access.costs || access.tasks || task.assigned_to === session.userId || task.assigned_to === null

  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="project_id" value={id} />
    </>
  )

  const taskRow = (task: Task) => (
    <li key={task.id} className="rounded-lg border border-line bg-surface p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-ink">{taskTitle(task)}</p>
          {task.details && <p className="mt-0.5 text-xs leading-5 text-ink-soft">{task.details}</p>}
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
            {task.phase_code && <span>{phaseName(task.phase_code)}</span>}
            <span>
              {t.chantier.assignee}: {task.assignee ?? t.chantier.unassigned}
            </span>
            {task.due_date && (
              <span>
                {t.chantier.due}: {formatDate(task.due_date)}
              </span>
            )}
            {isLate(task, today) && <Pill tone="red">{t.chantier.late}</Pill>}
          </p>
          {task.status === 'done' && task.done_note && <p className="mt-1 text-xs leading-5 text-ink-soft">{task.done_note}</p>}
        </div>
        <TaskStatusPill status={task.status} t={t} />
      </div>

      {(canAct(task) || access.tasks) && (
        <div className="mt-3 flex flex-wrap items-end gap-2">
          {canAct(task) && task.status === 'todo' && (
            <form action={setSiteTaskStatusAction}>
              {hidden}
              <input type="hidden" name="task_id" value={task.id} />
              <input type="hidden" name="to" value="doing" />
              <button type="submit" className={`${btnGhost} min-h-11`}>
                {t.chantier.start}
              </button>
            </form>
          )}
          {canAct(task) && task.status !== 'done' && (
            <form action={setSiteTaskStatusAction} className="flex min-w-0 flex-1 flex-wrap items-end gap-2">
              {hidden}
              <input type="hidden" name="task_id" value={task.id} />
              <input type="hidden" name="to" value="done" />
              <input id={`note-${task.id}`} name="done_note" maxLength={400} placeholder={t.chantier.doneNote} aria-label={t.chantier.doneNote} className={`${inputCls} min-h-11 min-w-0 flex-1 basis-40`} />
              <button type="submit" className={`${btnPrimary} min-h-11`}>
                {t.chantier.finish}
              </button>
            </form>
          )}
          {access.costs && task.status === 'done' && (
            <form action={setSiteTaskStatusAction}>
              {hidden}
              <input type="hidden" name="task_id" value={task.id} />
              <input type="hidden" name="to" value="todo" />
              <button type="submit" className={`${btnGhost} ${btnSmall}`}>
                {t.chantier.reopen}
              </button>
            </form>
          )}
          {access.tasks && (
            <form action={deleteSiteTaskAction}>
              {hidden}
              <input type="hidden" name="task_id" value={task.id} />
              <button type="submit" className={`${btnDanger} ${btnSmall}`}>
                {t.common.remove}
              </button>
            </form>
          )}
        </div>
      )}

      {access.tasks && task.status !== 'done' && (
        <details className="mt-2">
          <summary className="cursor-pointer text-xs font-semibold text-brand">
            {t.chantier.assignee} · {t.chantier.due}
          </summary>
          <form action={assignSiteTaskAction} className="mt-2 grid gap-2 rounded-lg bg-canvas p-2.5 sm:grid-cols-[minmax(0,1fr)_11rem_auto] sm:items-end">
            {hidden}
            <input type="hidden" name="task_id" value={task.id} />
            <select id={`assign-${task.id}`} name="assigned_to" defaultValue={task.assigned_to ?? ''} aria-label={t.chantier.assignee} className="ui-input">
              <option value="">{t.chantier.unassigned}</option>
              {members.map((m) => (
                <option key={m.user_id} value={m.user_id}>
                  {m.full_name}
                </option>
              ))}
            </select>
            <input id={`due-${task.id}`} name="due_date" type="date" dir="ltr" defaultValue={task.due_date ?? ''} aria-label={t.chantier.due} className="ui-input" />
            <button type="submit" className={`${btnGhost} ${btnSmall}`}>
              {t.chantier.record}
            </button>
          </form>
        </details>
      )}
    </li>
  )

  return (
    <>
      <PageHeader
        title={project.name}
        lede={`${project.ref} · ${nameOf(locale, project.project_types)} · ${nameOf(locale, project.governorates)}${project.construction_methods ? ` · ${nameOf(locale, project.construction_methods)}` : ''}`}
        action={
          // «اعطي عهدة» (30/11/2026): لمن يعطي العهدة، شاشة وحدها
          session.permissions.has('expenses.advance') && project.status !== 'archived' ? (
            <Link id="aati-link" href={`/${locale}/admin/projets/${id}/ahda`} className={`${btnGold} min-h-11`}>
              {t.chantier.float.giveTitle}
            </Link>
          ) : undefined
        }
      />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      {showFloat && (
        <MyFloatCard
          state={myFloat ?? { given: 0, spent: 0, pending: 0, left: 0 }}
          pending={myPending}
          requestHref={holdsFloat && project.status !== 'archived' ? `${page}/ahda` : null}
          locale={locale}
          t={t}
        />
      )}

      <nav className="mb-4 flex gap-2 overflow-x-auto pb-1 text-sm">
        {(
          [
            ['#taches', t.chantier.sections.tasks],
            ['#etapes', t.chantier.sections.phases],
            ['#equipe', t.chantier.sections.team],
            ['#rapports', t.chantier.sections.reports],
          ] as const
        ).map(([href, label]) => (
          <a key={href} href={href} className="shrink-0 rounded-full border border-line-strong bg-surface px-3 py-1.5 font-medium text-brand hover:border-brand">
            {label}
          </a>
        ))}
        {seesNeeds && (
          <a href="#besoins" className="shrink-0 rounded-full border border-line-strong bg-surface px-3 py-1.5 font-medium text-brand hover:border-brand">
            {t.chantier.sections.needs}
          </a>
        )}
        {showTransports && (
          <a href="#transports" className="shrink-0 rounded-full border border-line-strong bg-surface px-3 py-1.5 font-medium text-brand hover:border-brand">
            {t.chantier.sections.transports}
          </a>
        )}
        {showGoods && (
          <a href="#livraisons" className="shrink-0 rounded-full border border-line-strong bg-surface px-3 py-1.5 font-medium text-brand hover:border-brand">
            {t.chantier.sections.incoming}
          </a>
        )}
        {(access.pay || access.validator || access.all) && (
          <Link id="nav-khlas" href={`${page}/khlas`} className="shrink-0 rounded-full border border-line-strong bg-surface px-3 py-1.5 font-medium text-brand hover:border-brand">
            {t.chantier.pay.nav}
          </Link>
        )}
        <Link href={`${page}/dossier`} className="shrink-0 rounded-full border border-line-strong bg-surface px-3 py-1.5 font-medium text-brand hover:border-brand">
          {t.chantier.dossier}
        </Link>
        {canStory && (
          <Link href={`${page}/histoire`} className="shrink-0 rounded-full border border-gold/40 bg-gold-soft px-3 py-1.5 font-semibold text-gold hover:border-gold">
            {t.chantier.story}
          </Link>
        )}
      </nav>

      {/* ── اليوم ── */}
      <section className="rounded-xl border border-line bg-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="v2-eyebrow text-xs font-semibold text-muted">{dayLabel(today, locale)}</p>
            <p className="mt-1 flex flex-wrap items-center gap-2">
              <span className="display text-lg font-bold text-brand">{t.chantier.todayReport}</span>
              <ReportStatusPill status={todayReport?.status ?? null} t={t} />
              <ProjectStatusPill status={project.status} t={t} />
            </p>
            <p className="mt-1 text-sm text-muted">
              {t.chantier.phaseNow}: <strong className="text-ink">{nameOf(locale, phase)}</strong>
            </p>
          </div>
          <Link href={`${page}/rapport/${today}`} className={`${todayReport ? btnPrimary : btnGold} min-h-12 w-full px-6 text-base sm:w-auto`}>
            {!todayReport ? t.chantier.writeToday : todayReport.status === 'draft' ? t.chantier.continueToday : t.chantier.seeToday}
          </Link>
        </div>
        <form className="mt-4 flex flex-wrap items-end gap-2 border-t border-line pt-4">
          <Field label={t.chantier.otherDay}>
            <input id="other-day" name="jour" type="date" dir="ltr" max={today} required className={`${inputCls} w-44`} />
          </Field>
          <button type="submit" className={btnGhost}>
            {t.chantier.go}
          </button>
        </form>
      </section>

      {/* ── سلعة تنتظر الوصول: طلبية واحدة ← شاشة استلامها مباشرة ── */}
      {canReceive && orders.length > 0 && (
        <Link
          id="goods-banner"
          href={orders.length === 1 ? `${page}/reception/${orders[0].id}` : '#livraisons'}
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gold/40 bg-gold-soft px-4 py-3 transition hover:border-gold"
        >
          <span className="text-sm font-bold text-gold">
            {t.chantier.goods.banner}: <span className="num">{formatNumber(orders.length)}</span>
          </span>
          <span className={`${btnGold} min-h-11`}>{orders.length === 1 ? t.chantier.goods.receive : t.chantier.goods.see}</span>
        </Link>
      )}

      {/* ── المهامّ ── */}
      <Card title={t.chantier.tasksTitle} hint={t.chantier.tasksHint} className="mt-5">
        <div id="taches" className="scroll-mt-4">
          {tasks.length === 0 ? (
            <Empty>{t.chantier.noTasks}</Empty>
          ) : (
            <div className="grid gap-4">
              {mine.length > 0 && (
                <div>
                  <h3 className="mb-2 text-sm font-bold text-brand">
                    {t.chantier.tasksMine} <span className="num text-gold">{formatNumber(mine.length)}</span>
                  </h3>
                  <ul className="grid gap-2">{mine.map(taskRow)}</ul>
                </div>
              )}
              {others.length > 0 && (
                <div>
                  <h3 className="mb-2 text-sm font-bold text-brand">
                    {t.chantier.tasksOthers} <span className="num text-gold">{formatNumber(others.length)}</span>
                  </h3>
                  <ul className="grid gap-2">{others.map(taskRow)}</ul>
                </div>
              )}
              {done.length > 0 && (
                <details>
                  <summary className="cursor-pointer text-sm font-bold text-ok">
                    {t.chantier.taskStatus.done} <span className="num">{formatNumber(done.length)}</span>
                  </summary>
                  <ul className="mt-2 grid gap-2">{done.map(taskRow)}</ul>
                </details>
              )}
            </div>
          )}
        </div>

        {access.tasks && (
          <div className="mt-5 grid gap-4 border-t border-line pt-4 lg:grid-cols-2">
            <form action={loadPhaseTasksAction} className="grid content-start gap-3 rounded-lg bg-canvas p-3">
              {hidden}
              <div>
                <h3 className="text-sm font-bold text-brand">{t.chantier.loadTitle}</h3>
                <p className="mt-0.5 text-xs leading-5 text-muted">{t.chantier.loadHint}</p>
              </div>
              <Field label={t.chantier.phase}>
                <select id="load-phase" name="phase_code" defaultValue={phase?.code ?? ''} required className="ui-input">
                  {phases.map((p) => (
                    <option key={p.code} value={p.code}>
                      {nameOf(locale, p)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t.chantier.assignee} optional={t.common.optional}>
                <select id="load-assignee" name="assigned_to" defaultValue="" className="ui-input">
                  <option value="">{t.chantier.unassigned}</option>
                  {members.map((m) => (
                    <option key={m.user_id} value={m.user_id}>
                      {m.full_name}
                    </option>
                  ))}
                </select>
              </Field>
              <button type="submit" className={btnGold}>
                {t.chantier.load}
              </button>
            </form>

            <form action={saveSiteTaskAction} className="grid content-start gap-3 rounded-lg bg-canvas p-3">
              {hidden}
              <h3 className="text-sm font-bold text-brand">{t.chantier.newTask}</h3>
              <Field label={t.chantier.taskTitle}>
                <input id="task-title" name="title" required minLength={2} maxLength={160} className="ui-input" />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={t.chantier.phase}>
                  <select id="task-phase" name="phase_code" defaultValue={phase?.code ?? ''} className="ui-input">
                    <option value="">{t.chantier.anyPhase}</option>
                    {phases.map((p) => (
                      <option key={p.code} value={p.code}>
                        {nameOf(locale, p)}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={t.chantier.due} optional={t.common.optional}>
                  <input id="task-due" name="due_date" type="date" dir="ltr" className="ui-input" />
                </Field>
              </div>
              <Field label={t.chantier.assignee} optional={t.common.optional}>
                <select id="task-assignee" name="assigned_to" defaultValue="" className="ui-input">
                  <option value="">{t.chantier.unassigned}</option>
                  {members.map((m) => (
                    <option key={m.user_id} value={m.user_id}>
                      {m.full_name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t.chantier.taskDetails} optional={t.common.optional}>
                <input id="task-details" name="details" maxLength={600} className="ui-input" />
              </Field>
              <button type="submit" className={btnPrimary}>
                {t.chantier.addTask}
              </button>
            </form>
          </div>
        )}
      </Card>

      {/* ── المراحل ── */}
      <Card title={t.chantier.phasesTitle} hint={t.chantier.phasesHint} className="mt-5">
        <div id="etapes" className="mb-4 scroll-mt-4">
          <ProgressBar value={overallProgress(phases, phaseRows)} label={t.chantier.progress} />
        </div>
        <ul className="grid gap-2">
          {phases.map((p) => {
            const row = phaseRows.find((r) => r.phase_code === p.code)
            const value = row?.progress ?? 0
            return (
              <li key={p.code} className={`grid items-center gap-2 rounded-lg p-2.5 sm:grid-cols-[12rem_minmax(0,1fr)_auto] ${p.code === phase?.code ? 'bg-gold-soft' : 'bg-canvas'}`}>
                <span className="text-sm font-bold text-brand">{nameOf(locale, p)}</span>
                <ProgressBar value={value} label={nameOf(locale, p)} />
                {access.tasks && (
                  <form action={setPhaseProgressAction} className="flex items-center gap-2">
                    {hidden}
                    <input type="hidden" name="phase_code" value={p.code} />
                    <input
                      id={`progress-${p.code}`}
                      name="progress"
                      type="number"
                      min={0}
                      max={100}
                      step={5}
                      defaultValue={value}
                      dir="ltr"
                      aria-label={`${t.chantier.progress} — ${nameOf(locale, p)}`}
                      className={`${inputCls} num w-20`}
                    />
                    <button type="submit" className={`${btnGhost} ${btnSmall}`}>
                      {t.chantier.record}
                    </button>
                  </form>
                )}
              </li>
            )
          })}
        </ul>
      </Card>

      {/* ── الفريق ── */}
      <Card title={t.chantier.teamTitle} hint={t.chantier.teamHint} className="mt-5">
        <div id="equipe" className="scroll-mt-4">
          {members.length === 0 ? (
            <Empty>{t.chantier.noTeam}</Empty>
          ) : (
            <ul className="grid gap-2 sm:grid-cols-2">
              {members.map((m) => (
                <li key={m.user_id} className="flex items-center justify-between gap-3 rounded-lg border border-line px-3 py-2.5">
                  <div className="min-w-0">
                    <span className="block text-sm font-semibold break-words">{m.full_name}</span>
                    <span className="text-xs text-muted">{(t.chantier.siteRoles as Record<string, string>)[m.site_role] ?? m.site_role}</span>
                  </div>
                  {access.team && (
                    <form action={removeSiteMemberAction}>
                      {hidden}
                      <input type="hidden" name="user_id" value={m.user_id} />
                      <button type="submit" className={`${btnDanger} ${btnSmall}`}>
                        {t.common.remove}
                      </button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        {access.team && candidates.length > 0 && (
          <div className="mt-4 grid gap-2 border-t border-line pt-4">
            {candidates.map((u) => (
              <form key={u.id} action={addSiteMemberAction} className="grid items-center gap-2 rounded-lg bg-canvas p-2.5 sm:grid-cols-[minmax(0,1fr)_14rem_auto]">
                {hidden}
                <input type="hidden" name="user_id" value={u.id} />
                <span className="min-w-0 text-sm font-semibold break-words">{u.full_name}</span>
                <select id={`role-${u.id}`} name="site_role" defaultValue={defaultSiteRole(u.roles)} aria-label={t.chantier.siteRole} className="ui-input">
                  {SITE_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {t.chantier.siteRoles[r]}
                    </option>
                  ))}
                </select>
                <button type="submit" className={`${btnPrimary} ${btnSmall}`}>
                  {t.chantier.addMember}
                </button>
              </form>
            ))}
          </div>
        )}
      </Card>

      {/* ── طلبات السلعة (العهدة في أوّل الصفحة) ── */}
      {seesNeeds && <SiteNeedsCard needs={needs} canAsk={access.supply && project.status !== 'archived'} askHref={`${page}/besoin`} locale={locale} t={t} />}
      {showTransports && <SiteTransportsCard transports={transports} canAsk={access.transport && project.status !== 'archived'} askHref={`${page}/transport`} locale={locale} t={t} />}
      {showGoods && <IncomingGoodsCard orders={orders} arrivals={arrivals} canReceive={canReceive} site={page} today={today} unitName={unitName} locale={locale} t={t} />}

      {/* ── التقارير ── */}
      <Card title={t.chantier.reportsTitle} className="mt-5">
        <div id="rapports" className="scroll-mt-4">
          {reports.length === 0 ? (
            <Empty>{t.chantier.noReports}</Empty>
          ) : (
            <ul className="grid gap-2">
              {reports.map((r) => {
                const total = access.costs ? costTotals(costs.filter((c) => c.report_id === r.id)).total : 0
                return (
                  <li key={r.id}>
                    <Link href={`${page}/rapport/${r.report_date}${r.status === 'draft' ? '' : '?step=envoi'}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-lg border border-line px-3 py-2.5 transition hover:border-brand">
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-brand">{dayLabel(r.report_date, locale)}</span>
                        <span className="text-xs text-muted">
                          {ltr(r.ref)} · {phaseName(r.phase_code)}
                          {r.submitter ? ` · ${t.chantier.sentBy} ${r.submitter}` : ''}
                        </span>
                      </span>
                      <span className="flex items-center gap-3">
                        {access.costs && total > 0 && <span className="num text-sm font-bold">{formatMoney(total, locale)}
                        <AmountWords amount={total} locale={locale} /></span>}
                        <ReportStatusPill status={r.status} t={t} />
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
        <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
          <Link href={`${page}/dossier`} className={btnGhost}>
            {t.chantier.dossier}
          </Link>
          {canStory && (
            <Link href={`${page}/histoire`} className={btnGold}>
              {t.chantier.story}
            </Link>
          )}
        </div>
      </Card>
    </>
  )
}
