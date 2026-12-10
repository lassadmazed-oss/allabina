import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { HOME_STORIES_MAX, HOME_STORY_STATS_MIN, homeStoriesDesktop, homeStoriesLimit, pickHomeStories, storyDuration, storyFloors } from '@/lib/ds/home-stories'
import type { PublicStory, StoryMedia } from '@/lib/site-queries'

const read = (p: string) => readFileSync(p, 'utf8')
const HOME = read('app/[locale]/page.tsx')
const CARD = read('components/ds/home/HomeNijah.tsx')
const CSS = read('styles/v4/home-stories.css')
const RUN = read('lib/ds/runtime.ts')

const story = (n: number, over: Partial<PublicStory> = {}): PublicStory => ({
  project_id: `p${n}`,
  slug: `s${n}`,
  title_ar: `قصّة ${n}`,
  title_fr: `Histoire ${n}`,
  summary_ar: null,
  summary_fr: null,
  cover_media_id: null,
  status: 'published',
  published_at: '2026-12-01',
  project: { built_area_m2: 200, floors: 2, project_types: { name_ar: 'فيلا', name_fr: 'Villa' }, governorates: { name_ar: `ولاية ${n % 2}`, name_fr: `Gouv ${n % 2}` } },
  cover: null,
  photos: 0,
  ...over,
})
const photo = (id: string, taken_on: string): StoryMedia => ({ id, taken_on, kind: 'photo', phase_code: null, video_url: null, storage_path: 'x', speaker: null, rating: null, caption: null })

// «قصص النجاح» في الصفحة الأولى (صاحب المشروع عبر المدير، 10/12/2026)
describe('home «قصص النجاح»: what shows', () => {
  it('published stories only, the admin count, 6 at most; 0 = no section', () => {
    expect(HOME_STORIES_MAX).toBe(6)
    expect([homeStoriesLimit(0), homeStoriesLimit(3), homeStoriesLimit(12)]).toEqual([0, 3, 6])
    const nine = Array.from({ length: 9 }, (_, i) => story(i))
    expect(pickHomeStories(nine, () => [], 'ar', 12).cards).toHaveLength(6)
    expect(pickHomeStories(nine, () => [], 'ar', 0).cards).toHaveLength(0)
    expect(HOME).toContain('const storyLimit = homeStoriesLimit(modelSettings.stories_count)')
    expect(HOME).toContain('const stories = storyLimit > 0 ? await publicStories(60) : []')
  })

  it('right after «شركاؤنا», hidden when there is no story', () => {
    expect(HOME).toMatch(/<HomeShuraka [^\n]+\n\s+\{nijah\.cards\.length > 0 && <HomeNijah locale=\{locale\} cards=\{nijah\.cards\} stats=\{nijah\.stats\} \/>\}/)
  })

  it('the card: cover first, then the first day and the middle (3 at most); the time from the first photo to the last', () => {
    const media = [photo('a', '2026-03-02'), photo('b', '2026-04-18'), photo('c', '2026-06-10'), photo('d', '2026-09-22')]
    const [card] = pickHomeStories([story(1, { cover: 'd', photos: 4 })], () => media, 'fr', 3).cards
    expect(card.photos).toEqual(['d', 'a', 'b'])
    expect(card.days).toBe(205)
    expect(card).toMatchObject({ title: 'Histoire 1', typeName: 'Villa', place: 'Gouv 1', area: 200, floors: 2, count: 4 })
    const [single] = pickHomeStories([story(2, { cover: 'x' })], () => [photo('x', '2026-05-05')], 'ar', 3).cards
    expect(single.photos).toEqual(['x'])
    expect(single.days).toBe(1)
  })

  it('the figures are real (stories, m² built, governorates), from 2 stories; a figure the data lacks is dropped', () => {
    expect(HOME_STORY_STATS_MIN).toBe(2)
    expect(pickHomeStories([story(1, { photos: 5 })], () => [], 'ar', 3).stats).toBeNull()
    const three = [story(1), story(2, { project: { ...story(2).project, built_area_m2: 120.4 } }), story(3, { project: { ...story(3).project, built_area_m2: null } })]
    expect(pickHomeStories(three, () => [], 'ar', 3).stats).toEqual({ stories: 3, area: 320, places: 2 })
    expect(CARD).toContain('].filter((s) => s.n > 0)')
    expect(CARD).toContain("{L('قصص النجاح', 'Nos réussites')}")
  })

  it('words: the time, the levels (as the house models say them)', () => {
    expect([1, 2, 5, 12, 20, 45, 70, 200, 400].map((d) => storyDuration(d, 'ar'))).toEqual(['نهار', 'يومين', '5 أيّام', '12 يوم', '3 جمعات', '6 جمعات', 'شهرين', '7 أشهر', '13 شهر'])
    expect([3, 30, 200].map((d) => storyDuration(d, 'fr'))).toEqual(['3 jours', '4 semaines', '7 mois'])
    expect([null, 1, 2, 3].map((f) => storyFloors(f, 'ar'))).toEqual([null, 'أرضي', 'بطابق', '3 مستويات'])
    expect([1, 2, 3].map((f) => storyFloors(f, 'fr'))).toEqual(['Plain-pied', 'R+1', 'R+2'])
  })

  it('three in a row on a computer (1–3, 3, 6), all on a phone in a row that slides; 1–2 get «your project, the next story»', () => {
    expect([1, 2, 3, 4, 5, 6].map(homeStoriesDesktop)).toEqual([1, 2, 3, 3, 3, 6])
    expect(CARD).toContain("<li key={c.slug} className={i >= desktop ? 'nj-more' : undefined} data-animate>")
    expect(CARD).toContain('{cards.length < 3 && (')
    expect(CARD).toContain("href={to('/commencer')}")
    expect(CSS).toMatch(/@media \(max-width: 899px\) \{[\s\S]*grid-auto-flow: column; grid-auto-columns: 82%;/)
  })
})

describe('home «قصص النجاح»: the animations', () => {
  it('each card comes in when it reaches the screen; the numbers count up at a fixed width', () => {
    expect(CARD).toContain('<div className="pn-head" data-animate>')
    expect(CARD).toContain('<ul className="nj-stats" data-animate>')
    expect(CARD).toContain("<span data-count={s.n} style={v({ '--nd': String(s.n).length })}>")
    expect(CSS).toContain(':where(.ds) .nj-stats b > [data-count] { display: inline-block; min-width: calc(var(--nd, 1) * 1ch); font-variant-numeric: tabular-nums; }')
    expect(RUN).toContain("$$('#shuraka .pn-head, #shuraka .pnf-fam, #nijah .nj-stats').forEach((block) => {")
  })

  it('the photos change slowly once the card is in; the photo grows under the mouse; the lift is «translate» (the reveal owns transform)', () => {
    expect(CSS).toContain('.anim-ready :where(.ds) .nj-grid > .is-in .nj-ph--3 .nj-x2 { animation: nj-x3 15s ease-in-out calc(var(--cd, 0s) + 5s) infinite; }')
    expect(CSS).toContain(':where(.ds) .nj-card:hover .nj-ph > img { transform: scale(1.06); }')
    expect(CSS).toMatch(/:where\(\.ds\) \.nj-card:hover \{ translate: 0 -6px;/)
  })

  // the manager, 10/12/2026: «the cross-fade STOPS when the card leaves the view» and «a card that peeks into view must never show blank»
  it('the fade pauses off screen (the row’s own scroll included); a phone’s row comes in whole, so a peeking card is never blank', () => {
    expect(CSS).toContain('.anim-ready :where(.ds) .nj-grid > li:not(.is-on) .nj-ph > .nj-x { animation-play-state: paused; }')
    expect(RUN).toContain('if (!reduce) storyCards.forEach((li) => watch(li, (v) => li.classList.toggle(\'is-on\', v)));')
    expect(RUN).toContain('if (v && storyRow.scrollWidth > storyRow.clientWidth + 4) storyCards.forEach((li) => li.classList.add(\'is-in\'));')
  })

  it('«less motion»: no change of photo, no zoom, no lift', () => {
    expect(CSS).toMatch(/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*\.nj-ph > \.nj-x \{ display: none; \}/)
    expect(CSS).toContain('  :where(.ds) .nj-card:hover, :where(.ds) .nj-card:active { translate: none; }')
    // on a phone, a press does what the mouse does
    expect(CSS).toContain('@media (hover: none) {\n  :where(.ds) .nj-card:active { translate: 0 -4px; }')
  })
})
