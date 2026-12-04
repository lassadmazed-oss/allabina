import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { fileImage } from '@/lib/file-image'
import { formatMoney, formatNumber, formatPercent, formatQuantity } from '@/lib/format'

/**
 * السرعة 7 (03/12/2026، «باهي كمّل شوف شنوّة آخر يثقّل في السيت»): بعد سجلّات يوم كامل وقيس الصفحات:
 * - التحضير باللمسة: 85 % من طلبات الصفحات من الآيفون كانت تحضير، أغلبها السكرول (كلّ سكرول يبدا بلمسة).
 * - صور الحضيرة خاصّة: الخادم يصغّرها في كلّ طلب، وكانت تتطلب بعرض الشاشة (960) لخانة في عمودين.
 * - الصفحة الأولى 650 كيلو: واجهة الشركاء مرّتين (تليفون وحاسوب) وكلّ شريط يدور منسوخ في الصفحة.
 * - المبالغ: مُنسِّق الأرقام كان يتصنع من جديد لكلّ مبلغ.
 */

const read = (p: string) => readFileSync(p, 'utf8')
// المكوّنات (tsx) ما تتقراش في التستات (jsx: preserve): القيمة من النصّ
const MEDIA_GRID_SIZES = '(min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw'

describe('التليفون ما يحضّرش الصفحات وهو يسكرولي', () => {
  const NAV = read('components/NavProgress.tsx')

  it('اللمسة تحضّر كان الصبع قعد ساكن على الرابط', () => {
    expect(NAV).toContain('const TOUCH_STILL_MS = 60')
    expect(NAV).toContain('const TOUCH_SLOP_PX = 8')
    expect(NAV).not.toContain('const onTouch = (event: TouchEvent) => warm(')
    expect(NAV).toMatch(/touchTimer = window\.setTimeout\(\(\) => \{\s*touchFrom = null\s*warm\(href\)\s*\}, TOUCH_STILL_MS\)/)
  })

  it('حركة الصبع، السكرول، ولّا رفعه قبل الوقت يبطّل التحضير — والكلّ يتنحّى كي تتبدّل الصفحة', () => {
    for (const line of [
      "document.addEventListener('touchmove', onTouchMove, { passive: true })",
      "document.addEventListener('touchend', stopTouch, { passive: true })",
      "document.addEventListener('touchcancel', stopTouch, { passive: true })",
      "window.addEventListener('scroll', stopTouch, { passive: true, capture: true })",
      "document.removeEventListener('touchmove', onTouchMove)",
      "document.removeEventListener('touchend', stopTouch)",
      "document.removeEventListener('touchcancel', stopTouch)",
      "window.removeEventListener('scroll', stopTouch, { capture: true })",
    ])
      expect(NAV).toContain(line)
  })

  it('الماوس والكلافيي كيما كانوا', () => {
    expect(NAV).toContain('if (href) hoverTimer = window.setTimeout(() => warm(href), HOVER_MS)')
    expect(NAV).toContain('const onFocus = (event: FocusEvent) => warm(internalTarget(event.target))')
  })
})

describe('صور الحضيرة بالمقاس اللي تتعرض بيه', () => {
  it('خانة في شبكة: نصّ الشاشة على التليفون، ثلث ثمّ ربع على الأعرض', () => {
    const site = read('components/site.tsx')
    expect(site).toContain(`export const MEDIA_GRID_SIZES = '${MEDIA_GRID_SIZES}'`)
    expect(site).toContain("<img {...fileImage(`/api/files/site/${media.id}`, 'card', sizes)}")
    expect(site).toContain('sizes = MEDIA_GRID_SIZES,')
  })

  it('المقاسات نفسها (320، 640، 960): المتصفّح يختار 640 لخانة بعرض 175 على شاشة ×3', () => {
    const img = fileImage('/api/files/site/x', 'card', MEDIA_GRID_SIZES)
    expect(img.srcSet).toBe('/api/files/site/x?w=320 320w, /api/files/site/x?w=640 640w, /api/files/site/x?w=960 960w')
    expect(img.sizes).toBe(MEDIA_GRID_SIZES)
  })

  it('كلّ شبكات صور الحضيرة بعمودين على التليفون (هذا اللي يحسب عليه المقاس)', () => {
    for (const page of [
      'app/[locale]/admin/chantiers/[id]/rapport/[date]/page.tsx',
      'app/[locale]/admin/chantiers/[id]/histoire/page.tsx',
      'app/[locale]/admin/montage/[id]/page.tsx',
    ])
      expect(read(page)).toContain('<ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">')
    for (const page of ['app/[locale]/admin/chantiers/[id]/dossier/page.tsx', 'app/[locale]/citoyen/(espace)/demandes/[id]/chantier/page.tsx'])
      expect(read(page)).toContain('grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">')
  })
})

describe('الشرائط اللي تدور: القائمة مرّة وحدة في الصفحة', () => {
  const track = read('components/LoopTrack.tsx')

  it('الصفحة (قبل ما يتحلّ المتصفّح) فيها نسخة وحدة، والدوران مستنّي', () => {
    expect(track).toContain("'use client'")
    expect(track).toContain('const [copy, setCopy] = useState(false)')
    expect(track).toContain('{copy && (')
  })

  it('النسخة الثانية مخفية: ما تتقراش ولا يوصللها Tab — أما تتضغط (04/12/2026)', () => {
    expect(track).toContain("cloneElement(child, { 'aria-hidden': true, 'data-copy': '' })")
    expect(track).not.toContain('inert: true')
    expect(track).toContain("ul.querySelectorAll<HTMLElement>('[data-copy] a, [data-copy] button').forEach((x) => (x.tabIndex = -1))")
    // السرعة 13: تتزاد كي يقرب الشريط من الشاشة (tests/vitesse-13.test.ts)
    expect(track).toContain('setCopy(true)')
  })

  it('واجهة الشركاء، النماذج، والشريط الإشهاري — بنفس السرعة، بلا نسخة في الصفحة', () => {
    const cases: [string, string][] = [
      ['components/AdShowcase.tsx', 'trackClassName="banner-track banner-track--big" seconds={loop.length * 9}'],
      ['components/ModelsRoll.tsx', 'trackClassName="banner-track banner-track--big" seconds={loop.length * 6}'],
      ['components/BannerStrip.tsx', 'trackClassName="banner-track" rollClassName="min-w-0 flex-1" seconds={loop.length * 7}'],
    ]
    for (const [file, line] of cases) {
      const src = read(file)
      expect(src).toContain(line)
      expect(src).not.toContain('`b-${i}`')
    }
  })
})

describe('المبالغ: نفس الكتابة، المُنسِّق يتصنع مرّة', () => {
  it('الكتابة ما تبدّلتش', () => {
    expect(formatNumber(1234567.5, 3)).toBe('⁦1 234 567,500⁩')
    expect(formatNumber(0)).toBe('⁦0⁩')
    expect(formatMoney(29.5, 'ar')).toBe('⁦29,500⁩ د.ت')
    expect(formatQuantity(5.25)).toBe('⁦5,25⁩')
    expect(formatPercent(15)).toBe('⁦15 %⁩')
    // نفس عدد المنازل مرّتين، ثمّ عدد آخر: كلّ واحد بمنازله
    expect(formatNumber(2, 3)).toBe('⁦2,000⁩')
    expect(formatNumber(2, 1)).toBe('⁦2,0⁩')
  })

  it('ما يتصنعش في كلّ مبلغ', () => {
    const src = read('lib/format.ts')
    expect(src).toContain('const formatters = new Map<number, Intl.NumberFormat>()')
    expect(src.match(/new Intl\.NumberFormat/g)).toHaveLength(1)
    expect(src).toMatch(/function grouped\(value: number, decimals: number\): string \{\s*return formatterFor\(decimals\)/)
  })
})
