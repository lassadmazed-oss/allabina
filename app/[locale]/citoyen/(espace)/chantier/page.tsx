import Link from 'next/link'
import ClientReports from '@/components/client/ClientReports'
import { ClientKpis, LeadCard, NextStepCard, PaymentsStatement, StageStrip } from '@/components/client/ClientParts'
import { Ai } from '@/components/espaces/Ai'
import WeeklyClient from '@/components/tache/WeeklyClient'
import { Flash } from '@/components/ui'
import { requireCitizen } from '@/lib/auth'
import { getClientReports } from '@/lib/client-site'
import { getClientOverview, projectLeadOf } from '@/lib/client-space'
import { formatNumber, ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { equipeDict } from '@/lib/i18n/esp-equipe'
import { getPhases } from '@/lib/site-queries'
import { videoLinks } from '@/lib/site-video'
import { clientWeeklyReports } from '@/lib/tache-queries'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).clientSpace.doors.photos }
}

/** The latest day here, with its photos; every report and photo is on the request's site page */
const LATEST = 1

/**
 * C3 «صور الورشة» (07/12/2026، «استوديو التصميم»): الحريف يتفرّج على دارو وهي تتبنى — شريط المراحل، آخر التقارير
 * المصادق عليها بتصاورها وملاحظة رئيس الحضيرة، كشف الدفعات (كلّ قسط، المدفوع، والباقي)، و«عندك سؤال على الورشة؟»
 * مع مسؤول المشروع. يتفرّج برك: لا مصادقة، لا تعليق.
 *
 * Compact (owner, 08/12/2026): no lede; the three figures in one box; the stages as one bar with the current one
 * named; the latest day with its photos; the project lead on one row; the payments and the Friday reports fold behind
 * one line. On a computer the lead and the folds sit beside the stages and the photos.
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
      <div className="cx-rq">
        <header className="cx-head cx-head--row">
          <h1>{d.doors.photos}</h1>
        </header>
        <Flash ok={sp.ok} err={sp.err} t={t} />
        <NextStepCard title={d.noProjectTitle} body={d.noSite} href={`${base}/devis`} cta={d.doors.devis} />
      </div>
    )
  }

  // تقارير الجمعة المصادق عليها (T6، 07/12/2026)
  const [{ reports }, phases, lead, weekly] = await Promise.all([getClientReports(project.id), getPhases(), projectLeadOf(project.id), clientWeeklyReports(project.id)])
  const latest = reports.slice(0, LATEST)
  const links = await videoLinks(latest.flatMap((r) => r.media.filter((m) => m.kind === 'video' && m.storage_path).map((m) => m.storage_path as string)))
  const subject = `${t.clientSite.mailSubject} ${request.ref}`
  const w = equipeDict(locale).t6

  return (
    <div className="cx-rq cx-site">
      <header className="cx-head cx-head--row">
        <h1>
          {d.doors.photos} <span className="cx-ref num">{ltr(request.ref)}</span>
        </h1>
      </header>
      <Flash ok={sp.ok} err={sp.err} t={t} />
      {/* order F (07/12): the three figures left the home («مشروعي» = one next step) and live here, with the stages */}
      <ClientKpis project={project} paid={statement?.paid ?? 0} progress={progress} locale={locale} t={t} />

      <div className="cx-rq-grid">
        <div className="cx-rq-main">
          <section className="cx-box" aria-label={d.stagesTitle}>
            <StageStrip stages={stages} locale={locale} t={t} />
          </section>

          <section aria-labelledby="client-reports-title" className="cx-site-reports">
            <div className="cx-site-reports-head">
              <h2 id="client-reports-title" className="cx-dsub">
                {d.reportsTitle} {reports.length > 0 && <span className="num">({formatNumber(reports.length)})</span>}
              </h2>
              {reports.length > 0 && (
                <Link id="client-reports-all" href={`${base}/demandes/${request.id}/chantier`} className="cx-inline-link">
                  {/* on a phone «شوف ↗» beside the title, one line; the full words stay its name (client compact, 09/12/2026) */}
                  <span className="max-sm:sr-only">{d.allReports}</span>
                  <span className="sm:hidden" aria-hidden="true">
                    {t.v4espaces.home.see} ↗
                  </span>
                </Link>
              )}
            </div>
            {latest.length === 0 ? <p className="cx-box cx-dquiet">{t.clientSite.empty}</p> : <ClientReports reports={latest} phases={phases} links={links} subject={subject} locale={locale} t={t} />}
          </section>
        </div>

        <div className="cx-rq-side">
          <LeadCard lead={lead} subject={subject} t={t} />
          {statement && <PaymentsStatement statement={statement} locale={locale} t={t} />}
          {weekly.length > 0 && (
            <details className="cx-fold cx-weekly" id="client-weekly-fold">
              <summary>
                <Ai name="roadmap" size={26} />
                <b>{w.clientTitle}</b>
                <span className="cx-fold-n num">{formatNumber(weekly.length)}</span>
              </summary>
              <div className="cx-fold-in">
                <WeeklyClient reports={weekly} phases={phases} locale={locale} />
              </div>
            </details>
          )}
        </div>
      </div>
    </div>
  )
}
