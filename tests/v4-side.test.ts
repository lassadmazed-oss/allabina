import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/** جولة المقارنة مع التصميم (08/12/2026): كلّ فرق تصلّح يتثبّت هنا. */

const read = (f: string) => readFileSync(f, 'utf8')

describe('connexion: «رجوع للموقع» في التليفون', () => {
  it('التصميم يخبّي الكلمة (display:none) والرابط يبقى بلا اسم؛ التطبيق يخبّيها من الشاشة برك', () => {
    // التصميم كيما هو (auth.css منقول بـds-sync، ما يتبدّلش)
    expect(read('styles/ds/auth.css')).toContain(':where(.ds-c-auth) .ax-back span { display: none; }')
    const extra = read('styles/ds-extra.css')
    expect(extra).toMatch(
      /@media \(max-width: 420px\) \{\s+:where\(\.ds-c-auth\) \.ax-back > span:not\(\.i\) \{ display: block; position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset\(50%\); white-space: nowrap; \}\s+\}/
    )
    // الكلمة في الرابط (AuthShell): هي اللي تعطيه اسمو
    expect(read('components/ds/auth/AuthShell.tsx')).toContain("<span>{L('رجوع للموقع', 'Retour au site')}</span>")
  })
})
