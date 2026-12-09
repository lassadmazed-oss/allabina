import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = (path: string) => readFileSync(path, 'utf8')

/**
 * «مشروعي» بلا حتّى مطلب (صاحب المشروع 09/12/2026 على الموقع المنشور: «شنوّة هذا؟»): التصويرة كانت «height: 100%»
 * في كارت ما عندوش طول، فتاخو طولها الطبيعي (~1000 px) والكلام يقعد في وسط بياض. توّا شريط واطي: التصويرة 220 px.
 */
describe('«مشروعي» فارغ: شريط واطي، موش تصويرة بطول الشاشة', () => {
  const css = read('styles/v4/client-space.css')

  it('في الحاسوب التصويرة عندها طول ثابت، موش 100% من كارت بلا طول', () => {
    expect(css).toMatch(/@media \(min-width: 760px\) \{\s+\.cx-empty \{ grid-template-columns: minmax\(0, 2fr\) minmax\(0, 3fr\); \}\s+\.cx-empty img \{ height: 220px; aspect-ratio: auto; \}/)
    expect(css).not.toContain('.cx-empty img { height: 100%; aspect-ratio: auto; }')
  })

  it('التصويرة واضحة في الحاسوب (800) وخفيفة في التليفون (480)', () => {
    const home = read('components/espaces/client/ProjectsHome.tsx')
    expect(home).toContain("srcSet={`${houseImage('villa').replace('-800.webp', '-480.webp')} 480w, ${houseImage('villa')} 800w`}")
    expect(home).toContain('sizes="(min-width: 760px) 40vw, 100vw"')
  })
})
