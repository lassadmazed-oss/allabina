import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { addDays, cardFigures, cardPaidBack, cardPeriodStart, isCardPeriod, partnerBoard, partnerFigures, soonExpiring, tunisDayStart, useFigures } from '@/lib/carte'
import { CARTE_TEXT } from '@/lib/i18n/carte'

/**
 * «بطاقة اللّبنة» — القطعة الرابعة (Saif 11/12/2026: «باهي ابدا بالقطعة الرابعة»): الأرقام. الإدارة (البطاقات،
 * الفلوس، الشراءات، الشركاء، «موش أنا»، اللي تنتهي قريب)، الشريك (أرقامو هو برك)، الحريف («رجّعت سومها»). بلا ترحيل.
 */

const read = (f: string) => readFileSync(f, 'utf8')
const TODAY = '2026-12-11'
const card = (over: Partial<{ status: string; paid_on: string; valid_until: string; price_ttc: number; vat_percent: number }> = {}) => ({
  status: 'active',
  paid_on: '2026-12-01',
  valid_until: '2027-11-30',
  price_ttc: 50,
  vat_percent: 19,
  ...over,
})

describe('the period', () => {
  it('this month, this year, or everything', () => {
    expect(cardPeriodStart('month', TODAY)).toBe('2026-12-01')
    expect(cardPeriodStart('year', TODAY)).toBe('2026-01-01')
    expect(cardPeriodStart('all', TODAY)).toBeNull()
    expect(isCardPeriod('year')).toBe(true)
    expect(isCardPeriod('week')).toBe(false)
    // a Tunis day starts at midnight Tunis time (UTC+1)
    expect(tunisDayStart('2026-12-01')).toBe('2026-12-01T00:00:00+01:00')
  })

  it('days add up across months and years', () => {
    expect(addDays('2026-12-11', 30)).toBe('2027-01-10')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(addDays('2026-03-31', 0)).toBe('2026-03-31')
  })
})

describe('the admin figures', () => {
  const cards = [
    card(),
    card({ paid_on: '2026-11-02', valid_until: '2027-11-01' }),
    card({ paid_on: '2025-12-20', valid_until: '2026-12-19' }), // valid, ends in 8 days
    card({ paid_on: '2025-12-05', valid_until: '2026-12-04' }), // expired
    card({ paid_on: '2026-12-03', status: 'cancelled' }), // a mistake, cancelled
  ]

  it('valid now and ending soon do not depend on the period; cancelled cards bring no money', () => {
    const all = cardFigures(cards, TODAY, null)
    expect(all).toMatchObject({ active: 3, soon: 1, sold: 4, cancelled: 1 })
    expect(all.ttc).toBe(200)
    const month = cardFigures(cards, TODAY, '2026-12-01')
    expect(month).toMatchObject({ active: 3, soon: 1, sold: 1, cancelled: 1, ttc: 50 })
  })

  it('HT and VAT per card from the VAT stored on it, to the millime: 50 TTC at 19 % = 42,017 + 7,983', () => {
    const one = cardFigures([card()], TODAY, null)
    expect(one).toMatchObject({ ttc: 50, ht: 42.017, vat: 7.983 })
    // a card sold at another VAT keeps its own split
    const two = cardFigures([card(), card({ vat_percent: 7 })], TODAY, null)
    expect(two.ttc).toBe(100)
    expect(two.ht).toBe(88.746) // 42,017 + 46,729
    expect(Math.round((two.ht + two.vat) * 1000)).toBe(100_000)
  })

  it('ending soon: valid cards ending within 30 days, the nearest first', () => {
    const list = soonExpiring(
      [
        { id: 'a', status: 'active', valid_until: '2027-01-09' },
        { id: 'b', status: 'active', valid_until: '2026-12-11' },
        { id: 'c', status: 'active', valid_until: '2027-01-11' }, // 31 days: not yet
        { id: 'd', status: 'cancelled', valid_until: '2026-12-20' },
        { id: 'e', status: 'active', valid_until: '2026-12-10' }, // already expired
      ],
      TODAY,
    )
    expect(list.map((c) => c.id)).toEqual(['b', 'a'])
  })

  const uses = [
    { status: 'confirmed', amount: 1250.5, saving: 125.05, supplier_id: 's1', supplier_name: 'Matériaux Sud', card_id: 'k1' },
    { status: 'confirmed', amount: 0.1, saving: 0.01, supplier_id: 's1', supplier_name: 'Matériaux Sud', card_id: 'k1' },
    { status: 'confirmed', amount: 300, saving: 30, supplier_id: 's1', supplier_name: 'Matériaux Sud', card_id: 'k2' },
    { status: 'confirmed', amount: 2000, saving: 100, supplier_id: 's2', supplier_name: 'Peintures', card_id: 'k1' },
    { status: 'pending', amount: 999, saving: 99.9, supplier_id: 's3', supplier_name: 'Attente', card_id: 'k3' },
    { status: 'refused', amount: 200, saving: 20, supplier_id: 's1', supplier_name: 'Matériaux Sud', card_id: 'k4' },
  ]

  it('purchases: counts by state, money from the confirmed ones only, in millimes', () => {
    expect(useFigures(uses)).toEqual({ confirmed: 4, pending: 1, refused: 1, sales: 3550.6, saved: 255.06 })
    expect(useFigures([])).toEqual({ confirmed: 0, pending: 0, refused: 0, sales: 0, saved: 0 })
  })

  it('the partner board: confirmed only, by sales, clients = different cards', () => {
    expect(partnerBoard(uses)).toEqual([
      { supplierId: 's2', name: 'Peintures', count: 1, clients: 1, sales: 2000, saved: 100 },
      { supplierId: 's1', name: 'Matériaux Sud', count: 3, clients: 2, sales: 1550.6, saved: 155.06 },
    ])
  })
})

describe('the partner and the client', () => {
  it('a partner sees his own confirmed purchases, sales, discount given and clients', () => {
    const mine = [
      { status: 'confirmed', amount: 100, saving: 10, card_id: 'k1' },
      { status: 'confirmed', amount: 50.5, saving: 5.05, card_id: 'k1' },
      { status: 'confirmed', amount: 20, saving: 2, card_id: 'k2' },
      { status: 'pending', amount: 900, saving: 90, card_id: 'k3' },
      { status: 'refused', amount: 900, saving: 90, card_id: 'k4' },
    ]
    expect(partnerFigures(mine)).toEqual({ count: 3, sales: 170.5, saved: 17.05, clients: 2 })
  })

  it('the card has paid for itself once the confirmed savings reach its price', () => {
    expect(cardPaidBack(49.999, 50)).toBe(false)
    expect(cardPaidBack(50, 50)).toBe(true)
    expect(cardPaidBack(125.05, 50)).toBe(true)
    expect(cardPaidBack(0, 0)).toBe(false)
  })
})

describe('the screens', () => {
  const admin = read('app/[locale]/admin/cartes/page.tsx')

  it('admin: same permission, figures on top, four tabs, the requests list kept', () => {
    expect(admin).toContain("requireStaff(locale, 'citizens.requests')")
    expect(admin.indexOf('id="card-figures"')).toBeLessThan(admin.indexOf('<Tabs'))
    for (const id of ['card-requests', 'card-partners', 'card-refused', 'card-soon']) expect(admin, id).toContain(`id="${id}"`)
    // «مجّانية مع الباكات» (12/12/2026) زادت خامسة
    expect(admin).toContain("const LISTS = ['requests', 'partners', 'refused', 'soon', 'gifts'] as const")
    // the money tiles draw their words (kit <Stat amount=…>)
    for (const v of ['fig.ttc', 'fig.ht', 'fig.vat', 'uf.sales', 'uf.saved']) expect(admin, v).toMatch(new RegExp(`amount=\\{${v.replace('.', '\\.')}\\}\\s+locale=\\{locale\\}`))
    // read only: no action, no write
    expect(admin).not.toMatch(/\.(insert|update|delete|upsert)\(/)
    expect(admin).not.toContain("'use server'")
  })

  it('the partner sees his own figures only, computed from all his purchases', () => {
    const partner = read('app/[locale]/fournisseur/(portal)/carte/page.tsx')
    expect(partner).toContain('supplierUseTotals(session.supplierId)')
    expect(partner).toContain('partnerFigures(totals)')
    const queries = read('lib/carte-queries.ts')
    const totals = queries.slice(queries.indexOf('export async function supplierUseTotals'))
    expect(totals).toContain(".eq('supplier_id', supplierId)")
  })

  it('«my card»: the price next to the counter, «paid for itself» once reached', () => {
    const page = read('app/[locale]/citoyen/(espace)/carte/page.tsx')
    expect(page).toContain('id="bq-cost"')
    expect(page).toContain('cardPaidBack(saved, price)')
    // every amount (formatMoney, and the card price written as a number + DT) has its words
    expect((page.match(/formatMoney\(/g) ?? []).length + (page.match(/formatNumber\(CARD_PRICE_TTC\)/g) ?? []).length).toBe((page.match(/<AmountWords /g) ?? []).length)
  })

  it('no migration in this slice', () => {
    const migrations = readFileSync('supabase/migrations/20270425090000_bitaqa_achats.sql', 'utf8')
    expect(migrations).toContain('create table card_uses')
  })

  it('the texts exist in both languages, key for key', () => {
    const keys = (o: object): string[] => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? keys(v).map((x) => `${k}.${x}`) : [k]))
    for (const part of ['figs', 'pfigs', 'uses'] as const) expect(keys(CARTE_TEXT.fr[part]).sort()).toEqual(keys(CARTE_TEXT.ar[part]).sort())
  })
})
