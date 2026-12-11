import { notFound } from 'next/navigation'
import { Card, Field, btnGold, btnPrimary } from '@/components/ui'
import { Notice, PageHead } from '@/components/admin/kit'
import { loadPhaseTasksAction, saveSiteTaskAction } from '@/lib/actions/sites'
import { requireStaff } from '@/lib/auth'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getMembers, getPhaseRows, getPhases, getSiteAccess, getSiteProject } from '@/lib/site-queries'
import { currentPhase } from '@/lib/sites'
import { started } from '@/lib/early-read'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).chantier.newTask }
}

/**
 * «مهمّة جديدة» (04/12/2026، «باهي كمّل خفّف صفحة الحضيرة»): النموذجين اللي كانوا تحت المهامّ في صفحة الحضيرة.
 * مهامّ المرحلة الجاهزة ← صفحة الحضيرة والمهامّ فيها؛ مهمّة بيدك ← شاشتها، والنتيجة فوق.
 * لمن يوزّع المهامّ في هذه الحضيرة برك.
 */
export default async function NewSiteTaskPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  // السرعة (11/12/2026، «الإدارة رزينة»): قرايات الحضيرة تبدا مع الجلسة، موش بعد «يشوفها؟». الأبواب هي هي وبنفس
  // الترتيب (الجلسة، المعرّف، الباب)؛ القراية اللي تبدات قبل الباب ما تبان كان بعدو (lib/early-read.ts).
  const valid = isUuid(id)
  const dataRead = started(valid ? Promise.all([getSiteProject(id), getPhases(), getPhaseRows(id), getMembers(id)]) : Promise.resolve(null))
  const session = await requireStaff(locale, 'sites.tasks')
  if (!valid) notFound()
  const access = await getSiteAccess(session, id)
  if (!access?.tasks) notFound()

  const [project, phases, phaseRows, members] = (await dataRead)!
  if (!project) notFound()
  const c = t.chantier
  const phase = currentPhase(phases, phaseRows)
  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="project_id" value={id} />
    </>
  )
  const memberOptions = (
    <>
      <option value="">{c.unassigned}</option>
      {members.map((m) => (
        <option key={m.user_id} value={m.user_id}>
          {m.full_name}
        </option>
      ))}
    </>
  )

  return (
    <>
      <PageHead title={c.newTask} sub={`${project.ref} · ${project.name}`} />
      <Notice ok={sp.ok} err={sp.err} t={t} />

      <Card title={c.loadTitle} hint={c.loadHint}>
        <form action={loadPhaseTasksAction} className="grid gap-3 sm:grid-cols-2 sm:items-end @4xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
          {hidden}
          <Field label={c.phase}>
            <select id="load-phase" name="phase_code" defaultValue={phase?.code ?? ''} required className="ui-input">
              {phases.map((p) => (
                <option key={p.code} value={p.code}>
                  {nameOf(locale, p)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={c.assignee} optional={t.common.optional}>
            <select id="load-assignee" name="assigned_to" defaultValue="" className="ui-input">
              {memberOptions}
            </select>
          </Field>
          <button type="submit" className={`${btnGold} min-h-11 sm:col-span-2 sm:justify-self-start @4xl:col-span-1`}>
            {c.load}
          </button>
        </form>
      </Card>

      <Card title={c.newTask} className="mt-3">
        <form action={saveSiteTaskAction} className="grid gap-3">
          {hidden}
          <div className="grid gap-3 @4xl:grid-cols-2">
            <Field label={c.taskTitle}>
              <input id="task-title" name="title" required minLength={2} maxLength={160} className="ui-input" />
            </Field>
            <Field label={c.taskDetails} optional={t.common.optional}>
              <input id="task-details" name="details" maxLength={600} className="ui-input" />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 @4xl:grid-cols-3">
            <Field label={c.phase}>
              <select id="task-phase" name="phase_code" defaultValue={phase?.code ?? ''} className="ui-input">
                <option value="">{c.anyPhase}</option>
                {phases.map((p) => (
                  <option key={p.code} value={p.code}>
                    {nameOf(locale, p)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={c.due} optional={t.common.optional}>
              <input id="task-due" name="due_date" type="date" dir="ltr" className="ui-input" />
            </Field>
            <Field label={c.assignee} optional={t.common.optional}>
              <select id="task-assignee" name="assigned_to" defaultValue="" className="ui-input">
                {memberOptions}
              </select>
            </Field>
          </div>
          <button type="submit" className={`${btnPrimary} min-h-11 sm:justify-self-start`}>
            {c.addTask}
          </button>
        </form>
      </Card>
    </>
  )
}
