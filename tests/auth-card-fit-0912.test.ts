import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * The one centered auth card (owner 08/12/2026) fits one screen (manager 09/12/2026): «Make /citoyen/inscription and
 * /citoyen/mot-de-passe (FR) fit 768/812 by tightening the card (spacing, field gaps, the badge size), NOT by changing
 * the owner's 08/12 design: same look, less air». Measured on :3300: sign-up FR 810/812 at 375 and 754/768 at 1366,
 * the password page 713 and 673; AR shorter. These numbers are what makes it fit: loosen one and check again.
 */
const CSS = readFileSync('styles/v4/auth-center.css', 'utf8')

describe('the auth card: same look, less air', () => {
  it('the fields, the gaps and the buttons (44 px at least, the touch size)', () => {
    expect(CSS).toContain(':where(.ds-c-auth) .ax--one .ax-form { gap: 8px; }')
    expect(CSS).toContain(':where(.ds-c-auth) .ax--one .ax-l { margin-bottom: 4px; }')
    expect(CSS).toContain(':where(.ds-c-auth) .ax--one .ax-box { height: 44px; }')
    expect(CSS).toContain(':where(.ds-c-auth) .ax--one .ax-btn, :where(.ds-c-auth) .ax--one .ax-ghost { height: 48px; }')
  })
  it('the badge smaller, the lede and the page with less air', () => {
    expect(CSS).toContain(':where(.ds-c-auth) .ax--one .ax-badge-ic { width: 44px; height: 44px; margin-bottom: 8px; }')
    expect(CSS).toContain(':where(.ds-c-auth) .ax--one .ax-sub { margin: 4px 0 12px; font-size: 14px; line-height: 1.45; }')
    expect(CSS).toContain('min-height: 100vh; min-height: 100dvh; padding: 12px 16px;')
    expect(CSS).toContain(':where(.ds-c-auth) .ax.ax--one { justify-content: flex-start; padding: 6px 10px 8px; }')
  })
  it('on a phone, «Ajouter un e-mail» stays on one line and its hint goes under it', () => {
    expect(CSS).toContain(':where(.ds-c-auth) .ax--one .ax-more { flex-wrap: wrap; row-gap: 0; white-space: nowrap; }')
    // the «+» disc (24px) hangs over the label's line instead of making it taller
    expect(CSS).toContain(':where(.ds-c-auth) .ax--one .ax-more > span { margin-block: -3px; }')
    expect(CSS).toContain(':where(.ds-c-auth) .ax--one .ax-more small { flex-basis: 100%; margin-inline-start: 32px; white-space: normal; }')
  })
  it('on a computer, help and the pros’ link share one line under the card', () => {
    expect(CSS).toMatch(/\.ax--one \.ax-foot \{\n\s+width: 100%; max-width: 600px;/)
  })
})
