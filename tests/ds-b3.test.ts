import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { rangeWords } from '@/lib/ds/copy'
import { numberRuns, parseNote, parsePrice, pxNorm, pxPlural, rangeStart, splitLabel } from '@/lib/ds/prix'
import { PX_GROUPS, PX_PHOTOS, PX_ROWS, shortName } from '@/lib/ds/prix-design'
/** lib/hasiba-data.ts فيه server-only: نفس الأقسام هنا */
const PRICE_WATCH_CATS = ['gros', 'tech', 'fin', 'mo'] as const

/**
 * إعادة التصميم الكاملة، الدفعة 3 (07/12/2026، «الفهم»): كلّ صفحة هي توأمها في allabina-desing (الأقسام، الكلاسات،
 * الحركة)، بالمعطيات الحقيقية، والقطع الناقصة بنفس الشكل. صاحب المشروع: «استعمل كلّ تصميم عملتو كيما هو … زيد كان
 * الناقص، والباكاند يتربط نظيف».
 */
const read = (f: string) => readFileSync(f, 'utf8')

/** صفحة عمومية مخبّية: بلا جلسة ولا رؤوس الطلب */
const cached = (src: string) => {
  expect(src).toContain('export const revalidate = 300')
  expect(src).not.toMatch(/getSession|cookies\(\)|headers\(\)/)
}

describe('«مرصد الأسوام» (prix.html)', () => {
  const page = read('app/[locale]/prix/page.tsx')

  it('السوم يتقسم كيما التصميم: اللاصقة، المدى، الباقي', () => {
    expect(parsePrice('13,200 – 14,500 د.ت')).toMatchObject({ label: null, amount: '13,200 – 14,500', loText: '13,200', lo: 13.2, hi: 14.5, suffix: 'د.ت' })
    expect(parsePrice('بلوك: 1.35 – 2.40 د.ت')).toMatchObject({ label: 'بلوك', amount: '1.35 – 2.40', lo: 1.35, hi: 2.4 })
    expect(parsePrice('تالة: 65 – 115 د.ت/م²')).toMatchObject({ label: 'تالة', lo: 65, hi: 115, suffix: 'د.ت/م²' })
    expect(parsePrice('2 750 – 3 050 DT')).toMatchObject({ lo: 2750, hi: 3050, suffix: 'DT' })
    expect(parsePrice('9 – 25 د.ت (بلاستيك)')).toMatchObject({ amount: '9 – 25', suffix: 'د.ت (بلاستيك)' })
    // بلا رقم: الكلام كيما هو
    expect(parsePrice('حسب الطلب')).toMatchObject({ amount: null, lo: null, suffix: 'حسب الطلب' })
    expect(splitLabel('CEM I 42.5 / HRS').label).toBeNull()
  })

  it('خيط المدى والمبلغ بالحروف تحت كلّ سوم', () => {
    expect(rangeStart(13.2, 14.5)).toBe('91.0%')
    expect(rangeWords(195, 235, 'ar')).toMatch(/^من .+ إلى .+/)
    expect(rangeWords(32, 32, 'fr')).not.toMatch(/^de /)
    expect(read('components/ds/prix/PrixParts.tsx')).toContain('rangeWords(price.lo, price.hi, locale)')
  })

  it('الملاحظة: بسوم (أرقامها بالغليظ) ولّا كلام', () => {
    expect(parseNote('آجور 12: 880 – 1 050 د.ت للألف')).toEqual({ kind: 'price', label: 'آجور 12', value: '880 – 1 050 د.ت للألف' })
    expect(parseNote('الأقطار الصغيرة Ø8/Ø10 أغلى بقليل').kind).toBe('txt')
    expect(numberRuns('+18 إلى 25 د.ت/م³').filter((r) => r.on).map((r) => r.text)).toEqual(['+18', '25'])
  })

  it('البحث (prix.js): بلا شكل، والفرنسي بلا accents، والعدد بكلمتو', () => {
    expect(pxNorm('إسمنت')).toBe(pxNorm('اسمنت'))
    expect(pxNorm('Béton')).toBe('beton')
    expect([1, 2, 5, 19].map((n) => pxPlural(n))).toEqual(['مادّة وحدة', 'مادّتين', 'موادّ', 'مادّة'])
    expect(pxPlural(3, true)).toBe('articles')
  })

  it('كلّ قسم وكلّ مادّة من التصميم عندها تصويرة محلّية (CSP: img-src self)', () => {
    for (const c of PRICE_WATCH_CATS) expect(PX_PHOTOS[PX_GROUPS[c].photo]).toBeTruthy()
    for (const row of Object.values(PX_ROWS)) {
      expect(PX_PHOTOS[row.photo].src).toMatch(/^\/ds\/images\//)
      expect(row.short_fr).toBeTruthy()
    }
    expect(shortName('حديد البناء عالي الالتصاق (Rond à Béton)')).toBe('حديد البناء عالي')
  })

  it('الصفحة = التوأم: مخبّية، من القاعدة، بالسكريبت متاعها', () => {
    cached(page)
    expect(page).toContain('<div className="ds ds-c-prix">')
    expect(page).toContain("import '@/styles/ds/prix.css'")
    expect(page).toContain('publicPriceWatch()')
    expect(page).toContain('hasiba.params.pricesYear')
    for (const hook of ['data-px', 'data-q', 'data-count', 'data-countw', 'data-sentinel', 'data-bar', 'data-tabs', 'data-list', 'data-group={c}', 'data-gn', 'data-gw', 'data-empty', 'data-reset', 'data-loop="36"'])
      expect(page, hook).toContain(hook)
    expect(page).toContain('<PrixScript fr={fr} />')
    // روابط الخاتمة: الحاسبة والدليل
    expect(page).toContain('/simulateur?kind=construction')
    expect(page).toContain('/annuaire')
  })
})

describe('«التمويل» (financement.html)', () => {
  const page = read('app/[locale]/financement/page.tsx')
  it('الصفحة = التوأم: مخبّية، والبنوك من الدليل', () => {
    cached(page)
    expect(page).toContain('<div className="ds ds-c-financement">')
    expect(page).toContain("publicDirectory('banque', undefined, undefined)")
    for (const cls of ['fn-hero', 'fn-board', 'fn-slots', 'fn-how', 'fn-steps', 'fn-note', 'fn-pro']) expect(page, cls).toContain(cls)
  })
  it('كلّ بنك في بلاصة من اللوحة، والضغطة لطلبو في صفحتو؛ البلايص الفارغة تقعد حتّى ثلاثة', () => {
    expect(page).toContain("to(`/partenaires/${partnerSlug(x.ref)}#contact`)")
    expect(page).toContain('const empty = Math.max(0, SEATS - banks.length)')
    expect(page).toContain('const SEATS = 3')
    // بلا بنك: «علّمني كي يوصل» على واتساب الشركة (موش رقم مكتوب باليد)
    expect(page).toContain('companyWhatsappHref(')
    expect(page).toContain("to('/packs')")
    expect(read('styles/ds-b3.css')).toContain('.fn-slot--bank')
  })
})
