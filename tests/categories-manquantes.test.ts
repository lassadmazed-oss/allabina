import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * الكاتالوج، المرحلة 3 (26/11/2026، سيف: «كمّل المرحلة 3، سجل وانشر»): الأصناف الخمسة الناقصة —
 * تحليل تربة ورفع طوبوغرافي، نقل ورفع، اختبارات الشبكات والاستلام (خدمات)؛ مترابطة التأريض والتثبيت (موادّ).
 */

const sql = readFileSync('supabase/migrations/20270125090000_categories_manquantes.sql', 'utf8')

describe('الأصناف الخمسة', () => {
  it('«خدمات» صنف رئيسي، والخدمات الثلاثة تحتو', () => {
    expect(sql).toContain("values ('services', 'خدمات', 'Services', 17, true)")
    for (const code of ['etudes-sol-topo', 'transport-levage', 'essais-reception']) expect(sql, code).toContain(`('services', '${code}'`)
  })

  it('التأريض تحت الكهرباء، والتثبيت تحت الأشغال الكبرى', () => {
    expect(sql).toContain("('electricite', 'mise-a-la-terre'")
    expect(sql).toContain("('gros-oeuvre', 'fixations'")
  })

  it('في كلّ صنف عائلة ومراجعها، بلا سوم (يتسعّروا وحدهم)', () => {
    expect(sql).toContain("insert into materials (name_ar, name_fr, category_id, unit_code, description_fr, status, is_family)")
    expect(sql).toContain("insert into materials (ref, name_ar, name_fr, category_id, unit_code, status, parent_id)")
    expect(sql).not.toContain('set_indicative_price')
    expect(sql).not.toContain('material_prices')
    for (const suffix of ['GEO', 'TOPO', 'CAMION', 'GRUE', 'PLOMB', 'RECEP', 'PIQUET', 'CABLE', 'CHIM', 'GOUJON']) expect(sql, suffix).toContain(`'${suffix}'`)
  })

  it('مرّة وحدة برك: الصنف بالرمز، العائلة بالاسم، والمرجع برمزو', () => {
    expect(sql).toContain('if exists (select 1 from material_categories where code = r.code) then')
    expect(sql).toContain('select * into v_family from materials where name_fr = f.name_fr and is_family and category_id = v_cat limit 1;')
    expect(sql).toContain("if exists (select 1 from materials where ref = v_family.ref || '-' || r.suffix) then")
  })
})
