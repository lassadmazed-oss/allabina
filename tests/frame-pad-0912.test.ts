import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * The door bar's room (manager 09/12/2026): every space frame (.es) already pads its page above the bar, so the body's
 * own tab-bar padding (globals.css) is cancelled under a frame — one rule for every space, not one per space.
 */
const read = (file: string) => readFileSync(file, 'utf8')

describe('no empty band under a space frame on a phone', () => {
  it('the frame keeps the bar’s room, the body adds none', () => {
    const css = read('styles/v4/espaces.css')
    expect(css).toContain('.es-main { min-width: 0; padding: 10px 12px calc(var(--tabs-h) + 16px); }')
    expect(css).toContain('body:has(.es [data-tabbar]) { padding-bottom: 0; }')
    // the body rule it cancels is still the global one
    expect(read('app/globals.css')).toContain('body:has([data-tabbar]) {')
  })
})
