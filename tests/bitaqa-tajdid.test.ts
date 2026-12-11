import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CARD_RENEW_DAYS, cardFigures, cardRenewable, cardValidUntil, isRenewResult, renewalPeriod, renewOpensOn } from '@/lib/carte'
import { CARTE_TEXT } from '@/lib/i18n/carte'
import { getDict } from '@/lib/i18n'

/**
 * «بطاقة اللّبنة» — التجديد (Saif 11/12/2026: «باهي ابدا بتجديد البطاقة»). نفس البطاقة (نفس الرقم والرمز) تتمدّ عام بعد
 * خلاص كاش؛ كلّ خلاص سطر في card_payments؛ الحريف يطلب من «بطاقتي»، والفريق يجدّد من صفحة البطاقة.
 */

const read = (f: string) => readFileSync(f, 'utf8')
const TODAY = '2026-12-11'

describe('when a card can be renewed', () => {
  it('from 30 days before it ends, and after it ended; never when cancelled', () => {
    expect(CARD_RENEW_DAYS).toBe(30)
    expect(cardRenewable({ status: 'active', valid_until: '2027-01-10' }, TODAY)).toBe(true) // ends in 30 days
    expect(cardRenewable({ status: 'active', valid_until: '2027-01-11' }, TODAY)).toBe(false) // 31 days: not yet
    expect(cardRenewable({ status: 'active', valid_until: '2026-11-30' }, TODAY)).toBe(true) // already ended
    expect(cardRenewable({ status: 'cancelled', valid_until: '2026-12-20' }, TODAY)).toBe(false)
    expect(renewOpensOn('2027-01-11')).toBe('2026-12-12')
  })
})

describe('the new year', () => {
  it('paid before (or on) the last day: starts the day after the old end, no day lost', () => {
    expect(renewalPeriod('2026-12-20', '2026-12-11')).toEqual({ from: '2026-12-21', until: '2027-12-20' })
    expect(renewalPeriod('2026-12-11', '2026-12-11')).toEqual({ from: '2026-12-12', until: '2027-12-11' })
  })

  it('paid after it ended: starts the day of the payment', () => {
    expect(renewalPeriod('2026-11-30', '2026-12-11')).toEqual({ from: '2026-12-11', until: '2027-12-10' })
  })

  it('always 12 months minus a day, like the first year (leap days included)', () => {
    expect(renewalPeriod('2028-02-28', '2028-02-20')).toEqual({ from: '2028-02-29', until: cardValidUntil('2028-02-29') })
    expect(cardValidUntil('2028-02-29')).toBe('2029-02-28')
  })
})

describe('the figures count renewals', () => {
  const card = { status: 'active', paid_on: '2025-12-20', valid_until: '2027-12-19', price_ttc: 50, vat_percent: 19 }
  it('a renewal adds its own money (its own VAT), a cancelled card adds nothing', () => {
    const renewals = [
      { paid_on: '2026-12-05', price_ttc: 50, vat_percent: 19, cancelled: false },
      { paid_on: '2026-12-06', price_ttc: 50, vat_percent: 7, cancelled: false },
      { paid_on: '2026-12-07', price_ttc: 50, vat_percent: 19, cancelled: true },
      { paid_on: '2026-11-07', price_ttc: 50, vat_percent: 19, cancelled: false },
    ]
    const month = cardFigures([card], TODAY, '2026-12-01', renewals)
    // the card itself was sold in 2025: only the two December renewals bring money this month
    expect(month).toMatchObject({ sold: 0, renewed: 2, ttc: 100 })
    expect(month.ht).toBe(88.746) // 42,017 + 46,729
    const all = cardFigures([card], TODAY, null, renewals)
    expect(all).toMatchObject({ sold: 1, renewed: 3, ttc: 200 })
    // without renewals: as before
    expect(cardFigures([card], TODAY, null)).toMatchObject({ sold: 1, renewed: 0, ttc: 50 })
  })
})

describe('the database', () => {
  const sql = read('supabase/migrations/20270427090000_bitaqa_tajdid.sql')

  it('every payment is a row: the first one (backfilled, then by trigger) and each renewal', () => {
    expect(sql).toContain('create table card_payments')
    expect(sql).toContain("kind text not null check (kind in ('first', 'renewal'))")
    expect(sql).toContain('constraint card_payments_period_key unique (card_id, valid_from)')
    expect(sql).toContain("create unique index card_payments_first_idx on card_payments (card_id) where kind = 'first'")
    expect(sql).toMatch(/insert into card_payments \([^)]*\)\s+select id, 'first'/)
    expect(sql).toContain('create trigger cards_first_payment_trg after insert on cards')
    expect(sql).toContain('alter table card_payments enable row level security')
    expect(sql).toContain('on delete restrict')
  })

  it('renewal requests point at the card; renew_card locks the card and checks the period', () => {
    expect(sql).toContain('alter table card_requests add column card_id uuid references cards (id) on delete set null')
    const fn = sql.slice(sql.indexOf('create or replace function renew_card'))
    expect(fn).toContain('for update')
    expect(fn).toContain("return 'same'")
    expect(fn).toContain("return 'cancelled'")
    expect(fn).toContain("if c.valid_until > p_today + 30 then")
    expect(fn).toContain('case when p_paid_on <= c.valid_until then c.valid_until + 1 else p_paid_on end')
    expect(fn).toContain('update cards set valid_until = p_until where id = p_card')
    expect(sql).toContain('revoke execute on all functions in schema public from public, anon, authenticated')
    for (const r of ['ok', 'same', 'cancelled', 'too_early', 'stale']) expect(isRenewResult(r)).toBe(true)
  })
})

describe('the actions', () => {
  const actions = read('lib/actions/carte.ts')
  const body = (name: string) => actions.slice(actions.indexOf(`export async function ${name}`), actions.indexOf('\n}\n', actions.indexOf(`export async function ${name}`)))

  it('the team renews: same permission, one transaction, requests closed, audit, bell', () => {
    const renew = body('renewCardAction')
    expect(renew).toContain("requireStaff(locale, 'citizens.requests')")
    expect(renew).toContain("sb().rpc('renew_card'")
    expect(renew).toContain('renewalPeriod(card.valid_until, paidOn)')
    expect(renew).toContain('getVatRate()')
    expect(renew).toContain("audit(session, 'card.renew', 'card', cardId")
    expect(renew).toContain("event: 'renewed'")
    expect(renew).toContain(".eq('card_id', cardId).neq('status', 'closed')")
  })

  it('the client asks from «my card»; an expired card asked from the request page is renewed, not replaced', () => {
    const ask = body('requestCardRenewalAction')
    expect(ask).toContain('requireCitizen(locale)')
    expect(ask).toContain('cardRenewable(card, today)')
    expect(ask).toContain('card_id: card.id')
    expect(ask).toContain("event: 'renewal'")
    const first = body('requestCardAction')
    expect(first).toContain('card_id: renews')
    // صفحة الطلب: بطاقة وفات ← «بطاقتي» (صندوق التجديد)
    expect(read('app/[locale]/carte-labina/demande/page.tsx')).toContain("if (last && cardRenewable(last, tunisToday())) redirect(`/${locale}/citoyen/carte#bq-renew`)")
  })

  it('texts exist in both languages: flash, audit, bell', () => {
    for (const locale of ['ar', 'fr'] as const) {
      const d = getDict(locale) as unknown as Record<string, Record<string, unknown>>
      for (const code of ['card_renewed', 'card_renewal_requested']) expect((d.msg as Record<string, string>)[code], `${locale} ${code}`).toBeTruthy()
      for (const code of ['card_renew_not_yet', 'card_renew_cancelled', 'card_renew_stale']) expect((d.err as Record<string, string>)[code], `${locale} ${code}`).toBeTruthy()
    }
    for (const f of ['lib/i18n/ar.ts', 'lib/i18n/fr.ts']) {
      const dict = read(f)
      expect(dict, f).toContain("'card.renew':")
      expect(dict, f).toContain('card_renewed:')
      expect(dict, f).toContain('card_renewal_request:')
    }
    const notes = read('lib/notifications.ts')
    expect(notes).toContain("str(p.event) === 'renewed' && k.card_renewed")
    expect(notes).toContain("n.kind === 'staff.card_request' && str(p.event) === 'renewal'")
  })
})

describe('the screens', () => {
  it('admin card page: renew form only when renewable, the payments with their receipts', () => {
    const page = read('app/[locale]/admin/cartes/[id]/page.tsx')
    expect(page).toContain('id="card-renew"')
    expect(page).toContain('renewable && state !== \'cancelled\'')
    expect(page).toContain('id="card-payments"')
    expect(page).toContain('/recu?p=${x.id}')
    expect(page).toContain('r.card_id ? cardById(r.card_id) : cardOfRequest(r.id)')
    expect((page.match(/formatMoney\(/g) ?? []).length).toBe((page.match(/<AmountWords /g) ?? []).length)
  })

  it('the receipt prints the chosen payment', () => {
    const receipt = read('app/[locale]/admin/cartes/[id]/recu/page.tsx')
    expect(receipt).toContain('paymentsOfCard(card.id)')
    expect(receipt).toContain('payment.valid_from')
    expect(receipt).toContain('vat_rate: payment.vat_percent')
  })

  it('«my card»: the renew box on top, the request button only for a cancelled card', () => {
    const mine = read('app/[locale]/citoyen/(espace)/carte/page.tsx')
    expect(mine).toContain('id="bq-renew"')
    expect(mine).toContain('requestCardRenewalAction')
    expect(mine.indexOf('id="bq-renew"')).toBeLessThan(mine.indexOf('className="bqm-grid"'))
    // inside the card branch: the request (now a window, tests/bitaqa-wajiha) only for a cancelled card with no open request
    expect(mine).toContain("const canAsk = (!card || state === 'cancelled') && !open")
    // every amount (formatMoney, and the card price written as a number + DT) has its words
    const amounts = (mine.match(/formatMoney\(/g) ?? []).length + (mine.match(/formatNumber\(CARD_PRICE_TTC\)/g) ?? []).length
    expect(amounts).toBe((mine.match(/<AmountWords /g) ?? []).length)
  })

  it('the card texts, key for key', () => {
    const keys = (o: object): string[] => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? keys(v).map((x) => `${k}.${x}`) : [k]))
    for (const part of ['renew', 'pay', 'mine', 'receipt', 'figs'] as const) expect(keys(CARTE_TEXT.fr[part]).sort(), part).toEqual(keys(CARTE_TEXT.ar[part]).sort())
  })
})
