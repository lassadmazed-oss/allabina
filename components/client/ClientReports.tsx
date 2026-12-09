import { MediaTile, dayLabel } from '@/components/site'
import type { ClientReport } from '@/lib/client-site'
import { COMPANY } from '@/lib/company'
import { photoMeta } from '@/lib/photo-view'
import { nameOf, type Dict, type Locale } from '@/lib/i18n'
import type { Phase } from '@/lib/site-queries'

const mailto = (subject: string): string => `mailto:${COMPANY.email}?subject=${encodeURIComponent(subject)}`
/** النهار في موضوع الإيميل: 18/11/2026 بلا علامات اتّجاه (برامج الإيميل تورّيها) */
const plainDay = (date: string): string => date.split('-').reverse().join('/')

/**
 * تقارير الورشة كيف يشوفها الحريف (29/11/2026): النهار، المرحلة، شنوّة تخدم، وتصاورها — اللي صادقت عليهم الإدارة
 * برك. في «صور الورشة» (07/12/2026) وفي «حضيرتك» متاع كلّ مطلب. Compact (08/12/2026): one box per day, the day
 * and the stage on one line, the photos first among the words.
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
    <ol id="client-reports" className="cx-reports">
      {reports.map((r) => {
        const phase = r.phase_code ? phases.find((p) => p.code === r.phase_code) : undefined
        return (
          <li key={r.id} id={`r-${r.date}`} className="cx-box cx-report" data-client-report data-pv-group>
            <header className="cx-report-head">
              <b>{dayLabel(r.date, locale)}</b>
              {phase && <span className="cx-ref">{nameOf(locale, phase)}</span>}
              <a href={mailto(`${subject} — ${plainDay(r.date)}`)} className="cx-inline-link">
                {x.reportMail}
              </a>
            </header>

            {r.media.length > 0 && (
              <ul aria-label={x.media} className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                {r.media.map((m) => (
                  <li key={m.id}>
                    <MediaTile media={m} t={t} src={m.storage_path ? links.get(m.storage_path) : undefined} meta={photoMeta(dayLabel(r.date, locale), phase && nameOf(locale, phase))} />
                  </li>
                ))}
              </ul>
            )}

            {r.works.length > 0 ? (
              r.works.map((w, i) => (
                <p key={i} className="cx-report-txt" dir="auto">
                  {w}
                </p>
              ))
            ) : (
              <p className="cx-dquiet">{x.noWorks}</p>
            )}
          </li>
        )
      })}
    </ol>
  )
}
