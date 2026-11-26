import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * أسوام ملفّ ChatGPT في الكاتالوج (26/11/2026) — سيف: «إيه نزّلو وابدا» ثمّ «سجل وانشر، 8 ساعات باهي».
 * الملخّص قبل الإدخال: import-prix-chatgpt-recap.xlsx (97 سوم استرشادي، 93 مرجع جديد، 8 بلا سوم).
 */

const sql = readFileSync('supabase/migrations/20270127090000_import_prix_chatgpt.sql', 'utf8')
const rows = [...sql.matchAll(/^ {4}\((\d+), '([^']+)', '([^']*)', '([A-Z0-9]+)', ([^,]+), ([^,]+), ([^,]+), ([^,]+), ([^,]+), ([^,]+), '([^']*)'\)/gm)]

describe('الأسطر', () => {
  it('105 سطر: 97 بسوم و8 بلا سوم', () => {
    expect(rows.length).toBe(105)
    const priced = rows.filter((r) => r[7] !== 'null')
    expect(priced.length).toBe(97)
    expect(rows.length - priced.length).toBe(8)
  })

  it('كلّ سوم: أكبر من صفر، المدى صحيح، والأداء HT ولّا TTC، والمصدر مكتوب', () => {
    for (const r of rows.filter((x) => x[7] !== 'null')) {
      const [amount, lo, hi] = [Number(r[7]), Number(r[8]), Number(r[9])]
      expect(amount, r[2]).toBeGreaterThan(0)
      expect(lo, r[2]).toBeLessThanOrEqual(amount)
      expect(hi, r[2]).toBeGreaterThanOrEqual(amount)
      expect(["'HT'", "'TTC'"], r[2]).toContain(r[10])
      expect(r[11], r[2]).toMatch(/^ChatGPT 26\/11\/2026/)
    }
  })

  it('العبوة: كمّية ووحدة مع بعضهم', () => {
    for (const r of rows) expect(r[5] === 'null', r[2]).toBe(r[6] === 'null')
  })
})

describe('القواعد', () => {
  it('العائلة برقمها في المرجع الشامل ولّا باسمها، والمرجع ما يتعاودش', () => {
    expect(sql).toContain("where s.label_fr = 'N° dans le référentiel' and s.value = r.fam_n::text and m.is_family")
    expect(sql).toContain("select id, unit_code into v_id, v_unit from materials where ref = v_family.ref || '-' || r.suffix;")
  })
  it('السوم اللي كان ما يتبدّلش، والسوم بالنهار ← 8 ساعات', () => {
    expect(sql).toContain("p.status = 'validated' and p.price_type in ('indicatif', 'verifie')")
    expect(sql).toContain("case when r.unit = 'JOUR' and v_unit = 'H' then 8 else r.pack_qty end")
  })
  it('السوم استرشادي برك (موش معتمد)', () => {
    expect(sql).toContain('perform set_indicative_price(')
    expect(sql).not.toContain('set_reference_price')
  })
})
