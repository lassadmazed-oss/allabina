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
  it('الترحيل موجود', () => {
    expect(migration).toBeTruthy()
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
    // الجداد (26/11): كان على بند ما عندو حتّى سوم سلعة
    expect(sql).toContain('and w.supply_min is null and w.supply_max is null and w.supply_rate is null;')
  })

  it('الإصدار الجديد ينسخ العلامة', () => {
    const fn = sql.slice(sql.indexOf('create or replace function new_estimate_version'))
    expect(fn).toContain('supply_rate, supply_provisional,')
    expect(fn).toContain('r.supply_rate, r.supply_provisional,')
  })

  it('كلّ سوم جديد عندو مصدر مكتوب، والمدى صحيح', () => {
    const rows = [...sql.matchAll(/\('(\d+\.\d+)', ([\d.]+), ([\d.]+), '([^']+)'\)/g)]
    // 6 متاع 20/11 + 38 جداد؛ 4 ما لقيناش سومهم يقعدو فارغين
    expect(rows.length).toBe(44)
    const codes = rows.map((r) => r[1])
    expect(new Set(codes).size).toBe(44)
    for (const missing of ['3.4', '5.3', '7.2', '9.2']) expect(codes, missing).not.toContain(missing)
    for (const [, code, min, max, note] of rows) {
      expect(Number(max), code).toBeGreaterThanOrEqual(Number(min))
      expect(note, code).toMatch(/^web \d\d\/11\/2026, non vérifié — /)
    }
  })

  it('البيتون المسلّح: السلعة في مدى معقول (دون أداءات)', () => {
    const row = (code: string) => sql.match(new RegExp(`\\('${code.replace('.', '\\.')}', ([\\d.]+), ([\\d.]+),`))
    const ba = row('1.8')
    expect(Number(ba?.[1])).toBeGreaterThan(300)
    expect(Number(ba?.[2])).toBeLessThan(900)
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

  // 26/11/2026 (مراجعة الكرّاس): العلامة ولّات حالة سوم كاملة (معتمد / مؤقّت / ناقص) — tests/devis-perimetre.test.ts.
  // «مؤقّت» متاع السلعة يقعد يتعلّم في supply_provisional، تكتبو القاعدة من الحالة.
  it('من المكتبة للديفي (ميتري ولّا بند): الحالة تتبع السوم', () => {
    expect(read('lib/actions/metres.ts')).toContain('libraryPrices(w)')
    expect(read('lib/actions/estimates.ts')).toContain('...libraryPrices(library)')
    const perimetre = readdirSync('supabase/migrations').find((f) => f.endsWith('_devis_perimetre.sql')) as string
    expect(read(`supabase/migrations/${perimetre}`)).toContain("new.supply_provisional := new.supply_price_status = 'provisional';")
  })

  it('في الديفي: تبديل سوم السلعة يبدّل حالتو', () => {
    expect(read('lib/actions/estimates.ts')).toContain('typedStatus({ rate: item.supplyRate, status: item.supplyStatus }, nextSupply, canConfirm)')
  })

  it('يبان: في المكتبة، في سطر الديفي، فوق الديفي، وقبل عرض الأشغال', () => {
    expect(read('app/[locale]/admin/postes/page.tsx')).toContain('{r.supply_provisional && (')
    const parts = read('components/EstimateParts.tsx')
    // في العرض وفي التعديل
    expect(parts.split('<PriceStatusLine item={item} ctx={ctx} />').length - 1).toBe(2)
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
