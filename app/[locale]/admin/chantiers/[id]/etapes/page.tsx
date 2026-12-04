import { notFound } from 'next/navigation'
import { ProgressBar } from '@/components/site'
import { Card, Flash, PageHeader, btnGhost } from '@/components/ui'
import { setPhaseProgressAction } from '@/lib/actions/sites'
import { requireStaff } from '@/lib/auth'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getPhaseRows, getPhases, getSiteAccess, getSiteProject } from '@/lib/site-queries'
import { currentPhase, overallProgress } from '@/lib/sites'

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
  const session = await requireStaff(locale, 'sites.tasks')
  if (!isUuid(id)) notFound()
  const access = await getSiteAccess(session, id)
  if (!access?.tasks) notFound()

  const [project, phases, phaseRows] = await Promise.all([getSiteProject(id), getPhases(), getPhaseRows(id)])
  if (!project) notFound()
  const c = t.chantier
  const now = currentPhase(phases, phaseRows)

  return (
    <>
      <PageHeader title={c.phasesScreen} lede={`${project.ref} · ${project.name}`} />
      <Flash ok={sp.ok} err={sp.err} t={t} />
      <Card title={c.phasesTitle} hint={c.phasesHint}>
        <div className="mb-4">
          <ProgressBar value={overallProgress(phases, phaseRows)} label={c.progress} />
        </div>
        <ul id="phases-form" className="grid gap-2">
          {phases.map((p) => {
            const value = phaseRows.find((r) => r.phase_code === p.code)?.progress ?? 0
            return (
              <li key={p.code} className={`grid items-center gap-2 rounded-lg p-2.5 sm:grid-cols-[12rem_minmax(0,1fr)_auto] ${p.code === now?.code ? 'bg-gold-soft' : 'bg-canvas'}`}>
                <span className="text-sm font-bold text-brand">{nameOf(locale, p)}</span>
                <ProgressBar value={value} label={nameOf(locale, p)} />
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
      </Card>
    </>
  )
}
