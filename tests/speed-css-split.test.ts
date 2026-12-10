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
  it('globals.css has no .home-* rule left', () => {
    expect(GLOBALS).not.toMatch(/\.home-[a-z]/)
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
