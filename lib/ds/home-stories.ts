import { nameOf, type Locale } from '@/lib/i18n'
import type { PublicStory, StoryMedia } from '@/lib/site-queries'

/**
 * «قصص النجاح» في الصفحة الأولى (صاحب المشروع عبر المدير، 10/12/2026): بعد «شركاؤنا»، القصص المنشورة برك (الحضائر
 * الحقيقية، بتصاورها)، 6 على الأكثر، والعدد من الإدارة (stories_count، 0 = بلا قسم). الأرقام فوقها حقيقية: كم قصّة، كم
 * صورة، كم ولاية — حتّى رقم ما يتخترعش.
 */
export const HOME_STORIES_MAX = 6
/** كم صورة تتبدّل في البطاقة، شوية بشوية: الغلاف، أوّل نهار، ونهار من الوسط */
export const HOME_STORY_FADES = 3
/** الأرقام تبان من قصّتين (رقم «1» وحدو ما يقول شيء) */
export const HOME_STORY_STATS_MIN = 2

export type HomeStoryCard = {
  slug: string
  title: string
  summary: string | null
  typeName: string | null
  place: string | null
  area: number | null
  floors: number | null
  /** معرّفات صور الحضيرة: الغلاف الأوّل، ثمّ اللي يتبدّلو */
  photos: string[]
  count: number
  /** من أوّل صورة لآخر صورة، بالأيّام (1 على الأقلّ) */
  days: number
}

/** أرقام حقيقية برك (المدير 10/12): القصص المنشورة، الم² المبنية (مجموع مساحات مشاريعها، 0 = الرقم يطيح)، الولايات */
export type HomeStoryStats = { stories: number; area: number; places: number }

export const homeStoriesLimit = (setting: number) => Math.max(0, Math.min(HOME_STORIES_MAX, Math.floor(Number(setting) || 0)))

/** في الحاسوب ثلاثة في السطر: 1–3 كيما هوما، 4–5 ← 3 (سطر كامل)، 6 ← 6. في التليفون الكلّ (سطر يتسحب) */
export const homeStoriesDesktop = (n: number) => (n <= 3 ? n : n < 6 ? 3 : 6)

const DAY = 86400000
const dayOf = (iso: string) => Date.parse(`${iso.slice(0, 10)}T12:00:00Z`)

export function pickHomeStories(
  stories: readonly PublicStory[],
  mediaOf: (projectId: string) => readonly StoryMedia[],
  locale: Locale,
  limit: number,
): { cards: HomeStoryCard[]; stats: HomeStoryStats | null } {
  const shown = stories.slice(0, homeStoriesLimit(limit))
  const cards = shown.map((s): HomeStoryCard => {
    const photos = mediaOf(s.project_id).filter((m) => m.kind === 'photo')
    const cover = photos.find((m) => m.id === s.cover)?.id ?? s.cover ?? photos[photos.length - 1]?.id ?? null
    const others = photos.filter((m) => m.id !== cover)
    const fades = [...new Set([others[0]?.id, others[Math.floor(others.length / 2)]?.id].filter((id): id is string => !!id))]
    const first = photos[0]?.taken_on
    const last = photos[photos.length - 1]?.taken_on
    return {
      slug: s.slug,
      title: (locale === 'fr' ? s.title_fr : s.title_ar) || s.title_ar,
      summary: (locale === 'fr' ? s.summary_fr : s.summary_ar) || null,
      typeName: s.project.project_types ? nameOf(locale, s.project.project_types) : null,
      place: s.project.governorates ? nameOf(locale, s.project.governorates) : null,
      area: s.project.built_area_m2 == null ? null : Number(s.project.built_area_m2),
      floors: s.project.floors == null ? null : Number(s.project.floors),
      photos: cover ? [cover, ...fades].slice(0, HOME_STORY_FADES) : [],
      count: Math.max(s.photos, photos.length),
      days: first && last ? Math.max(1, Math.round((dayOf(last) - dayOf(first)) / DAY) + 1) : 0,
    }
  })
  const stats =
    stories.length >= HOME_STORY_STATS_MIN && cards.length > 0
      ? {
          stories: stories.length,
          area: Math.round(stories.reduce((sum, s) => sum + (Number(s.project.built_area_m2) > 0 ? Number(s.project.built_area_m2) : 0), 0)),
          places: new Set(stories.map((s) => s.project.governorates?.name_ar).filter(Boolean)).size,
        }
      : null
  return { cards, stats }
}

/** «في 7 أشهر»: أيّام حتّى 13، جمعات حتّى 59، ثمّ أشهر */
export function storyDuration(days: number, locale: Locale): string {
  const fr = locale === 'fr'
  if (days < 14) return fr ? `${days} jour${days > 1 ? 's' : ''}` : days === 1 ? 'نهار' : days === 2 ? 'يومين' : days <= 10 ? `${days} أيّام` : `${days} يوم`
  if (days < 60) {
    const w = Math.round(days / 7)
    return fr ? `${w} semaines` : w === 2 ? 'جمعتين' : `${w} جمعات`
  }
  const m = Math.round(days / 30.4)
  return fr ? `${m} mois` : m === 2 ? 'شهرين' : m <= 10 ? `${m} أشهر` : `${m} شهر`
}

/** projects.floors = عدد المستويات (صفحة القصّة: «الطوابق: 2»)؛ نفس الكلمات متاع النماذج (ModelsDs): أرضي، بطابق، R+n */
export function storyFloors(floors: number | null, locale: Locale): string | null {
  if (floors == null || floors < 1) return null
  const fr = locale === 'fr'
  return floors === 1 ? (fr ? 'Plain-pied' : 'أرضي') : floors === 2 ? (fr ? 'R+1' : 'بطابق') : fr ? `R+${floors - 1}` : `${floors} مستويات`
}
