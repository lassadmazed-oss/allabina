import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = (path: string) => readFileSync(path, 'utf8')

/** «زرّ اللغة لازم يبان في رأس التليفون» (صاحب المشروع 09/12/2026): تحت 1100px الكبسولة تتخبّى، واللغة كانت معاها */
describe('اللغة في رأس التليفون', () => {
  it('دائرة FR / عربي حذا «ابدأ مشروعك»، بنفس الرابط اللي يقعد في نفس الصفحة', () => {
    const header = read('components/PublicHeader.tsx')
    expect(header).toContain('<LangLink href={`/${other}${path}`} other={other} className="ds-lang-phone">')
    expect(header.indexOf('className="ds-lang-phone"')).toBeLessThan(header.indexOf('className="nav-cta magnetic"'))
  })

  it('تبان كان تحت 1100px (وفي الفرنسي من 1101 لـ1300 كي القائمة تتلمّ)، و44px للصبع', () => {
    const css = read('styles/ds-extra.css')
    expect(css).toContain(':where(.ds) .ds-lang-phone { display: none; }')
    expect(css).toMatch(/@media \(max-width: 1100px\) \{\s+:where\(\.ds\) \.ds-lang-phone \{\s+display: inline-flex;[^}]*width: 44px; height: 44px;/)
    expect(css).toContain("[dir='ltr'] :where(.ds) .ds-lang-phone {")
  })
})
