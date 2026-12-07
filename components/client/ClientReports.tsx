import { MediaTile, dayLabel } from '@/components/site'
import { Card } from '@/components/ui'
import type { ClientReport } from '@/lib/client-site'
import { COMPANY } from '@/lib/company'
import { nameOf, type Dict, type Locale } from '@/lib/i18n'
import type { Phase } from '@/lib/site-queries'

const mailto = (subject: string): string => `mailto:${COMPANY.email}?subject=${encodeURIComponent(subject)}`
/** النهار في موضوع الإيميل: 18/11/2026 بلا علامات اتّجاه (برامج الإيميل تورّيها) */
const plainDay = (date: string): string => date.split('-').reverse().join('/')

/**
 * تقارير الورشة كيف يشوفها الحريف (29/11/2026): النهار، المرحلة، شنوّة تخدم، وتصاورها — اللي صادقت عليهم الإدارة
 * برك. في «صور الورشة» (07/12/2026) وفي «حضيرتك» متاع كلّ مطلب.
 */
export default function ClientReports({
  reports,
  phases,
  links,
  subject,
  locale,
  t,
}: {
  reports: ClientReport[]
  phases: Phase[]
  links: Map<string, string>
  subject: string
  locale: Locale
  t: Dict
}) {
  const x = t.clientSite
  return (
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
  )
}
