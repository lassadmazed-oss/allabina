import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * الأسوام الناقصة من الإنترنت (26/11/2026) — سيف: «كمّل الأسوام الناقصة من الإنترنت» ثمّ «سجل وانشر».
 * الملخّص قبل الإدخال: prix-manquants-recap.xlsx (19 مرجع موجود بسوم، 55 مرجع جديد منهم 46 بسوم و9 بلا سوم).
 */

const sql = readFileSync('supabase/migrations/20270128090000_prix_manquants_web.sql', 'utf8')
const rows = [
  ...sql.matchAll(
    /^ {4}\((\d+), '([^']+)', '([^']*)', '([A-Z0-9]+)', ([^,]+), ([^,]+), ([^,]+), ([^,]+), ([^,]+), ([^,]+), '([^']*)', (true|false)\)/gm
  ),
]
const priced = rows.filter((r) => r[7] !== 'null')

describe('الأسطر', () => {
  it('74 سطر: 65 بسوم و9 بلا سوم', () => {
    expect(rows.length).toBe(74)
    expect(priced.length).toBe(65)
    expect(rows.length - priced.length).toBe(9)
  })

  it('كلّ سوم: أكبر من صفر، الوسط بين الأدنى والأعلى، HT ولّا TTC، والمصدر مكتوب', () => {
    for (const r of priced) {
      const [amount, lo, hi] = [Number(r[7]), Number(r[8]), Number(r[9])]
      expect(amount, r[2]).toBeGreaterThan(0)
      expect(lo, r[2]).toBeGreaterThan(0)
      expect(lo, r[2]).toBeLessThanOrEqual(amount)
      expect(hi, r[2]).toBeGreaterThanOrEqual(amount)
      expect(Math.abs(amount - (lo + hi) / 2), r[2]).toBeLessThan(0.001)
      expect(["'HT'", "'TTC'"], r[2]).toContain(r[10])
      expect(r[11], r[2]).toMatch(/^Relevé web du 26\/11\/2026 — /)
    }
  })

  it('بلا سوم: لا سوم ولا مدى ولا أداء، والعلاش مكتوب', () => {
    for (const r of rows.filter((x) => x[7] === 'null')) {
      expect([r[8], r[9], r[10]], r[2]).toEqual(['null', 'null', 'null'])
      expect(r[11], r[2]).toMatch(/^Sans prix : /)
    }
  })

  it('العبوة: كمّية ووحدة مع بعضهم', () => {
    for (const r of rows) expect(r[5] === 'null', r[2]).toBe(r[6] === 'null')
  })

  it('الحديد بالقضيب (12 م) وعبوتو بالكيلو', () => {
    const bar = (s: string) => rows.find((r) => r[2] === s)!
    expect(bar('D12')[4]).toBe('U')
    expect([bar('D12')[5], bar('D12')[6]]).toEqual(['10.656', "'KG'"])
    expect(bar('D6')[4]).toBe('KG')
  })

  it('Multicouche برك تتبدّل وحدتو (للمتر)', () => {
    const changed = rows.filter((r) => r[12] === 'true')
    expect(changed.map((r) => [r[2], r[4]])).toEqual([['MULTI', 'ML']])
  })

  it('HT/TTC موش مذكور ← «à confirmer»', () => {
    const cem = rows.find((r) => r[2] === 'CEM1')!
    expect(cem[10]).toBe("'TTC'")
    expect(cem[11]).toContain('à confirmer')
  })
})

describe('القواعد', () => {
  it('العائلة برقمها في المرجع الشامل ولّا باسمها، والمرجع ما يتعاودش', () => {
    expect(sql).toContain("where s.label_fr = 'N° dans le référentiel' and s.value = r.fam_n::text and m.is_family")
    expect(sql).toContain("select id, unit_code into v_id, v_unit from materials where ref = v_family.ref || '-' || r.suffix;")
  })
  it('السوم اللي كان ما يتبدّلش، والوحدة ما تتبدّلش كان عندها سوم', () => {
    expect(sql).toContain("p.status = 'validated' and p.price_type in ('indicatif', 'verifie')")
    expect(sql).toContain('and not exists (select 1 from material_prices where material_id = v_id) then')
  })
  it('وحدة السوم بلا معامل تحويل ← توقف، ما نخمّنوش', () => {
    expect(sql).toContain("raise exception 'prix_manquants: no conversion % -> % for %'")
  })
  it('السوم استرشادي برك (موش معتمد)', () => {
    expect(sql).toContain('perform set_indicative_price(')
    expect(sql).not.toContain('set_reference_price')
  })
})
