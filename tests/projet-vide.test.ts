import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = (path: string) => readFileSync(path, 'utf8')

/**
 * «مشروعي» بلا حتّى مطلب. 09/12/2026 (صاحب المشروع على الموقع المنشور: «شنوّة هذا؟»): التصويرة كانت تاخو طول الشاشة.
 * 11/12/2026 (Saif: «the img is so bad not good»): التصويرة تنحّات الكلّ. في بلاصتها «دارك تبدا من هنا»: إيكونة الدار 3D،
 * ثلاث خطوات (احسب، اختار، ابعث) وزرّ أصفر «ابدا مشروعك».
 */
describe('«مشروعي» فارغ: «دارك تبدا من هنا»، بلا تصويرة', () => {
  const home = read('components/espaces/client/ProjectsHome.tsx')
  const css = read('styles/v4/client-space.css')

  it('ما فمّاش تصويرة دار في الحالة الفارغة، وقواعد التصويرة القديمة تنحّات', () => {
    expect(home).not.toContain("houseImage('villa')")
    expect(css).not.toContain('.cx-empty img')
  })

  it('إيكونة الدار، العنوان، الخطوات الثلاثة، والزرّ', () => {
    expect(home).toContain('<section className="cxh-start" id="cx-empty" aria-labelledby="cxh-start-t">')
    expect(home).toContain('<Ai name="house" size={64} className="cxh-start-ic" />')
    expect(home).toContain('{d.steps.map((step, i) => (')
    expect(css).toMatch(/\.cxh-steps \{ display: grid; grid-template-columns: repeat\(3, minmax\(0, 1fr\)\);/)
  })
})
