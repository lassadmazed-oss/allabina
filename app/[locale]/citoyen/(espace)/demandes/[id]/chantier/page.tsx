import Link from 'next/link'
import { notFound } from 'next/navigation'
import ClientReports from '@/components/client/ClientReports'
import { Empty, PageHeader, btnPrimary } from '@/components/ui'
import { requireCitizen } from '@/lib/auth'
import { liveProjectId, REQUEST_PROJECT } from '@/lib/client-bin'
import { getClientReports } from '@/lib/client-site'
import { COMPANY } from '@/lib/company'
import { ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { getPhases } from '@/lib/site-queries'
import { videoLinks } from '@/lib/site-video'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).clientSite.title }
}

const mailto = (subject: string): string => `mailto:${COMPANY.email}?subject=${encodeURIComponent(subject)}`

/**
 * «حضيرتك» (29/11/2026): الحريف يتفرّج على تقارير حضيرتو وتصاورها — كان اللي صادقت عليهم الإدارة.
 * يتفرّج برك: لا زرّ مصادقة، لا تعليق. ملاحظاتو وطلبات التبديل بالإيميل، والفريق يجاوبو ويحسبلو التبديل.
 * المطلب يُقرأ بمعرّفه **وبملفّ صاحب الجلسة**: مطلب غيره، ولا مطلب موش مربوط بمشروع، «غير موجود».
 */
export default async function ClientSitePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>
  searchParams: Promise<{ avant?: string }>
}) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  const t = getDict(locale)
  const x = t.clientSite
  const { avant } = await searchParams
  const session = await requireCitizen(locale)
  if (!isUuid(id)) notFound()

  // the bin (manager 10/12/2026): a binned request, or a binned project, has no worksite for him (lib/client-bin.ts)
  const { data: request } = await sb().from('housing_requests').select(`id, ref, project_id, ${REQUEST_PROJECT}`).eq('id', id).eq('citizen_id', session.citizenId).is('deleted_at', null).maybeSingle()
  const projectId = request ? liveProjectId(request) : null
  if (!request || !projectId) notFound()

  const [{ reports, more }, phases] = await Promise.all([getClientReports(projectId, avant), getPhases()])
  const links = await videoLinks(reports.flatMap((r) => r.media.filter((m) => m.kind === 'video' && m.storage_path).map((m) => m.storage_path as string)))
  const base = `/${locale}/citoyen/demandes/${id}/chantier`
  const subject = `${x.mailSubject} ${request.ref}`
  const last = reports[reports.length - 1]

  return (
    <>
      <PageHeader title={x.title} lede={`${t.requests.one} ${ltr(request.ref as string)} · ${x.lede}`} />

      <div id="client-site-note" className="mb-5 rounded-xl border border-gold-light bg-gold-soft px-4 py-3">
        <p className="text-sm leading-7 text-ink">{x.viewOnly}</p>
        <p className="mt-3 text-sm font-bold text-brand-deep">{x.mailTitle}</p>
        <p className="text-sm leading-7 text-ink">{x.mailBody}</p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <a id="client-site-mail" href={mailto(subject)} className={btnPrimary}>
            {x.mailCta}
          </a>
          <span className="text-sm text-ink-soft">{ltr(COMPANY.email)}</span>
        </div>
        <p className="mt-3 text-xs text-muted">{x.handover}</p>
      </div>

      {reports.length === 0 ? (
        <Empty>{avant ? x.emptyOlder : x.empty}</Empty>
      ) : (
        <ClientReports reports={reports} phases={phases} links={links} subject={subject} locale={locale} t={t} />
      )}

      {(more || avant) && (
        <nav className="mt-5 flex flex-wrap items-center gap-4 text-sm font-semibold">
          {more && last && (
            <Link id="client-reports-older" href={`${base}?avant=${last.date}`} className="text-brand underline underline-offset-4">
              {x.older}
            </Link>
          )}
          {avant && (
            <Link href={base} className="text-brand underline underline-offset-4">
              {x.newest}
            </Link>
          )}
        </nav>
      )}
    </>
  )
}
