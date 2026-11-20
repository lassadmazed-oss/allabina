import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { WORK_ITEM_UNITS } from '@/lib/work-items'

/**
 * البنود الناقصة في المكتبة — صاحب المشروع (20/11/2026): النجارة، الألمنيوم، الحديد، السور، الدالاج برّا،
 * العتبات، الأبوي، الكريدونس، والفو بلافون (جبس وبلاكو). «ولا شوف إذا كان لقيت أسوام موجودة حتى على الويب
 * دخّلهم، وانتوما من بعد ترجعوهم وتصحّحوهم».
 */

const read = (file: string) => readFileSync(file, 'utf8')
const SQL = read('supabase/migrations/20261210090000_bordereau_suite.sql')
const rows = [...SQL.matchAll(/^ {2}\('([0-9.]+)', +'([a-z]+)', +'([^']+)',\n +'((?:[^']|'')+)', '([a-z0-9]+)', (null|[0-9.]+), (null|[0-9.]+),\n +'((?:[^']|'')+)', (\d+)\)/gm)].map((m) => ({
  code: m[1],
  lot: m[2],
  name_ar: m[3],
  unit: m[5],
  min: m[6] === 'null' ? null : Number(m[6]),
  max: m[7] === 'null' ? null : Number(m[7]),
  source: m[8],
}))

describe('البنود الناقصة في مكتبة البنود', () => {
  it('أربعة عشر بنداً بأرقام جديدة، في أبوابها، ولا يمسّ البنود الـ34', () => {
    expect(rows.map((r) => r.code)).toEqual(['2.5', '3.8', '3.9', '3.10', '7.1', '7.2', '7.3', '8.1', '8.2', '9.1', '9.2', '9.3', '10.1', '10.2'])
    expect(SQL).toContain("('aluminium', 'الألمنيوم', 'Menuiserie aluminium', 105)")
    expect(SQL).toContain("('ferronnerie', 'الحدادة', 'Ferronnerie', 107)")
    expect(SQL).toContain('on conflict (code) do nothing;')
    expect(SQL).not.toMatch(/\bupdate work_items\b|labor_rate/)
    for (const r of rows) expect(WORK_ITEM_UNITS as readonly string[], r.code).toContain(r.unit)
  })

  it('الفو بلافون نوعان: الجبس (2.3، موجود) والبلاكو (2.5)', () => {
    expect(rows.find((r) => r.code === '2.5')).toMatchObject({ lot: 'enduits', unit: 'm2' })
    expect(read('supabase/migrations/20261119090000_prix_reference.sql')).toContain("('2.3',  'enduits',")
  })

  it('من الويب: المدى لليد وحدها وبنفس الوحدة، وكلّ سعر من الويب «non vérifié» بمصدره', () => {
    for (const r of rows) {
      if (r.min !== null || r.max !== null) {
        expect(r.min, r.code).not.toBeNull()
        expect(r.max, r.code).not.toBeNull()
        expect(r.min!, r.code).toBeLessThanOrEqual(r.max!)
        expect(r.source, r.code).toMatch(/^Web 20\/11\/2026, non vérifié — pose seule/)
      }
      // كلّ رقم من الويب معه موقعه
      if (r.source.includes('non vérifié')) expect(r.source, r.code).toMatch(/\.(tn|com)\b/)
    }
    // ما لم يوجد «pose seule» بنفس الوحدة يبقى فارغاً تكتبه الإدارة
    for (const code of ['3.8', '3.9', '3.10', '7.2', '8.2', '9.1', '9.2', '10.1', '10.2']) {
      const r = rows.find((x) => x.code === code)!
      expect([r.min, r.max], code).toEqual([null, null])
      expect(r.source, code).toMatch(/^À compléter/)
    }
  })

  it('الأسماء العربية بلا حروف لاتينية، والمصدر يُقرأ تحت البند في الإدارة', () => {
    for (const r of rows) expect(r.name_ar, r.code).not.toMatch(/[A-Za-z]/)
    const page = read('app/[locale]/admin/postes/page.tsx')
    expect(page).toContain("r.source && !r.source.startsWith('Bordereau')")
    expect(page).toContain('<span dir="auto" className="mt-1 block text-xs text-muted">')
  })
})
