import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CARD_USE_TONE, cardUseSplit, isCardUseDecision, parseCardUseAmount, savedTotal } from '@/lib/carte'
import { citizenNext, isCardVerifyPath } from '@/lib/form'
import { ar } from '@/lib/i18n/ar'
import { CARTE_TEXT } from '@/lib/i18n/carte'
import { fr } from '@/lib/i18n/fr'
import { notificationLine, type NotificationRow } from '@/lib/notifications'

/**
 * «بطاقة اللّبنة» — القطعة الثالثة (Saif 11/12/2026: «باهي ابدا بالقطعة الثالثة»): الشريك يمسح رمز البطاقة ويسجّل
 * الشراء (المبلغ قبل التخفيض، النسبة متاعو)، الحريف يأكّد ولّا يقول «موش أنا»، وعدّاد «وفّرت حتّى توّا» يحسب المأكّد.
 */

const read = (f: string) => readFileSync(f, 'utf8')
const MIGRATION = '20270425090000_bitaqa_achats.sql'
const kinds = (file: string) => {
  const sql = read(`supabase/migrations/${file}`)
  const i = sql.indexOf('add constraint notifications_kind_check')
  return [...sql.slice(i, sql.indexOf('));', i)).matchAll(/'([^']+)'/g)].map((m) => m[1])
}
const NNBSP = ' '

describe('the purchase rules', () => {
  it('reads the amount the partner types: thousands by a space, millimes after a comma or a dot, Arabic digits', () => {
    expect(parseCardUseAmount('1250')).toBe(1250)
    expect(parseCardUseAmount('1 250,500')).toBe(1250.5)
    expect(parseCardUseAmount(`1${NNBSP}250,5`)).toBe(1250.5)
    expect(parseCardUseAmount('1250.5')).toBe(1250.5)
    expect(parseCardUseAmount('١٢٥٠')).toBe(1250)
    expect(parseCardUseAmount('١٢٥٠٫٥')).toBe(1250.5)
    expect(parseCardUseAmount('9999999')).toBe(9_999_999)
  })

  it('refuses what is unclear or out of bounds', () => {
    for (const bad of ['', ' ', 'abc', '0', '0,999', '10000000', '1.250,500', '12,3456', '-5', '1e3', '12,5,0']) expect(parseCardUseAmount(bad), bad).toBe('invalid')
  })

  it('the saving is the amount times the partner rate, to the millime; the client pays the rest', () => {
    expect(cardUseSplit(1250.5, 10)).toEqual({ amount: 1250.5, saving: 125.05, toPay: 1125.45 })
    expect(cardUseSplit(100, 7.5)).toEqual({ amount: 100, saving: 7.5, toPay: 92.5 })
    // 33,333 × 12,5 % = 4,166625 ← 4,167
    expect(cardUseSplit(33.333, 12.5)).toEqual({ amount: 33.333, saving: 4.167, toPay: 29.166 })
    expect(cardUseSplit(1, 50)).toEqual({ amount: 1, saving: 0.5, toPay: 0.5 })
  })

  it('the counter adds the confirmed purchases only, in millimes', () => {
    const uses = [
      { status: 'confirmed', saving: 0.1 },
      { status: 'confirmed', saving: 0.2 },
      { status: 'pending', saving: 50 },
      { status: 'refused', saving: 70 },
    ]
    expect(savedTotal(uses)).toBe(0.3)
    expect(savedTotal([])).toBe(0)
  })

  it('two answers only, and a colour for each state', () => {
    expect(isCardUseDecision('confirmed')).toBe(true)
    expect(isCardUseDecision('refused')).toBe(true)
    expect(isCardUseDecision('pending')).toBe(false)
    expect(isCardUseDecision('')).toBe(false)
    expect(CARD_USE_TONE).toEqual({ pending: 'gold', confirmed: 'green', refused: 'red' })
  })
})

describe('back to the card after the login', () => {
  it('only the verify page of a card, in the same language, with no query', () => {
    expect(isCardVerifyPath('/ar/carte-labina/v/yGDBcCAaxqKaoFMk', 'ar')).toBe(true)
    expect(isCardVerifyPath('/fr/carte-labina/v/yGDBcCAaxqKaoFMk', 'fr')).toBe(true)
    for (const bad of ['/fr/carte-labina/v/yGDBcCAaxqKaoFMk', '/ar/carte-labina/v/short', '/ar/carte-labina/v/yGDBcCAaxqKaoFMk?x=1', '/ar/carte-labina/v/yGDBcCAaxqKaoFMk/x', '//evil.example/ar/carte-labina/v/yGDBcCAaxqKaoFMk', '/ar/carte-labina'])
      expect(isCardVerifyPath(bad, 'ar'), bad).toBe(false)
    expect(citizenNext('/ar/carte-labina/v/yGDBcCAaxqKaoFMk', 'ar')).toBe('/ar/carte-labina/v/yGDBcCAaxqKaoFMk')
    expect(citizenNext('/ar/carte-labina/v/x', 'ar')).toBe('/ar/citoyen')
  })

  it('a company account comes back to the card, any other wish still goes to its space', () => {
    const auth = read('lib/actions/auth.ts')
    const branch = auth.slice(auth.indexOf(": profile.kind === 'supplier'"), auth.indexOf(': citizenNext(asked, locale)'))
    expect(branch).toContain('isCardVerifyPath(asked, locale)')
    expect(branch.replace(/\s+/g, ' ')).toContain('isCardVerifyPath(asked, locale) ? asked : `/${locale}/fournisseur`')
  })
})

describe('the database', () => {
  const sql = read(`supabase/migrations/${MIGRATION}`)

  it('one new table, nothing deleted, the company name and rate kept as they were that day', () => {
    expect(sql).toContain('create table card_uses (')
    expect(sql).toContain('card_id uuid not null references cards (id) on delete restrict')
    expect(sql).toContain('supplier_id uuid references suppliers (id) on delete set null')
    expect(sql).toContain('supplier_name text not null')
    expect(sql).toContain('discount_percent numeric(4, 1) not null check (discount_percent between 1 and 50)')
    expect(sql).toContain('saving numeric(12, 3) not null check (saving >= 0 and saving < amount)')
    expect(sql).toContain("status text not null default 'pending' check (status in ('pending', 'confirmed', 'refused'))")
    expect(sql).toContain("check ((status = 'pending') = (decided_at is null))")
    expect(sql).toContain('alter table card_uses enable row level security')
    expect(sql).not.toMatch(/\bdrop table\b|\bdelete from\b|\btruncate\b/i)
    // tests/parametres.test.ts: no migration after the VAT one may name that column
    expect(sql).not.toContain('vat_rate')
  })

  it('the bell kinds: the card list of slice 2 plus three, and «not me» goes to whoever follows the requests', () => {
    expect(kinds(MIGRATION)).toEqual([...kinds('20270424090000_bitaqa_cartes.sql'), 'card_use', 'card_use_decided', 'staff.card_use_refused'])
    expect(sql).toContain("insert into notification_routes (kind, permission_code) values ('staff.card_use_refused', 'citizens.requests')")
    expect(sql).toContain('revoke all on all tables in schema public from anon, authenticated;')
  })
})

describe('the actions', () => {
  const actions = read('lib/actions/carte.ts')
  const record = actions.slice(actions.indexOf('export async function recordCardUseAction'), actions.indexOf('export async function decideCardUseAction'))
  const decide = actions.slice(actions.indexOf('export async function decideCardUseAction'))

  it('the partner records: an active company with a rate, a card valid today, never his own card', () => {
    expect(record).toContain('await requireSupplier(locale)')
    expect(record).toContain("session.supplierStatus !== 'active'")
    expect(record).toContain("'card_use_no_discount'")
    expect(record).toContain("cardState(card, tunisToday()) !== 'active'")
    expect(record).toContain('card.citizen_id === session.citizenId')
    expect(record).toContain('cardUseSplit(amount, discount)')
    // the rate comes from the company file, never from the form
    expect(record).not.toMatch(/str\(form, '(discount|card_discount|saving)'\)/)
    // two presses within two minutes = one line
    expect(record).toContain('CARD_USE_REPEAT_SECONDS')
    expect(record).toContain("notifyUser(citizen.user_id as string, 'card_use'")
    expect(record).toContain("audit(session, 'card.use_record'")
    expect(record).not.toMatch(/sendSms|sendEmail|queueEmail/)
  })

  it('the client answers: his own card only, a pending purchase only, once', () => {
    expect(decide).toContain('await requireCitizen(locale)')
    expect(decide).toContain('card.citizen_id !== session.citizenId')
    expect(decide).toContain(".eq('status', 'pending')")
    expect(decide).toContain("'card_use_decided'")
    expect(decide).toContain("notifyStaffExcept('citizens.requests', 'staff.card_use_refused'")
    expect(decide).not.toMatch(/\.delete\(/)
  })

  it('the messages exist in both languages', () => {
    for (const d of [ar, fr]) {
      for (const code of ['card_use_recorded', 'card_use_confirmed', 'card_use_refused']) expect((d.msg as Record<string, string>)[code], code).toBeTruthy()
      for (const code of ['card_use_amount_invalid', 'card_use_card_invalid', 'card_use_no_discount', 'card_use_not_allowed', 'card_use_own']) expect((d.err as Record<string, string>)[code], code).toBeTruthy()
      for (const action of ['card.use_record', 'card.use_confirm', 'card.use_refuse']) expect((d.journal.actions as Record<string, string>)[action], action).toBeTruthy()
      expect((d.journal.entities as Record<string, string>).card_use).toBeTruthy()
    }
    // the thousands in the amount hint never break nor flip
    expect(ar.err.card_use_amount_invalid).toContain(`9${NNBSP}999${NNBSP}999`)
    expect(fr.err.card_use_amount_invalid).toContain(`9${NNBSP}999${NNBSP}999`)
  })
})

describe('the bell', () => {
  const row = (kind: string, payload: NotificationRow['payload'], link: string | null): NotificationRow => ({ id: 1, kind, request_id: null, payload, link, read_at: null, created_at: '2026-12-11T08:00:00Z' })

  it('the client: a purchase waits, with the company name, opens «my card»', () => {
    const n = row('card_use', { name: 'مواد البناء صفاقس', amount: 1250.5, saving: 125.05 }, '/citoyen/carte')
    expect(notificationLine(n, ar, 'ar').text).toBe('شراء ببطاقة اللَّبنة يستنّى تأكيدك: مواد البناء صفاقس')
    expect(notificationLine(n, fr, 'fr').text).toContain('attend votre confirmation')
    expect(notificationLine(n, ar, 'ar').href).toBe('/ar/citoyen/carte')
  })

  it('the partner: the answer picks the sentence, the card number after it', () => {
    const yes = row('card_use_decided', { event: 'confirmed', number: 'LB-00001', amount: 100 }, '/fournisseur/carte#card-uses')
    const no = row('card_use_decided', { event: 'refused', number: 'LB-00001', amount: 100 }, null)
    expect(notificationLine(yes, ar, 'ar').text).toContain('الحريف أكّد الشراء')
    expect(notificationLine(yes, ar, 'ar').text).toContain('LB-00001')
    expect(notificationLine(no, ar, 'ar').text).toContain('موش متاعو')
    expect(notificationLine(no, fr, 'fr').text).toContain('n’est pas le sien')
    expect(notificationLine(no, ar, 'ar').href).toBe('/ar/fournisseur/carte')
  })

  it('the team: «not me», with the company name', () => {
    const n = row('staff.card_use_refused', { name: 'مواد البناء صفاقس', number: 'LB-00001' }, '/admin/cartes/x#card-uses')
    expect(notificationLine(n, ar, 'ar').text).toContain('موش أنا')
    expect(notificationLine(n, ar, 'ar').text).toContain('مواد البناء صفاقس')
  })
})

describe('the screens', () => {
  it('the verify page: the form for a partner, the result on top, a login link back to the same card', () => {
    const page = read('app/[locale]/carte-labina/v/[token]/page.tsx')
    expect(page).toContain('action={recordCardUseAction}')
    expect(page).toContain('id="bq-use-done"')
    expect(page.indexOf('id="bq-use-done"')).toBeLessThan(page.indexOf('id="bq-verify-t"'))
    expect(page).toContain('connexion?next=${encodeURIComponent(here)}')
    expect(page).toContain('holderShort(card.holder_name)')
    // every amount with its words
    expect((page.match(/formatMoney\(/g) ?? []).length).toBe((page.match(/<AmountWords /g) ?? []).length)
  })

  it('«my card»: the purchases waiting on top, the counter and the list under the card', () => {
    const page = read('app/[locale]/citoyen/(espace)/carte/page.tsx')
    expect(page).toContain('action={decideCardUseAction}')
    expect(page).toContain('value="confirmed"')
    expect(page).toContain('value="refused"')
    expect(page.indexOf('id="bq-pending"')).toBeLessThan(page.indexOf('<CardFront'))
    expect(page.indexOf('id="bq-uses"')).toBeGreaterThan(page.indexOf('<CardFront'))
    expect(page).toContain('savedTotal(uses)')
    // every amount (formatMoney, and the card price written as a number + DT) has its words
    expect((page.match(/formatMoney\(/g) ?? []).length + (page.match(/formatNumber\(CARD_PRICE_TTC\)/g) ?? []).length).toBe((page.match(/<AmountWords /g) ?? []).length)
  })

  it('the partner tab and the admin card page list the purchases, the partner sees the short name only', () => {
    const partner = read('app/[locale]/fournisseur/(portal)/carte/page.tsx')
    expect(partner).toContain('id="card-uses"')
    expect(partner).toContain('holderShort(x.holder_name)')
    expect(partner).not.toContain('{x.holder_name}')
    const admin = read('app/[locale]/admin/cartes/[id]/page.tsx')
    expect(admin).toContain('id="card-uses"')
    expect(admin).toContain('usesOfCard(card.id)')
  })

  it('the texts exist in both languages, key for key', () => {
    for (const part of ['use', 'uses'] as const) expect(Object.keys(CARTE_TEXT.fr[part]).sort()).toEqual(Object.keys(CARTE_TEXT.ar[part]).sort())
  })
})
