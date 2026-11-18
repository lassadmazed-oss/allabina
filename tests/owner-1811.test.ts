import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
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
    const page = read('app/[locale]/simulateur/page.tsx')
    expect(page).toContain('formatQuantity(AREA_MAX)')
    expect(page).toContain('max={AREA_MAX}')
    expect(page).toContain('t.sim.disclaimer')
  })
})

describe('الديفي يعطي سعراً واحداً دون أداءات', () => {
  const totals = read('components/EstimateParts.tsx')
  const table = totals.slice(totals.indexOf('export function TotalsTable'), totals.indexOf('function MaterialLineView'))

  it('لا سطر أداء ولا مجموع بالأداء في جدول المجاميع (الشاشة وورقة الطباعة)', () => {
    expect(table).toContain('t.estimates.totalHT')
    expect(table).toContain('formatMoney(totals.ht, locale)')
    expect(table).not.toMatch(/totals\.ttc/)
    expect(table).not.toMatch(/totals\.vat/)
    expect(table).not.toMatch(/t\.estimates\.(vat|totalTTC)\b/)
    expect(table).toContain('t.estimates.htNote')
    // ورقة الطباعة تعرض نفس الجدول
    expect(read('app/[locale]/admin/devis/[id]/imprimer/page.tsx')).toContain('<TotalsTable')
  })

  it('لا اختيار لصيغة الأسعار: كلّ ديفي دون أداءات', () => {
    const page = read('app/[locale]/admin/devis/[id]/page.tsx')
    expect(page).toContain('<input type="hidden" name="tax_mode" value="HT" />')
    expect(page).not.toMatch(/<option value="TTC">/)
    const sql = read('supabase/migrations/20261121100000_devis_hors_taxes.sql')
    expect(sql).toMatch(/alter table estimate_versions alter column tax_mode set default 'HT'/)
    // المصادَق عليه مجمَّد: الترحيل لا يمسّ إلّا ما هو قيد التحضير
    expect(sql).toMatch(/where status = 'in_preparation' and tax_mode = 'TTC'/)
  })

  it('وكلّ سعر يراه الزائر يقول إنّه دون أداءات', () => {
    expect(read('app/[locale]/simulateur/page.tsx')).toContain('t.sim.taxHt')
    expect(read('app/[locale]/modeles/[slug]/page.tsx')).toContain('t.sim.taxHt')
    expect(read('app/[locale]/offres/page.tsx')).toContain('t.sim.taxHt')
  })
})
