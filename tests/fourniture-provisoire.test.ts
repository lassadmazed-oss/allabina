import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * أسوام السلعة «مؤقّتة» (26/11/2026) — سيف: «جيب أسوام من الإنترنت ونكتب عليها مؤقّت».
 * السوم المؤقّت يبان في المكتبة وفي الديفي، يتبع البند من المكتبة للديفي ومن إصدار لإصدار،
 * ويتنحّى كي الفريق يكتب سومو.
 */

const read = (file: string) => readFileSync(file, 'utf8')
const migration = readdirSync('supabase/migrations').find((f) => f.endsWith('_fourniture_provisoire.sql'))
const sql = migration ? read(`supabase/migrations/${migration}`) : ''

describe('الترحيل', () => {
  it('الترحيل موجود، وآخر واحد في الترتيب', () => {
    expect(migration).toBeTruthy()
    expect(readdirSync('supabase/migrations').sort().at(-1)).toBe(migration)
  })

  it('علامة «مؤقّت» ومصدرها في المكتبة، والعلامة في سطور الديفي', () => {
    expect(sql).toContain('add column supply_provisional boolean not null default false')
    expect(sql).toContain('add column supply_note text')
    expect(sql).toMatch(/alter table estimate_items\s+add column supply_provisional boolean not null default false/)
  })

  it('ما يكتبش فوق سوم كتبو الفريق', () => {
    expect(sql).toContain('and w.supply_rate is null')
    // الستّة متاع 20/11: كان ما تبدّلش المدى برك
    expect(sql).toContain('and w.supply_min = v.smin and w.supply_max = v.smax')
  })

  it('الإصدار الجديد ينسخ العلامة', () => {
    const fn = sql.slice(sql.indexOf('create or replace function new_estimate_version'))
    expect(fn).toContain('supply_rate, supply_provisional,')
    expect(fn).toContain('r.supply_rate, r.supply_provisional,')
  })

  it('كلّ سوم جديد عندو مصدر مكتوب، والمدى صحيح', () => {
    const rows = [...sql.matchAll(/\('(\d+\.\d+)', ([\d.]+), ([\d.]+), '([^']+)'\)/g)]
    expect(rows.length).toBeGreaterThanOrEqual(6)
    for (const [, code, min, max, note] of rows) {
      expect(Number(max), code).toBeGreaterThanOrEqual(Number(min))
      expect(note, code).toMatch(/web|réf\./)
    }
  })

  it('يسحب تنفيذ الدوالّ من برّا، كيف الترحيلات الأخرى', () => {
    expect(sql).toContain('revoke execute on all functions in schema public from public, anon, authenticated;')
  })
})

describe('الكود', () => {
  it('المكتبة: تبديل سوم السلعة ينحّي «مؤقّت»', () => {
    const action = read('lib/actions/work-items.ts')
    expect(action).toContain("const supplyTouched = (['supply_min', 'supply_max', 'supply_rate'] as const).some(")
    expect(action).toContain('...(supplyTouched ? { supply_provisional: false } : {})')
  })

  it('من المكتبة للديفي (ميتري ولّا بند): العلامة تتبع السوم', () => {
    expect(read('lib/actions/metres.ts')).toContain("supply_provisional: supply !== null && w?.supply_provisional === true")
    expect(read('lib/actions/estimates.ts')).toContain('supply_provisional: supply !== null && library.supply_provisional === true')
  })

  it('في الديفي: تبديل سوم السلعة ينحّي «مؤقّت»', () => {
    expect(read('lib/actions/estimates.ts')).toContain('supply_provisional: item.supplyProvisional && hasLabor && supplyRate !== null && supplyRate === item.supplyRate')
  })

  it('يبان: في المكتبة، في سطر الديفي، فوق الديفي، وقبل عرض الأشغال', () => {
    expect(read('app/[locale]/admin/postes/page.tsx')).toContain('{r.supply_provisional && (')
    const parts = read('components/EstimateParts.tsx')
    // في العرض وفي التعديل
    expect(parts.split('{item.supply_provisional && (').length - 1).toBe(2)
    expect(parts).toContain('id={`${p}-provisional`}')
    expect(read('app/[locale]/admin/devis/[id]/page.tsx')).toContain('id="devis-provisional"')
    expect(read('app/[locale]/admin/devis/[id]/offre/page.tsx')).toContain('id="offer-provisional"')
  })

  it('النصوص باللغتين', () => {
    expect(ar.postes.provisional).toBe('مؤقّت')
    expect(ar.estimates.provisional).toBe('مؤقّت')
    expect(fr.postes.provisional).toBe('Provisoire')
    expect(ar.estimates.provisionalBanner).toBeTruthy()
    expect(fr.estimates.provisionalBanner).toBeTruthy()
  })
})
