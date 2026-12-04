import Link from 'next/link'
import { formatNumber } from '@/lib/format'
import { nameOf, type Dict, type Locale } from '@/lib/i18n'
import { fileImage } from '@/lib/file-image'
import type { PublicStory } from '@/lib/site-queries'

/** بطاقة قصّة نجاح — نفسها في الصفحة الأولى وفي قائمة القصص. `sizes`: عرض الصورة كي البطاقة في `.rail` (RAIL_CARD_SIZES) */
export default function StoryCard({ story, locale, t, sizes }: { story: PublicStory; locale: Locale; t: Dict; sizes?: string }) {
  const title = locale === 'fr' ? story.title_fr : story.title_ar
  const area = story.project.built_area_m2
  return (
    <Link href={`/${locale}/realisations/${story.slug}`} className="group flex flex-col overflow-hidden rounded-2xl border border-line bg-surface transition hover:border-brand">
      {story.cover ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img {...fileImage(`/api/files/site/${story.cover}`, 'card', sizes)} alt={title} loading="lazy" decoding="async" className="aspect-[4/3] w-full bg-surface-2 object-cover" />
      ) : (
        <span className="aspect-[4/3] w-full bg-surface-2" aria-hidden="true" />
      )}
      <span className="flex flex-1 flex-col gap-2 p-4">
        <span className="display text-lg font-bold text-brand group-hover:underline">{title}</span>
        <span className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
          <span>{nameOf(locale, story.project.project_types)}</span>
          {area !== null && area > 0 && (
            <span>
              <span className="num">{formatNumber(area, Number.isInteger(area) ? 0 : 2)}</span> {t.projects.squareMeters}
            </span>
          )}
          <span>{nameOf(locale, story.project.governorates)}</span>
          <span>
            <span className="num">{formatNumber(story.photos)}</span> {t.stories.photos}
          </span>
        </span>
        <span className="mt-auto pt-1 text-sm font-semibold text-gold">{t.stories.see}</span>
      </span>
    </Link>
  )
}
