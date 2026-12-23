import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { FACILITE_PARAM, faciliteCash, faciliteFromParam, facilitePlan, isFaciliteParam, lowestMonthly, readFacilite } from '@/lib/facilite'
import { extraRate, methodShare } from '@/lib/construction'
import { faciliteQuote } from '@/lib/facilite-quote'
import { priceDoor, wayBadge } from '@/lib/ds/build-way'
import { MT_CARD } from '@/lib/ds/methods-design'
import { METHOD_ORIGINAL } from '@/lib/ds/methods-original'
import { HASIBA_DEFAULTS, computeHasiba } from '@/lib/hasiba'
import { ar } from '@/lib/i18n/ar'
import { FACILITE_TEXTS } from '@/lib/i18n/facilite'
import { fr } from '@/lib/i18n/fr'
import { ecoRates, rateText } from '@/lib/maison-eco/rates'

/**
 * سيف 22/12/2026: «البلوك ما عادش 690 دينار، البلوك ولا اغلى ب5% بالطريقه العاديه … في الاشغال الكبرى. نحيه 690 دينار، نحيه
 * اي حاجه تتعارض … اما نركزوا كان على انه اسرع». وفي نفس اليوم صلّح القاعدة: «100 مترو بالاوردينير 91,000 تتكلف في السمي
 * فيني، اما بالبلوك 91,000 بليس 5% معناها 95,550»: الـ5 % على النصف جاهز الكلّ. والتقسيط على الأشغال الكبرى والنصف جاهز برك.
 */

const read = (file: string) => readFileSync(file, 'utf8')
const migration = read('supabase/migrations/20270511090000_facilite_bloc_plus_5.sql')
const bloc = { code: 'bloc', discount_rate: -5, duration_gain_rate: null, time_note_ar: 'أسرع', time_note_fr: null }

describe('البلوك +5 % على النصف جاهز', () => {
  const house = { ...HASIBA_DEFAULTS.defaults, area: 120, floors: 1, wilaya: '' }
  const plain = computeHasiba(house, HASIBA_DEFAULTS, 19)
  const block = computeHasiba(house, HASIBA_DEFAULTS, 19, -5)

  it('الهيكل والتجهيز زايدين 5 % بالضبط، والتشطيبات كيف كيف', () => {
    expect(block.ht.p1).toBeCloseTo(plain.ht.p1 * 1.05, 2)
    expect(block.ttc.p1).toBeCloseTo(plain.ttc.p1 * 1.05, 2)
    expect(block.ht.p2).toBeCloseTo(plain.ht.p2 * 1.05, 2)
    expect(block.ttc.p2).toBeCloseTo(plain.ttc.p2 * 1.05, 2)
    expect(block.ht.p3).toBe(plain.ht.p3)
    expect([methodShare(7), methodShare(-5), methodShare(0), methodShare(Number.NaN), methodShare(undefined), methodShare(-900), methodShare(900)]).toEqual([93, 105, 100, 100, 100, 160, 0])
    expect([extraRate(bloc), extraRate({ discount_rate: 7 }), extraRate({ discount_rate: 0 })]).toEqual([5, 0, 0])
  })

  it('الترحيل: القيد يقبل السالب، البلوك −5، والجمل الجديدة هي اللي في الكود', () => {
    expect(migration).toContain('check (discount_rate >= -60 and discount_rate <= 60)')
    expect(migration).toMatch(/update construction_methods set\s+discount_rate = -5,/)
    const o = METHOD_ORIGINAL.bloc
    expect(migration).toContain(`'${o.time_note_ar}'`)
    expect(migration).toContain(`'${o.time_note_fr}'`)
    expect(o.principle_ar.endsWith('الإنجاز أسرع برشا من البناء التقليدي.')).toBe(true)
    expect(o.principle_fr.endsWith('L’exécution est beaucoup plus rapide que la construction traditionnelle.')).toBe(true)
  })

  it('الشارة: «أسرع» برك، بلا «أغلى بـ5 %» (سيف 22/12/2026 نحّاها)', () => {
    expect([wayBadge(bloc as never, ar.build), wayBadge(bloc as never, fr.build)]).toEqual([ar.build.faster, fr.build.faster])
    for (const page of ['app/[locale]/methodes/page.tsx', 'app/[locale]/methodes/[code]/page.tsx']) expect(read(page), page).not.toContain('b.dearer')
    expect(MT_CARD.bloc.plus.join(' ')).toMatch(/بين 60 و90 يوم/)
    expect(priceDoor('bloc')).toBe('/maison-eco')
    const text = JSON.stringify([ar.build, fr.build, ar.seo.pages['/methodes'], fr.seo.pages['/methodes']].map((x) => (typeof x === 'string' ? x : { ...x, cheaper: '', adminHint: '', direction: '', directions: '' })))
    expect(text).not.toMatch(/أقلّ كلفة|أرخص|moins cher/)
  })
})

describe('690 ما عادش موجودة', () => {
  it('مثال سيف: دار 100 متر عادية نصف جاهزة 91 000، وبالبلوك 95 550', () => {
    const house = { ...HASIBA_DEFAULTS.defaults, area: 100, floors: 1, wilaya: '' }
    const semi = (rate: number) => { const { ht } = computeHasiba(house, HASIBA_DEFAULTS, 19, rate); return ht.p1 + ht.p2 }
    expect(100 * ecoRates(HASIBA_DEFAULTS, 19, 0)[1]).toBe(91000)
    expect(100 * ecoRates(HASIBA_DEFAULTS, 19, -5)[1]).toBe(95550)
    // الحاسبة وصفحة الدار: نفس السوم (صفحة الدار بسوم متر صحيح: الفرق أقلّ من نصف دينار للمتر)
    expect(semi(0)).toBeCloseTo(91008.403, 2)
    expect(semi(-5)).toBeCloseTo(91008.403 * 1.05, 1)
    expect(Math.abs(semi(-5) - 95550)).toBeLessThan(50)
    expect([rateText(955.5), rateText(973.35), rateText(910)]).toEqual(['955,5', '973,35', '910'])
  })

  it('سوم المتر من أرقام الإدارة: العادي بالنصف جاهز، و+5 % عليه الكلّ', () => {
    const at = (rate: number) => ecoRates(HASIBA_DEFAULTS, 19, rate)
    expect(at(-5)).toEqual({ 1: 955.5, 2: 973.35, 3: 995.4 })
    expect(at(0)).toEqual({ 1: 910, 2: 927, 3: 948 })
    // تبدّل الأساس في الإدارة ← الديار الكلّ تتبدّل
    const dearer = { ...HASIBA_DEFAULTS, go: { ...HASIBA_DEFAULTS.go, base: HASIBA_DEFAULTS.go.base + 100 } }
    expect(ecoRates(dearer, 19, -5)[1]).toBe(Math.round((1083 + 100) / 1.19) * 1.05)
  })

  it('ما فمّا حتّى نصّ ولا شاشة فيها 690', () => {
    for (const f of ['components/maison-eco/ui/MaisonEco.tsx', 'components/maison-eco/ui/data.ts', 'components/maison-eco/ui/texts.ts', 'components/ds/home/HomeMaisonEco.tsx', 'app/[locale]/maison-eco/page.tsx', 'lib/faq.ts', 'lib/actions/maison-eco.ts', 'lib/maison-eco/houses.ts']) {
      expect(read(f).replace(/\/\/.*|\/\*[\s\S]*?\*\//g, ''), f).not.toMatch(/690|PRICE_PER_M2/)
    }
    expect(ar.seo.pages['/maison-eco']).not.toMatch(/690/)
    expect(fr.seo.pages['/maison-eco']).not.toMatch(/690/)
  })
})

describe('التقسيط في الشاشات والمطلب', () => {
  const settings = readFacilite({ facilite_on: true, facilite_rate: 10, facilite_downs: [30, 40, 50], facilite_months: [6, 12, 18] })

  it('الأشغال الكبرى والثانوية برك، بالأداء وبالدينار الصحيح', () => {
    expect(faciliteCash({ gros_oeuvre: 60000, second_oeuvre: 21100 }, 'ht', 19)).toBe(96509)
    expect(faciliteCash({ gros_oeuvre: 60000.4, second_oeuvre: 21100.3 }, 'ttc', 19)).toBe(81101)
    expect(read('lib/simulator-data.ts')).toContain('faciliteCash(result, tax_mode, vat_rate)')
  })

  it('«من … في الشهر» هو أصغر قسط معروض؛ مسكّر ← ما يبانش', () => {
    const all = settings.downs.flatMap((down) => settings.months.map((months) => facilitePlan(96509, { down, months }, 10)!.monthly))
    expect(lowestMonthly(96509, settings)).toBe(Math.min(...all))
    expect(lowestMonthly(96509, { ...settings, enabled: false })).toBeNull()
    expect(lowestMonthly(0, settings)).toBeNull()
  })

  it('الاختيار يمشي في الرابط ويتثبّت في الخادم؛ اختيار موش معروض ما يدخلش', () => {
    expect(FACILITE_PARAM).toBe('h_fac')
    expect(faciliteFromParam('40-18', settings)).toEqual({ down: 40, months: 18 })
    for (const bad of ['20-18', '40-9', '40-18x', '', null, ['40-18']]) expect(faciliteFromParam(bad, settings)).toBeNull()
    expect([isFaciliteParam('40-18'), isFaciliteParam('40-18&x=1'), isFaciliteParam(null)]).toEqual([true, false, false])
    const act = read('lib/actions/maison-eco.ts')
    expect(act).toContain("faciliteFromParam(str(form, 'fac'), facilite)")
    expect(act).toContain('facilite: facPlan ? faciliteSnapshot(facPlan, vat) : null,')
    for (const f of ['components/PaymentPlanTable.tsx', 'app/[locale]/admin/consultations/[id]/page.tsx']) expect(read(f), f).toContain('<FaciliteRecap')
  })

  it('الكلام: أوّل قسط شهر بعد العقد، الأشغال بعد العقد والدفعة، والتشطيبات بالعادي — بالعربي والفرنسي', () => {
    const { ar: a, fr: f } = FACILITE_TEXTS
    expect(a.months(36)).toContain('أوّل قسط شهر بعد إمضاء العقد')
    expect(f.months(36)).toContain('un mois après la signature')
    expect(a.note).toContain('الأشغال تبدا بعد العقد والدفعة الأولى')
    expect(a.scope).toContain('التشطيبات تتخلّص بالطريقة العادية')
    expect([6, 12, 18, 24, 36, 60].map(a.time)).toEqual(['6 أشهر', 'عام', '18 شهر', 'عامين', '3 سنين', '5 سنين'])
    expect([6, 12, 18, 24].map(f.time)).toEqual(['6 mois', '1 an', '18 mois', '2 ans'])
    // الأرقام معزولة: ما تتقلبش في العربي
    expect(a.advance(40)).toMatch(/\u2066\s?40\u00a0%\u2069/)
    expect(Object.keys(a).sort()).toEqual(Object.keys(f).sort())
  })
})

describe('ديفي في زوز أسوام', () => {
  const line = (id: string, lot: string, amount: number) =>
    ({ id, work_category_id: lot, materials: [], labor_quantity: 1, labor_rate: 0, sale_rate: amount, supply_rate: null, equipment_quantity: null, equipment_rate: null, transport_cost: 0 }) as never
  const loaded = (lots: [string, string, number][]) =>
    ({
      items: lots.map(([id, , amount]) => line(`i-${id}`, id, amount)),
      lots: lots.map(([id, part]) => ({ id, stage_part: part })),
      version: { tax_mode: 'HT', vat_rate: 19, indirect_rate: 0, reserve_rate: 0, margin_rate: 0, choice_margin_rate: 0 },
    }) as never
  const chosen = { down: 40, months: 36, yearlyRate: 10 }

  it('الأشغال الكبرى والثانوية متاع الديفي تتقسّط، والتشطيبات والخارج يقعدو بالعادي', () => {
    const q = faciliteQuote(loaded([['a', 'gros_oeuvre', 60000], ['b', 'second_oeuvre', 21100], ['c', 'finitions', 30000], ['d', 'exterieurs', 5000]]), chosen)!
    expect(q.plan).toMatchObject({ cash: 96509, advance: 42120, monthly: 1755, months: 36, total: 105300, extra: 8791, tax: 'ttc', vat: 19 })
    // اللي يتقسّط مع الباقي = الديفي بالأداء
    expect(q.rest).toBe(35000 * 1.19)
    // بلا تشطيبات: ما يقعدش سطر بالملّيمات متاع التقريب
    expect(faciliteQuote(loaded([['a', 'gros_oeuvre', 54501.01]]), chosen)!.rest).toBe(0)
  })

  it('بلا اختيار، ولّا ديفي تشطيبات برك ← ما يبان شيء', () => {
    expect(faciliteQuote(loaded([['a', 'gros_oeuvre', 60000]]), null)).toBeNull()
    expect(faciliteQuote(loaded([['c', 'finitions', 30000]]), chosen)).toBeNull()
  })

  it('يبان للحريف (صفحتو والورقة)، وللفريق قبل ما يبعث وفي الطباعة', () => {
    for (const f of ['app/[locale]/client/(espace)/devis/page.tsx', 'app/[locale]/client/(espace)/demandes/[id]/offre/[offre]/page.tsx', 'app/[locale]/admin/devis/[id]/offre/page.tsx', 'app/[locale]/admin/devis/[id]/imprimer/page.tsx']) {
      expect(read(f), f).toContain('faciliteQuote(')
    }
  })
})

describe('نافذة «بلوك ولّا ياجور؟» في «دار صحيحة» (سيف 22/12/2026)', () => {
  it('بلا سطر «أغلى بـ5 %»؛ الجدول في /methodes يقعد كيما هو', () => {
    expect(readFileSync('app/[locale]/maison-eco/page.tsx', 'utf8')).toContain('<BlockVsBrick locale={locale} rate={0} ')
    expect(readFileSync('app/[locale]/methodes/page.tsx', 'utf8')).toContain('rate={extraRate(other)}')
  })
})
