import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * الكاتالوج: العائلات والمراجع (26/11/2026) — المراجعة اللي بعثها سيف، المرحلة 1: «نخلّيو الكود القديم عائلة،
 * ونفتحو تحته مراجع مفصّلة. كل مرجع عنده مواصفة ووحدة وسومه الخاص.»
 */

const read = (file: string) => readFileSync(file, 'utf8')
const sql = read('supabase/migrations/20270120090000_familles_references.sql')

describe('الترحيل', () => {
  it('عائلة ومرجع، مستوى واحد، والأمّ لازم تكون عائلة', () => {
    expect(sql).toContain('add column is_family boolean not null default false')
    expect(sql).toContain('add column parent_id uuid references materials (id) on delete restrict')
    expect(sql).toContain('check (not (is_family and parent_id is not null))')
    expect(sql).toContain("raise exception 'materials: parent must be a family'")
    expect(sql).toContain("raise exception 'materials: family still has references'")
  })

  it('الـ47 متاع المرجع الشامل يولّيو عائلات (بالرقم في المرجع، موش بـMAT-…)', () => {
    expect(sql).toContain("where s.material_id = m.id and s.label_fr = 'N° dans le référentiel'")
  })

  it('أسوام المراجعة: BA13 باللوح (والم² تحويل)، الكول Promo، والبقيّة بلا سوم', () => {
    for (const piece of ["(23, 'STD'", '29.000, 29.643', "(23, 'HYD'", '45.900', "(23, 'FEU'", '49.500', "(27, 'TB400'", '15.233', "(27, 'FM2000'", '24.000'])
      expect(sql, piece).toContain(piece)
    expect(sql).toContain("'M2', 3.6,")
    expect(sql).toContain('Promo – indicatif')
    for (const piece of ["(7, 'CEM2'", "(7, 'CEM1'", "(12, 'D12'", "(15, 'B12'", "(16, 'BL20'", "(11, 'POMPE'", "(1, 'PELLE'", "(35, 'DISJ'"]) {
      const line = sql.split('\n').find((l) => l.includes(piece)) ?? ''
      expect(line, piece).toContain('null, null')
    }
    // مرّة وحدة برك
    expect(sql).toContain("if exists (select 1 from materials where ref = v_family.ref || '-' || r.suffix) then")
  })

  it('الترحيل موجود', () => {
    expect(readdirSync('supabase/migrations')).toContain('20270120090000_familles_references.sql')
  })
})

describe('الكود', () => {
  it('سوم العائلة ما يتعبّاش وحدو في الديفي', () => {
    const est = read('lib/estimates.ts')
    const fn = est.slice(est.indexOf('export async function resolveUnitPrice'))
    // السرعة (11/12/2026): «عائلة؟» تتقرا مع الأسوام، والعائلة ترجع null قبل أيّ حساب
    expect(fn).toContain("const [{ data: material }, { data }, conversions] = await Promise.all([")
    expect(fn).toContain("sb().from('materials').select('is_family').eq('id', args.materialId).maybeSingle(),")
    expect(fn.indexOf('if (material?.is_family) return null')).toBeLessThan(fn.indexOf('const rows = '))
    expect(fn).toContain('if (material?.is_family) return null')
  })

  it('مرجع جديد: رمز العائلة + لاحقة، صنف العائلة، وما يتزادش تحت مادّة موش عائلة', () => {
    const action = read('lib/actions/catalog.ts')
    expect(action).toContain('const ref = `${family.ref}-${suffix}`')
    expect(action).toContain("if (!/^[A-Z0-9]{1,10}$/.test(suffix))")
    expect(action).toContain("if (!family || !family.is_family) redirect(withFlash(base, 'err', 'not_found'))")
    expect(action).toContain('category_id: family.category_id,')
  })

  it('يبان: العائلة ومراجعها في القائمة وفي الصفحة، والسوم الناقص موش صفر', () => {
    const list = read('app/[locale]/admin/materiaux/page.tsx')
    expect(list).toContain('{t.materials.familyPrice}')
    const page = read('app/[locale]/admin/materiaux/[id]/page.tsx')
    expect(page).toContain('<FamilyReferences')
    expect(page).toContain('<ReferenceOf')
    // السوم الناقص: حالة «السوم ناقص» (المرحلة 2)، موش صفر
    expect(read('components/MaterialFamily.tsx')).toContain('<PriceStatePill state={r.price_state} t={t} />')
  })

  it('النصوص باللغتين', () => {
    for (const d of [ar, fr]) {
      expect(d.materials.family).toBeTruthy()
      expect(d.materials.addReference).toBeTruthy()
      expect(d.msg.reference_added).toBeTruthy()
      expect(d.err.reference_code).toBeTruthy()
    }
  })
})

describe('الأسوام ما توصلش لمن ما عندوش «prices.read»', () => {
  it('جدول المراجع والقائمة: الأسوام ما تتقراش أصلاً بلا الصلاحية (check-access، 26/11/2026)', () => {
    const page = read('app/[locale]/admin/materiaux/[id]/page.tsx')
    expect(page).toContain("const canPrices = has('prices.read')")
    expect(page).toContain("canPrices\n                ? 'id, ref, name_ar, name_fr, unit_code, status, reference_amount")
    // and the prices of the card itself only with the right
    expect(page).toContain('canPrices\n      ? Promise.all([')
    expect(page).toContain(": 'id, ref, name_ar, name_fr, unit_code, status'")
    const list = read('app/[locale]/admin/materiaux/page.tsx')
    expect(list).toContain(": 'id, ref, name_ar, name_fr, category_id, unit_code, status, updated_at',")
  })
})
