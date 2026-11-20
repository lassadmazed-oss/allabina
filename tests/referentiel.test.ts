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

  it('المعدّات تُكرى بالساعة أو اليوم: بُعد «مدّة»، بلا تحويل عامّ', () => {
    expect(SQL).toContain("check (dimension in ('count', 'mass', 'length', 'area', 'volume', 'package', 'lump', 'time'))")
    expect(DIMENSIONS).toContain('time')
    expect(canBeGeneral('time', 'time')).toBe(false)
    expect(ar.units.dimensions.time).toBeTruthy()
    expect(fr.units.dimensions.time).toBeTruthy()
  })
})
