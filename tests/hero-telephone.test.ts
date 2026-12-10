import { readFileSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { TEAM_PHOTO } from '@/lib/company'

/**
 * تصويرة الواجهة على التليفون (04/12/2026، السرعة بعد «باهي كمّل»): الواجهة على تليفون أقلّ من 480 ما تورّيش
 * كان وسط التصويرة (37 في المية من عرضها على 375). كانت تتحمّل كاملة، 232 كيلو من قرابة 432 للصفحة الكلّ.
 * توّا نسخة مقصوصة من الوسط (1040 على 1125، 131 كيلو)، بنفس الظلّ ونفس البلاصة؛ اللوحة والحاسوب ما تبدّلوش.
 */

const CSS = readFileSync('app/globals.css', 'utf8')
// speed 10/12/2026: the first home's hero rules moved from globals.css to styles/v4/home-legacy.css (HomeDesk imports it)
const LEGACY = readFileSync('styles/v4/home-legacy.css', 'utf8')
const HOME = readFileSync('app/[locale]/page.tsx', 'utf8')
const SHADE = 'linear-gradient(0deg, rgb(9 36 45 / 0.95) 20%, rgb(9 36 45 / 0.8) 58%, rgb(9 36 45 / 0.25) 85%, rgb(9 36 45 / 0.05) 100%)'

describe('الواجهة على التليفون', () => {
  it('النسخة المقصوصة موجودة، وأخفّ برشا من الكاملة', () => {
    const phone = statSync('public/accueil/chantier-hero-phone.webp').size
    const full = statSync('public/accueil/chantier-hero.webp').size
    expect(phone).toBeLessThan(150 * 1024)
    expect(phone).toBeLessThan(full * 0.6)
  })

  it('أقلّ من 480 برك، بنفس الظلّ، وبعد قاعدة الهاتف واللوحة (باش تغلبها)', () => {
    const rule = LEGACY.indexOf('@media (max-width: 479px) {')
    expect(rule).toBeGreaterThan(LEGACY.indexOf('@media (max-width: 1023px) {'))
    const block = LEGACY.slice(rule, LEGACY.indexOf('@media (min-width: 640px) and (max-width: 1023px)', rule))
    expect(block).toContain("url('/accueil/chantier-hero-phone.webp')")
    expect(block).toContain(SHADE)
    // الخلفية كاملة للّوحة: نفس الظلّ اللي تبدّل في القاعدة الكبيرة
    expect(LEGACY).toContain(`${SHADE},\n      var(--color-brand-deep) url('/accueil/chantier-hero.webp') center 40% / cover no-repeat;`)
  })

  it('واجهة التصميم (06/12/2026): التليفون ياخو أصغر نسخة من صورة الورشة، والنسخة AVIF تتحمّل مع الـCSS', () => {
    // الصفحة الأولى = index.html متاع التصميم كيما هو: صورة الواجهة بأربع نسخ (640 → 2000) بدل التصويرة المخبّية
    expect(TEAM_PHOTO.phone).toBe('/accueil/chantier-hero-phone.webp')
    const TOP = readFileSync('components/ds/home/HomeTop.tsx', 'utf8')
    expect(TOP).toContain("export const HERO_SIZES = '(max-width: 640px) 160vw, 100vw'")
    expect(TOP).toContain("export const HERO_AVIF = set('chantier-hero', [640, 960, 1440, 2000], 'avif')")
    expect(TOP).toMatch(/<img className="hero-img"[^>]*fetchPriority="high" loading="eager"/)
    expect(HOME).toContain('<link rel="preload" as="image" type="image/avif" fetchPriority="high" imageSrcSet={HERO_AVIF} imageSizes={HERO_SIZES} />')
    expect(HOME).not.toContain('TEAM_PHOTO')
    // أصغر نسخة خفيفة برشا (تليفون 375 × 160vw = 600)
    expect(statSync('public/ds/images/chantier-hero-640.avif').size).toBeLessThan(40 * 1024)
    expect(statSync('public/ds/images/chantier-hero-640.webp').size).toBeLessThan(60 * 1024)
  })
})

describe('بطاقات الأسطر اللي تدور (الإشهارات والنماذج) بعرضها الحقيقي', () => {
  const ADS = readFileSync('components/AdShowcase.tsx', 'utf8')
  const ROLL = readFileSync('components/ModelsRoll.tsx', 'utf8')
  const CARD = readFileSync('components/ModelCard.tsx', 'utf8')
  const SIZES = readFileSync('lib/file-image.ts', 'utf8')

  it('العرض نفسو اللي في الكلاسات: 18rem لوحة، 22rem حاسوب؛ التليفون 13rem لبطاقة 16rem (السرعة 12: 640 حتّى للشاشات الدقيقة)', () => {
    expect(SIZES).toContain("export const ROLL_CARD_SIZES = '(min-width: 1024px) 22rem, (min-width: 640px) 18rem, 13rem'")
    expect(ADS).toContain("const box = 'ad-card group block w-64 sm:w-72 lg:w-[22rem]'")
    expect(ROLL).toContain('className="grid w-64 shrink-0 sm:w-72 lg:w-[22rem]"')
  })

  it('الإشهارات والنماذج اللي تدور ياخذوه؛ المعرض والشبكات يقعدو كيما هوما', () => {
    expect(ADS).toContain("fileImage(c.image, 'card', ROLL_CARD_SIZES)")
    expect(ROLL).toContain('sizes={ROLL_CARD_SIZES}')
    expect(CARD).toContain("sizes ?? (row ? '(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 42vw' : undefined)")
  })
})

describe('القصص و«أفكار» في الصفحة الرئيسية بعرضها الحقيقي', () => {
  const HOME_PAGE = readFileSync('app/[locale]/page.tsx', 'utf8')
  const STORY = readFileSync('components/StoryCard.tsx', 'utf8')
  const SIZES = readFileSync('lib/file-image.ts', 'utf8')

  it('بطاقات `.rail`: 78 في المية على التليفون (كيما `.rail > *`)؛ لوحة القصص تقعد بمقاساتها', () => {
    expect(SIZES).toContain("export const RAIL_CARD_SIZES = '(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 78vw'")
    expect(CSS).toMatch(/\.rail > \* \{\s*flex: 0 0 78%;/)
    expect(STORY).toContain("fileImage(`/api/files/site/${story.cover}`, 'card', sizes)")
    const SHOW = readFileSync('lib/story-show.ts', 'utf8')
    expect(SHOW).toContain("export const STORY_SHOW_SIZES = '(min-width: 1152px) 40rem, (min-width: 1024px) 58vw, calc(100vw - 2rem)'")
    expect(SHOW).toContain("fileImage(`/api/files/site/${p.id}`, 'half', STORY_SHOW_SIZES)")
    // الصفحة الأولى = تصميمو (06/12/2026، «الصفحات اللي صمّمتها استعملهم كيما هوما»): ما فيهاش قسم «قصص النجاح»
    expect(HOME_PAGE).not.toContain('StoryShow')
    expect(HOME_PAGE).not.toContain('<StoryCard ')
  })

  it('«أفكار»: الصغيرة نصّ الشاشة على التليفون، والكبيرة الشاشة كاملة (المقاسات تقعد، والقسم خرج من الأولى)', () => {
    expect(SIZES).toContain("export const IDEA_SIZES = { big: '(min-width: 1024px) 50vw, 100vw', small: '(min-width: 1024px) 25vw, 50vw' }")
    // تصميم 06/12/2026: الصفحة الأولى بلا شريط «أفكار للديكور»
    expect(HOME_PAGE).not.toContain('IDEA_SIZES')
  })
})
