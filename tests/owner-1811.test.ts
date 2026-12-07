import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { sumTax, taxTotals, taxTriple } from '@/lib/budget'
import { convertTax } from '@/lib/calc'
import { AREA_MAX, AREA_MIN, FLOORS_MAX, cleanInput, simulate } from '@/lib/simulator'

/**
 * ما قاله صاحب المشروع يوم 18/11/2026 بعد أن فتح الموقع المنشور:
 *
 *  · «ديما أورتاكس في الدوفيات … تعطيه السوم وتقول له أورتاكس وكاو، ما نزيدوش التاكس»
 *  · «أنا بروموتور عندي 17 500 متر، قال لي لا ما تنجمش … ينجم يكتب حتى 30 000 متر»
 *  · «R+4، R+5، R+6 … زيدوا»
 */

const read = (file: string) => readFileSync(file, 'utf8')

describe('المحاكي يقبل مشروع الباعث العقاري', () => {
  it('المساحة إلى 30 000 م²، والطوابق إلى أرضي + 9', () => {
    expect(AREA_MAX).toBe(30000)
    expect(FLOORS_MAX).toBe(10)
    expect(cleanInput({ area: '17500', floors: '7', choices: {} }, [])).toMatchObject({ area: 17500, floors: 7 })
    expect(cleanInput({ area: String(AREA_MAX), floors: String(FLOORS_MAX), choices: {} }, [])).not.toBeNull()
    expect(cleanInput({ area: String(AREA_MAX + 1), floors: '1', choices: {} }, [])).toBeNull()
    expect(cleanInput({ area: '500', floors: String(FLOORS_MAX + 1), choices: {} }, [])).toBeNull()
    expect(AREA_MIN).toBeLessThanOrEqual(50)
  })

  it('الطوابق لا تتجاوز قيد القاعدة على المحاكاة المحفوظة', () => {
    const sql = read('supabase/migrations/20261118110000_portail_citoyen.sql')
    const limit = sql.match(/floors smallint not null check \(floors between 1 and (\d+)\)/)
    expect(limit).toBeTruthy()
    expect(FLOORS_MAX).toBeLessThanOrEqual(Number(limit![1]))
  })

  it('17 500 م² تُحسب بلا كسور ولا تجاوز: مساحة × سعر المتر', () => {
    const r = simulate({ area: 17500, floors: 7, stage: 'fini', choices: {} }, { rates: { gros_oeuvre_m2: 650, second_oeuvre_m2: 340, finitions_m2: 410 }, typeFactor: 1, floorExtraRate: 0, marginRate: 10, options: [] })
    expect(r.total).toBe(24_500_000)
    expect(r.stages.map((x) => x.total)).toEqual([11_375_000, 17_325_000, 24_500_000])
    expect([r.low, r.high]).toEqual([22_050_000, 26_950_000])
    expect(r.perM2).toBe(1400)
  })

  it('الحدّ الأقصى يُقال في الصفحة، والنتيجة تبقى «تقديراً»', () => {
    // التصميم (07/12/2026): المساحة في المعالج — الحدّ يتقال تحت الشريط، والخانة تقبل حتّى AREA_MAX
    const wizard = read('components/ds/wizard/SimWizard.tsx')
    expect(wizard).toContain('{sim.areaBig} <bdi>{formatQuantity(AREA_MAX)}</bdi> {text.sqm}.')
    expect(wizard).toContain('hardMax={AREA_MAX}')
    // والنتيجة «تقدير تقريبي … موش عرض سعر» (تنبيه التصميم تحت «التقدير المفصّل»)
    const page = read('app/[locale]/simulateur/simulateur-view.tsx')
    expect(page).toContain('<p className="sheet-note" id="sim-disclaimer">')
    expect(page).toContain('هذا تقدير تقريبي باش تعرف وين ماشي، موش عرض سعر.')
  })
})

// 18/11 كان «ديما أورتاكس … ما نزيدوش التاكس». سيف، 28/11/2026: «تعمل زوز أسوام، أسوام تو تاكس وأسوام
// أور تاكس … والتوتال يخرج زادا أور تاكس ويخرج تو تاكس» — الأسعار تتكتب دون أداء، وتتعرض بالزوز.
describe('الديفي يتكتب دون أداء، ويعطي المجموع دون أداء وبالأداء', () => {
  const totals = read('components/EstimateParts.tsx')
  const table = totals.slice(totals.indexOf('export function TotalsTable'), totals.indexOf('function MaterialLineView'))

  it('جدول المجاميع (الشاشة وورقة الطباعة): دون أداء، الأداء، ثمّ بالأداء', () => {
    expect(table).toContain('t.estimates.totalHT')
    expect(table).toContain('formatMoney(totals.ht, locale)')
    expect(table).toContain('row(`${t.estimates.vat} (${percent(vatRate)})`, totals.vat)')
    expect(table).toContain('t.estimates.totalTTC')
    expect(table).toContain('formatMoney(totals.ttc, locale)')
    expect(table.indexOf('totals.ht, locale')).toBeLessThan(table.indexOf('totals.ttc, locale'))
    expect(table).toContain('t.estimates.htNote')
    // ورقة الطباعة تعرض نفس الجدول
    expect(read('components/EstimateDocument.tsx')).toContain('<TotalsTable')
  })

  it('لا اختيار لصيغة الأسعار: كلّ ديفي يتكتب دون أداءات', () => {
    const page = read('app/[locale]/admin/devis/[id]/page.tsx')
    expect(page).toContain('<input type="hidden" name="tax_mode" value="HT" />')
    expect(page).not.toMatch(/<option value="TTC">/)
    const sql = read('supabase/migrations/20261121100000_devis_hors_taxes.sql')
    expect(sql).toMatch(/alter table estimate_versions alter column tax_mode set default 'HT'/)
    // المصادَق عليه مجمَّد: الترحيل لا يمسّ إلّا ما هو قيد التحضير
    expect(sql).toMatch(/where status = 'in_preparation' and tax_mode = 'TTC'/)
  })

  it('وكلّ سعر يراه الزائر يقول إنّه دون أداءات', () => {
    expect(read('app/[locale]/simulateur/simulateur-view.tsx')).toContain('t.sim.taxHt')
    expect(read('app/[locale]/modeles/[slug]/page.tsx')).toContain('t.sim.taxHt')
    expect(read('app/[locale]/offres/page.tsx')).toContain('t.sim.taxHt')
  })
})

/**
 * «الميزانية والمصاريف، طلبات الشراء وفواتير المزوّدين داخل الإدارة تخدمهم بالأداء، تابلو TVA
 *  وهور TVA … يعطينا الهور TVA، والTVA يحسبها وحدو، ويعطينا المونطون تو تاكس — الوحدة وحدها.»
 */
describe('المال الداخلي بثلاثة أرقام: دون أداء · الأداء · بالأداء', () => {
  const sql = read('supabase/migrations/20261121110000_tva_gestion.sql')

  it('الأداء هو الفرق: مجموع الرقمين هو المبلغ المحفوظ، بلا ملّيم ضائع', () => {
    // 1 000 بالأداء بنسبة 19 %: 840,336 دون أداء، 159,664 أداء
    expect(convertTax(1000, 'TTC', 'HT', 19)).toBe(840.336)
    expect(taxTriple(1000, 840.336)).toEqual({ ht: 840.336, vat: 159.664, ttc: 1000 })
    for (const [ttc, rate] of [[1000, 19], [333.333, 7], [0.001, 19], [62325.18, 19], [59.5, 13]] as const) {
      const ht = convertTax(ttc, 'TTC', 'HT', rate)
      const x = taxTriple(ttc, ht)
      expect(Math.round((x.ht + x.vat) * 1000), `${ttc} @ ${rate}`).toBe(Math.round(x.ttc * 1000))
    }
    // معفى: لا أداء
    expect(taxTriple(500, convertTax(500, 'TTC', 'HT', 0))).toEqual({ ht: 500, vat: 0, ttc: 500 })
  })

  it('المجموع يُجمع بالملّيم سطراً سطراً', () => {
    expect(sumTax([{ ttc: 119, ht: 100 }, { ttc: 107, ht: 100 }, { ttc: 50, ht: 50 }])).toEqual({ ht: 250, vat: 26, ttc: 276 })
    const line = (current: number, committed: number, paid: number) => ({ initial: current, current, committed, paid })
    const rows = [
      { ...line(1190, 595, 119), ht: line(1000, 500, 100) },
      { ...line(2380, 0, 0), ht: line(2000, 0, 0) },
    ]
    expect(taxTotals(rows)).toEqual({
      current: { ht: 3000, vat: 570, ttc: 3570 },
      committed: { ht: 500, vat: 95, ttc: 595 },
      paid: { ht: 100, vat: 19, ttc: 119 },
    })
  })

  it('من يكتب المبلغ دون أداء: الأداء يُحسب وحده، والمحفوظ ما خرج من الصندوق', () => {
    expect(convertTax(1000, 'HT', 'TTC', 19)).toBe(1190)
    expect(convertTax(1190, 'TTC', 'TTC', 19)).toBe(1190)
    const action = read('lib/actions/expenses.ts')
    const body = action.slice(action.indexOf('export async function recordExpenseAction'), action.indexOf('export async function cancelExpenseAction'))
    expect(body).toContain("convertTax(typed, basis, 'TTC', vatRate)")
    expect(body).toContain('vat_rate: vatRate')
    const form = read('components/ExpenseForm.tsx')
    expect(form).toContain('name="amount_basis"')
    expect(form).toContain('name="vat_rate"')
  })

  it('الحساب في القاعدة: المصروف بنسبته، دفعة الفاتورة بنسبة طلبيتها، والميزانية بنسبة ديفيها', () => {
    expect(sql).toMatch(/alter table actual_expenses\s+add column vat_rate numeric\(5, 2\) not null default 19 check \(vat_rate between 0 and 100\)/)
    expect(sql).toMatch(/create view expense_amounts\s+with \(security_invoker = true\)/)
    expect(sql).toContain('coalesce(o.vat_rate, e.vat_rate)')
    expect(sql).toContain('e.amount - round(e.amount / (1 + x.rate / 100), 3) as amount_vat')
    expect(sql).toMatch(/join estimate_versions v on v\.id = b\.source_version_id/)
    // ما كان يُقرأ من النظرة باقٍ في مكانه: الأعمدة الجديدة بعده
    expect(sql).toMatch(/coalesce\(px\.amount, 0\) as paid,\s+coalesce\(r\.vat_rate, 19\) as vat_rate/)
    // ولا شيء يُبدَّل في المال المحفوظ
    expect(sql).not.toMatch(/update (actual_expenses|payments|invoices|project_budgets)\b/)
  })

  it('الميزانية ودفتر المصاريف يعرضان الأرقام الثلاثة', () => {
    const budget = read('app/[locale]/admin/projets/[id]/budget/page.tsx')
    expect(budget).toContain('taxTotals(rows)')
    for (const col of ['t.expenses.colHt', 't.expenses.colVat', 't.expenses.colTtc']) {
      expect(budget, col).toContain(col)
      expect(read('app/[locale]/admin/depenses/page.tsx'), col).toContain(col)
    }
    // الطلبية تعرضها من قبل
    const order = read('app/[locale]/admin/commandes/[id]/page.tsx')
    expect(order).toContain('totals.ht')
    expect(order).toContain('totals.vat')
    expect(order).toContain('totals.ttc')
  })
})
