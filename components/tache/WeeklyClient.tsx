import PhotoViewer from '@/components/PhotoViewer'
import { fileImage } from '@/lib/file-image'
import { photoLink, photoMeta } from '@/lib/photo-view'
import { formatDate } from '@/lib/format'
import { nameOf, type Locale } from '@/lib/i18n'
import { equipeDict } from '@/lib/i18n/esp-equipe'

/**
 * «تقارير الجمعة» في «صور الورشة» متاع الحريف (T6، 07/12/2026): المصادق عليها برك — الجمعة، المرحلة اللي تكمّلت
 * (n/المراحل الكلّ، من القاعدة)، السطرين، والتصاور. يتفرّج برك: لا فورم، لا زرّ.
 */
export default function WeeklyClient({
  reports,
  phases,
  locale,
}: {
  reports: { id: string; week_end: string; phase_code: string | null; summary: string; media_ids: string[] }[]
  phases: { code: string; name_ar: string; name_fr: string }[]
  locale: Locale
}) {
  if (reports.length === 0) return null
  const w = equipeDict(locale).t6
  return (
    <section id="client-weekly" aria-labelledby="client-weekly-title">
      <h2 id="client-weekly-title" className="display mb-3 text-lg font-extrabold text-ink">
        {w.clientTitle}
      </h2>
      <ul className="grid gap-3">
        {reports.map((r) => {
          const i = phases.findIndex((p) => p.code === r.phase_code)
          return (
            <li key={r.id} id={`jma-${r.week_end}`} className="scroll-mt-24 rounded-[22px] border border-line bg-surface p-4 shadow-xs" data-pv-group>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className="font-display text-sm font-medium text-ink">
                  {w.week} — {formatDate(r.week_end)}
                </span>
                {i >= 0 && (
                  <span className="rounded-full bg-gold-soft px-3 py-1 font-display text-xs font-medium text-ink">
                    {w.clientStage}: {nameOf(locale, phases[i])} (<span className="num">{i + 1}</span>
                    {w.of}
                    <span className="num">{phases.length}</span>)
                  </span>
                )}
              </div>
              <p className="text-sm leading-6 whitespace-pre-line text-ink-soft">{r.summary}</p>
              {r.media_ids.length > 0 && (
                <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
                  {r.media_ids.map((id) => (
                    <li key={id}>
                      <a {...photoLink(id, { meta: photoMeta(`${w.week} — ${formatDate(r.week_end)}`, i >= 0 && nameOf(locale, phases[i])) })} target="_blank" rel="opener" className="block">
                        <img {...fileImage(`/api/files/site/${id}`, 'small')} alt="" loading="lazy" decoding="async" className="aspect-square w-full rounded-[12px] bg-surface-2 object-cover" />
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          )
        })}
      </ul>
      <PhotoViewer />
    </section>
  )
}
