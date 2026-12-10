import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * Speed (manager 10/12/2026, page-weight #1): app/globals.css travels with EVERY page, so the sections that style only
 * some screens move out of it, one section per commit, into a stylesheet imported where those screens are rendered.
 * Each move takes whole rules only (a rule moves only if every selector in it needs the section's classes), keeps their
 * order and comments, and leaves the compiled CSS of every other rule unchanged (checked with Tailwind's compiler).
 */
const read = (path: string) => readFileSync(path, 'utf8')
const GLOBALS = read('app/globals.css')

describe('the first home page (.home-*): out of globals.css', () => {
  it('globals.css has no rule left that needs a .home-* class', () => {
    expect(GLOBALS).not.toMatch(/^\s*[^:\n{}]*\.home-[a-z][^\n]*[,{]\s*$/m)
  })

  it('rules that only MENTION .home-* inside :not()/:is() style live pages and stay in globals.css', () => {
    // the public header (any header.app-bar outside the spaces and the old home) and the light focus ring on dark bands
    expect(GLOBALS).toContain(':not(.space-shell, .home-over) > header.app-bar {')
    expect(GLOBALS).toContain(':is(:not(.space-shell) > header.app-bar, .site-footer, .space-shell > aside, section.home-hero, .calc-panel, .story-show, .dash-today, .sim-dark, .lbina-hero) :is(a, button, summary):focus-visible {')
    const legacy = read('styles/v4/home-legacy.css')
    expect(legacy).not.toContain(':not(.space-shell, .home-over)')
    expect(legacy).not.toContain('.site-footer')
  })

  it('its rules live in styles/v4/home-legacy.css, imported by the two components that use them', () => {
    const legacy = read('styles/v4/home-legacy.css')
    expect(legacy).toContain('.home-over {')
    expect(legacy).toContain('.home-lbina-wall')
    for (const file of ['components/HomeDesk.tsx', 'components/HomeLbina.tsx']) {
      expect(read(file)).toContain("import '@/styles/v4/home-legacy.css'")
    }
  })
})

describe('section A, .lbina-*: the HomeLbina block and old rules no code writes, out of globals.css', () => {
  it('the dead ones moved to home-legacy.css', () => {
    const legacy = read('styles/v4/home-legacy.css')
    for (const name of ['lbina-hero', 'lbina-section', 'lbina-card', 'lbina-pill', 'lbina-cash-input']) {
      expect(GLOBALS).not.toMatch(new RegExp(`^\\s*\\.${name}[\\s:.,{]`, 'm'))
      expect(legacy).toMatch(new RegExp(`^\\s*\\.${name}[\\s:.,{]`, 'm'))
    }
  })

  it('the live ones (the house drawing: LbinaHouse, BriqueProgram) stay in globals.css', () => {
    expect(GLOBALS).toContain('.lbina-layer.is-visible {')
    expect(GLOBALS).toMatch(/\.lbina-pulse \{\s*transform-box: fill-box;/)
  })
})

describe('section B, .story-*: the StoryShow slideshow, out of globals.css', () => {
  it('its rules live in styles/v4/story-legacy.css, imported by StoryShow (no page renders it)', () => {
    const legacy = read('styles/v4/story-legacy.css')
    for (const name of ['story-show', 'story-slide', 'story-bar-fill', 'story-panel', 'story-nav']) {
      expect(GLOBALS).not.toMatch(new RegExp(`^\\s*\\.${name}[\\s:.,{]`, 'm'))
      expect(legacy).toMatch(new RegExp(`^\\s*\\.${name}[\\s:.,{]`, 'm'))
    }
    expect(read('components/StoryShow.tsx')).toContain("import '@/styles/v4/story-legacy.css'")
  })
})

describe('section C, .sim-* and .wiz-*: the old simulator form, out of globals.css', () => {
  it('its rules live in styles/v4/sim-legacy.css, imported by the components that use them (no page renders them)', () => {
    const legacy = read('styles/v4/sim-legacy.css')
    for (const name of ['sim-dark', 'sim-preset', 'sim-choice-on', 'wiz-kind-card', 'wiz-how']) {
      expect(GLOBALS).not.toMatch(new RegExp(`^\\s*\\.${name}[\\s:.,{]`, 'm'))
      expect(legacy).toMatch(new RegExp(`^\\s*\\.${name}[\\s:.,{]`, 'm'))
    }
    for (const file of ['HasibaForm', 'StepForm', 'SimAreaInput', 'SimSummary', 'HomeLbina']) {
      expect(read(`components/${file}.tsx`)).toContain("import '@/styles/v4/sim-legacy.css'")
    }
  })

  it('the live simulator classes stay in globals.css', () => {
    expect(GLOBALS).toMatch(/^\s*\.sim-range[\s:.,{]/m)
  })
})

describe('section D, .calc-*: the HomeDesk calculator band, out of globals.css', () => {
  it('no rule left in globals.css needs a .calc-* class; they live in home-legacy.css, imported by HomeDesk', () => {
    // outside :is()/:not() only: the light focus ring above still names .calc-panel in its :is() list, and stays
    expect(GLOBALS).not.toMatch(/^\s*[^:\n{}]*\.calc-[a-z][^\n]*[,{]\s*$/m)
    const legacy = read('styles/v4/home-legacy.css')
    for (const name of ['calc-band', 'calc-panel', 'calc-card', 'calc-label', 'calc-cta-row']) {
      expect(legacy).toMatch(new RegExp(`^\\s*\\.${name}[\\s:.,{]`, 'm'))
    }
    expect(read('components/HomeDesk.tsx')).toContain("import '@/styles/v4/home-legacy.css'")
  })

  it('the live .hero-hl rule that sat between them stays in globals.css', () => {
    expect(GLOBALS).toMatch(/^\.hero-hl \{/m)
  })
})

describe('section E: rules for classes no code writes any more, removed from globals.css', () => {
  it('no rule needs .dash-today, .header-phone, .brand-word, .brand-latin or .swipe-row (outside :is()/:not())', () => {
    for (const name of ['dash-today', 'header-phone', 'brand-word', 'brand-latin', 'swipe-row']) {
      expect(GLOBALS).not.toMatch(new RegExp(`^\\s*[^:\\n{}]*\\.${name}\\b[^\\n]*[,{]\\s*$`, 'm'))
    }
  })

  it('the section banners above them stay, with the live rules they introduce', () => {
    expect(GLOBALS).toContain('التصوّر الثاني، المرحلة الثالثة (01/12/2026)')
    expect(GLOBALS).toMatch(/^#dashboard-pipeline a \{/m)
    expect(GLOBALS).toContain('الهويّة الصفراء، الجزء الثاني (05/12/2026)')
    expect(GLOBALS).toContain('body > div:not(.space-shell):has(> header.app-bar) {')
  })
})
