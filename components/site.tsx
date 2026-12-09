import { Pill, type Tone } from '@/components/ui'
import { formatDate, ltr } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'
import type { Media } from '@/lib/site-queries'
import Stars from '@/components/Stars'
import Icon from '@/components/Icon'
import PhotoViewer from '@/components/PhotoViewer'
import { fileImage } from '@/lib/file-image'
import { photoLink, photoMeta } from '@/lib/photo-view'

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
export const costLabel = (cost: { label: string; payee?: string | null; trade: { name_ar: string; name_fr: string } | null }, locale: Locale): string => {
  const what = cost.trade ? (locale === 'fr' ? cost.trade.name_fr : cost.trade.name_ar) : cost.label
  // «خلص خدام كذا، شو اسمه» (24/11/2026): الاسم أوّلاً، ثمّ اختصاصه أو ما دُفع عليه
  return cost.payee ? `${cost.payee} — ${what}` : what
}

/** «الأربعاء 18/11/2026» — اسم اليوم بلغة الواجهة، والتاريخ بأرقام لاتينية معزولة */
export function dayLabel(date: string, locale: Locale): string {
  const d = new Date(`${date}T00:00:00Z`)
  if (Number.isNaN(d.getTime())) return formatDate(date)
  const weekday = new Intl.DateTimeFormat(locale === 'fr' ? 'fr-FR' : 'ar', { weekday: 'long', timeZone: 'UTC' }).format(d)
  return `${weekday} ${formatDate(date)}`
}

/** شكون يحكي، ورضا الحريف بالنجوم — على فيديو لقاء (24/11/2026) */
export function SpeakerLine({ speaker, rating, t }: { speaker: Media['speaker']; rating: number | null; t: Dict }) {
  if (!speaker) return null
  return (
    <span className="flex flex-wrap items-center gap-2 text-xs">
      <Pill tone={speaker === 'client' ? 'green' : speaker === 'owner' ? 'amber' : 'blue'}>{t.chantier.speakers[speaker]}</Pill>
      {rating != null && (
        <span className="font-bold text-gold" aria-label={`${t.chantier.satisfaction} ${rating}/5`}>
          <Stars rating={rating} />
        </span>
      )}
    </span>
  )
}

/**
 * صورة أو فيديو من الحضيرة. الصورة تُحمَّل متى اقتربت من الشاشة: الدوسي فيه مئات.
 * الفيديو المرفوع (24/11/2026) يتشاف في بلاصتو برابط موقّع قصير الأجل (`src`، من lib/site-video.ts)؛ والفيديو الرابط
 * يحلّ في بلاصتو (يوتيوب، فيسبوك…).
 *
 * `sizes` (السرعة 7، 03/12/2026): الصورة في شبكة بعمودين على التليفون، ثلاثة وأربعة على الأعرض. كانت تتطلب كأنها
 * بعرض الشاشة، فالآيفون ياخو 960 بيكسل لخانة عرضها قرابة 175: صورة الحضيرة خاصّة (ما يحفظهاش الـCDN)، فالخادم
 * يصغّرها في كلّ طلب، ونفس الخادم يرسم الصفحات. توّا 640 تكفي (نصّ البيكسلات، ونصّ الخدمة).
 */
export const MEDIA_GRID_SIZES = '(min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw'

export function MediaTile({
  media,
  t,
  src,
  sizes = MEDIA_GRID_SIZES,
  meta,
  children,
}: {
  media: Pick<Media, 'id' | 'kind' | 'video_url' | 'storage_path' | 'caption' | 'speaker' | 'rating'> & Partial<Pick<Media, 'uploader' | 'taken_on'>>
  t: Dict
  src?: string
  /** عرض الصورة في الشاشة — الأصل: خانة في شبكة الصور */
  sizes?: string
  /** under the photo in the viewer: who, when, which report (default: who took it and the day) */
  meta?: string
  children?: React.ReactNode
}) {
  return (
    <figure id={`m-${media.id}`} className="scroll-mt-4 overflow-hidden rounded-xl border border-line bg-surface">
      {media.kind === 'photo' ? (
        // owner 10/12/2026: the shared viewer over the page, not the file full page
        <a {...photoLink(media.id, { caption: media.caption, meta: meta ?? photoMeta(media.uploader, media.taken_on && formatDate(media.taken_on)) })} target="_blank" rel="noopener" className="block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img {...fileImage(`/api/files/site/${media.id}`, 'card', sizes)} alt={media.caption ?? ''} loading="lazy" decoding="async" className="aspect-[4/3] w-full bg-surface-2 object-cover" />
        </a>
      ) : media.storage_path ? (
        src ? (
          <video src={src} controls playsInline preload="metadata" className="aspect-[4/3] w-full bg-black object-contain" />
        ) : (
          <span className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 bg-brand-deep text-white">
            <span aria-hidden="true" className="grid size-12 place-items-center rounded-full bg-gold-light text-xl text-brand-deep">
              <Icon name="play" className="size-5 fill-current" />
            </span>
            <span className="text-sm font-semibold">{t.chantier.videoFile}</span>
          </span>
        )
      ) : (
        <a
          href={media.video_url ?? '#'}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 bg-brand-deep text-white transition hover:brightness-110"
        >
          <span aria-hidden="true" className="grid size-12 place-items-center rounded-full bg-gold-light text-xl text-brand-deep">
            <Icon name="play" className="size-5 fill-current" />
          </span>
          <span className="text-sm font-semibold">{t.chantier.watchVideo}</span>
        </a>
      )}
      {(media.caption || media.speaker || children) && (
        <figcaption className="grid gap-2 p-2.5">
          <SpeakerLine speaker={media.speaker} rating={media.rating} t={t} />
          {media.caption && <span className="text-xs leading-5 text-ink-soft">{media.caption}</span>}
          {children}
        </figcaption>
      )}
      {/* one viewer owns the page, however many tiles mount it; outside the link, so its clicks stay its own */}
      {media.kind === 'photo' && <PhotoViewer />}
    </figure>
  )
}
