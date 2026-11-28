import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { versionTotals } from '@/lib/calc'
import { type BordereauItem, bordereauComplete, bordereauRows, bordereauTotals } from '@/lib/bordereau'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * البوردرو في شاشة وحدة (28/11/2026، صاحب المشروع مع ملفّو AL_LABINA_Bordereau_Maison_100m2.xlsx: «تابلو اكسل بالضبط …
 * فيه كاز ناقص نعمروا له سوم … الاسوام هما عندنا … كلّ خطوه واش فيها واش ما فيهاش … سامبل اوتوماتيزي»).
 */

const read = (p: string) => readFileSync(p, 'utf8')
const SQL = read('supabase/migrations/20270205090000_bordereau.sql')
const PAGE = read('app/[locale]/admin/metres/[id]/page.tsx')
const TABLE = read('components/BordereauTable.tsx')
const ACTIONS = read('lib/actions/metres.ts')
const DOC = read('components/EstimateDocument.tsx')

const item = (over: Partial<BordereauItem>): BordereauItem => ({
  id: over.code ?? 'x',
  code: 'x',
  work_category_id: 'lot',
  unit: 'm3',
  name_ar: 'بند',
  name_fr: 'Ouvrage',
  excludes_ar: null,
  excludes_fr: null,
  labor_min: null,
  labor_max: null,
  labor_rate: null,
  supply_min: null,
  supply_max: null,
  supply_rate: null,
  supply_provisional: false,
  ...over,
})

const params = { margin_rate: 50, vat_rate: 19 }

describe('الحساب كيما الديفي', () => {
  const beton = item({ id: 'b', code: '1.6', labor_rate: 150, supply_rate: 470 })
  const fouille = item({ id: 'f', code: '1.2', labor_rate: 25, supply_rate: 0 })
  const neuf = item({ id: 'n', code: '0.1', unit: 'forfait' })
  const vide = item({ id: 'v', code: '1.11', labor_rate: 22, supply_rate: 35 })

  it('سوم البيع للوحدة = (اليد + السلعة) × (1 + الهامش)، والمبلغ = الكمّية × السوم', () => {
    const [r] = bordereauRows([beton], new Map([['b', 12]]), params)
    expect(r.unit_price).toBe(930) // (150 + 470) × 1,5
    expect(r.amount).toBe(11_160) // 12 × 930
    expect(r.state).toBe('confirmed')
  })

  it('المجموع نفس versionTotals متاع الديفي (دون أداء، الأداء، بالأداء)', () => {
    const rows = bordereauRows([beton, fouille], new Map([['b', 12], ['f', 42]]), params)
    const t = bordereauTotals(rows, params)
    const v = versionTotals(
      rows.map((r) => ({ work_category_id: 'lot', labor_quantity: r.quantity, labor_rate: r.labor_rate, supply_rate: r.supply_rate, equipment_quantity: null, equipment_rate: null, transport_cost: 0, materials: [] })),
      { tax_mode: 'HT', vat_rate: 19, indirect_rate: 0, reserve_rate: 0, margin_rate: 50 }
    )
    expect(t.ht).toBe(v.ht)
    expect(t.ttc).toBe(v.ttc)
    expect(t.ht).toBe(11_160 + 42 * 37.5)
  })

  it('بند بلا سوم وفيه كمّية ← «السوم ناقص» والبوردرو ما يكملش؛ بند بلا كمّية ما يتحسبش', () => {
    const rows = bordereauRows([beton, neuf, vide], new Map([['b', 12], ['n', 1]]), params)
    expect(rows.find((r) => r.item.id === 'n')?.state).toBe('missing')
    expect(rows.find((r) => r.item.id === 'n')?.unit_price).toBeNull()
    expect(rows.find((r) => r.item.id === 'v')?.state).toBe('empty')
    const t = bordereauTotals(rows, params)
    expect(t.lines).toBe(2)
    expect(t.missing).toBe(1)
    expect(t.ht).toBe(11_160)
    expect(bordereauComplete(t)).toBe(false)
    expect(bordereauComplete(bordereauTotals(bordereauRows([beton], new Map([['b', 1]]), params), params))).toBe(true)
    expect(bordereauComplete(bordereauTotals([], params))).toBe(false)
  })
})

describe('الشاشة', () => {
  it('كلّ بنود النطاق من الأوّل، بأعمدة ملفّو، والمجموع فوق', () => {
    expect(PAGE).toContain('inScope(partOf.get(w.work_category_id), scope) || (quantities.get(w.id) ?? 0) > 0')
    expect(PAGE).toContain('<BordereauTable')
    for (const k of ['code', 'item', 'unit', 'quantity', 'unitPrice', 'amount', 'state'] as const) expect(TABLE).toContain(`{b.${k}}`)
    expect(TABLE.indexOf('id="bordereau-totals"')).toBeLessThan(TABLE.indexOf('<table>'))
    expect(TABLE).toContain('{b.excludes} {excludes}')
  })
  it('السوم الناقص يتكتب في السطر لمن عندو «أسوام البنود»، وإلّا رابط للمكتبة', () => {
    expect(TABLE).toContain('name={`pl_${w.id}`}')
    expect(TABLE).toContain('name={`ps_${w.id}`}')
    expect(PAGE).toContain("canPrice={has('rates.workitems')}")
    expect(ACTIONS).toContain("if (actor.permissions.has('rates.workitems')) {")
  })
  it('ضغطة وحدة تسجّل الكمّيات الكلّ؛ كمّية فارغة تولّي 0 والسطر ما يدخلش للديفي', () => {
    expect(ACTIONS).toContain('export async function saveBordereauAction(')
    expect(ACTIONS).toContain("const quantity = raw === '' ? 0 : parseQuantity(raw)")
    expect(ACTIONS).toContain("if (metre.status !== 'draft') redirect(back('err', 'metre_frozen'))")
  })
  it('قطع الحريف تتزاد للديفي فوق المجموع: الشاشة تقولها', () => {
    expect(PAGE).toContain('clientPicks={clientPicks}')
    expect(ar.metres.table.clientPicks).toContain('الحريف')
  })
  it('«ما يشملش» في ورقة الديفي (الفريق والحريف)', () => {
    expect(DOC).toContain('{t.metres.table.excludes} {excludes[item.work_item_id]}')
    expect(read('app/[locale]/citoyen/(espace)/demandes/[id]/offre/[offre]/page.tsx')).toContain('excludes={await getItemExcludes(')
    expect(read('app/[locale]/admin/devis/[id]/imprimer/page.tsx')).toContain('excludes={await getItemExcludes(')
  })
  it('النصوص بالعربي والفرنسي', () => {
    for (const d of [ar, fr]) for (const v of Object.values(d.metres.table)) if (typeof v === 'string') expect(v.length).toBeGreaterThan(0)
  })
})

describe('الترحيل', () => {
  it('عمود «ما يشملش»، والبندين الجداد بلا سوم (أسوام ملفّو مخترعة)', () => {
    expect(SQL).toContain('add column if not exists excludes_ar text')
    expect(SQL).toMatch(/'0\.1', c\.id, 'تركيز الحظيرة/)
    expect(SQL).toMatch(/'1\.14', c\.id, 'تحميل الأتربة/)
    expect(SQL).not.toMatch(/labor_rate|supply_rate/)
  })
  it('«ما يشملش» بلا كود بند: الديفي يرقّم سطورو بترتيبو', () => {
    expect(SQL).not.toMatch(/البند \d|poste \d/)
  })
})
