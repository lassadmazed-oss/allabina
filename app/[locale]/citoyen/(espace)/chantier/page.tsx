import Link from 'next/link'
import ClientReports from '@/components/client/ClientReports'
import { ClientKpis, LeadCard, NextStepCard, PaymentsStatement, StageStrip } from '@/components/client/ClientParts'
import WeeklyClient from '@/components/tache/WeeklyClient'
import { Card, Empty, Flash, PageHeader } from '@/components/ui'
import { requireCitizen } from '@/lib/auth'
import { getClientReports } from '@/lib/client-site'
import { getClientOverview, projectLeadOf } from '@/lib/client-space'
import { getDict, toLocale } from '@/lib/i18n'
import { getPhases } from '@/lib/site-queries'
import { videoLinks } from '@/lib/site-video'
import { clientWeeklyReports } from '@/lib/tache-queries'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).clientSpace.doors.photos }
}

/** كم تقرير يطلع هنا؛ الباقي في «كلّ التقارير والتصاور» (صفحة حضيرة المطلب، بالصفحات) */
const LATEST = 3

/**
 * C3 «صور الورشة» (07/12/2026، «استوديو التصميم»): الحريف يتفرّج على دارو وهي تتبنى — شريط المراحل، آخر التقارير
 * المصادق عليها بتصاورها وملاحظة رئيس الحضيرة، كشف الدفعات (كلّ قسط، المدفوع، والباقي)، و«عندك سؤال على الورشة؟»
 * مع مسؤول المشروع. يتفرّج برك: لا مصادقة، لا تعليق.
 */
export default async function ClientSiteDoor({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const d = t.clientSpace
  const session = await requireCitizen(locale)
  const base = `/${locale}/citoyen`

  const { request, project, stages, statement, progress } = await getClientOverview(session.citizenId)
  if (!project || !request) {
    return (
      <>
        <PageHeader title={d.doors.photos} lede={d.siteLede} />
        <Flash ok={sp.ok} err={sp.err} t={t} />
        <NextStepCard title={d.noProjectTitle} body={d.noSite} href={`${base}/devis`} cta={d.doors.devis} />
      </>
    )
  }

  // تقارير الجمعة المصادق عليها (T6، 07/12/2026)
  const [{ reports }, phases, lead, weekly] = await Promise.all([getClientReports(project.id), getPhases(), projectLeadOf(project.id), clientWeeklyReports(project.id)])
  const latest = reports.slice(0, LATEST)
  const links = await videoLinks(latest.flatMap((r) => r.media.filter((m) => m.kind === 'video' && m.storage_path).map((m) => m.storage_path as string)))
  const subject = `${t.clientSite.mailSubject} ${request.ref}`

  return (
    <>
      <PageHeader title={d.doors.photos} lede={d.siteLede} />
      <Flash ok={sp.ok} err={sp.err} t={t} />
      <div className="grid gap-4">
        {/* order F (07/12): the three figures left the home («مشروعي» = one next step) and live here, with the stages */}
        <ClientKpis project={project} paid={statement?.paid ?? 0} progress={progress} locale={locale} t={t} />
        <Card title={d.stagesTitle}>
          <StageStrip stages={stages} locale={locale} t={t} />
        </Card>

        <WeeklyClient reports={weekly} phases={phases} locale={locale} />

        <section aria-labelledby="client-reports-title">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 id="client-reports-title" className="display text-lg font-extrabold text-ink">
              {d.reportsTitle}
            </h2>
            {reports.length > 0 && (
              <Link id="client-reports-all" href={`${base}/demandes/${request.id}/chantier`} className="text-sm font-semibold text-brand underline underline-offset-4">
                {d.allReports}
              </Link>
            )}
          </div>
          {latest.length === 0 ? <Empty>{t.clientSite.empty}</Empty> : <ClientReports reports={latest} phases={phases} links={links} subject={subject} locale={locale} t={t} />}
        </section>

        {statement && <PaymentsStatement statement={statement} locale={locale} t={t} />}
        <LeadCard lead={lead} subject={subject} t={t} />
      </div>
    </>
  )
}
