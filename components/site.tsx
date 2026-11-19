import { Pill, type Tone } from '@/components/ui'
import { formatDate, ltr } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'
import type { Media } from '@/lib/site-queries'

/** قطع متابعة الحضيرة — نفس اللون ونفس الكلمة في كلّ صفحة */

const REPORT_TONE: Record<string, Tone> = { none: 'gray', draft: 'amber', submitted: 'blue', validated: 'green' }

export function ReportStatusPill({ status, t }: { status: string | null; t: Dict }) {
  const key = status ?? 'none'
  return <Pill tone={REPORT_TONE[key] ?? 'gray'}>{(t.chantier.reportStatus as Record<string, string>)[key] ?? key}</Pill>
}

const TASK_TONE: Record<string, Tone> = { todo: 'gray', doing: 'blue', done: 'green' }

export function TaskStatusPill({ status, t }: { status: string; t: Dict }) {
  return <Pill tone={TASK_TONE[status] ?? 'gray'}>{(t.chantier.taskStatus as Record<string, string>)[status] ?? status}</Pill>
}

export function ProgressBar({ value, label }: { value: number; label?: string }) {
  const v = Math.max(0, Math.min(100, Math.round(value)))
  return (
    <span className="flex items-center gap-2">
      <span className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2" role="img" aria-label={label ? `${label} ${v} %` : `${v} %`}>
        <span className="block h-full rounded-full bg-brand" style={{ width: `${v}%` }} />
      </span>
      <span className="num w-11 shrink-0 text-end text-xs font-bold text-brand">{ltr(`${v} %`)}</span>
    </span>
  )
}

/** بيان سطر مصروف: اسم الاختصاص بلغة الواجهة لليد العاملة، والمكتوب لغيرها */
export const costLabel = (cost: { label: string; trade: { name_ar: string; name_fr: string } | null }, locale: Locale): string =>
  cost.trade ? (locale === 'fr' ? cost.trade.name_fr : cost.trade.name_ar) : cost.label

/** «الأربعاء 18/11/2026» — اسم اليوم بلغة الواجهة، والتاريخ بأرقام لاتينية معزولة */
export function dayLabel(date: string, locale: Locale): string {
  const d = new Date(`${date}T00:00:00Z`)
  if (Number.isNaN(d.getTime())) return formatDate(date)
  const weekday = new Intl.DateTimeFormat(locale === 'fr' ? 'fr-FR' : 'ar', { weekday: 'long', timeZone: 'UTC' }).format(d)
  return `${weekday} ${formatDate(date)}`
}

/** صورة أو فيديو من الحضيرة. الصورة تُحمَّل متى اقتربت من الشاشة: الدوسي فيه مئات. */
export function MediaTile({ media, t, children }: { media: Media; t: Dict; children?: React.ReactNode }) {
  return (
    <figure id={`m-${media.id}`} className="scroll-mt-4 overflow-hidden rounded-xl border border-line bg-surface">
      {media.kind === 'photo' ? (
        <a href={`/api/files/site/${media.id}`} target="_blank" rel="noopener" className="block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/api/files/site/${media.id}`} alt={media.caption ?? ''} loading="lazy" decoding="async" className="aspect-[4/3] w-full bg-surface-2 object-cover" />
        </a>
      ) : (
        <a
          href={media.video_url ?? '#'}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 bg-brand-deep text-white transition hover:brightness-110"
        >
          <span aria-hidden="true" className="grid size-12 place-items-center rounded-full bg-gold-light text-xl text-brand-deep">
            ▶
          </span>
          <span className="text-sm font-semibold">{t.chantier.watchVideo}</span>
        </a>
      )}
      {(media.caption || children) && (
        <figcaption className="grid gap-2 p-2.5">
          {media.caption && <span className="text-xs leading-5 text-ink-soft">{media.caption}</span>}
          {children}
        </figcaption>
      )}
    </figure>
  )
}
