import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { TEXTS } from '@/components/maison-eco/ui/texts'
import { houseById, houseCost, payOf, poolPart } from '@/components/maison-eco/ui/data'
import { ECO_RATES as RATES } from './eco-rates'
import { planById } from '@/lib/maison-eco/pricing'
import {
  POOL_SHELL_INCLUDED,
  POOL_SHELL_PER_M2,
  POOL_SHELL_TEXT,
  asShell,
  describePoolShell,
  poolEstimate,
  poolFromParam,
  poolShellCost,
} from '@/lib/pool/estimate'

const read = (p: string) => readFileSync(p, 'utf8')

// Saif 16/12/2026: «بالنسبة للبسين خليه له كان gros œuvre… كان بعد يكمل يفينيس على روحه… كل توسكي بيتون احنا نخدموه مع
// ليتاب هذي… واذا كان يحب يمشي يختار شنو مش يدخل لها وشنو الديكور نتاعها تولي حسبة اخرى» — and the price: «1250ht».
describe('«المنزل الاقتصادي السريع»: the pool is its concrete structure only', () => {
  const p = poolFromParam('4x8-m-h-o')!

  it('1 250 DT HT per m² of water, a fixed price; finish and options dropped', () => {
    expect(POOL_SHELL_PER_M2).toBe(1250)
    expect(poolShellCost(p)).toBe(40000)
    expect(asShell(p)).toEqual({ ...p, finish: 'porcelain', heating: false, overflow: false })
    expect(poolPart(p)).toBe(40000)
    expect(poolShellCost(p)).toBeLessThan(poolEstimate(p).low)
  })

  it('what is in it, and what is another calculation', () => {
    expect(POOL_SHELL_INCLUDED.map((x) => x.ar)).toEqual(['الحفر', 'الحوض بالبيتون المسلّح: القاع والحيوط', 'الدالة بالبيتون اللي داير بيه'])
    for (const w of ['عزل الماء', 'التكسية', 'المعدّات', 'الضوء', 'الديكور']) expect(POOL_SHELL_TEXT.excluded.ar).toContain(w)
    expect(describePoolShell(asShell(p), 'ar')).toBe('\u20664 × 8\u2069 م (32 م²) · هيكل المسبح بالبيتون · 40\u202f000 د.ت HT')
    expect(TEXTS.ar.poolRow).toBe('هيكل المسبح بالبيتون')
    expect(TEXTS.ar.poolLine).not.toMatch(/التصويرة/)
  })

  it('the popup asks for the size only; the request stores the structure and its price; staff read it so', () => {
    const ui = read('components/maison-eco/ui/MaisonEco.tsx')
    expect(ui).toMatch(/compact\s+shell\s+onChange=\{\(p\) => \{\s+setPool\(p \? asShell\(p\) : null\)/)
    const opt = read('components/pool/PoolOption.tsx')
    expect(opt).toContain('{shell ? (')
    expect(opt).toContain('{compact || shell ? null : (')
    const act = read('lib/actions/maison-eco.ts')
    expect(act).toContain("pool_kind: pool ? 'shell' : null")
    expect(act).toContain('pool_amount: pool ? poolShellCost(pool) : null')
    expect(read('app/[locale]/admin/consultations/[id]/page.tsx')).toContain("house?.pool_kind === 'shell' ? describePoolShell(housePool, locale) : describePool(housePool, locale)")
  })

  it('house + pool structure, 30 % then the rest, no discount (the cash −4 % went 16/12)', () => {
    const d = houseById('100-medina')!
    const pay = payOf(d, asShell(p), planById('cash'), RATES)
    expect([pay.total, pay.discount]).toEqual([houseCost(d, RATES) + 40000, 0])
  })
})
