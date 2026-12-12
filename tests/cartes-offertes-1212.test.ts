import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { cardFigures, isGiftResult, packCardAllowance, packCardUntil, packCardsUsed } from '@/lib/carte'
import { CARTE_TEXT } from '@/lib/i18n/carte'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * «بطاقات اللّبنة» مجّانية مع الباك — القطعة الأولى (Saif 12/12/2026: «هو ياخذهم ويعطيهم للي يحب يستعملوه بون تخرجوا
 * باسمه … البنوك لا … تتجدد مع الباك»، ثمّ «إيه، ابدا»). الشريك يعطي بطاقاتو بالاسم من فضاءو.
 */

const read = (p: string) => readFileSync(p, 'utf8')
const TODAY = '2026-12-12'
const MIG = read('supabase/migrations/20270501120000_cartes_offertes_attribution.sql')
const ACTIONS = read('lib/actions/carte.ts')
const PAGE = read('app/[locale]/fournisseur/(portal)/carte/page.tsx')
const ADMIN = read('app/[locale]/admin/cartes/page.tsx')

describe('how many free cards a partner may give', () => {
  it('the running pack decides: 1 / 2 / 4', () => {
    expect(packCardAllowance({ free_cards: 1 }, 'materiaux')).toBe(1)
    expect(packCardAllowance({ free_cards: 2 }, null)).toBe(2)
    expect(packCardAllowance({ free_cards: 4, is_free: false }, 'architecte')).toBe(4)
  })
  it('banks get none (his word), nor the free level, nor no pack', () => {
    expect(packCardAllowance({ free_cards: 4 }, 'banque')).toBe(0)
    expect(packCardAllowance({ free_cards: 4, is_free: true }, 'materiaux')).toBe(0)
    expect(packCardAllowance(null, 'materiaux')).toBe(0)
    expect(packCardAllowance({ free_cards: null }, 'materiaux')).toBe(0)
  })
  it('a cancelled or expired card frees its place', () => {
    const cards = [
      { status: 'active', valid_until: '2027-06-30' },
      { status: 'cancelled', valid_until: '2027-06-30' },
      { status: 'active', valid_until: '2026-12-01' },
    ]
    expect(packCardsUsed(cards, TODAY)).toBe(1)
  })
  it('valid until the running pack ends; no end date → 12 months; never a day already gone', () => {
    expect(packCardUntil('2027-06-30', TODAY)).toBe('2027-06-30')
    expect(packCardUntil(null, TODAY) > '2027-12-01').toBe(true)
    expect(packCardUntil('2026-12-12', TODAY)).toBe('2026-12-13')
    expect(isGiftResult('ok')).toBe(true)
    expect(isGiftResult('full')).toBe(true)
    expect(isGiftResult('nope')).toBe(false)
  })
})

describe('the figures: a free card is neither sold nor money', () => {
  it('counted apart as «gifted»', () => {
    const paid = { status: 'active', paid_on: '2026-12-01', valid_until: '2027-11-30', price_ttc: 50, vat_percent: 19 }
    const gift = { ...paid, price_ttc: 0, source: 'pack' }
    const fig = cardFigures([paid, gift, { ...gift, status: 'cancelled' }], TODAY, null)
    expect(fig.sold).toBe(1)
    expect(fig.gifted).toBe(1)
    expect(fig.ttc).toBe(50)
    // it is still a valid card today
    expect(fig.active).toBe(2)
  })
})

describe('the database', () => {
  it('a free card: price 0 and pay method «pack», only with source «pack»', () => {
    expect(MIG).toContain("check (source in ('paid', 'pack'))")
    expect(MIG).toContain("check (price_ttc > 0 or (source = 'pack' and price_ttc = 0))")
    expect(MIG).toContain("(source = 'pack') = (pay_method = 'pack')")
    expect(MIG).toContain("card_payments_pay_method_check check (pay_method in ('cash', 'pack'))")
  })
  it('the count is checked and the card made under one lock per company', () => {
    expect(MIG).toContain('create or replace function give_pack_card(')
    expect(MIG).toContain("pg_advisory_xact_lock(hashtextextended('give_pack_card:' || p_supplier::text, 0))")
    expect(MIG).toMatch(/if used >= coalesce\(p_max, 0\) then\s+return query select 'full'/)
    expect(MIG).toContain('grant execute on all functions in schema public to service_role;')
  })
})

describe('the partner gives and cancels', () => {
  it('his own company, from his running pack, by name and phone', () => {
    expect(ACTIONS).toContain('export async function givePackCardAction(')
    expect(ACTIONS).toContain("sb().rpc('give_pack_card', {")
    expect(ACTIONS).toContain('p_supplier: session.supplierId,')
    expect(ACTIONS).toContain("const phone = normalizePhone(str(form, 'holder_phone'))")
    expect(ACTIONS).toContain("if (max === 0) redirect(withFlash(back, 'err', 'card_gift_none'))")
  })
  it('the team is told to print it (an existing kind, no new notification type)', () => {
    expect(ACTIONS).toContain("notifyStaffExcept('citizens.requests', 'staff.card_request', { name, company: (supplier?.company_name as string | null) ?? null, event: 'gift' }, `/admin/cartes/${row.card_id}/imprimer`")
  })
  it('cancel only his own active free cards, with a reason', () => {
    expect(ACTIONS).toContain('export async function cancelPackCardAction(')
    expect(ACTIONS).toMatch(/\.eq\('supplier_id', session\.supplierId\)\s+\.eq\('source', 'pack'\)\s+\.eq\('status', 'active'\)/)
  })
  it('his card page shows the section, the form while some are left, and the list', () => {
    expect(PAGE).toContain('id="card-gifts"')
    expect(PAGE).toContain('{allowance > 0 && giftLeft > 0 && (')
    expect(PAGE).toContain('id="card-gift-list"')
    expect(PAGE).toContain("packCardAllowance(runningPack, (row?.trade as string | null) ?? null)")
  })
})

describe('the team sees them', () => {
  it('a «free with packs» list with the company and a print link', () => {
    expect(ADMIN).toContain("const LISTS = ['requests', 'partners', 'refused', 'soon', 'gifts'] as const")
    expect(ADMIN).toContain("cards={allCards.filter((card) => card.source === 'pack')}")
    expect(ADMIN).toContain('/admin/cartes/${card.id}/imprimer')
  })
})

describe('texts', () => {
  it('Arabic and French in step', () => {
    for (const t of [CARTE_TEXT.ar, CARTE_TEXT.fr]) {
      expect(t.gift.title.length).toBeGreaterThan(3)
      expect(t.gift.left).toContain('{left}')
      expect(t.gift.left).toContain('{n}')
      expect(t.figs.soldHint).toContain('{g}')
      expect(t.figs.tabs.gifts.length).toBeGreaterThan(3)
    }
    expect(CARTE_TEXT.ar.gift.title).toBe('بطاقاتي المجّانية')
    for (const d of [ar, fr] as unknown as { msg: Record<string, string>; err: Record<string, string> }[]) {
      for (const key of ['card_gifted', 'card_gift_cancelled']) expect(d.msg[key], key).toBeTruthy()
      for (const key of ['card_gift_full', 'card_gift_none', 'phone_invalid', 'card_name_invalid', 'card_reason_invalid']) expect(d.err[key], key).toBeTruthy()
    }
  })
})
