import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { DIMENSIONS, canBeGeneral } from '@/lib/units'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * المرجع الشامل لموادّ ومعدّات البناء — جدول صاحب المشروع (20/11/2026)، 47 مادّة ومعدّة في
 * 13 قسماً، يدخل كاتالوج الموادّ في الإدارة كما اختار. بلا أثمان.
 */

const read = (file: string) => readFileSync(file, 'utf8')
const SQL = read('supabase/migrations/20261202090000_referentiel_materiaux.sql')
const SEED = read('supabase/migrations/20261117090200_reference_data.sql')
const ROWS = [...SQL.matchAll(/^ {2}\((\d+), '([a-z-]+)', '([A-Z0-9]+)', /gm)].map((m) => ({ n: Number(m[1]), category: m[2], unit: m[3] }))
const VALUES = SQL.slice(SQL.indexOf('insert into referentiel values'), SQL.indexOf('insert into materials'))

describe('المرجع الشامل للموادّ في الكاتالوج', () => {
  it('السطور السبعة والأربعون كلّها، بترتيب جدوله', () => {
    expect(ROWS.map((r) => r.n)).toEqual(Array.from({ length: 47 }, (_, i) => i + 1))
    expect(SQL).toContain("raise exception 'referentiel: a row has no category or unit'")
  })

  it('كلّ سطر في صنفٍ موجود ووحدةٍ موجودة', () => {
    for (const r of ROWS) {
      const known = SEED.includes(`'${r.category}',`) || SQL.includes(`'${r.category}', `)
      expect(known, `${r.n} ${r.category}`).toBe(true)
      expect(SEED.includes(`('${r.unit}',`) || SQL.includes(`('${r.unit}',`), `${r.n} ${r.unit}`).toBe(true)
    }
  })

  it('لا ثمن يُكتب: الأثمان تُكتب بعدُ من بطاقة المادّة', () => {
    expect(SQL).not.toMatch(/material_prices|equipment_rates|amount/)
  })

  it('لا مدى بين رقمين بفراغات ينقلب في السطر العربي', () => {
    expect(VALUES).not.toMatch(/\d\s+[-–]\s+\d/)
    expect(VALUES).toContain('250-300 كغ/م³')
  })

  it('أسوام الملفّ v4 (20/11/2026): استرشادية بالأداء، بوحدة المادّة نفسها، والمرجعي لا يُلمس', () => {
    const PRICES = read('supabase/migrations/20261207090000_prix_indicatifs.sql')
    const rows = [...PRICES.matchAll(/^ {6}\((\d+), +'([A-Z0-9]+)', +([\d.]+), +([\d.]+), +'/gm)].map((m) => ({ n: Number(m[1]), unit: m[2], lo: Number(m[3]), hi: Number(m[4]) }))
    expect(rows.length).toBe(27)
    const unitOf = new Map(ROWS.map((r) => [r.n, r.unit]))
    for (const r of rows) {
      // نفس وحدة المادّة في المرجع: price_unit_ok يقبلها بلا تحويل
      expect(r.unit, String(r.n)).toBe(unitOf.get(r.n))
      expect(r.lo, String(r.n)).toBeGreaterThan(0)
      expect(r.hi, String(r.n)).toBeGreaterThanOrEqual(r.lo)
    }
    expect(PRICES).toContain("perform set_indicative_price(")
    expect(PRICES).toContain("round((r.lo + r.hi) / 2, 3), r.lo, r.hi, r.unit, 'TTC', v_src,")
    expect(PRICES).not.toMatch(/set_reference_price|is_reference|'verifie'/)
    // الملاحظات لاتينية: لا حرف عربي فيها يقلب المدى
    const notes = [...PRICES.matchAll(/^ {6}\(\d+,[^\n]*'([^']*)'\),?$/gm)].map((m) => m[1])
    expect(notes.length).toBe(27)
    for (const note of notes) expect(note).not.toMatch(/[؀-ۿ]/)
  })

  it('المعدّات تُكرى بالساعة أو اليوم: بُعد «مدّة»، بلا تحويل عامّ', () => {
    expect(SQL).toContain("check (dimension in ('count', 'mass', 'length', 'area', 'volume', 'package', 'lump', 'time'))")
    expect(DIMENSIONS).toContain('time')
    expect(canBeGeneral('time', 'time')).toBe(false)
    expect(ar.units.dimensions.time).toBeTruthy()
    expect(fr.units.dimensions.time).toBeTruthy()
  })
})
