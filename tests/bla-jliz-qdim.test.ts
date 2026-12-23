import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { PX_GROUPS, PX_PHOTOS, PX_ROWS, PX_WALL } from '@/lib/ds/prix-design'
import { FAMILY_ART } from '@/lib/shuraka'

/**
 * 23/12/2026 (Saif, على بطاقة «09 التشطيب» في «من نحن»): «never use this img anywhere in the website, look super ugly» ثمّ
 * «remove it and use another img». التصويرة هي المدخل القديم بالجليز الأكحل والأحمر والأبيض (px/tiles-trad-*). تنحّات من
 * الموقع الكلّ، وفي بلاصتها صحن الدار بالجليز الملوّن والباب الأزرق (content/publicite/carrelage-traditionnel.webp، مقصوصة
 * 3:2 كيما القديمة باش ما يتحرّك حتّى قسم): px/tiles-cour-{240,480,1200}.
 */

/** بصمات ملفّات التصويرة القديمة الثلاثة: حتّى كان ترجع باسم آخر، التجربة تلقاها */
const OLD_PRINTS = new Set([
  'e3932e711606db3b151a0e9267bb9fd6b93e49277626d544611d1718c2c98a53',
  '927790336f1fe1237e6826b2a4c5ffbf54f37432f9084b3a468d328ae9c76cf7',
  '1c3a5cb7bc5ce64e149b052f5ebac0325ec196de82a13a5990b232116c7ac508',
])

const walk = (dir: string, keep: (p: string) => boolean): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name)
    if (e.isDirectory()) return e.name === 'node_modules' || e.name.startsWith('.') ? [] : walk(p, keep)
    return keep(p) ? [p] : []
  })

const TEXT = /\.(tsx?|mjs|cjs|js|css|html|json|webmanifest)$/

describe('تصويرة المدخل القديم بالجليز: ما عادش تتستعمل', () => {
  it('حتّى ملفّ في الكود ولا في public ما يذكرها', () => {
    const files = ['app', 'components', 'lib', 'public', 'scripts', 'styles'].filter(existsSync).flatMap((d) => walk(d, (p) => TEXT.test(p)))
    const hits = files.filter((p) => /tiles-trad|tilesTrad/.test(readFileSync(p, 'utf8')))
    expect(hits).toEqual([])
  })

  it('ملفّاتها تفسخت، وما رجعتش باسم آخر', () => {
    expect(readdirSync('public/ds/images/px').filter((f) => f.startsWith('tiles-trad'))).toEqual([])
    const back = walk('public', (p) => /\.(webp|jpe?g|png|avif)$/i.test(p)).filter((p) =>
      OLD_PRINTS.has(createHash('sha256').update(readFileSync(p)).digest('hex')),
    )
    expect(back).toEqual([])
  })
})

describe('البديل: صحن الدار بالجليز الملوّن', () => {
  it('الثلاث قياسات موجودين وخفاف', () => {
    for (const [w, max] of [
      [240, 12_000],
      [480, 30_000],
      [1200, 110_000],
    ] as const) {
      const p = `public/ds/images/px/tiles-cour-${w}.webp`
      expect(existsSync(p), p).toBe(true)
      expect(statSync(p).size, p).toBeLessThan(max)
    }
  })

  it('صفحة الأسوام: قسم «التشطيب»، صفّ الأبواب وحيط الصور ياخذو البديل', () => {
    expect(PX_PHOTOS.tilesCour.srcSet).toBe('/ds/images/px/tiles-cour-240.webp 240w, /ds/images/px/tiles-cour-480.webp 480w, /ds/images/px/tiles-cour-1200.webp 1200w')
    expect([PX_PHOTOS.tilesCour.w, PX_PHOTOS.tilesCour.h]).toEqual([480, 320])
    expect(PX_GROUPS.fin).toMatchObject({ photo: 'tilesCour', tab: 'tilesCourTab' })
    expect(PX_ROWS['الأبواب الداخلية، المصفحة والتونسية'].photo).toBe('tilesCour')
    expect(PX_WALL.map((x) => x.photo)).toContain('tilesCour')
  })

  it('«شركاء اللّبنة»: عائلة «موادّ وتشطيب»', () => {
    expect(FAMILY_ART.materiaux).toBe('/ds/images/px/tiles-cour-480.webp')
  })

  it('«من نحن»: بطاقة «التشطيب» في الشريط، وتصويرة المحلّ كي ما فمّاش منتجات', () => {
    const page = readFileSync('app/[locale]/presentation/page.tsx', 'utf8')
    expect(page).toContain("['tiles-cour', 320, L('التشطيب', 'Finitions')]")
    expect(page).toContain("const SHOP_FALLBACK = ['/ds/images/px/tiles-cour-480.webp'")
  })

  it('صفحة المحترفين: المزوّدين ومهندسي الديكور، والتسمية تتبع التصويرة', () => {
    const pro = readFileSync('components/ds/pro/ProDs.tsx', 'utf8')
    expect(pro.match(/px\/tiles-cour-(480|1200)\.webp/g)).toHaveLength(4)
    expect(pro).toContain("local('px/tiles-cour-480.webp', L('صحن دار', 'Patio'))")
    expect(pro).not.toContain('بيت استحمام')
  })
})
