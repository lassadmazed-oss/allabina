import Link from 'next/link'
import { notFound } from 'next/navigation'
import { MediaTile, dayLabel } from '@/components/site'
import { Card, Empty, PageHeader, btnPrimary } from '@/components/ui'
import { requireCitizen } from '@/lib/auth'
import { getClientReports } from '@/lib/client-site'
import { COMPANY } from '@/lib/company'
import { ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getPhases } from '@/lib/site-queries'
import { videoLinks } from '@/lib/site-video'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).clientSite.title }
}

const mailto = (subject: string): string => `mailto:${COMPANY.email}?subject=${encodeURIComponent(subject)}`
/** النهار في موضوع الإيميل: 18/11/2026 بلا علامات اتّجاه (برامج الإيميل تورّيها) */
const plainDay = (date: string): string => date.split('-').reverse().join('/')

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

  const { data: request } = await sb().from('housing_requests').select('id, ref, project_id').eq('id', id).eq('citizen_id', session.citizenId).maybeSingle()
  if (!request?.project_id) notFound()

  const [{ reports, more }, phases] = await Promise.all([getClientReports(request.project_id as string, avant), getPhases()])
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
        <ol id="client-reports" className="grid gap-4">
          {reports.map((r) => {
            const phase = r.phase_code ? phases.find((p) => p.code === r.phase_code) : undefined
            return (
              <li key={r.id} id={`r-${r.date}`} className="scroll-mt-4" data-client-report>
                <Card title={dayLabel(r.date, locale)} hint={phase ? nameOf(locale, phase) : undefined}>
                  {r.works.length > 0 ? (
                    <div className="grid gap-2">
                      {r.works.map((w, i) => (
                        <p key={i} className="text-sm leading-7 whitespace-pre-line text-ink">
                          {w}
                        </p>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-muted">{x.noWorks}</p>
                  )}

                  {r.media.length > 0 && (
                    <>
                      <p className="mt-4 mb-2 text-xs font-semibold text-muted">{x.media}</p>
                      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                        {r.media.map((m) => (
                          <li key={m.id}>
                            <MediaTile media={m} t={t} src={m.storage_path ? links.get(m.storage_path) : undefined} />
                          </li>
                        ))}
                      </ul>
                    </>
                  )}

                  <a href={mailto(`${subject} — ${plainDay(r.date)}`)} className="mt-4 inline-block text-sm font-semibold text-brand underline underline-offset-4">
                    {x.reportMail}
                  </a>
                </Card>
              </li>
            )
          })}
        </ol>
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
