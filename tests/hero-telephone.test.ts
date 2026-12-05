import { readFileSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { TEAM_PHOTO } from '@/lib/company'

/**
 * تصويرة الواجهة على التليفون (04/12/2026، السرعة بعد «باهي كمّل»): الواجهة على تليفون أقلّ من 480 ما تورّيش
 * كان وسط التصويرة (37 في المية من عرضها على 375). كانت تتحمّل كاملة، 232 كيلو من قرابة 432 للصفحة الكلّ.
 * توّا نسخة مقصوصة من الوسط (1040 على 1125، 131 كيلو)، بنفس الظلّ ونفس البلاصة؛ اللوحة والحاسوب ما تبدّلوش.
 */

const CSS = readFileSync('app/globals.css', 'utf8')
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
    const rule = CSS.indexOf('@media (max-width: 479px) {')
    expect(rule).toBeGreaterThan(CSS.indexOf('@media (max-width: 1023px) {'))
    const block = CSS.slice(rule, CSS.indexOf('@media (min-width: 640px) and (max-width: 1023px)', rule))
    expect(block).toContain("url('/accueil/chantier-hero-phone.webp')")
    expect(block).toContain(SHADE)
    // الخلفية كاملة للّوحة: نفس الظلّ اللي تبدّل في القاعدة الكبيرة
    expect(CSS).toContain(`${SHADE},\n      var(--color-brand-deep) url('/accueil/chantier-hero.webp') center 40% / cover no-repeat;`)
  })

  it('التصويرة المخبّية في «مع شكون تتعامل؟» تاخو على التليفون نفس النسخة المقصوصة، وإلّا يحمّل الكاملة زادة', () => {
    expect(TEAM_PHOTO.phone).toBe('/accueil/chantier-hero-phone.webp')
    expect(HOME).toContain("srcSet: `${TEAM_PHOTO.phone} 1040w, ${TEAM_PHOTO.src} 2000w`, sizes: '(max-width: 479px) 340px, 2000px'")
    // 340 × 3 (آيفون) = 1020 ≤ 1040: حتّى التليفون العالي ياخو المقصوصة
    expect(340 * 3).toBeLessThanOrEqual(1040)
    // فوق 479 «2000px»: حتّى حاسوب بعرض 1024 (أقلّ من 1040) ياخو الكاملة، نفس اللي تحمّلت للخلفية، موش الزوز
    expect(HOME).not.toContain("340px, 100vw'")
    expect(HOME).not.toMatch(/<img\s+src=\{TEAM_PHOTO\.src\}[^>]*loading="lazy"/)
    expect(CSS).toMatch(/\.home-hero-team > img \{\s*display: none;/)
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

  it('بطاقات `.rail`: 78 في المية على التليفون (كيما `.rail > *`)؛ القصص في الصفحة الأولى تدور بعرض الشاشة', () => {
    expect(SIZES).toContain("export const RAIL_CARD_SIZES = '(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 78vw'")
    expect(CSS).toMatch(/\.rail > \* \{\s*flex: 0 0 78%;/)
    expect(STORY).toContain("fileImage(`/api/files/site/${story.cover}`, 'card', sizes)")
    // 05/12/2026: «قصص النجاح» ما عادش `.rail` — لوحة تدور (7 من 12 على الحاسوب، الشاشة كاملة على التليفون)
    const SHOW = readFileSync('lib/story-show.ts', 'utf8')
    expect(HOME_PAGE).toContain('<StoryShow slides={show.slides} stories={show.stories} t={t.stories} />')
    expect(HOME_PAGE).not.toContain('<StoryCard ')
    expect(SHOW).toContain("export const STORY_SHOW_SIZES = '(min-width: 1152px) 40rem, (min-width: 1024px) 58vw, calc(100vw - 2rem)'")
    expect(SHOW).toContain("fileImage(`/api/files/site/${p.id}`, 'half', STORY_SHOW_SIZES)")
  })

  it('«أفكار»: الصغيرة نصّ الشاشة على التليفون، والكبيرة الشاشة كاملة', () => {
    expect(SIZES).toContain("export const IDEA_SIZES = { big: '(min-width: 1024px) 50vw, 100vw', small: '(min-width: 1024px) 25vw, 50vw' }")
    expect(HOME_PAGE).toContain("fileImage(`/api/files/model/${image.id}`, 'half', big ? IDEA_SIZES.big : IDEA_SIZES.small)")
    expect(HOME_PAGE).toContain('<div className="grid grid-cols-2 gap-3 lg:grid-cols-4">')
  })
})
