import { notFound, redirect } from 'next/navigation'
import { TaskStatusPill } from '@/components/site'
import { Card, Field, Pill, btnDanger, btnGhost, btnPrimary } from '@/components/ui'
import { Notice, PageHead } from '@/components/admin/kit'
import KeepFold from '@/components/admin/kit/KeepFold'
import { assignSiteTaskAction, deleteSiteTaskAction, setSiteTaskStatusAction } from '@/lib/actions/sites'
import { requireStaff } from '@/lib/auth'
import { formatDate } from '@/lib/format'
import { isUuid, withFlash } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getMembers, getPhases, getSiteAccess, getSiteProject, getTask } from '@/lib/site-queries'
import { isLate, tunisToday } from '@/lib/sites'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).chantier.taskTitle }
}

/**
 * مهمّة وحدها (04/12/2026، «باهي كمّل خفّف صفحة الحضيرة»): كانت أزرارها ونماذجها في كلّ سطر من صفحة الحضيرة.
 * توّا السطر يفتح هذه الشاشة: «بديت»، «كملت» بملاحظة، «رجّعها»، المكلَّف والأجل، و«نحّي المهمّة» بعد «أكّد».
 * نفس الصلاحيات اللي كانت: صاحبها ولّا مهمّة بلا صاحب يبداها ويكمّلها؛ من يسيّر الحضيرة يرجّعها؛ من يوزّع المهامّ يبدّل وينحّي.
 * كلّ حفظ يرجع لهنا والنتيجة فوق؛ التنحية ترجع لصفحة الحضيرة.
 */
export default async function SiteTaskPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string; task: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const { locale: rawLocale, id, task: taskId } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireStaff(locale, 'sites.work')
  if (!isUuid(id) || !isUuid(taskId)) notFound()
  // السرعة (09/12/2026، تقرير السرعة #6): الحضيرة والمهمّة والمراحل تبدا مع فحص الصلاحية — كانت تستنّاه. ما يتستعمل
  // منها شيء قبل ما يعدّي الفحص (تتستنّى تحت، بعد `if (!access)`)؛ `.catch`: قراءة متروكة ما تطيّحش الخادم
  const early = Promise.all([getSiteProject(id), getTask(id, taskId), getPhases(), getMembers(id)])
  early.catch(() => undefined)
  const access = await getSiteAccess(session, id)
  if (!access) notFound()

  const [project, task, phases, team] = await early
  // الفريق لمن يوزّع المهامّ وحدو، كيما قبل
  const members = access.tasks ? team : []
  if (!project) notFound()
  // مهمّة تنحّات (إشعار قديم يحلّها بالضبط): صفحة الحضيرة، والسبب فوق — موش «ما لقيناهاش»
  if (!task) redirect(withFlash(`/${locale}/admin/chantiers/${id}`, 'err', 'task_gone'))

  const c = t.chantier
  const title = task.template ? nameOf(locale, task.template) : task.title
  const phase = phases.find((p) => p.code === task.phase_code)
  const canAct = access.costs || access.tasks || task.assigned_to === session.userId || task.assigned_to === null
  const isDone = task.status === 'done'
  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="project_id" value={id} />
      <input type="hidden" name="task_id" value={task.id} />
    </>
  )

  return (
    <>
      <PageHead title={title} sub={`${project.ref} · ${project.name}`} />
      <Notice ok={sp.ok} err={sp.err} t={t} />
      <KeepFold />

      <Card>
        <div id="task-head" className="flex flex-wrap items-center gap-2">
          <TaskStatusPill status={task.status} t={t} />
          {isLate(task, tunisToday()) && <Pill tone="red">{c.late}</Pill>}
        </div>
        {task.details && <p className="mt-3 text-sm leading-7 whitespace-pre-line text-ink">{task.details}</p>}
        <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          <div>
            <dt className="inline font-semibold text-muted">{c.phase}: </dt>
            <dd className="inline">{phase ? nameOf(locale, phase) : c.anyPhase}</dd>
          </div>
          <div>
            <dt className="inline font-semibold text-muted">{c.assignee}: </dt>
            <dd className="inline">{task.assignee ?? c.unassigned}</dd>
          </div>
          {task.due_date && (
            <div>
              <dt className="inline font-semibold text-muted">{c.due}: </dt>
              <dd className="inline">{formatDate(task.due_date)}</dd>
            </div>
          )}
          {isDone && task.done_at && (
            <div>
              <dt className="inline font-semibold text-muted">{c.doneAt}: </dt>
              <dd className="inline">{formatDate(task.done_at)}</dd>
            </div>
          )}
        </dl>
        {isDone && task.done_note && <p className="mt-3 rounded-md bg-canvas px-3 py-2 text-sm leading-6 text-ink-soft">{task.done_note}</p>}

        {canAct && !isDone && (
          <div className="mt-3 grid gap-3 border-t border-line pt-3 @4xl:grid-cols-[auto_minmax(0,1fr)] @4xl:items-end">
            {task.status === 'todo' && (
              <form action={setSiteTaskStatusAction}>
                {hidden}
                <input type="hidden" name="to" value="doing" />
                <button id="task-start" type="submit" className={`${btnGhost} min-h-12 w-full px-6 text-base sm:w-auto`}>
                  {c.start}
                </button>
              </form>
            )}
            <form action={setSiteTaskStatusAction} className="grid gap-2">
              {hidden}
              <input type="hidden" name="to" value="done" />
              <Field label={c.doneNote} optional={t.common.optional}>
                <textarea id="task-note" name="done_note" rows={2} maxLength={400} className="ui-input" />
              </Field>
              <button id="task-finish" type="submit" className={`${btnPrimary} min-h-12 w-full px-6 text-base sm:w-auto sm:justify-self-start`}>
                {c.finish}
              </button>
            </form>
          </div>
        )}

        {access.costs && isDone && (
          <form action={setSiteTaskStatusAction} className="mt-3 border-t border-line pt-3">
            {hidden}
            <input type="hidden" name="to" value="todo" />
            <button id="task-reopen" type="submit" className={`${btnGhost} min-h-11`}>
              {c.reopen}
            </button>
          </form>
        )}
      </Card>

      {access.tasks && !isDone && (
        <Card title={`${c.assignee} · ${c.due}`} className="mt-3">
          <form action={assignSiteTaskAction} className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_11rem_auto] sm:items-end">
            {hidden}
            <Field label={c.assignee}>
              <select id="task-assignee" name="assigned_to" defaultValue={task.assigned_to ?? ''} className="ui-input">
                <option value="">{c.unassigned}</option>
                {members.map((m) => (
                  <option key={m.user_id} value={m.user_id}>
                    {m.full_name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={c.due} optional={t.common.optional}>
              <input id="task-due" name="due_date" type="date" dir="ltr" defaultValue={task.due_date ?? ''} className="ui-input" />
            </Field>
            <button type="submit" className={`${btnGhost} min-h-11`}>
              {c.record}
            </button>
          </form>
        </Card>
      )}

      {access.tasks && (
        <details id="task-remove" className="mt-3 rounded-xl border border-line bg-surface px-4 py-3">
          <summary className="cursor-pointer text-sm font-semibold text-bad">{c.removeTask}</summary>
          <form action={deleteSiteTaskAction} className="mt-3 grid gap-3">
            {hidden}
            <p className="text-sm leading-6 text-muted">{c.removeTaskHint}</p>
            <button type="submit" className={`${btnDanger} min-h-11 sm:justify-self-start`}>
              {c.removeTaskConfirm}
            </button>
          </form>
        </details>
      )}
    </>
  )
}
