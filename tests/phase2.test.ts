import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { convertTax, itemTotals, laborAmount, lineAmount, orderedQuantity, scalePrice, versionTotals, type ItemInput } from '@/lib/calc'
import {
  EQUIPMENT_UNITS,
  ESTIMATE_STATUSES,
  LABOR_UNITS,
  PREPARER_TARGETS,
  VALIDATOR_TARGETS,
  canTransition,
  isDecided,
  isEditable,
  isOpen,
  isRate,
} from '@/lib/estimate-rules'
import { ROLE_MATRIX, normalizeGrant } from '@/lib/rbac'

/**
 * المرحلة 2 — الحساب والتجميد. كرّاس الشروط §5.5 · §5.6 · §18
 * («Les calculs doivent être transparents», «Les devis validés doivent être
 * conservés dans leur version d'origine»).
 */

const SQL = readFileSync('supabase/migrations/20261117110000_construction.sql', 'utf8')

const item = (over: Partial<ItemInput> = {}): ItemInput => ({
  work_category_id: 'lot-a',
  labor_quantity: null,
  labor_rate: null,
  equipment_quantity: null,
  equipment_rate: null,
  transport_cost: 0,
  materials: [],
  ...over,
})

describe('سطر مادّة = الكمّية × (1 + الضياع) × السعر (§5.5)', () => {
  it('أمثلة الكرّاس: 650 كيس إسمنت، 12 000 آجرّة', () => {
    expect(lineAmount({ quantity: 650, waste_rate: 0, unit_price: 29.5 })).toBe(19175)
    expect(lineAmount({ quantity: 12000, waste_rate: 0, unit_price: 0.8 })).toBe(9600)
    expect(lineAmount({ quantity: 5.2, waste_rate: 0, unit_price: 4350 })).toBe(22620)
  })

  it('الضياع يزيد الكمّية، لا السعر', () => {
    expect(lineAmount({ quantity: 650, waste_rate: 5, unit_price: 29.5 })).toBe(20133.75)
    expect(orderedQuantity(12000, 3)).toBe(12360)
    expect(orderedQuantity(132, 7.5)).toBe(141.9)
    expect(orderedQuantity(80, 0)).toBe(80)
  })

  it('التقريب للملّيم، والنصف إلى الأعلى', () => {
    expect(lineAmount({ quantity: 0.333, waste_rate: 0, unit_price: 0.8 })).toBe(0.266)
    expect(lineAmount({ quantity: 0.5, waste_rate: 0, unit_price: 0.001 })).toBe(0.001)
    expect(lineAmount({ quantity: 1.005, waste_rate: 0, unit_price: 1.005 })).toBe(1.01)
  })

  it('بلا أخطاء الفاصلة العائمة: 0,1 × 0,2 = 0,020 تماماً', () => {
    expect(lineAmount({ quantity: 0.1, waste_rate: 0, unit_price: 0.2 })).toBe(0.02)
    expect(lineAmount({ quantity: 3, waste_rate: 0, unit_price: 0.1 })).toBe(0.3)
    expect(lineAmount({ quantity: 1.1, waste_rate: 10, unit_price: 1.1 })).toBe(1.331)
  })

  it('اليد العاملة = كمّية الشغل × التعريفة', () => {
    expect(laborAmount(12, 55)).toBe(660)
    expect(laborAmount(132, 14.5)).toBe(1914)
    expect(laborAmount(null, 55)).toBe(0)
    expect(laborAmount(10, null)).toBe(0)
  })
})

describe('بند = موادّه + يده العاملة + معدّاته + نقله', () => {
  const poste = item({
    labor_quantity: 12,
    labor_rate: 55,
    equipment_quantity: 4,
    equipment_rate: 40,
    transport_cost: 120,
    materials: [
      { quantity: 650, waste_rate: 2, unit_price: 29.5 },
      { quantity: 80, waste_rate: 0, unit_price: 35 },
    ],
  })

  it('كلّ جزء يُحسب وحده، والمجموع جمعُها', () => {
    const p = itemTotals(poste)
    expect(p.materials).toBe(19558.5 + 2800)
    expect(p.labor).toBe(660)
    expect(p.equipment).toBe(160)
    expect(p.transport).toBe(120)
    expect(p.total).toBe(p.materials + p.labor + p.equipment + p.transport)
  })

  it('بند فارغ = صفر', () => {
    expect(itemTotals(item())).toEqual({ materials: 0, labor: 0, equipment: 0, transport: 0, total: 0 })
  })
})

describe('مجموع المشروع = البنود + المصاريف غير المباشرة + الاحتياطي', () => {
  const items = [
    item({ work_category_id: 'fondations', materials: [{ quantity: 100, waste_rate: 0, unit_price: 29.5 }], labor_quantity: 10, labor_rate: 50 }),
    item({ work_category_id: 'fondations', materials: [{ quantity: 40, waste_rate: 0, unit_price: 40 }] }),
    item({ work_category_id: 'maconnerie', materials: [{ quantity: 12000, waste_rate: 3, unit_price: 0.8 }], transport_cost: 250 }),
  ]

  it('المجاميع وحسب اللوط', () => {
    const tot = versionTotals(items, { tax_mode: 'HT', vat_rate: 19, indirect_rate: 0, reserve_rate: 0 })
    expect(tot.materials).toBe(2950 + 1600 + 9888)
    expect(tot.labor).toBe(500)
    expect(tot.transport).toBe(250)
    expect(tot.subtotal).toBe(15188)
    expect(tot.byLot.fondations.total).toBe(5050)
    expect(tot.byLot.maconnerie.total).toBe(10138)
    expect(tot.byLot.fondations.total + tot.byLot.maconnerie.total).toBe(tot.subtotal)
  })

  it('النسبتان من مجموع البنود، لا واحدة فوق الأخرى', () => {
    const tot = versionTotals(items, { tax_mode: 'HT', vat_rate: 19, indirect_rate: 5, reserve_rate: 3 })
    expect(tot.indirect).toBe(759.4)
    expect(tot.reserve).toBe(455.64)
    expect(tot.total).toBe(15188 + 759.4 + 455.64)
  })

  it('بلا أداء: الأداء يُضاف على المجموع', () => {
    const tot = versionTotals(items, { tax_mode: 'HT', vat_rate: 19, indirect_rate: 0, reserve_rate: 0 })
    expect(tot.ht).toBe(15188)
    expect(tot.vat).toBe(2885.72)
    expect(tot.ttc).toBe(18073.72)
  })

  it('بالأداء: الأداء يُستخرج من المجموع، والثلاثة تتطابق للملّيم', () => {
    const tot = versionTotals(items, { tax_mode: 'TTC', vat_rate: 19, indirect_rate: 0, reserve_rate: 0 })
    expect(tot.ttc).toBe(15188)
    expect(tot.ht).toBe(12763.025)
    expect(Math.round((tot.ht + tot.vat) * 1000)).toBe(Math.round(tot.ttc * 1000))
  })

  it('المجموع جمعُ سطورٍ مقرَّبة: ما يُعرض في السطر هو ما يُجمع', () => {
    // ثلاثة سطور بـ0,3335 كلٌّ: تُعرض 0,334 فمجموعها 1,002 — لا 1,001
    const lines = [1, 2, 3].map(() => item({ materials: [{ quantity: 0.667, waste_rate: 0, unit_price: 0.5 }] }))
    expect(lineAmount(lines[0].materials[0])).toBe(0.334)
    expect(versionTotals(lines, { tax_mode: 'HT', vat_rate: 0, indirect_rate: 0, reserve_rate: 0 }).subtotal).toBe(1.002)
  })

  it('ديفي فارغ = أصفار، بلا قسمة على صفر', () => {
    const tot = versionTotals([], { tax_mode: 'TTC', vat_rate: 19, indirect_rate: 5, reserve_rate: 5 })
    expect(tot.total).toBe(0)
    expect(tot.ttc).toBe(0)
    expect(tot.byLot).toEqual({})
  })
})

describe('جلب السعر المرجعي لسطر', () => {
  it('صيغة الأداء تُحوَّل بنسبة الإصدار، ذهاباً وإياباً', () => {
    expect(convertTax(100, 'HT', 'TTC', 19)).toBe(119)
    expect(convertTax(119, 'TTC', 'HT', 19)).toBe(100)
    expect(convertTax(29.5, 'TTC', 'HT', 19)).toBe(24.79)
    expect(convertTax(29.5, 'TTC', 'TTC', 19)).toBe(29.5)
  })

  it('سعر الكيس ← سعر الطنّ بمعامل مصادَق عليه (20 كيساً في الطنّ)', () => {
    expect(scalePrice(29.5, 20)).toBe(590)
    expect(scalePrice(4350, 0.001)).toBe(4.35)
  })

  it('ما لا سعر له لا يُخمَّن: الشفرة ترجع خطأً يطلب السعر باليد', () => {
    const actions = readFileSync('lib/actions/estimates.ts', 'utf8')
    expect(actions).toMatch(/if \(!found\) redirect\(withFlash\(page, 'err', 'price_missing'\)/)
    const resolver = readFileSync('lib/estimates.ts', 'utf8')
    expect(resolver).toMatch(/if \(!factor\.ok\) continue/)
  })
})

describe('حالات الديفي الستّ (§5.6)', () => {
  it('الانتقالات المسموحة، ولا غيرها', () => {
    const allowed = [
      ['draft', 'in_preparation'],
      ['draft', 'pending_validation'],
      ['draft', 'archived'],
      ['in_preparation', 'pending_validation'],
      ['in_preparation', 'archived'],
      ['pending_validation', 'in_preparation'],
      ['pending_validation', 'validated'],
      ['pending_validation', 'refused'],
      ['validated', 'archived'],
      ['refused', 'archived'],
    ]
    for (const from of ESTIMATE_STATUSES) {
      for (const to of ESTIMATE_STATUSES) {
        expect(canTransition(from, to), `${from} → ${to}`).toBe(allowed.some(([a, b]) => a === from && b === to))
      }
    }
  })

  it('لا مصادقة بلا مرور بالانتظار، ولا رجوع من قرار', () => {
    expect(canTransition('draft', 'validated')).toBe(false)
    expect(canTransition('in_preparation', 'validated')).toBe(false)
    expect(canTransition('validated', 'in_preparation')).toBe(false)
    expect(canTransition('refused', 'validated')).toBe(false)
    expect(canTransition('archived', 'draft')).toBe(false)
  })

  it('يُكتب في المسودّة وقيد التحضير فقط', () => {
    expect(ESTIMATE_STATUSES.filter(isEditable)).toEqual(['draft', 'in_preparation'])
    expect(ESTIMATE_STATUSES.filter(isOpen)).toEqual(['draft', 'in_preparation', 'pending_validation'])
    expect(ESTIMATE_STATUSES.filter(isDecided)).toEqual(['validated', 'refused', 'archived'])
  })

  it('من يحضّر لا يصادق بصلاحية التحضير', () => {
    expect(PREPARER_TARGETS).not.toContain('validated')
    expect(PREPARER_TARGETS).not.toContain('refused')
    expect(VALIDATOR_TARGETS).toEqual(['validated', 'refused'])
    const src = readFileSync('lib/actions/estimates.ts', 'utf8')
    const decide = src.slice(src.indexOf('export async function decideEstimateAction'), src.indexOf('export async function newVersionAction'))
    expect(decide).toMatch(/requireStaff\(locale, 'estimates\.validate'\)/)
    // المهندس يحضّر ولا يصادق
    expect(ROLE_MATRIX.ingenieur).toContain('estimates.prepare')
    expect(ROLE_MATRIX.ingenieur).toContain('estimates.metre')
    expect(ROLE_MATRIX.ingenieur).not.toContain('estimates.validate')
  })

  it('ونفس الانتقالات مكتوبة في القاعدة', () => {
    expect(SQL).toMatch(/v\.status = 'draft' and p_to in \('in_preparation', 'pending_validation', 'archived'\)/)
    expect(SQL).toMatch(/v\.status = 'in_preparation' and p_to in \('pending_validation', 'archived'\)/)
    expect(SQL).toMatch(/v\.status = 'pending_validation' and p_to in \('in_preparation', 'validated', 'refused'\)/)
    expect(SQL).toMatch(/v\.status in \('validated', 'refused'\) and p_to = 'archived'/)
    expect(SQL).toMatch(/a refusal needs a reason/)
    expect(SQL).toMatch(/estimate is empty/)
  })
})

describe('الديفي المصادَق عليه مجمَّد في القاعدة (§5.6، السيناريو 9)', () => {
  it('لا سطر يُزاد ولا يُعدَّل ولا يُمحى خارج الإصدار المفتوح', () => {
    expect(SQL).toMatch(/v_status not in \('draft', 'in_preparation'\)/)
    expect(SQL).toMatch(/before insert or update or delete on estimate_items/)
    expect(SQL).toMatch(/before insert or update or delete on estimate_item_materials/)
    expect(SQL).toMatch(/a line cannot move to another version/)
  })

  it('الإصدار لا يُمحى، وبعد القرار لا يتبدّل فيه إلّا حالته نحو الأرشيف', () => {
    expect(SQL).toMatch(/estimate_versions: no delete/)
    expect(SQL).toMatch(/\(to_jsonb\(new\) - 'status'\) is distinct from \(to_jsonb\(old\) - 'status'\)/)
    expect(SQL).toMatch(/create unique index estimate_versions_one_open/)
  })

  it('المجاميع المخزَّنة تحسبها القاعدة من السطور، بنفس قاعدة الشفرة', () => {
    expect(SQL).toMatch(/round\(m\.quantity \* \(1 \+ m\.waste_rate \/ 100\) \* m\.unit_price, 3\)/)
    expect(SQL).toMatch(/round\(coalesce\(i\.labor_quantity, 0\) \* coalesce\(i\.labor_rate, 0\), 3\)/)
    expect(SQL).toMatch(/v_indirect := round\(v_subtotal \* v\.indirect_rate \/ 100, 3\)/)
    expect(SQL).toMatch(/project_snapshot = \(/)
  })

  it('السعر محفوظ على السطر: مرجعي يتبدّل غداً لا يمسّ ديفي الأمس', () => {
    expect(SQL).toMatch(/unit_price numeric\(14, 3\) not null/)
    expect(SQL).toMatch(/price_origin in \('reference', 'indicative', 'manual'\)/)
    // صفحة الديفي ونسخة الطباعة لا تقرآن جدول الأسعار: تقرآن السطر
    for (const f of ['app/[locale]/admin/devis/[id]/page.tsx', 'app/[locale]/admin/devis/[id]/imprimer/page.tsx']) {
      expect(readFileSync(f, 'utf8'), f).not.toMatch(/material_prices|material_overview/)
    }
  })

  it('ما يُطبع هو ما حُضِّر: نفس القراءة ونفس الحساب', () => {
    for (const f of ['app/[locale]/admin/devis/[id]/page.tsx', 'app/[locale]/admin/devis/[id]/imprimer/page.tsx']) {
      const src = readFileSync(f, 'utf8')
      expect(src, f).toMatch(/loadVersion\(id\)/)
      expect(src, f).toMatch(/versionTotals\(items, version\)/)
    }
  })

  it('لا شفرة تحذف ديفي ولا إصداراً', () => {
    for (const f of ['lib/actions/estimates.ts', 'lib/actions/projects.ts']) {
      const src = readFileSync(f, 'utf8')
      expect(/from\('(estimate_versions|cost_estimates|projects)'\)[\s\S]{0,80}\.delete\(/.test(src), f).toBe(false)
    }
  })
})

describe('التعريفات', () => {
  it('وحدات الشغل في الشفرة هي قيد القاعدة', () => {
    const list = (table: string) =>
      SQL.slice(SQL.indexOf(`create table ${table}`))
        .match(/unit text not null check \(unit in \(([^)]+)\)\)/)?.[1]
        .split(',')
        .map((x) => x.trim().replace(/'/g, ''))
    expect(list('labor_rates')).toEqual([...LABOR_UNITS])
    expect(list('equipment_rates')).toEqual([...EQUIPMENT_UNITS])
  })

  it('التعريفة لا تُمحى ولا يتبدّل رقمها: التبديل إصدار جديد', () => {
    expect(SQL).toMatch(/no delete — rate history is kept/)
    expect(SQL).toMatch(/a rate is immutable/)
    expect(SQL).toMatch(/create unique index labor_rates_one_current/)
  })

  it('النسبة بين 0 و100', () => {
    expect(isRate(0)).toBe(true)
    expect(isRate(100)).toBe(true)
    expect(isRate(19)).toBe(true)
    expect(isRate(-1)).toBe(false)
    expect(isRate(100.01)).toBe(false)
    expect(isRate(null)).toBe(false)
  })
})

describe('صلاحيات المرحلة 2', () => {
  it('من يحضّر ديفي يطّلع عليه وعلى المشاريع: السلسلة كاملة', () => {
    expect(normalizeGrant('agent_commercial', ['estimates.prepare'])).toEqual(['projects.read', 'estimates.read', 'estimates.prepare'])
    expect(normalizeGrant('agent_commercial', ['rates.labor'])).toEqual(['projects.read', 'estimates.read', 'rates.labor'])
    // المقسَّمة (25/11/2026) لا تُكتب من اللوحة
    expect(normalizeGrant('agent_commercial', ['estimates.manage', 'rates.manage', 'projects.manage'])).toEqual([])
  })

  it('العون التجاري (الشركات برك من 11/12/2026) لا يرى المشاريع ولا مبالغ الديفيات', () => {
    expect(ROLE_MATRIX.agent_commercial).not.toContain('projects.read')
    expect(ROLE_MATRIX.agent_commercial).not.toContain('estimates.read')
    const page = readFileSync('app/[locale]/admin/projets/[id]/page.tsx', 'utf8')
    expect(page).toMatch(/canSeeEstimates\s*\?\s*(await )?sb\(\)/)
  })

  it('المزوّد لا يصل للمشاريع ولا للديفيات (§10.3)', () => {
    expect(ROLE_MATRIX.fournisseur).toEqual(['supplier.self'])
  })
})
