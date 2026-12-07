import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { designOr, nb3, rangeWords } from '@/lib/ds/copy'
import { MT_CARD, MX, designed, mxKind, richRuns, splitName, splitRef } from '@/lib/ds/methods-design'
import { METHOD_ORIGINAL } from '@/lib/ds/methods-original'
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

describe('«طرق البناء» (methodes.html)', () => {
  const page = read('app/[locale]/methodes/page.tsx')
  const method = { duration_gain_rate: null, time_note_ar: null, time_note_fr: null }

  it('الصفحة = التوأم: مخبّية، الطرق من القاعدة والمثال بحساب المحاكي', () => {
    cached(page)
    expect(page).toContain('<div className="ds ds-c-methodes">')
    expect(page).toContain("import '@/styles/ds/methodes.css'")
    expect(page).toContain('publicMethods()')
    expect(page).toContain("runSimulation({ type: 'maison', stage: 'semi_fini', area: EXAMPLE_AREA")
    for (const cls of ['mt-hero', 'mt-duel', 'mt-card', 'mt-tags', 'mt-plus', 'mt-vs', 'mt-nums', 'mt-case', 'mt-tks', 'mt-pace', 'mt-eq', 'mt-split', 'mt-parts', 'mt-finish', 'sr-only', 'mt-next']) expect(page, cls).toContain(cls)
    // id="methods" كان يجيب زخرفة الصفحة القديمة (globals.css: #methods h2::before)
    expect(page).not.toContain('id="methods"')
  })

  it('«نفس السوم» و«=» من الأرقام، والقسمة بالنسب الحقيقية؛ كلّ مبلغ وحروفو تحتو', () => {
    expect(nb3(109210.084)).toBe('109 210,084')
    expect(nb3(39932.7731)).toBe('39 932,773')
    expect(page).toContain('Math.round(totalOf(x) * 1000) === Math.round(totalOf(example[0]) * 1000)')
    expect(page).toContain("'--pa': `${pa.toFixed(2)}fr`")
    for (const n of ['totalOf(x)', 'gros', 'second']) expect(page, n).toContain(`<Words n={${n}} locale={locale} />`)
    expect(read('styles/ds-b3.css')).toContain('grid-column: 1 / span var(--na, 63)')
  })

  it('كلام التصميم كي نصّ القاعدة مازال الأصل، وكلام الإدارة كي تبدّلو', () => {
    const o = METHOD_ORIGINAL.bloc
    expect(designOr(o.summary_ar, o.summary_ar, MT_CARD.bloc.desc[0])).toBe(MT_CARD.bloc.desc[0])
    expect(designOr('نصّ جديد من الإدارة', o.summary_ar, MT_CARD.bloc.desc[0])).toBe('نصّ جديد من الإدارة')
    expect(o.time_note_ar).toContain('أسرع')
    expect(Object.keys(METHOD_ORIGINAL.traditionnel.history)).toEqual(Object.keys(MX.traditionnel.hist.events))
    expect(Object.keys(METHOD_ORIGINAL.bloc.history)).toEqual(Object.keys(MX.bloc.hist.events))
  })

  it('القالب: البلوك والتقليدي، والطريقة الجديدة تاخذ الأقرب', () => {
    expect(mxKind({ code: 'bloc', ...method })).toBe('bloc')
    expect(mxKind({ code: 'traditionnel', ...method })).toBe('traditionnel')
    expect(mxKind({ code: 'paille', ...method })).toBe('traditionnel')
    expect(mxKind({ code: 'ossature', ...method, time_note_ar: 'أسرع' })).toBe('bloc')
    expect(designed('paille')).toBe(false)
    expect(splitName('البناء بالبلوك')).toEqual(['البناء ', 'بالبلوك'])
    expect(splitRef('DRISS AGGLO-3-MCT/2023')).toEqual(['DRISS AGGLO', '3-MCT/2023'])
    expect(richRuns('كنيسة {{Le Vésinet}} ({{1855–1864}})').filter((r) => r.bdi).map((r) => r.text)).toEqual(['Le Vésinet', '1855–1864'])
  })
})

describe('«الطريقة» (methode-bloc.html، methode-traditionnel.html)', () => {
  const page = read('app/[locale]/methodes/[code]/page.tsx')

  it('صفحة وحدة بقالبين: مخبّية، من القاعدة، وكلّ قسم من التصميم', () => {
    cached(page)
    expect(page).toContain('<div className="ds ds-c-methode">')
    expect(page).toContain("import '@/styles/ds/methode.css'")
    expect(page).toContain('const k = mxKind(method)')
    for (const cls of ['mx-hero', 'mx-back', 'mx-tags', 'mx-collage', 'mx-steps', 'mx-sum', 'mx-spec-band', 'mx-tile', 'mx-tile--warn', 'mx-maker', 'mx-docs', 'mx-doc-ref', 'mx-doc-has', 'mx-fine', 'mx-story', 'mx-tl', 'mx-ev--now', 'mx-stat', 'mx-ref', 'mx-more', 'mx-pcard', 'mx-cta'])
      expect(page, cls).toContain(cls)
    // المراحل الأربعة بكلام التصميم كي المبدأ في القاعدة مازال الأصل، وإلّا نصّ الإدارة
    expect(page).toContain('const steps = known && same(method.principle_ar, o?.principle_ar) ? c.how.steps : []')
    expect(page).toContain('<p className="mx-principle" data-reveal>')
  })

  it('ما يضيع شي من الصفحة القديمة: الكتالوج بجداولو (يتبنى كي يتحلّ)، الموقع، والقصص بتصاورها', () => {
    const cat = read('components/ds/methodes/MxCatalogue.tsx')
    expect(cat).toContain("'use client'")
    expect(cat).toContain('{open && (')
    for (const k of ['components', 'spans', 'rules']) expect(cat, k).toContain(`rows.${k}.map(`)
    expect(page).toContain('maker.website')
    expect(page).toContain('publicStoryMedia(s.project_id)')
    expect(page).toContain("fileImage(`/api/files/site/${id}`, 'card'")
  })

  it('التاريخ: عنوان التصميم وكلامو كي نصّ القاعدة مازال الأصل، والمرجع ديما من القاعدة', () => {
    expect(page).toContain('const d = ev && o && same(h.ar, o.history[h.year]) ? ev : undefined')
    expect(page).toContain('{h.src && (')
    for (const kind of ['bloc', 'traditionnel'] as const) {
      for (const ev of Object.values(MX[kind].hist.events)) expect(ev.title[1]).toBeTruthy()
      expect(MX[kind].how.steps).toHaveLength(4)
    }
  })

  it('ولا ادّعاء ما تقولوش الأرقام: «نفس الكلفة · أسرع» من القاعدة', () => {
    expect(page).toContain("(k === 'traditionnel' ? method.code === DEFAULT_METHOD : isSameCost(method) && faster)")
    expect(page).toContain('{isSameCost(method) && faster && (')
    expect(page).not.toMatch(/fini['"]/)
  })
})
