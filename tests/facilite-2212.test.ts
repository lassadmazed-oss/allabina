import { describe, expect, it } from 'vitest'
import { FACILITE_DEFAULTS, cashTtc, cleanList, faciliteFromParam, facilitePlan, faciliteSnapshot, faciliteToParam, firstChoice, readFacilite, readFaciliteSnapshot, toHt, strictList } from '@/lib/facilite'

/**
 * «الخلاص بالتقسيط» — سيف 22/12/2026: «اعتبارها سيميلاتور نتاع بنك»: 30/40/50 % من المجموع بالتقسيط، 10 % في العام على
 * الفلوس اللي مازالت، من عام لـ5 سنين، وأوّل قسط شهر بعد العقد.
 */

/** البنك بالعكس: نمشيو شهر بشهر، الزيادة على اللي مازال، وآخر شهر لازم ما يقعد شيء */
function leftAfter(plan: NonNullable<ReturnType<typeof facilitePlan>>): number {
  let left = plan.cash - plan.advance
  for (let i = 0; i < plan.months; i++) left = left * (1 + plan.yearlyRate / 1200) - plan.monthly
  return left
}

describe('القايمة اللي يكتبها المدير', () => {
  it('حاجة وحدة غالطة ← فارغة (الحفظ يترفض)، والصحيحة تترتّب', () => {
    const limit = { min: 10, max: 90 }
    expect(strictList('50 30، 40', limit)).toEqual([30, 40, 50])
    expect(strictList('30 % 40 %', limit)).toEqual([30, 40])
    for (const bad of ['30 abc', '30 400', '30 -40', '30.5 40', '', '10 20 30 40 50 60 70 80 90 11 12 13']) expect(strictList(bad, limit), bad).toEqual([])
  })
})

describe('facilitePlan', () => {
  const cases = FACILITE_DEFAULTS.downs.flatMap((down) => FACILITE_DEFAULTS.years.map((years) => ({ down, years })))

  it.each(cases)('$down % على $years: الدفعة نسبتها من المجموع بالتقسيط، والجدول يوفى على صفر', (choice) => {
    for (const cash of [35_000, 96_535.18, 480_000]) {
      const p = facilitePlan(cash, choice, 10)!
      expect(p.months).toBe(choice.years * 12)
      expect(p.total).toBe(p.advance + p.months * p.monthly)
      expect(p.rest).toBe(p.months * p.monthly)
      expect([p.advance, p.monthly, p.total].every(Number.isInteger)).toBe(true)
      expect(Math.abs((p.advance / p.total) * 100 - choice.down)).toBeLessThan(0.1)
      // القسط بالدينار الصحيح: الفرق في الآخر أقلّ من نصّ دينار في الشهر (بزيادتو)
      expect(Math.abs(leftAfter(p))).toBeLessThan(p.months)
      expect(p.extra).toBeCloseTo(p.total - cash, 3)
    }
  })

  it('مثال بالأرقام: 100 000 د.ت، 30 %، على 3 سنين', () => {
    const p = facilitePlan(100_000, { down: 30, years: 3 }, 10)!
    // k = 0.0322672 ← F = 36k·C / (0.7 + 36k·0.3)
    const k = (10 / 1200) / (1 - (1 + 10 / 1200) ** -36)
    const F = (36 * k * 100_000) / (0.7 + 36 * k * 0.3)
    expect(p.advance).toBe(Math.round(0.3 * F))
    expect(Math.abs(p.total - F)).toBeLessThan(20)
    expect(p.total).toBeGreaterThan(110_000)
    expect(p.total).toBeLessThan(112_000)
  })

  it('كلّ ما زادت الدفعة تنقص الزيادة، وكلّ ما زادت الأعوام ينقص القسط وتزيد الزيادة', () => {
    const at = (down: number, years: number) => facilitePlan(100_000, { down, years }, 10)!
    expect(at(50, 3).extra).toBeLessThan(at(40, 3).extra)
    expect(at(40, 3).extra).toBeLessThan(at(30, 3).extra)
    for (const y of [1, 2, 3, 4]) {
      expect(at(30, y + 1).monthly).toBeLessThan(at(30, y).monthly)
      expect(at(30, y + 1).extra).toBeGreaterThan(at(30, y).extra)
    }
  })

  it('نسبة صفر: المجموع هو السوم العادي (بفرق التدوير)، وبلا سوم لا جدول', () => {
    expect(Math.abs(facilitePlan(60_000, { down: 50, years: 1 }, 0)!.extra)).toBeLessThan(12)
    expect(facilitePlan(0, { down: 30, years: 1 }, 10)).toBeNull()
    expect(facilitePlan(Number.NaN, { down: 30, years: 1 }, 10)).toBeNull()
    expect(facilitePlan(1000, { down: 100, years: 1 }, 10)).toBeNull()
  })
})

describe('الأداء: القسط على اللي يخلّصو بالحقّ', () => {
  it('سوم بلا أداء يتقلب بالأداء قبل، وسوم بالأداء يقعد كيما هو', () => {
    expect(cashTtc(81_100, 'ht', 19)).toBe(96_509)
    expect(cashTtc(96_509, 'ttc', 19)).toBe(96_509)
    expect(toHt(96_509, 19)).toBe(81_100)
  })
})

describe('الرابط والإعداد', () => {
  const s = FACILITE_DEFAULTS
  it('المعروض برك يتقرا', () => {
    expect(faciliteFromParam(faciliteToParam({ down: 40, years: 3 }), s)).toEqual({ down: 40, years: 3 })
    for (const bad of ['10-3', '40-9', '40', '', 'x', '40-3-1', undefined, null, ['40-3']]) expect(faciliteFromParam(bad, s)).toBeNull()
    expect(faciliteFromParam('40-3', { ...s, enabled: false })).toBeNull()
    expect(firstChoice(s)).toEqual({ down: 30, years: 3 })
  })

  it('القاعدة: الناقص والخربان ياخذو الأصل، وبلا صفّ مسكّر', () => {
    expect(readFacilite(null).enabled).toBe(false)
    expect(readFacilite({ facilite_enabled: true, facilite_rate: '8.50', facilite_downs: [50, 30, 30], facilite_years: [2, 1] })).toEqual({ enabled: true, yearlyRate: 8.5, downs: [30, 50], years: [1, 2] })
    expect(readFacilite({ facilite_enabled: true, facilite_rate: 400, facilite_downs: [], facilite_years: null })).toEqual({ ...s, enabled: true })
    expect(cleanList('30، 40 , 50 % 5', { min: 10, max: 90 })).toEqual([30, 40, 50])
  })

  it('المحفوظ مع المطلب يتقرا كيما تحفظ، والخربان لا', () => {
    const snap = faciliteSnapshot(facilitePlan(96_509, { down: 30, years: 5 }, 10)!, 19)
    expect(readFaciliteSnapshot(JSON.parse(JSON.stringify(snap)))).toEqual(snap)
    expect(readFaciliteSnapshot({ ...snap, monthly: 'x' })).toBeNull()
    expect(readFaciliteSnapshot(null)).toBeNull()
  })
})
