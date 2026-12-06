import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * الصفحة الأولى (التصميم الجديد) واقفة بعد كلّ ضغطة (السرعة، 06/12/2026): قيس بناء محلّي، عرض تليفون 390: ~340 ms
 * الصفحة ما تجاوبش بعد ما توصل. السبب: الصفوف اللي تدور تقيس بعد كلّ نسخة (كلّ قيسة تعاود ترتيب الصفحة الكلّ)، و3000
 * عنصر تترتّب حتّى اللي تحت الشاشة. توّا ~70 ms.
 */
const read = (f: string) => readFileSync(f, 'utf8')

describe('الصفحة ما توقفش بعد الضغطة (الصفوف اللي تدور، lib/ds/runtime.ts)', () => {
  const runtime = read('lib/ds/runtime.ts')
  it('قيسة وحدة لكلّ صفّ، والنسخ الكلّ في كتبة وحدة (قبل: قيسة بعد كلّ نسخة، 250–500 ms واقفة)', () => {
    expect(runtime).not.toMatch(/while \(t\.period/)
    expect(runtime).toContain('const copies = t.period > 0 ? Math.min(39, Math.ceil((room + 4) / t.period)) : 1;')
    expect(runtime).toContain('const copies = t.period > 0 ? Math.min(12, Math.ceil((fill + t.period) / t.period)) : 1;')
    expect(runtime.match(/document\.createDocumentFragment\(\)/g)?.length).toBeGreaterThanOrEqual(4)
  })
  it('الأقسام تحت الشاشة ما تترسمش حتّى يقرب ليها السكرول (~340 ← ~140 ms واقفة بعد الضغطة)', () => {
    const css = read('styles/ds-extra.css')
    expect(css).toContain(':where(.ds) main > :is(section, .ribbons):not(:first-child) {\n  content-visibility: auto;\n  contain-intrinsic-size: auto 900px;\n}')
  })
  it('الخطوط والتحميل يعاودو يبنيو كان كي العرض تبدّل', () => {
    expect(runtime).toContain('onLoad(() => fitAll(false));')
    expect(runtime).toContain('document.fonts.ready.then(() => state.alive && fitAll(false));')
    expect(runtime).toContain('document.fonts.ready.then(() => state.alive && build(false));')
  })
})
