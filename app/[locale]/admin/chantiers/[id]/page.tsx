import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import Icon from '@/components/Icon'
import { ProgressBar, ReportStatusPill, TaskStatusPill, dayLabel } from '@/components/site'
import { StoryMissionLanding } from '@/components/StoryTeam'
import { MyFloatCard, SiteNeedsCard, SiteTransportsCard } from '@/components/SiteDay'
import { IncomingGoodsCard } from '@/components/SiteReception'
import { ProjectStatusPill } from '@/components/status'
import { Card, Empty, Field, Flash, PageHeader, Pill, btnGhost, btnGold, btnPrimary, inputCls } from '@/components/ui'
import { requireStaff } from '@/lib/auth'
import { formatDate, formatMoney, formatNumber, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getAllUnits } from '@/lib/queries'
import { getAdvanceRequests, getFloats, getSiteArrivals, getSiteNeeds, getSiteOrders, getSiteTransports } from '@/lib/site-day-queries'
import { getCosts, getMembers, getPhaseRows, getPhases, getReports, getSiteAccess, getSiteProject, getStoryMission, getTasks, type Task } from '@/lib/site-queries'
import { costTotals, currentPhase, isIsoDate, isLate, overallProgress, seesGoods, seesTransports, tunisToday } from '@/lib/sites'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).chantier.title }
}

/**
 * الحضيرة: تقرير اليوم في الأعلى، ثمّ المهامّ، المراحل، الفريق والتقارير.
 * من في الفريق يرى ويكتب؛ من يدير الحضائر يكوّن الفريق ويوزّع المهامّ.
 *
 * خفيفة (04/12/2026، «باهي كمّل خفّف صفحة الحضيرة»): كانت فيها 44 فورم و207 خانة. توّا تقرا برك:
 * المهمّة تفتح شاشتها (`taches/[task]`)، «مهمّة جديدة» (`taches/nouvelle`)، «بدّل التقدّم» (`etapes`)،
 * «نظّم الفريق» (`equipe`) — كلّ نموذج في شاشتو والنتيجة فوق. فورم وحيد باقي: «تقرير يوم آخر».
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
  const [project, phases, phaseRows, members, tasks, reports, costs, needs, floats, transports, orders, arrivals, units, myRequests] = await Promise.all([
    getSiteProject(id),
    getPhases(),
    getPhaseRows(id),
    getMembers(id),
    getTasks(id),
    reportsRead,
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

  // صفحة خفيفة (04/12/2026): المهمّة سطر يفتح شاشتها — «بديت»، «كملت»، المكلَّف والأجل غادي، النتيجة فوق
  const taskRow = (task: Task) => (
    <li key={task.id}>
      <Link href={`${page}/taches/${task.id}`} className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-line bg-surface p-3 transition hover:border-brand">
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-ink">{taskTitle(task)}</span>
          <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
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
          </span>
        </span>
        <TaskStatusPill status={task.status} t={t} />
      </Link>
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
          statementHref={access.pay || access.validator || access.all ? `${page}/kashf` : null}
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
        {(access.pay || access.validator || access.all) && (
          <Link id="nav-kashf" href={`${page}/kashf`} className="shrink-0 rounded-full border border-line-strong bg-surface px-3 py-1.5 font-medium text-brand hover:border-brand">
            {t.chantier.pay.mine.nav}
          </Link>
        )}
        <Link href={`${page}/dossier`} className="shrink-0 rounded-full border border-line-strong bg-surface px-3 py-1.5 font-medium text-brand hover:border-brand">
          {t.chantier.dossier}
        </Link>
        {canStory && (
          <Link href={`${page}/histoire`} className="shrink-0 rounded-full border border-[#f2d77e] bg-gold-soft px-3 py-1.5 font-semibold text-gold hover:border-gold-light">
            {t.chantier.story}
          </Link>
        )}
      </nav>

      {/* ── لوحة العمل اليومية للحضيرة: حاجة تعدّي لحاجة ── */}
      <div id="site-hub" className="grid gap-4 lg:grid-cols-12">
        <section className={`rounded-2xl border border-line bg-surface p-4 sm:p-5 ${access.pay || access.validator || access.all ? 'lg:col-span-7' : 'lg:col-span-8'}`}>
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

        <div className={`grid gap-4 ${access.pay || access.validator || access.all ? 'lg:col-span-5' : 'lg:col-span-4'}`}>
          {(access.pay || access.validator || access.all) && (
            <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
              <div className="flex items-center gap-2.5">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand text-gold-light">
                  <Icon name="coins" className="size-4" />
                </span>
                <div className="min-w-0">
                  <h2 className="display text-base font-extrabold text-ink">{t.admin3.sites.hubAccount}</h2>
                  <p className="text-xs text-muted">{t.admin3.sites.hubAccountHint}</p>
                </div>
              </div>
              <div className="mt-3.5 flex flex-wrap gap-2">
                <Link href={`${page}/khlas`} className={`${btnPrimary} min-h-11 flex-1 text-sm`}>
                  {t.admin3.sites.tabFriday}
                </Link>
                <Link href={`${page}/kashf`} className={`${btnGhost} min-h-11 text-sm`}>
                  {t.admin3.sites.tabStatement}
                </Link>
              </div>
            </section>
          )}

          <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
            <div className="flex items-center gap-2.5">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-gold-soft text-gold">
                <Icon name="helmet" className="size-4" />
              </span>
              <h2 className="display text-base font-extrabold text-ink">{t.admin3.sites.hubWork}</h2>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-bold">
              <a href="#taches" className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-canvas px-3 text-ink transition hover:bg-brand-soft">
                <span className="num text-brand">{formatNumber(open.length)}</span>
                <span>{t.admin3.sites.hubOpenTasks}</span>
              </a>
              {showGoods && (
                <a href="#livraisons" className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-canvas px-3 text-ink transition hover:bg-brand-soft">
                  <span className="num text-gold">{formatNumber(orders.length)}</span>
                  <span>{t.admin3.sites.hubIncoming}</span>
                </a>
              )}
              {canStory && (
                <Link href={`${page}/histoire`} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-gold-light bg-gold-soft px-3 text-ink transition hover:border-brand">
                  <Icon name="camera" className="size-3.5 text-gold" />
                  <span>{t.chantier.story}</span>
                </Link>
              )}
            </div>
          </section>
        </div>
      </div>

      {/* ── سلعة تنتظر الوصول: طلبية واحدة ← شاشة استلامها مباشرة ── */}
      {canReceive && orders.length > 0 && (
        <Link
          id="goods-banner"
          href={orders.length === 1 ? `${page}/reception/${orders[0].id}` : '#livraisons'}
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#f2d77e] bg-gold-soft px-4 py-3 transition hover:border-gold-light"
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
          <div className="mt-4 border-t border-line pt-4">
            <Link id="task-new" href={`${page}/taches/nouvelle`} className={`${btnPrimary} min-h-11`}>
              {t.chantier.newTask}
            </Link>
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
              <li key={p.code} className={`grid items-center gap-2 rounded-lg p-2.5 sm:grid-cols-[12rem_minmax(0,1fr)] ${p.code === phase?.code ? 'bg-gold-soft' : 'bg-canvas'}`}>
                <span className="text-sm font-bold text-brand">{nameOf(locale, p)}</span>
                <ProgressBar value={value} label={nameOf(locale, p)} />
              </li>
            )
          })}
        </ul>
        {access.tasks && (
          <div className="mt-4 border-t border-line pt-4">
            <Link id="phases-edit" href={`${page}/etapes`} className={`${btnGhost} min-h-11`}>
              {t.chantier.phasesEdit}
            </Link>
          </div>
        )}
      </Card>

      {/* ── الفريق ── */}
      <Card title={t.chantier.teamTitle} hint={t.chantier.teamHint} className="mt-5">
        <div id="equipe" className="scroll-mt-4">
          {members.length === 0 ? (
            <Empty>{t.chantier.noTeam}</Empty>
          ) : (
            <ul className="grid gap-2 sm:grid-cols-2">
              {members.map((m) => (
                <li key={m.user_id} className="rounded-lg border border-line px-3 py-2.5">
                  <span className="block text-sm font-semibold break-words">{m.full_name}</span>
                  <span className="text-xs text-muted">{(t.chantier.siteRoles as Record<string, string>)[m.site_role] ?? m.site_role}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        {access.team && (
          <div className="mt-4 border-t border-line pt-4">
            <Link id="team-edit" href={`${page}/equipe`} className={`${btnGhost} min-h-11`}>
              {t.chantier.teamEdit}
            </Link>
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
