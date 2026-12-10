import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import type { Phase, PublicStory, StoryMedia } from '@/lib/site-queries'
import { PHASE_COLORS, PHASE_NO_COLOR, SHOW_MAX, buildShow, phaseColor, phaseCounts, pickSlides, reachedPhase } from '@/lib/story-show'

/**
 * «قصص النجاح» في الصفحة الأولى (05/12/2026، سيف): «صلّح قياساتها … خلّي التصاور نتاع المراحل يدوروا … كي يوليو
 * عندنا برشا قصص نجاح يوليو يدوروا هما … كل مرحلة لها ألوان … تقدّم الأشغال كيفاش لقينا الحالة … خوذ النوار والجون».
 */

const read = (f: string) => readFileSync(f, 'utf8')
const ORDER = ['etudes', 'autorisations', 'preparation', 'fondations', 'gros-oeuvre', 'second-oeuvre', 'finitions', 'reception']
const PHASES: Phase[] = ORDER.map((code) => ({ code, name_ar: `ar-${code}`, name_fr: `fr-${code}` }))

const photo = (id: string, phase_code: string | null, taken_on: string): StoryMedia => ({
  id,
  phase_code,
  kind: 'photo',
  video_url: null,
  storage_path: `p/${id}.jpg`,
  speaker: null,
  rating: null,
  caption: null,
  taken_on,
})

const story = (id: string, cover: string | null = null): PublicStory => ({
  project_id: id,
  slug: `s-${id}`,
  title_ar: `قصّة ${id}`,
  title_fr: `Histoire ${id}`,
  summary_ar: null,
  summary_fr: null,
  cover_media_id: null,
  status: 'published',
  published_at: '2026-12-01',
  project: { built_area_m2: 120, floors: 1, project_types: { name_ar: 'منزل فردي', name_fr: 'Maison individuelle' }, governorates: { name_ar: 'صفاقس', name_fr: 'Sfax' } },
  cover,
  photos: 0,
})

describe('لون لكلّ مرحلة', () => {
  it('العشرين مرحلة (07/12/2026) بترتيب الترحيلة، كلّ وحدة بلونها، والأصفر يقعد للّبنة', () => {
    const sql = read('supabase/migrations/20270405090000_marahil_20.sql')
    const codes = [...sql.matchAll(/^\s+\('([a-z-]+)',/gm)].map((m) => m[1])
    expect(codes).toHaveLength(20)
    expect(Object.keys(PHASE_COLORS)).toEqual(codes)
    expect(new Set(Object.values(PHASE_COLORS)).size).toBe(20)
    // الثمانية القديمة في نفس ترتيبها بين العشرين
    expect(codes.filter((c) => ORDER.includes(c))).toEqual(ORDER)
    expect(Object.values(PHASE_COLORS)).not.toContain('#f6c225')
    expect(phaseColor('fondations')).toBe(PHASE_COLORS.fondations)
    expect(phaseColor(null)).toBe(PHASE_NO_COLOR)
    expect(phaseColor('jdida')).toBe(PHASE_NO_COLOR)
  })
})

describe('التصاور اللي تدور', () => {
  it('بترتيب المراحل ثمّ بالتاريخ، والتصاور بلا مرحلة في الآخر', () => {
    const list = [photo('c', 'gros-oeuvre', '2026-03-01'), photo('x', null, '2026-01-01'), photo('b', 'etudes', '2026-02-02'), photo('a', 'etudes', '2026-02-01')]
    expect(pickSlides(list, ORDER).map((p) => p.id)).toEqual(['a', 'b', 'c', 'x'])
  })

  it('كي يفوتو الحدّ: كلّ مرحلة تاخو نصيبها (حتّى بتصويرة وحدة)، والمختارة متباعدة', () => {
    const many = Array.from({ length: 20 }, (_, i) => photo(`e${i}`, 'etudes', `2026-01-${String(i + 1).padStart(2, '0')}`))
    const list = [...many, photo('f', 'fondations', '2026-05-01')]
    const picked = pickSlides(list, ORDER, 5)
    expect(picked).toHaveLength(5)
    expect(picked.map((p) => p.id)).toContain('f')
    // أوّل وآخر الدراسات موجودين: «كيف لقيناها» ووين وصلت
    expect(picked[0].id).toBe('e0')
    expect(picked[3].id).toBe('e19')
    expect(pickSlides(many, ORDER).length).toBe(SHOW_MAX)
  })

  it('وين وصلنا: آخر مرحلة فيها تصاور؛ ما نخترعوش تقدّم', () => {
    expect(reachedPhase([photo('a', 'etudes', '2026-01-01')], ORDER)).toBe(0)
    expect(reachedPhase([photo('a', 'second-oeuvre', '2026-01-01'), photo('b', 'fondations', '2026-02-01')], ORDER)).toBe(5)
    expect(reachedPhase([photo('a', null, '2026-01-01')], ORDER)).toBe(-1)
    expect(phaseCounts([photo('a', 'fondations', '1'), photo('b', 'fondations', '2'), photo('c', 'etudes', '3')], ORDER)).toEqual([
      { code: 'etudes', count: 1 },
      { code: 'fondations', count: 2 },
    ])
  })
})

describe('البلوك: قصّة وحدة تدور تصاورها، وبرشا قصص تدور هي', () => {
  it('قصّة وحدة: تصاورها بمراحلها، الأولى «كيف لقيناها»، والمراحل اللي قبل آخر مرحلة ملوّنة', () => {
    const media = [photo('a', 'etudes', '2026-01-01'), photo('b', 'etudes', '2026-01-05'), photo('c', 'fondations', '2026-02-01')]
    const { slides, stories } = buildShow({ stories: [story('1')], media: [media], phases: PHASES, locale: 'ar', t: ar })
    expect(slides.map((s) => s.code)).toEqual(['etudes', 'etudes', 'fondations'])
    expect(slides.map((s) => s.found)).toEqual([true, false, false])
    expect(slides[0].img.src).toContain('/api/files/site/a')
    expect(slides[2].phase).toBe('ar-fondations')
    expect(slides[2].color).toBe(PHASE_COLORS.fondations)
    expect(stories[0].href).toBe('/ar/realisations/s-1')
    expect(stories[0].reached).toBe(3)
    expect(stories[0].phases.map((p) => p.reached)).toEqual([true, true, true, true, false, false, false, false])
    expect(stories[0].phases.find((p) => p.code === 'fondations')).toMatchObject({ count: 1, first: 2 })
    expect(stories[0].phases.find((p) => p.code === 'finitions')).toMatchObject({ count: 0, first: -1 })
    expect(stories[0].facts).toContain('منزل فردي')
    expect(stories[0].facts).toContain('صفاقس')
  })

  it('الفيديوات ما تدورش؛ قصّة بلا تصاور تبان بغلافها', () => {
    const video: StoryMedia = { ...photo('v', 'etudes', '2026-01-01'), kind: 'video' }
    const { slides } = buildShow({ stories: [story('1', 'cov')], media: [[video]], phases: PHASES, locale: 'fr', t: fr })
    expect(slides).toHaveLength(1)
    expect(slides[0].img.src).toContain('/api/files/site/cov')
    expect(slides[0].found).toBe(false)
    expect(slides[0].phase).toBe('')
  })

  it('برشا قصص: كلّ قصّة نصيبها، والمجموع ما يفوتش الحدّ', () => {
    const media = (k: string) => Array.from({ length: 10 }, (_, i) => photo(`${k}${i}`, 'gros-oeuvre', `2026-01-${String(i + 1).padStart(2, '0')}`))
    const { slides, stories } = buildShow({ stories: [story('1'), story('2'), story('3')], media: [media('a'), media('b'), media('c')], phases: PHASES, locale: 'ar', t: ar })
    expect(stories).toHaveLength(3)
    expect(slides).toHaveLength(SHOW_MAX)
    expect(slides.filter((s) => s.story === 1)).toHaveLength(4)
    expect(slides.filter((s) => s.found).map((s) => s.story)).toEqual([0, 1, 2])
    // «first» يدلّ على تصاور القصّة متاعها، موش القصّة اللي قبلها
    expect(stories[1].phases.find((p) => p.code === 'gros-oeuvre')?.first).toBe(4)
  })
})

describe('الصفحة والمكوّن', () => {
  const HOME = read('app/[locale]/page.tsx')
  const SHOW = read('components/StoryShow.tsx')
  // speed 10/12/2026: StoryShow's rules moved from app/globals.css to styles/v4/story-legacy.css (StoryShow imports it)
  const CSS = read('styles/v4/story-legacy.css')
  const GLOBALS = read('app/globals.css')

  // الصفحة الأولى ولّات index.html متاع التصميم (06/12/2026): العرض هذا ما عادش يتحطّ فيها (يقعد جاهز). «قصص النجاح» رجعت
  // 10/12/2026 بطاقات تحت «شركاؤنا» (HomeNijah، tests/home-nijah.test.ts)، تقرا تصاور كلّ قصّة، أما موش بالعرض هذا
  it('الصفحة الأولى ما تحطّش العرض هذا؛ القصص فيها بطاقات HomeNijah', () => {
    expect(HOME).not.toContain('<StoryShow ')
    expect(HOME).toContain('<HomeNijah locale={locale} cards={nijah.cards} stats={nijah.stats} />')
  })

  it('تدور وحدها وتوقف: الفأرة، الصبع، التركيز بالكلافيي، «حركة أقلّ»، وزرّ «وقّف»', () => {
    expect(SHOW).toContain('export const SLIDE_MS = 4500')
    expect(SHOW).toContain("window.matchMedia('(prefers-reduced-motion: reduce)')")
    expect(SHOW).toContain("e.target.matches(':focus-visible')")
    expect(SHOW).toContain('aria-pressed={stopped}')
    expect(SHOW).toContain('aria-roledescription="carousel"')
    // الأولى برك في الـHTML، والباقي يتحمّل كي تقرب نوبتو
    expect(SHOW).toContain('useState<ReadonlySet<number>>(() => new Set([0]))')
    expect(SHOW).not.toMatch(/localStorage|document\.cookie/)
  })

  it('الأكحل والأصفر: لوحة فحمية بخطّ أصفر، شريط أصفر يتعمّر، والحاسوب 7 من 12', () => {
    expect(CSS).toMatch(/\.story-show \{[^}]*border-bottom: 4px solid var\(--color-gold-light\);/)
    expect(CSS).toMatch(/\.story-bar-fill \{[^}]*background: var\(--color-gold-light\);/)
    expect(CSS).toContain('grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);')
    expect(GLOBALS).not.toContain('#stories .rail > a:first-child')
  })

  it('الأرقام ما تتقلبش (معزولة)، والنصوص بالزوز لغات', () => {
    expect(SHOW).toContain('ltr(`${active + 1} / ${count}`)')
    for (const d of [ar, fr]) {
      expect(d.stories.showStep).toContain('{n}')
      expect(d.stories.showStep).toContain('{total}')
      expect(d.stories.showFound.length).toBeGreaterThan(0)
    }
    expect(ar.stories.showFound).toBe('كيف لقيناها')
    expect(ar.stories.showProgress).toBe('تقدّم الأشغال')
  })
})
