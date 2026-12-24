import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { FACILITE_DEFAULTS, FACILITE_LIMITS, facilitePlan, offerLeft, readFacilite, strictList } from '@/lib/facilite'
import { faqItems } from '@/lib/faq'
import { HASIBA_DEFAULTS, durationOf, ordinaryMonths } from '@/lib/hasiba'
import { FACILITE_TEXTS } from '@/lib/i18n/facilite'
import { TAQSIT_TEXTS } from '@/lib/i18n/taqsit'
import { ar } from '@/lib/i18n/ar'
import { ecoRates, ordinaryRates } from '@/lib/maison-eco/rates'
import { isPublicPath } from '@/lib/public-paths'
import { PUBLIC_PATHS } from '@/lib/seo'
import { heroTaqsit, taqsitCards } from '@/lib/taqsit'

/**
 * سيف 22/12/2026 (العشيّة): «تدفع تسبقه 30% والباقي على 18 شهر، ولا تدفع تسبقه 40%»، «مش لازم نزيدوا حتى شيء»،
 * و«اوفر دوفرتير للبنة الاول 50 دار … بالبني العادي ولا بالبلوك».
 */
const read = (p: string) => readFileSync(p, 'utf8')
const pricing = { rates: ecoRates(HASIBA_DEFAULTS, 19, -5), ordinary: ordinaryRates(HASIBA_DEFAULTS, 19), vat: 19, facilite: FACILITE_DEFAULTS }

describe('بلا زيادة: السوم بالتقسيط هو السوم العادي بالدينار', () => {
  it('الإعداد: 30 % برك (سيف 24/12/2026، كانت 30 و40)، 18 شهر، صفر زيادة، 10 ديار (سيف 23/12/2026، كانت 50)', () => {
    expect(FACILITE_DEFAULTS).toEqual({ enabled: true, yearlyRate: 0, downs: [30], months: [18], offer: { total: 10, taken: 0 }, cashOff: 5 })
  })

  it('المجموع = السوم بالضبط، والدفعة الأولى قريبة من نسبتها بأقلّ من عشرة دنانير', () => {
    for (let cash = 35_000; cash < 900_000; cash += 7_919)
      for (const down of [30, 40]) {
        const p = facilitePlan(cash, { down, months: 18 }, 0)!
        expect(p.total).toBe(cash)
        expect(p.extra).toBe(0)
        expect(p.advance + 18 * p.monthly).toBe(cash)
        expect(Math.abs(p.advance - (cash * down) / 100)).toBeLessThan(10)
      }
  })

  it('أكثر من 18 شهر ما يتقبلش: لا من الإدارة، لا من القاعدة', () => {
    expect(FACILITE_LIMITS.months.max).toBe(18)
    expect(strictList('18 24', FACILITE_LIMITS.months)).toEqual([])
    expect(readFacilite({ facilite_on: true, facilite_months: [60] }).months).toEqual([18])
    expect(read('supabase/migrations/20270512090000_taqsit_18_shhar.sql')).toContain('18 >= all (facilite_months)')
  })
})

describe('عرض الافتتاح', () => {
  it('ينقص مع المحجوز، ويتنحّى كي يوفى ولّا كي التقسيط مسكّر', () => {
    expect(offerLeft(FACILITE_DEFAULTS)).toBe(10)
    expect(offerLeft({ ...FACILITE_DEFAULTS, offer: { total: 50, taken: 12 } })).toBe(38)
    expect(offerLeft({ ...FACILITE_DEFAULTS, offer: { total: 50, taken: 50 } })).toBe(0)
    expect(offerLeft({ ...FACILITE_DEFAULTS, enabled: false })).toBe(0)
    expect(heroTaqsit('ar', FACILITE_DEFAULTS).chip).toBe('عرض الافتتاح: أوّل 10 ديار')
    expect(heroTaqsit('fr', FACILITE_DEFAULTS).chip).toBe('Offre d’ouverture : les 10 premières maisons')
    expect([1, 2, 5, 11, 50].map(TAQSIT_TEXTS.ar.offer)).toEqual(['أوّل دار', 'أوّل زوز ديار', 'أوّل 5 ديار', 'أوّل 11 دار', 'أوّل 50 دار'].map((x) => `عرض الافتتاح: ${x}`))
    expect(heroTaqsit('ar', { ...FACILITE_DEFAULTS, offer: { total: 50, taken: 50 } }).chip).toBe('الخلاص بالتقسيط')
    expect([1, 2, 5, 38].map(TAQSIT_TEXTS.ar.left)).toEqual(['مازالت دار وحدة', 'مازالو زوز ديار', 'مازالو 5 ديار', 'مازالت 38 دار'])
  })
})

describe('الطريقتين جنب بعضهم', () => {
  it('100 م²: العادي 91 000 HT، البلوك 95 550 HT، والأقساط على السوم بالأداء', () => {
    const [normal, bloc] = taqsitCards(pricing)
    expect([normal.way, normal.cash, bloc.way, bloc.cash]).toEqual(['traditionnel', 108_290, 'bloc', 113_705])
    // 30 % برك (سيف 24/12/2026)
    expect(normal.plans.map((p) => [p.down, p.advance, p.monthly, p.months])).toEqual([[30, 32_492, 4_211, 18]])
    expect(bloc.plans.map((p) => [p.down, p.advance, p.monthly, p.months])).toEqual([[30, 34_109, 4_422, 18]])
    // كي الإدارة تزيد 40، تتزاد سطر في كلّ كارطة
    const [, both] = taqsitCards({ ...pricing, facilite: { ...FACILITE_DEFAULTS, downs: [30, 40] } })
    expect(both.plans.map((p) => [p.down, p.advance, p.monthly])).toEqual([[30, 34_109, 4_422], [40, 45_485, 3_790]])
    expect(normal.href).toContain('/simulateur?')
    expect(normal.href).toContain('h_fac=30-18')
    expect(bloc.href).toBe('/simulateur?kind=construction&offre=bloc')
  })

  it('مسكّر من الإدارة ← بلا قسم', () => {
    expect(taqsitCards({ ...pricing, facilite: { ...FACILITE_DEFAULTS, enabled: false } })).toEqual([])
    expect(read('app/[locale]/taqsit/page.tsx')).toContain('if (cards.length === 0) redirect(`/${locale}/financement`)')
    expect(faqItems().some((i) => i.id === 'taqsit')).toBe(false)
    expect(faqItems({ taqsit: true }).some((i) => i.id === 'taqsit')).toBe(true)
  })

  it('العادي نصف جاهز: 4 لـ6 أشهر؛ البلوك، المفتاح في اليد والكبيرة برشا ما يتبدّلوش', () => {
    expect(ordinaryMonths('briques', 'semi_fini', 1, 100, 240)).toEqual({ min: 4, max: 6 })
    expect(ordinaryMonths('briques', 'semi_fini', 2, 180, 240)).toEqual({ min: 4, max: 6 })
    for (const no of [ordinaryMonths('blocs', 'semi_fini', 1, 100, 240), ordinaryMonths('briques', 'fini', 1, 100, 240), ordinaryMonths('briques', 'semi_fini', 3, 100, 240), ordinaryMonths('briques', 'semi_fini', 1, 300, 240)]) expect(no).toBeNull()
    expect(durationOf({ months: { min: 4, max: 6 }, semi: true }, ar.hasiba).note).toBe(ar.hasiba.durationNoteSemi)
  })
})

describe('الكلام', () => {
  const all = JSON.stringify([TAQSIT_TEXTS, FACILITE_TEXTS])
  it('نبنيو، موش نبيعو؛ لا «حضيرة» لا «مواطن»؛ والمدّة القديمة ما بقاتش', () => {
    expect(all).not.toMatch(/نبيعو|حضيرة|مواطن|citoyen|5 سنين|10 %/)
    expect(Object.keys(TAQSIT_TEXTS.ar).sort()).toEqual(Object.keys(TAQSIT_TEXTS.fr).sort())
  })

  it('القسم أوّل حاجة تحت الصورة، بالسوم والدفعة وعدد الأقساط والزيادة', () => {
    const home = read('app/[locale]/page.tsx')
    expect(home.indexOf('<HomeHero')).toBeLessThan(home.indexOf('<TaqsitBoard'))
    expect(home.indexOf('<TaqsitBoard')).toBeLessThan(home.indexOf('<HomeCalc'))
    expect(TAQSIT_TEXTS.ar.then(18)).toContain('18 قسط')
    expect(TAQSIT_TEXTS.ar.same(0)).toContain('نفس السوم الحاضر')
    expect(TAQSIT_TEXTS.ar.asks.list.map((x) => x.a).join(' ')).toContain('الهيكل مضمون 10 سنين')
  })

  it('الصفحة عمومية ومعروفة للبحث', () => {
    expect(isPublicPath('/ar/taqsit')).toBe(true)
    expect(PUBLIC_PATHS as readonly string[]).toContain('/taqsit')
    expect(ar.seo.pages).toHaveProperty('/taqsit')
  })
})
