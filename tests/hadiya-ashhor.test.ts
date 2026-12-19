import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { getDict } from '@/lib/i18n'
import { GIFT_MONTHS_DEFAULT, GIFT_MONTHS_MAX, monthsLabel, periodPlan, proposedStarts } from '@/lib/partners'

// Saif 19/12/2026, on Ileys Massmoudi's file: «نكتب له شهر ويعطيني 2029 … ما فهمتهاش» and «اعطيني بوطون خالص نعطيه 3
// شهور بلاش … من غير ما نخرج له فاكتور». Then «سجل و انشر» on the plan «a gift on a real pack».
const read = (p: string) => readFileSync(p, 'utf8')
const TODAY = '2026-12-19'
const pack = (code: string, monthly_price: number) => ({ code, monthly_price, price_on_request: false, is_free: false })
const ESS = pack('essentiel', 99)
const PRO = pack('pro', 199)
const PREMIUM = pack('premium', 299)
// his screen: Essentiel for a year (running), Pro for a year queued after it, the trial cancelled
const ILEYS = [
  { pack_code: 'essentiel', status: 'active', starts_on: '2026-12-19', ends_on: '2027-12-19' },
  { pack_code: 'pro', status: 'active', starts_on: '2027-12-19', ends_on: '2028-12-19' },
  { pack_code: 'essai', status: 'cancelled', starts_on: '2026-12-19', ends_on: '2027-03-19' },
]

describe('«2029»: the period and its reason, said before the press', () => {
  it('one month of the running pack waits for the last pack bought, and says which', () => {
    const plan = periodPlan(TODAY, '2028-12-19', 1, 'essentiel', ILEYS)
    expect(plan).toEqual({ end: '2029-01-19', replaces: null, waitsFor: { code: 'pro', endsOn: '2028-12-19' }, overlaps: false })
  })
  it('a bigger pack today replaces the running one; the queued Pro is in its way', () => {
    expect(periodPlan(TODAY, TODAY, 1, 'premium', ILEYS)).toMatchObject({ replaces: 'essentiel', overlaps: false })
    expect(periodPlan(TODAY, TODAY, 12, 'premium', ILEYS)).toMatchObject({ replaces: 'essentiel', overlaps: false }) // ends the day Pro starts
    expect(periodPlan(TODAY, TODAY, 24, 'premium', ILEYS)).toMatchObject({ replaces: 'essentiel', overlaps: true })
  })
  it('the same pack today falls on itself (a renewal never replaces)', () => {
    expect(periodPlan(TODAY, TODAY, 1, 'essentiel', ILEYS)).toMatchObject({ replaces: null, overlaps: true })
  })
  it('a new company: today, nothing replaced, nothing waited for', () => {
    expect(periodPlan(TODAY, TODAY, 3, 'essentiel', [])).toEqual({ end: '2027-03-19', replaces: null, waitsFor: null, overlaps: false })
  })
  it('cancelled packs count for nothing', () => {
    expect(periodPlan(TODAY, TODAY, 3, 'essentiel', [ILEYS[2]]).overlaps).toBe(false)
  })
})

describe('the start follows the pack picked', () => {
  it('each pack its own start: an upgrade today, the same or smaller pack after the last one bought', () => {
    const starts = proposedStarts(TODAY, '2028-12-19', [ESS, PRO, PREMIUM], ESS)
    expect(starts).toEqual({ essentiel: '2028-12-19', pro: TODAY, premium: TODAY })
  })
  it('nothing running: every pack today', () => {
    expect(proposedStarts(TODAY, undefined, [ESS, PRO], null)).toEqual({ essentiel: TODAY, pro: TODAY })
  })
  it('the form recomputes the start on a pack change and prints the plan', () => {
    const form = read('components/admin/areas/partners/PackSubscribeForm.tsx')
    expect(form).toContain('setStart(startOf(e.target.value))')
    expect(form).toContain("line(months + (welcome[code] ?? 0), 'sub-period')")
    expect(form).toContain("line(giftMonths, 'gift-period')")
    expect(form).toContain('w.overlaps')
    expect(form).toContain('w.waitsFor')
  })
})

describe('«3 شهور بلاش»: a real pack, no invoice', () => {
  it('3 proposed, 12 at most, the Arabic count words', () => {
    expect(GIFT_MONTHS_DEFAULT).toBe(3)
    expect(GIFT_MONTHS_MAX).toBe(12)
    expect(monthsLabel('ar', 1)).toBe('شهر')
    expect(monthsLabel('ar', 2)).toBe('شهرين')
    expect(monthsLabel('ar', 3)).toBe('3 شهور')
    expect(monthsLabel('ar', 12)).toBe('12 شهر')
    expect(monthsLabel('fr', 3)).toBe('3 mois')
  })
  it('the button sits in the same form: same pack and start, its own months, its own action', () => {
    const form = read('components/admin/areas/partners/PackSubscribeForm.tsx')
    expect(form).toContain('formAction={gift}')
    expect(form).toContain('name="gift_months"')
    expect(read('components/PartnerPackCard.tsx')).toContain('gift={giftPartnerMonthsAction}')
  })
  it('the action: the subscribe right, the upgrade rule, no invoice, audited, back to the pack panel', () => {
    const src = read('lib/actions/partners.ts')
    const at = src.indexOf('export async function giftPartnerMonthsAction')
    const body = src.slice(at, src.indexOf('\n}\n', at))
    expect(body).toContain("requireStaff(locale, 'suppliers.subscribe')")
    expect(body).toContain("whole(form, 'gift_months', 1, GIFT_MONTHS_MAX)")
    expect(body).toContain('makeRoom(supplierId, pack, start, actor.userId)')
    expect(body).toContain("rpc('gift_partner_months'")
    expect(body).toContain('await room.undo()')
    expect(body).toContain("audit(actor, 'pack.gift'")
    expect(body).not.toContain('emailPackSubscribed')
    expect(body).not.toContain('pack_invoices')
    expect(body).toContain("redirect(withFlash(page, 'ok', 'pack_gifted'))")
  })
  it('the database: the flag, a price of 0, the same checks as a paid pack, no invoice row', () => {
    const sql = read('supabase/migrations/20270508090000_hadiya_ashhor.sql')
    expect(sql).toContain('add column if not exists is_gift boolean not null default false')
    expect(sql).toContain('check (not is_gift or monthly_price = 0)')
    expect(sql).toContain("raise exception 'subscription overlaps a running one'")
    expect(sql).toContain("raise exception 'partner must be active'")
    expect(sql).toContain("raise exception 'pack not offered to this trade'")
    expect(sql).toContain('p_months > 12')
    expect(sql).not.toMatch(/insert into pack_invoices/)
  })
  it('the table tags a gift, the subscriptions query reads the flag', () => {
    expect(read('components/PartnerPackCard.tsx')).toContain('{s.is_gift && <span className="ms-2 text-xs font-semibold text-gold">{p.giftPill}</span>}')
    expect(read('lib/partner-queries.ts')).toContain('created_at, is_gift')
  })
  it('the words, in both languages', () => {
    for (const lang of ['ar', 'fr'] as const) {
      const d = getDict(lang)
      expect(d.partners.periodLine).toContain('{from}')
      expect(d.partners.periodLine).toContain('{to}')
      expect(d.partners.waitsFor).toContain('{pack}')
      expect(d.partners.waitsFor).toContain('{date}')
      expect(d.partners.giftButton).toContain('{months}')
      expect(d.partners.giftPill.length).toBeGreaterThan(3)
      expect(d.msg.pack_gifted.length).toBeGreaterThan(10)
    }
  })
})
