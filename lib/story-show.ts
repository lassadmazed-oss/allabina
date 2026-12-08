/**
 * «قصص النجاح» في الصفحة الأولى (05/12/2026، سيف: «خلّي التصاور نتاع المراحل يدوروا … كل مرحلة لها ألوان … تقدّم
 * الأشغال كيفاش لقينا الحالة … خوذ النوار والجون»). حسابات بلا قاعدة ولا متصفّح: لون كلّ مرحلة، والتصاور اللي
 * تدور (موزّعة على المراحل بالترتيب، ثمّ بالتاريخ)، ووين وصلت الأشغال.
 */
import { fileImage } from '@/lib/file-image'
import { formatDate, formatNumber } from '@/lib/format'
import { nameOf, type Dict, type Locale } from '@/lib/i18n'
import type { Phase, PublicStory, StoryMedia } from '@/lib/site-queries'

/**
 * لون كلّ مرحلة: فاتح يبان على الفحمي، والأصفر يقعد للّبنة (الأزرار والشريط). المراحل العشرين بترتيبها
 * (07/12/2026، الترحيلة 20270405090000_marahil_20.sql): الثمانية القديمة بنفس لونها، والجداد بيناتهم.
 */
export const PHASE_COLORS: Readonly<Record<string, string>> = {
  etudes: '#60a5fa',
  autorisations: '#a78bfa',
  preparation: '#fb923c',
  fondations: '#d9a066',
  longrines: '#c08457',
  poteaux: '#fca5a5',
  murs: '#fb7185',
  'gros-oeuvre': '#f87171',
  acrotere: '#fdba74',
  etancheite: '#38bdf8',
  'second-oeuvre': '#2dd4bf',
  electricite: '#a3e635',
  'enduit-interieur': '#e879f9',
  facade: '#22d3ee',
  'menuiserie-exterieure': '#818cf8',
  finitions: '#f472b6',
  'faux-plafonds': '#f9a8d4',
  'menuiserie-interieure': '#c4b5fd',
  'sanitaires-eclairage': '#67e8f9',
  reception: '#4ade80',
}

/** تصويرة بلا مرحلة، أو مرحلة جديدة ما عندهاش لون */
export const PHASE_NO_COLOR = '#9ca3af'

export function phaseColor(code: string | null | undefined): string {
  return (code && PHASE_COLORS[code]) || PHASE_NO_COLOR
}

/** كم تصويرة تدور على الأكثر في قصّة وحدة: أكثر من هذا ما يتشافش، ويثقّل */
export const SHOW_MAX = 12

type Photo = { id: string; phase_code: string | null; taken_on: string | null }

/**
 * التصاور اللي تدور: بترتيب المراحل (`order` = رموزها مرتّبة)، وفي كلّ مرحلة بالتاريخ. كي يفوتو `max`، كلّ مرحلة
 * تاخو نصيبها بالدور (حتّى مرحلة بتصويرة وحدة تبان)، والتصاور المختارة من مرحلة تكون متباعدة: أوّلها وآخرها وما بيناتهم.
 */
export function pickSlides<T extends Photo>(photos: readonly T[], order: readonly string[], max = SHOW_MAX): T[] {
  const rank = (code: string | null) => {
    const i = code ? order.indexOf(code) : -1
    return i === -1 ? order.length : i
  }
  const groups = new Map<number, T[]>()
  for (const p of photos) {
    const r = rank(p.phase_code)
    groups.set(r, [...(groups.get(r) ?? []), p])
  }
  const lists = [...groups.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, list]) => [...list].sort((a, b) => (a.taken_on ?? '').localeCompare(b.taken_on ?? '')))
  // النصيب: بالدور على المراحل حتّى يتعمّر `max` أو تخلص التصاور
  const quota = lists.map(() => 0)
  let left = Math.max(0, max)
  while (left > 0 && lists.some((list, i) => quota[i] < list.length)) {
    for (let i = 0; i < lists.length && left > 0; i++) {
      if (quota[i] < lists[i].length) {
        quota[i]++
        left--
      }
    }
  }
  return lists.flatMap((list, i) => spread(list, quota[i]))
}

/** `count` عناصر متباعدة من القائمة، بترتيبها: الأوّل والأخير وما بيناتهم */
function spread<T>(list: readonly T[], count: number): T[] {
  if (count >= list.length) return [...list]
  if (count <= 0) return []
  if (count === 1) return [list[0]]
  const step = (list.length - 1) / (count - 1)
  return Array.from({ length: count }, (_, i) => list[Math.round(i * step)])
}

/**
 * وين وصلت الأشغال: رتبة آخر مرحلة فيها تصاور في القصّة (من الصفر)، أو -1 كي ما فماش. ما نخترعوش تقدّم:
 * المرحلة تتحسب كي تبان في التصاور.
 */
export function reachedPhase(photos: readonly Pick<Photo, 'phase_code'>[], order: readonly string[]): number {
  return photos.reduce((max, p) => Math.max(max, p.phase_code ? order.indexOf(p.phase_code) : -1), -1)
}

/** كم تصويرة في كلّ مرحلة، بترتيب المراحل، وبلا المراحل الفارغة */
export function phaseCounts(photos: readonly Pick<Photo, 'phase_code'>[], order: readonly string[]): { code: string; count: number }[] {
  return order.map((code) => ({ code, count: photos.filter((p) => p.phase_code === code).length })).filter((x) => x.count > 0)
}

/** عرض الصورة: ~40rem على الحاسوب (7 من 12 في الشبكة)، والشاشة كاملة على الهاتف */
export const STORY_SHOW_SIZES = '(min-width: 1152px) 40rem, (min-width: 1024px) 58vw, calc(100vw - 2rem)'

export type ShowSlide = {
  key: string
  /** رتبة القصّة في `stories` */
  story: number
  img: { src: string; srcSet?: string; sizes?: string }
  alt: string
  code: string
  phase: string
  color: string
  /** التاريخ مكتوب ومعزول (formatDate)، أو null */
  date: string | null
  /** أوّل تصويرة في القصّة: «كيف لقيناها» */
  found: boolean
}

export type ShowPhase = { code: string; name: string; color: string; count: number; reached: boolean; first: number }

export type ShowStory = {
  href: string
  title: string
  summary: string | null
  facts: string[]
  phases: ShowPhase[]
  /** رتبة آخر مرحلة وصلتلها (من الصفر)، أو -1 */
  reached: number
}

type ShowInput = {
  stories: readonly PublicStory[]
  /** تصاور كلّ قصّة وفيديوهاتها (publicStoryMedia)، بنفس ترتيب `stories` */
  media: readonly (readonly StoryMedia[])[]
  phases: readonly Phase[]
  locale: Locale
  t: Dict
}

/**
 * ما يدور في البلوك: قصّة وحدة ← تصاورها (حتّى SHOW_MAX)؛ برشا قصص ← كلّ قصّة تاخو نصيبها وتدور هي زادة
 * («كي يوليو عندنا برشا قصص نجاح يوليو يدوروا هما»). قصّة بلا تصاور في المراحل تبان بغلافها.
 */
export function buildShow({ stories, media, phases, locale, t }: ShowInput): { slides: ShowSlide[]; stories: ShowStory[] } {
  const order = phases.map((p) => p.code)
  const names = new Map(phases.map((p) => [p.code, nameOf(locale, p)]))
  const per = Math.max(1, Math.floor(SHOW_MAX / Math.max(1, stories.length)))
  const slides: ShowSlide[] = []
  const shows = stories.map((story, si): ShowStory => {
    const photos = (media[si] ?? []).filter((m) => m.kind === 'photo')
    const title = locale === 'fr' ? story.title_fr : story.title_ar
    const picked: Pick<StoryMedia, 'id' | 'phase_code' | 'taken_on' | 'caption'>[] = pickSlides(photos, order, per)
    if (picked.length === 0 && story.cover) picked.push({ id: story.cover, phase_code: null, taken_on: '', caption: null })
    const start = slides.length
    picked.forEach((p, i) => {
      const phase = p.phase_code ? (names.get(p.phase_code) ?? '') : ''
      slides.push({
        key: `${si}-${p.id}`,
        story: si,
        img: fileImage(`/api/files/site/${p.id}`, 'half', STORY_SHOW_SIZES),
        alt: p.caption?.trim() || [title, phase].filter(Boolean).join(' — '),
        code: p.phase_code ?? '',
        phase,
        color: phaseColor(p.phase_code),
        date: p.taken_on ? formatDate(p.taken_on) : null,
        found: i === 0 && picked.length > 1,
      })
    })
    const reached = reachedPhase(photos, order)
    const counts = new Map(phaseCounts(photos, order).map((x) => [x.code, x.count]))
    const area = story.project.built_area_m2
    return {
      href: `/${locale}/realisations/${story.slug}`,
      title,
      summary: (locale === 'fr' ? story.summary_fr : story.summary_ar)?.trim() || null,
      facts: [
        nameOf(locale, story.project.project_types),
        nameOf(locale, story.project.governorates),
        area !== null && area > 0 ? `${formatNumber(area, Number.isInteger(area) ? 0 : 2)} ${t.projects.squareMeters}` : '',
        photos.length > 0 ? `${formatNumber(photos.length)} ${t.stories.photos}` : '',
      ].filter(Boolean),
      phases: phases.map((p, i) => ({
        code: p.code,
        name: nameOf(locale, p),
        color: phaseColor(p.code),
        count: counts.get(p.code) ?? 0,
        reached: i <= reached,
        first: slides.findIndex((s, k) => k >= start && s.code === p.code),
      })),
      reached,
    }
  })
  return { slides, stories: shows }
}
