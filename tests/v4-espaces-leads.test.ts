import { describe, expect, it } from 'vitest'
import { v4espacesAr, v4espacesFr } from '@/lib/i18n/v4/espaces'

/**
 * V4 agent 2, the owner's compact bar (07/12): under a page title, at most one short line, and never a cut sentence.
 * The head gives the line the whole width (styles/v4/espaces.css, `.es-head`); measured at 375 px in the real head,
 * 52 characters still fit on one line in French (Arabic fits more), so every lead line stays at or under that.
 */
const MAX = 52
const leads = (o: unknown, at = ''): [string, string][] =>
  o && typeof o === 'object'
    ? Object.entries(o as Record<string, unknown>).flatMap(([k, v]) =>
        typeof v === 'string' ? (/^(lead|lead[A-Z]\w*|\w+Lead)$/.test(k) ? [[`${at}.${k}`, v] as [string, string]] : []) : leads(v, `${at}.${k}`),
      )
    : []

describe('page-head lead lines', () => {
  it.each([
    ['ar', v4espacesAr],
    ['fr', v4espacesFr],
  ] as const)('%s: every one is one short sentence that fits at 375', (_, dict) => {
    const all = leads(dict)
    expect(all.length).toBeGreaterThan(10)
    for (const [key, text] of all) {
      expect(text.length, `${key}: ${text}`).toBeLessThanOrEqual(MAX)
      expect(text, key).not.toMatch(/…|\.\.\./)
    }
  })

  it('the head never cuts its line', async () => {
    const { readFileSync } = await import('node:fs')
    const css = readFileSync('styles/v4/espaces.css', 'utf8')
    const rule = css.slice(css.indexOf('.es-head p {'), css.indexOf('}', css.indexOf('.es-head p {')))
    expect(rule).not.toMatch(/ellipsis|nowrap/)
    expect(css).toContain('.es-head-txt > p { grid-column: 1 / -1; grid-row: 2; }')
  })
})
