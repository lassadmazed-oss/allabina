import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { BQ_STAGES, BQ_WA, bqData, bqDays, bqMonths, bqNextSafe, bqPlan, crewStages } from '@/lib/ds/brique-design'
import { designOr, nb, nb3, rangeWords } from '@/lib/ds/copy'
import { ET_KEY, ET_W, etRound, etSays, etTotal } from '@/lib/ds/etapes'
import { ET_DESIGN, etDur, etFacts, etPhases, splitDur } from '@/lib/ds/etapes-design'
import { MT_CARD, MX, designed, mxKind, richRuns, splitName, splitRef } from '@/lib/ds/methods-design'
import { METHOD_ORIGINAL } from '@/lib/ds/methods-original'
import { numberRuns, parseNote, parsePrice, pxNorm, pxPlural, rangeStart, splitLabel } from '@/lib/ds/prix'
import { PX_GROUPS, PX_PHOTOS, PX_ROWS, shortName } from '@/lib/ds/prix-design'
import { HASIBA_DEFAULTS } from '@/lib/hasiba'
import { LBINA_DEFAULTS, lbinaPlan } from '@/lib/lbina'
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
    expect(parsePrice('بلوك: 1.35 – 2.40 د.ت')).toMatchObject({ label: 'بلوك', amount: '1,350 – 2,400', loText: '1,350', lo: 1.35, hi: 2.4 })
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

  it('الرقم ما يتقلبش في السطر العربي: الآلاف بـU+00A0 موش بفراغ عادي (كرطابة اللبنة 08 كانت تكتب «800 13»)', () => {
    expect(nb(13800)).toBe('13\u00a0800')
    expect(nb(1234567)).toBe('1\u00a0234\u00a0567')
    expect(nb(950)).toBe('950')
    expect(read('components/ds/partenaire/PartnerPick.tsx')).toContain("/g, '\\u00a0')")
  })

  it('اللبنة 08 اسمها «صبّان الدالّة»، والدالّة بالدال في كلام التصميم', () => {
    const design = read('lib/ds/brique-design.ts') + read('lib/ds/etapes-design.ts')
    expect(design).toContain("t: 'صبّان الدالّة'")
    expect(design).not.toMatch(/ضربان|ضال+ّ?ة/)
  })

  it('«نفس السوم» و«=» من الأرقام، والقسمة بالنسب الحقيقية؛ كلّ مبلغ وحروفو تحتو', () => {
    expect(nb3(109210.084)).toBe('109\u00a0210,084')
    expect(nb3(39932.7731)).toBe('39\u00a0932,773')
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

  it('ولا ادّعاء ما تقولوش الأرقام: الكلفة («نفس الكلفة» ولّا «أقلّ بـ») من القاعدة، وجملة التصميم ما تقولش حاجة على الكلفة', () => {
    expect(page).toContain("(k === 'traditionnel' ? method.code === DEFAULT_METHOD : faster)")
    expect(page).toContain('{(isSameCost(method) || method.discount_rate !== 0) && faster && (')
    expect(page).toContain('{formatPercent(method.discount_rate)}')
    // سيف 22/12/2026: «أغلى بـ5 %» تنحّات من الجملة، تقعد المدّة
    expect(page).not.toContain('formatPercent(extraRate(method))')
    expect(MX.bloc.lead.join(' ')).not.toMatch(/نفس|كيف التقليدي|même|exactement/)
    expect(page).not.toMatch(/fini['"]/)
  })
})

describe('«مراحل البناء» (etapes.html)', () => {
  const page = read('app/[locale]/etapes/page.tsx')
  const script = read('components/ds/etapes/EtapesScript.tsx')
  const D = HASIBA_DEFAULTS.phases

  it('المراحل من الإدارة بكلام التصميم وأرقامو (PH في etapes.js بالحرف)', () => {
    const list = etPhases(D, false)
    expect(list.map((x) => x.title)).toEqual(ET_DESIGN.map((x) => x.title))
    expect(list.map((x) => x.row)).toEqual(['الأرض والتربة', 'البلان والرخصة', 'الأساسات والهيكل الأسود', 'الماء، الضوء والعزل', 'الجليز، الجبس والنجارة', 'الدهن والتسليم'])
    expect(list.map((x) => [x.ph.lo, x.ph.hi])).toEqual([[2, 2], [3, 4], [38, 42], [18, 22], [28, 33], [6, 8]])
    expect(list[0].ph.d.map((d) => +d.toFixed(4))).toEqual([2 / ET_W, 3 / ET_W, 4 / ET_W].map((d) => +d.toFixed(4)))
    expect(list.slice(1, 5).map((x) => x.ph.d)).toEqual([[1, 2, 3], [3, 4, 5], [1.5, 2, 2.5], [2, 2.75, 3.5]])
    expect(list.map((x) => x.ph.t)).toEqual([
      ['2 أسابيع', '3 أسابيع', '4 أسابيع'],
      ['شهر', 'شهرين', '3 أشهر'],
      ['3 أشهر', '4 أشهر', '5 أشهر'],
      ['شهر ونص', 'شهرين', 'شهرين ونص'],
      ['شهرين', 'قرابة 3 أشهر', '3 أشهر ونص'],
      ['3 أسابيع', '4 أسابيع', '5 أسابيع'],
    ])
    expect(list.map((x) => x.share)).toEqual(['2%', '3 – 4%', '38 – 42%', '18 – 22%', '28 – 33%', '6 – 8%'])
    expect(list.map((x) => x.dur)).toEqual([['2 – 4', 'أسابيع'], ['1 – 3', 'أشهر'], ['3 – 5', 'أشهر'], ['1.5 – 2.5', 'شهر'], ['2 – 3.5', 'أشهر'], ['3 – 5', 'أسابيع']])
    expect(list.filter((x) => x.big).map((x) => x.no)).toEqual([3])
    // الواجهة: 6 مراحل، 9 – 16 شهر، 40%، والجدول الزمني لـ17 شهر و«قرابة 12 شهر»
    const f = etFacts(list)
    expect([f.count, f.fast, f.slow, f.usual, f.max, f.bigPct]).toEqual([6, 9, 16, 12, 17, 40])
    expect(etTotal(f.usual, false)).toBe('قرابة 12 شهر')
    expect(etTotal(9, false)).toBe('قرابة 9 أشهر')
  })

  it('المبالغ كيما التصميم (180 000): مدوّرة، وبالحروف', () => {
    expect(etSays(3600, 3600, true)).toBe('3\u00a0600')
    expect(etSays(68400, 75600, false)).toBe('68\u00a0400 – 75\u00a0600')
    expect(etRound(4321)).toBe(4320)
    expect(etRound(82540)).toBe(82500)
    expect(rangeWords(etRound(5400), etRound(7200), 'ar')).toContain('إلى')
    expect(ET_KEY).toBe('alb-etapes-budget')
  })

  it('كي الإدارة تبدّل، يبان كلامها، والكلمات القصيرة متاع التصميم تتنحّى', () => {
    const edited = D.map((p, i) => (i === 2 ? { ...p, title_ar: 'الهيكل', desc_ar: 'شرح جديد', share_ar: '45% – 50% من الميزانية', duration_ar: '4 – 6 أشهر' } : p))
    const list = etPhases(edited, false)
    expect(list[2]).toMatchObject({ title: 'الهيكل', what: 'شرح جديد', row: 'الهيكل', gantt: 'الهيكل', tags: [], share: '45 – 50%', designed: false })
    expect(list[2].ph.d).toEqual([4, 5, 6])
    expect(list[0].title).toBe(ET_DESIGN[0].title)
    expect(etFacts(list).bigPct).toBe(48)
    // مرحلة سابعة: تتبنى بأيقونة وتصويرة، بلا كلام التصميم
    const more = etPhases([...D, { ...D[5], num: '07', title_ar: 'الحديقة' }], false)
    expect(more).toHaveLength(7)
    expect(more[6]).toMatchObject({ title: 'الحديقة', tags: [], num: '07' })
  })

  it('بالفرنسي: نصوص الإدارة *_fr ومدد بالفرنسي', () => {
    const list = etPhases(D, true)
    expect(list[2].title).toBe(D[2].title_fr)
    expect(list[3].ph.t).toEqual(['1,5 mois', '2 mois', '2,5 mois'])
    expect(list[4].ph.t[1]).toBe('environ 3 mois')
    expect(list[0].ph.t[0]).toBe('2 semaines')
    expect(list[2].share).toBe('38 – 42 %')
    expect(splitDur('2 à 4 semaines')).toEqual(['2 à 4', 'semaines'])
    expect(etDur(1, true, true)).toBe('1 semaine')
    expect(etTotal(12, true)).toBe('environ 12 mois')
  })

  it('الصفحة: مخبّية، أقسام التصميم، وما ضاع حتّى رابط من القديمة', () => {
    cached(page)
    expect(page).toContain('<div className="ds ds-c-etapes">')
    expect(page).toContain("import '@/styles/ds/etapes.css'")
    for (const cls of ['et-hero', 'et-facts-row', 'et-plan', 'et-budget', 'et-range', 'et-presets', 'et-bar', 'et-rows', 'et-plan-f', 'et-phases', 'et-grid', 'et-card', 'et-badge', 'et-tags', 'et-tip', 'et-more', 'et-note', 'et-time', 'et-pace', 'et-gantt', 'et-axis', 'et-end'])
      expect(page, cls).toContain(cls)
    expect(page).toContain('href={`/${locale}/simulateur?kind=construction`}')
    expect(page).toContain('href={`/${locale}/commencer`}')
    expect(page).toContain('<Link id="etapes-lbina" className="et-link" href={`/${locale}/brique-par-brique`}>')
    expect(page).toContain('etPhases(hp.phases, fr)')
    // المبلغ بالحروف تحت الميزانية وتحت «من ميزانيتك»
    expect(page).toContain('data-bw')
    expect(page).toContain('data-aw={i}')
    expect(page).not.toContain('<AmountWords ')
  })

  it('etapes.js: الميزانية محفوظة، الورقة في التليفون، والجدول الزمني بالسرعات الثلاثة', () => {
    expect(script).toContain("'use client'")
    // للزيارة برك (sessionStorage): سياسة الخصوصية تمنع التخزين الدائم في المتصفّح (tests/company.test.ts)
    expect(script).toContain('sessionStorage.setItem(ET_KEY')
    expect(script).not.toMatch(/localStorage/)
    expect(script).toContain('ALB_SHEET')
    expect(script).toContain("wrap.className = 'ds-c-etapes'")
    expect(script).toContain('rangeWords(etRound(')
    expect(script).toContain("const fwd = fr ? 'ArrowRight' : 'ArrowLeft'")
  })
})

describe('«لبنة بلبنة» (brique-par-brique.html)', () => {
  const page = read('app/[locale]/brique-par-brique/page.tsx')
  const ui = read('components/ds/brique/BriqueProgram.tsx')
  const P = LBINA_DEFAULTS
  const cats = { portes: 'الأبواب', fenetres: 'الشبابيك', 'revetement-sol': 'الأرضيات', faience: 'الفايونس', cuisine: 'المطبخ', eclairage: 'الإنارة', sanitaire: 'الصحّي', peinture: 'الدهن', jardin: 'الحديقة' }
  const ar = bqData(P, 'ar', { hasBanks: false, cats })
  const fr = bqData(P, 'fr', { hasBanks: false, cats })

  it('صفحة مخبّية بقالب التصميم، والبرنامج المسكّر ما يورّيش أرقام', () => {
    cached(page)
    expect(page).toContain("import '@/styles/ds/brique.css'")
    expect(page).toContain('<div className="ds ds-c-brique">')
    expect(page).toContain('<main id="main" className="bq">')
    expect(page).toContain('if (!config.enabled) {')
    expect(page).toContain('...(enabled ? {} : NOINDEX)')
    // المسكّر: الواجهة برك، بلا BriqueProgram
    const closed = page.slice(page.indexOf('if (!config.enabled) {'), page.indexOf('const l = t.lbina'))
    expect(closed).toContain('{t.lbina.closed}')
    expect(closed).not.toContain('<BriqueProgram')
  })

  it('النصوص: كلام التصميم كي الإدارة ما بدّلتش، والإدارة كي تبدّل، والفرنسي من *_fr', () => {
    expect(BQ_STAGES).toHaveLength(20)
    expect(ar.stages.map((s) => s.title)).toEqual(BQ_STAGES.map((s) => s.t))
    expect(ar.stages[4].materials).toEqual(['ميدة مسلّحة', 'توفة مدكوكة وبلاستيك', 'شبكة ملحومة'])
    expect(ar.areas.map((a) => a.label)).toEqual(['نواة تكبر', 'دار S+2', 'فيلا S+3', 'فيلا واسعة'])
    expect(ar.standings.map((s) => s.label)).toEqual(['بسيط ونظيف', 'مريح', 'فاخر'])
    expect(ar.quick.map((q) => q.label)).toEqual(['5 ملاين', '15 مليون', '30 مليون', '65 مليون', '110 مليون'])
    expect(ar.phases.map((p) => p.label)).toEqual(['الساس', 'الهيكل والسطح', 'الشبكات والسكير', 'التشطيب'])
    expect(fr.stages[0].title).toBe(P.stages[0].title_fr)
    expect(fr.quick.every((q) => q.label === '')).toBe(true)
    // الإدارة بدّلت عنوان اللبنة 3 والمساحة 80: كلامها يبان
    const changed = { ...P, areas: P.areas.map((a) => (a.m2 === 80 ? { ...a, label_ar: 'نواة صغيرة' } : a)), stages: P.stages.map((s) => (s.id === 3 ? { ...s, title_ar: 'الحفر' } : s)) }
    const c = bqData(changed, 'ar', { hasBanks: false, cats })
    expect(c.stages[2].title).toBe('الحفر')
    expect(c.stages[3].title).toBe(BQ_STAGES[3].t)
    expect(c.areas[0].label).toBe('نواة صغيرة')
  })

  it('الحساب حساب lib/lbina.ts: أرقام التصميم (100 م² × 1 380 = 138 000، 24 000 ← اللبنة 4 و88 % من 5)', () => {
    const input = { area: 100, rate: 1380, cash: 24_000, monthly: 900 }
    const plan = bqPlan(ar, input)
    expect(plan).toEqual(lbinaPlan(P, input))
    expect(plan.total).toBe(138_000)
    expect(plan.costs.slice(0, 3)).toEqual([2070, 3450, 4140])
    expect(plan.unlocked).toBe(4)
    expect(plan.next).toMatchObject({ stage: 5, pct: 88 })
    expect(bqNextSafe(ar, 5)).toBe(5)
    expect(bqNextSafe(ar, 11)).toBe(14)
    expect(ar.lockStage).toBe(15)
  })

  it('الناس والأصناف: كلّ واحد بصفحتو، والبنوك كي يمضي أوّل بنك', () => {
    expect(ar.stages[1].who.map((w) => w.href)).toEqual(['/ar/presentation#equipe', '/ar/architectes', '/ar/annuaire'])
    expect(ar.stages[15].cats.map((c) => c.href)).toEqual(['/ar/choix?categorie=revetement-sol', '/ar/choix?categorie=faience'])
    expect(ar.crew.map((c) => c.st)).toEqual(['في الـ 20 لبنة', 'اللبنة 02', 'اللبنات 01 · 02', 'اللبنات 15 · 16 · 18 · 19 · 20'])
    expect(ar.crew.some((c) => c.href.endsWith('/financement'))).toBe(false)
    const banks = bqData(P, 'ar', { hasBanks: true, cats })
    expect(banks.crew.at(-1)).toMatchObject({ href: '/ar/financement', ic: 'wallet', st: 'كي الادّخار ما يكفيش' })
    expect(crewStages([2], true)).toBe('Brique 02')
    // صنف مخبّي في الكاتالوج ما يتربطش
    expect(bqData(P, 'ar', { hasBanks: false, cats: {} }).stages[15].cats).toEqual([])
  })

  it('الباقات كيما التصميم (01 ← 02، 05، 10)، والثانية «ننصحوك بيها»', () => {
    expect(ar.packs.map((p) => [p.to, p.title, p.best])).toEqual([
      [2, 'باقة الأوراق والأرض', ''],
      [5, 'باقة الساس المتين', 'ننصحوك بيها'],
      [10, 'باقة الدار الواقفة', ''],
    ])
    expect(fr.packs[1].title).toBe('Le pack fondations solides')
  })

  it('الكلمات: أشهر وأيّام كيما brique.js، ورسائل واتساب التصميم', () => {
    expect(bqMonths(1, false)).toEqual({ n: null, w: 'شهر' })
    expect(bqMonths(2, false)).toEqual({ n: null, w: 'شهرين' })
    expect(bqMonths(5, false)).toEqual({ n: 5, w: 'أشهر' })
    expect(bqMonths(27, false)).toEqual({ n: 27, w: 'شهر' })
    expect(bqMonths(3, true)).toEqual({ n: 3, w: 'mois' })
    expect([bqDays(7, false), bqDays(25, false), bqDays(1, true), bqDays(5, true)]).toEqual(['أيام', 'يوم', 'jour', 'jours'])
    for (const k of ['{area}', '{cash}', '{n}', '{stages}']) expect(BQ_WA.head).toContain(k)
    for (const k of ['{stage}', '{title}', '{cost}']) expect(BQ_WA.stage).toContain(k)
  })

  it('المكوّن: سلوك brique.js، بلا شريحة الأيقونات، والدفتر برّا الصفحة', () => {
    expect(ui.startsWith("'use client'")).toBe(true)
    expect(ui).not.toContain('@/components/ds/parts')
    expect(ui).not.toContain('PrixParts')
    // الحيط بالأسهم: بالعربي اليسار للّي بعدها، و±5 للسطر
    expect(ui).toContain('{ ArrowLeft: 1, ArrowRight: -1, ArrowDown: 5, ArrowUp: -5 }')
    expect(ui).toContain('const fillOf = (pct: number) => Math.min(99, pct)')
    expect(ui).toContain('const [sel, setSel] = useState(() => plan.next?.stage ?? LBINA_STAGES)')
    expect(ui).toContain("window.addEventListener('beforeprint', before)")
    expect(ui).toContain('createPortal(')
    // الأقلّ من الإدارة كي يخرج من الخانة، والأكثر كيما التصميم
    expect(ui).toContain('if (cash < data.cashMin) putCash(data.cashMin)')
    expect(ui).toContain('9999999')
    expect(read('styles/ds-b3.css')).toContain('.bq-booklet { display: none; }')
  })
})
