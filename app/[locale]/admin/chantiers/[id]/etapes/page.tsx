import { notFound } from 'next/navigation'
import { ProgressBar } from '@/components/site'
import { Card, btnGhost } from '@/components/ui'
import { Notice, PageHead } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
import '@/styles/v4/admin-fit.css'
import { setPhaseProgressAction } from '@/lib/actions/sites'
import { requireStaff } from '@/lib/auth'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getPhaseRows, getPhases, getSiteAccess, getSiteProject } from '@/lib/site-queries'
import { currentPhase, overallProgress } from '@/lib/sites'
import { started } from '@/lib/early-read'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).chantier.phasesScreen }
}

/**
 * «بدّل التقدّم» (04/12/2026، «باهي كمّل خفّف صفحة الحضيرة»): نسبة كلّ مرحلة كانت خانة في صفحة الحضيرة؛
 * توّا الصفحة تورّي الأعمدة برك وهذه الشاشة تبدّلها. كلّ «سجّل» يرجع لهنا والنتيجة فوق.
 * لمن يوزّع المهامّ في هذه الحضيرة برك، كيما قبل.
 */
export default async function SitePhasesPage({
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
  const dataRead = started(valid ? Promise.all([getSiteProject(id), getPhases(), getPhaseRows(id)]) : Promise.resolve(null))
  const session = await requireStaff(locale, 'sites.tasks')
  if (!valid) notFound()
  const access = await getSiteAccess(session, id)
  if (!access?.tasks) notFound()

  const [project, phases, phaseRows] = (await dataRead)!
  if (!project) notFound()
  const c = t.chantier
  const now = currentPhase(phases, phaseRows)

  return (
    <>
      <PageHead title={c.phasesScreen} sub={`${project.ref} · ${project.name}`} />
      <Notice ok={sp.ok} err={sp.err} t={t} />
      <Card>
        <div className="mb-3">
          <ProgressBar value={overallProgress(phases, phaseRows)} label={c.progress} />
        </div>
        {/* compact: the 20 rows scroll in their own box, two by two on a wide screen */}
        <Fit min={240} label={c.phasesTitle}>
          <ul id="phases-form" className="grid gap-1.5 @4xl:grid-cols-2">
            {phases.map((p) => {
              const value = phaseRows.find((r) => r.phase_code === p.code)?.progress ?? 0
              return (
                <li key={p.code} className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 rounded-lg px-2.5 py-1.5 sm:grid-cols-[minmax(0,9rem)_minmax(0,1fr)_auto] ${p.code === now?.code ? 'bg-gold-soft' : 'bg-canvas'}`}>
                  <span className="text-sm font-bold text-brand">{nameOf(locale, p)}</span>
                  <div className="order-last col-span-2 sm:order-none sm:col-span-1">
                    <ProgressBar value={value} label={nameOf(locale, p)} />
                  </div>
                  <form action={setPhaseProgressAction} className="flex items-center gap-2">
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="project_id" value={id} />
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
                      aria-label={`${c.progress} — ${nameOf(locale, p)}`}
                      className="ui-input num w-20"
                    />
                    <button type="submit" className={`${btnGhost} min-h-11`}>
                      {c.record}
                    </button>
                  </form>
                </li>
              )
            })}
          </ul>
        </Fit>
      </Card>
    </>
  )
}
