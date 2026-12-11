import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import PrintButton from '@/components/PrintButton'
import { MediaTile, ProgressBar, ReportStatusPill, costLabel, dayLabel } from '@/components/site'
import { Card, Empty, btnGhost, btnPrimary } from '@/components/ui'
import { PageHead } from '@/components/admin/kit'
import { requireStaff } from '@/lib/auth'
import { formatDate, formatMoney, formatNumber, formatQuantity, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getCosts, getEntries, getMedia, getPhaseRows, getPhases, getReports, getSiteAccess, getSiteProject, getTasks, isVideoFile } from '@/lib/site-queries'
import { videoLinks } from '@/lib/site-video'
import { byPhase, costTotals, overallProgress } from '@/lib/sites'
import { started } from '@/lib/early-read'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).chantier.dossierTitle }
}

/**
 * دوسي المشروع — «يتكوّن دوسي بالإيتاب نتاعو بتصاورو، من أوّل نهار».
 * لا يُكتب هنا شيء: الصفحة تجمع ما كتبه الفريق يوماً بيوم، مرحلةً بمرحلة.
 * المصاريف لمن يسيّر الحضيرة ومن يصادق؛ المعماري والمهندس يريان الأشغال والصور.
 */
export default async function SiteDossierPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  const t = getDict(locale)
  // السرعة (11/12/2026، «الإدارة رزينة»): قرايات الحضيرة تبدا مع الجلسة، موش بعد «يشوفها؟». الأبواب هي هي وبنفس
  // الترتيب (الجلسة، المعرّف، الباب)؛ القراية اللي تبدات قبل الباب ما تبان كان بعدو (lib/early-read.ts).
  // روابط الفيديوهات كي توصل الصور، والسطور كي توصل التقارير؛ المصاريف بعد الباب (لمن يشوف الفلوس برك)
  const valid = isUuid(id)
  const dataRead = started(valid ? Promise.all([getSiteProject(id), getPhases(), getPhaseRows(id), getReports(id), getMedia(id), getTasks(id)]) : Promise.resolve(null))
  const entriesRead = started(dataRead.then((d) => getEntries((d?.[3] ?? []).map((r) => r.id))))
  const session = await requireStaff(locale, 'sites.work')
  if (!valid) notFound()
  // الروابط الموقّعة ما تتعملش قبل الجلسة: تبدا هنا، مع فحص الحضيرة
  const linksRead = started(dataRead.then((d) => videoLinks((d?.[4] ?? []).filter(isVideoFile).map((m) => m.storage_path as string))))
  const access = await getSiteAccess(session, id)
  if (!access) notFound()

  const site = `/${locale}/admin/chantiers/${id}`
  const [project, phases, phaseRows, reports, media, tasks] = (await dataRead)!
  if (!project) notFound()
  // الفيديو المرفوع (قصّة النجاح) يتشاف برابط موقّع قصير الأجل
  const seesMoney = access.costs || access.validator
  const reportIds = reports.map((r) => r.id)
  const [links, entries, costs] = await Promise.all([linksRead, entriesRead, seesMoney ? getCosts(reportIds) : Promise.resolve([])])

  // من الأقدم إلى الأحدث: الدوسي يُقرأ كقصّة
  const days = [...reports].sort((a, b) => a.report_date.localeCompare(b.report_date))
  const reportsOf = byPhase(days)
  const mediaOf = byPhase(media)
  const tasksOf = byPhase(tasks)
  const sections = [...phases.map((p) => ({ code: p.code, name: nameOf(locale, p) })), { code: '', name: t.chantier.noPhase }]
  const first = days[0]?.report_date ?? null
  const last = days[days.length - 1]?.report_date ?? null

  return (
    <>
      <PageHead
        title={t.chantier.dossierTitle}
        sub={`${project.name} · ${project.ref}`}
        action={
          <span className="flex flex-wrap gap-2 print:hidden">
            <PrintButton label={t.chantier.print} className={btnPrimary} />
            <Link href={site} className={btnGhost}>
              {t.chantier.backToSite}
            </Link>
          </span>
        }
      />

      <Card>
        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-xs text-muted">{t.stories.type}</dt>
            <dd className="font-semibold">{nameOf(locale, project.project_types)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">{t.stories.where}</dt>
            <dd className="font-semibold">{nameOf(locale, project.governorates)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">{t.chantier.startedOn}</dt>
            <dd className="font-semibold">{formatDate(first)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">{t.chantier.lastDay}</dt>
            <dd className="font-semibold">{formatDate(last)}</dd>
          </div>
        </dl>
        <div className="mt-3">
          <ProgressBar value={overallProgress(phases, phaseRows)} label={t.chantier.progress} />
        </div>
        {seesMoney && costs.length > 0 && (
          <p className="mt-3 flex items-center justify-between gap-3 rounded-lg bg-canvas px-4 py-2.5 text-sm">
            <span className="font-semibold">{t.chantier.totalSite}</span>
            <span className="num display text-lg font-extrabold text-brand">{formatMoney(costTotals(costs).total, locale)}
            <AmountWords amount={costTotals(costs).total} locale={locale} /></span>
          </p>
        )}
      </Card>

      {/* compact: phases two by two on a wide screen; one with days of work takes the full width */}
      <div id="dossier-phases" className="mt-3 grid gap-2 @4xl:grid-cols-2">
      {sections.map((section) => {
        const phaseReports = reportsOf.get(section.code) ?? []
        const phaseMedia = mediaOf.get(section.code) ?? []
        const phaseTasks = tasksOf.get(section.code) ?? []
        // القسم «بلا مرحلة» لا يُعرض فارغاً
        if (section.code === '' && phaseReports.length === 0 && phaseMedia.length === 0 && phaseTasks.length === 0) return null
        const row = phaseRows.find((r) => r.phase_code === section.code)
        const ids = new Set(phaseReports.map((r) => r.id))
        const spend = seesMoney ? costTotals(costs.filter((c) => ids.has(c.report_id))).total : 0
        const doneTasks = phaseTasks.filter((x) => x.status === 'done').length
        const quiet = phaseReports.length === 0 && phaseMedia.length === 0
        if (quiet && phaseTasks.length === 0) {
          return (
            <section key={section.code} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border border-line bg-surface px-4 py-1.5">
              <h2 className="text-sm font-bold text-muted">{section.name}</h2>
              <div className="w-full max-w-40">
                <ProgressBar value={row?.progress ?? 0} label={section.name} />
              </div>
            </section>
          )
        }

        return (
          <section key={section.code || 'none'} className="rounded-xl border border-line bg-surface p-4 @4xl:col-span-2 print:break-inside-avoid-page">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="display text-lg font-bold text-brand">{section.name}</h2>
              {section.code !== '' && (
                <div className="w-full max-w-56">
                  <ProgressBar value={row?.progress ?? 0} label={section.name} />
                </div>
              )}
            </div>
            <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
              <span>
                <span className="num font-bold text-ink">{formatNumber(phaseReports.length)}</span> {t.chantier.daysWorked}
              </span>
              <span>
                <span className="num font-bold text-ink">{formatNumber(phaseMedia.filter((m) => m.kind === 'photo').length)}</span> {t.chantier.photosCount}
              </span>
              {phaseTasks.length > 0 && (
                <span>
                  <span className="num font-bold text-ink">{ltr(`${doneTasks}/${phaseTasks.length}`)}</span> {t.chantier.tasksDone}
                </span>
              )}
              {seesMoney && spend > 0 && (
                <span>
                  {t.chantier.phaseSpend}: <span className="num font-bold text-ink">{formatMoney(spend, locale)}
                  <AmountWords amount={spend} locale={locale} /></span>
                </span>
              )}
            </p>

            {quiet ? (
              <div className="mt-3">
                <Empty>{t.chantier.noActivity}</Empty>
              </div>
            ) : (
              <ol className="mt-4 grid gap-4">
                {phaseReports.map((r) => {
                  const dayEntries = entries.filter((e) => e.report_id === r.id)
                  const dayMedia = phaseMedia.filter((m) => m.report_id === r.id)
                  const dayCosts = seesMoney ? costs.filter((c) => c.report_id === r.id) : []
                  return (
                    <li key={r.id} className="border-s-2 border-gold-light ps-3 sm:ps-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link href={`${site}/rapport/${r.report_date}?step=envoi`} className="text-sm font-bold text-brand underline-offset-4 hover:underline">
                          {dayLabel(r.report_date, locale)}
                        </Link>
                        <ReportStatusPill status={r.status} t={t} />
                        {r.weather && <span className="text-xs text-muted">{(t.chantier.weathers as Record<string, string>)[r.weather]}</span>}
                        {dayCosts.length > 0 && <span className="num ms-auto text-xs font-bold text-ink">{formatMoney(costTotals(dayCosts).total, locale)}
                        <AmountWords amount={costTotals(dayCosts).total} locale={locale} /></span>}
                      </div>
                      {dayEntries.map((e) => (
                        <div key={e.id} className="mt-2">
                          <p className="text-xs font-semibold text-muted">
                            {e.author}
                            {e.site_role ? ` · ${(t.chantier.siteRoles as Record<string, string>)[e.site_role] ?? ''}` : ''}
                          </p>
                          <p className="text-sm leading-7 whitespace-pre-line text-ink">{e.body}</p>
                          {e.issues && <p className="mt-1 rounded-md border border-warn/25 bg-warn-soft px-3 py-1.5 text-sm leading-6 whitespace-pre-line text-warn">{e.issues}</p>}
                        </div>
                      ))}
                      {dayCosts.length > 0 && (
                        <p className="mt-2 text-xs leading-6 text-muted">
                          {dayCosts.map((c) => (c.kind === 'labor' ? `${costLabel(c, locale)} ${formatQuantity(c.quantity)}` : c.label)).join(' · ')}
                        </p>
                      )}
                      {dayMedia.length > 0 && (
                        <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                          {dayMedia.map((m) => (
                            <li key={m.id}>
                              <MediaTile media={m} t={t} src={m.storage_path ? links.get(m.storage_path) : undefined} />
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  )
                })}
                {/* صور بقيت بعد حذف مسودّة يومها */}
                {phaseMedia.some((m) => !m.report_id || !ids.has(m.report_id)) && (
                  <li>
                    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                      {phaseMedia
                        .filter((m) => !m.report_id || !ids.has(m.report_id))
                        .map((m) => (
                          <li key={m.id}>
                            <MediaTile media={m} t={t} src={m.storage_path ? links.get(m.storage_path) : undefined} />
                          </li>
                        ))}
                    </ul>
                  </li>
                )}
              </ol>
            )}
          </section>
        )
      })}
      </div>
    </>
  )
}
