import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  CARD_NUMBER_RE,
  CARD_STATE_TONE,
  CARD_TOKEN_RE,
  cardState,
  cardValidUntil,
  cardVerifyUrl,
  holderShort,
  parseCancelReason,
  parseHolderName,
  parsePaidOn,
} from '@/lib/carte'
import { orderTotals } from '@/lib/calc'
import { ar } from '@/lib/i18n/ar'
import { CARTE_TEXT } from '@/lib/i18n/carte'
import { fr } from '@/lib/i18n/fr'
import { notificationLine, type NotificationRow } from '@/lib/notifications'
import { qrVersionFor } from '@/lib/qr'
import { SITE_URL } from '@/lib/seo'

/**
 * «بطاقة اللّبنة» — القطعة الثانية (Saif 11/12/2026: «ابدا بالقطعة الثانية»): الفريق يفعّل البطاقة كي يقبض الكاش (رقم،
 * 12 شهر، رمز QR)، يطبعها مع الوصل، ويلغيها كي تكون غلطة؛ الحريف يشوفها في «بطاقتي»؛ الشريك يمسح الرمز ويتثبّت.
 */

const read = (f: string) => readFileSync(f, 'utf8')
const MIGRATION = '20270424090000_bitaqa_cartes.sql'
const kinds = (file: string) => {
  const sql = read(`supabase/migrations/${file}`)
  const i = sql.indexOf('add constraint notifications_kind_check')
  return [...sql.slice(i, sql.indexOf('));', i)).matchAll(/'([^']+)'/g)].map((m) => m[1])
}

describe('the card rules', () => {
  it('valid 12 months from the payment day, the day before the same date next year', () => {
    expect(cardValidUntil('2026-12-11')).toBe('2027-12-10')
    expect(cardValidUntil('2027-01-01')).toBe('2027-12-31')
    expect(cardValidUntil('2028-02-29')).toBe('2029-02-28')
    expect(cardValidUntil('2026-03-01')).toBe('2027-02-28')
  })

  it('the payment day: today when empty, never in the future, 30 days back at most', () => {
    const today = '2026-12-11'
    expect(parsePaidOn('', today)).toBe(today)
    expect(parsePaidOn('2026-12-11', today)).toBe('2026-12-11')
    expect(parsePaidOn('2026-11-11', today)).toBe('2026-11-11')
    expect(parsePaidOn('2026-11-10', today)).toBe('invalid')
    expect(parsePaidOn('2026-12-12', today)).toBe('invalid')
    expect(parsePaidOn('2026-02-30', today)).toBe('invalid')
    expect(parsePaidOn('11/12/2026', today)).toBe('invalid')
  })

  it('the printed name and the cancel reason have bounds', () => {
    expect(parseHolderName('  سامي   بن صالح ')).toBe('سامي بن صالح')
    expect(parseHolderName('س')).toBe('invalid')
    expect(parseHolderName('x'.repeat(61))).toBe('invalid')
    expect(parseCancelReason('غلطة في الحريف')).toBe('غلطة في الحريف')
    expect(parseCancelReason('  ')).toBe('invalid')
    expect(parseCancelReason('x'.repeat(301))).toBe('invalid')
  })

  it('valid through its last day, then expired; a cancelled card stays cancelled', () => {
    expect(cardState({ status: 'active', valid_until: '2027-12-10' }, '2027-12-10')).toBe('active')
    expect(cardState({ status: 'active', valid_until: '2027-12-10' }, '2027-12-11')).toBe('expired')
    expect(cardState({ status: 'cancelled', valid_until: '2027-12-10' }, '2026-12-11')).toBe('cancelled')
    expect(CARD_STATE_TONE).toEqual({ active: 'green', expired: 'gray', cancelled: 'red' })
  })

  it('the verify page shows the first name and one letter of the last name only', () => {
    expect(holderShort('سامي بن صالح')).toBe('سامي ص.')
    expect(holderShort('Sami Ben Salah')).toBe('Sami S.')
    expect(holderShort('مواطن')).toBe('مواطن')
    expect(holderShort('مواطن (تجربة)')).toBe('مواطن ت.')
    expect(holderShort('Sami ---')).toBe('Sami')
  })

  it('the QR holds the verify link: a random token, short enough for a version-4 code on the card', () => {
    const token = Buffer.alloc(12, 7).toString('base64url')
    expect(CARD_TOKEN_RE.test(token)).toBe(true)
    expect(token).toHaveLength(16)
    const url = cardVerifyUrl('ar', token)
    expect(url).toBe(`${SITE_URL}/ar/carte-labina/v/${token}`)
    expect(qrVersionFor(new TextEncoder().encode(url).length)).toBe(4)
    expect(CARD_NUMBER_RE.test('LB-00001')).toBe(true)
    expect(CARD_NUMBER_RE.test('LB-1')).toBe(false)
  })

  it('the receipt splits 50 DT TTC at the VAT of the day, to the millime', () => {
    expect(orderTotals([{ quantity: 1, unit_price: 50 }], { tax_mode: 'TTC', vat_rate: 19 })).toEqual({ lines: 50, ht: 42.017, vat: 7.983, ttc: 50 })
  })
})

describe('the database', () => {
  const sql = read(`supabase/migrations/${MIGRATION}`)

  it('one card row per paid card, numbered LB-, never deleted, kept when the client is purged', () => {
    expect(sql).toContain('create table cards (')
    expect(sql).toContain("default 'LB-' || lpad(nextval('card_number_seq')::text, 5, '0')")
    expect(sql).toContain('request_id uuid unique references card_requests (id) on delete set null')
    expect(sql).toContain('citizen_id uuid references citizens (id) on delete set null')
    expect(sql).toContain("check (pay_method in ('cash'))")
    expect(sql).toContain("check (status in ('active', 'cancelled'))")
    expect(sql).toContain('price_ttc numeric(10, 3) not null')
    expect(sql).toContain('vat_percent numeric(5, 2) not null')
    expect(sql).toContain('alter table cards enable row level security')
    expect(sql).not.toMatch(/delete from|drop table/i)
  })

  it('the bell rule keeps every kind of the card request migration and adds the client one', () => {
    expect(kinds(MIGRATION)).toEqual([...kinds('20270422090000_bitaqa.sql'), 'card_activated'])
  })
})

describe('the actions', () => {
  const actions = read('lib/actions/carte.ts')
  const body = (name: string) => actions.slice(actions.indexOf(`export async function ${name}`), actions.indexOf('\n}\n', actions.indexOf(`export async function ${name}`)))

  it('activation: for who follows requests, after the cash only, once per request, one valid card per client, traced, the bell only', () => {
    const b = body('activateCardAction')
    expect(b).toContain("requireStaff(locale, 'citizens.requests')")
    expect(b).toContain("from('cards').select('id').eq('request_id', id)")
    expect(b).toContain('activeCardOf(req.citizen_id, today)')
    expect(b).toContain("token: randomBytes(12).toString('base64url')")
    expect(b).toContain('price_ttc: CARD_PRICE_TTC')
    expect(b).toContain('vat_percent: vatRate')
    expect(b).toContain("pay_method: 'cash'")
    expect(b).toContain("update({ status: 'closed'")
    expect(b).toContain("audit(session, 'card.activate', 'card'")
    expect(b).toContain("notifyUser(citizen.user_id as string, 'card_activated'")
    expect(actions).not.toMatch(/sendSms|sms\(|emailUser|sendMail|outbox/i)
  })

  it('cancel: a written reason, the row stays, traced', () => {
    const b = body('cancelCardAction')
    expect(b).toContain("requireStaff(locale, 'citizens.requests')")
    expect(b).toContain("parseCancelReason(str(form, 'reason'))")
    expect(b).toContain("status: 'cancelled'")
    expect(b).toContain("audit(session, 'card.cancel', 'card'")
    expect(actions).not.toMatch(/\.delete\(/)
  })

  it('a client with a valid card is sent to «my card», not to a new request', () => {
    // التجديد (11/12/2026): اليوم في متغيّر، والبطاقة اللي وفات تتجدّد
    expect(body('requestCardAction')).toContain('if (await activeCardOf(session.citizenId, today)) redirect(`/${locale}/citoyen/carte`)')
    expect(read('app/[locale]/carte-labina/demande/page.tsx')).toContain('if (await activeCardOf(session.citizenId, tunisToday())) redirect(`/${locale}/citoyen/carte`)')
  })

  it('every code has its words, in both languages', () => {
    for (const code of ['card_activated', 'card_cancelled']) {
      expect((ar.msg as Record<string, string>)[code]).toBeTruthy()
      expect((fr.msg as Record<string, string>)[code]).toBeTruthy()
    }
    for (const code of ['card_name_invalid', 'card_paid_on_invalid', 'card_already_active', 'card_reason_invalid']) {
      expect((ar.err as Record<string, string>)[code]).toBeTruthy()
      expect((fr.err as Record<string, string>)[code]).toBeTruthy()
    }
    for (const action of ['card.activate', 'card.cancel']) {
      expect((ar.journal.actions as Record<string, string>)[action]).toBeTruthy()
      expect((fr.journal.actions as Record<string, string>)[action]).toBeTruthy()
    }
    expect((ar.journal.entities as Record<string, string>).card).toBeTruthy()
    expect((fr.journal.entities as Record<string, string>).card).toBeTruthy()
  })

  it('the client bell: one line with the number, opens «my card»', () => {
    const row: NotificationRow = { id: 1, kind: 'card_activated', request_id: null, payload: { number: 'LB-00001', until: '2027-12-10' }, link: '/citoyen/carte', read_at: null, created_at: '2026-12-11T08:00:00Z' }
    expect(notificationLine(row, ar, 'ar').text).toContain('بطاقة اللَّبنة متاعك تفعّلت')
    expect(notificationLine(row, ar, 'ar').text).toContain('LB-00001')
    expect(notificationLine(row, fr, 'fr').text).toContain('carte Al Labina')
    expect(notificationLine(row, ar, 'ar').href).toContain('/citoyen/carte')
  })
})

describe('the screens', () => {
  it('«my card» is in the client menu (in «my account» on a phone), read by the session only', () => {
    const layout = read('app/[locale]/citoyen/(espace)/layout.tsx')
    expect(layout).toContain('href: `${base}/carte`')
    expect(layout).toContain('activeCardOf(session.citizenId, tunisToday())')
    const page = read('app/[locale]/citoyen/(espace)/carte/page.tsx')
    expect(page).toContain('requireCitizen(locale)')
    expect(page).toContain('latestCardOf(session.citizenId, today)')
    // no card id from the address: the session's own file only
    expect(page).not.toMatch(/sp\.(id|card|number)|locale: string; id/)
  })

  it('the verify page: no index, no full name, no phone', () => {
    const page = read('app/[locale]/carte-labina/v/[token]/page.tsx')
    expect(page).toContain('...NOINDEX')
    expect(page).toContain('holderShort(card.holder_name)')
    expect(page).toContain('CARD_TOKEN_RE.test(token)')
    expect(page).not.toMatch(/phone|\{card\.holder_name\}/)
  })

  it('the admin request page activates, shows the card, prints it and its receipt, and cancels', () => {
    const page = read('app/[locale]/admin/cartes/[id]/page.tsx')
    expect(page).toContain('action={activateCardAction}')
    expect(page).toContain('action={cancelCardAction}')
    // التجديد: الطباعة من صفحة البطاقة (طلبها الأوّل)، حتّى من طلب تجديد
    expect(page).toContain('`${cardBase}/imprimer`')
    expect(page).toContain('`${cardBase}/recu`')
    for (const f of ['app/[locale]/admin/cartes/[id]/imprimer/page.tsx', 'app/[locale]/admin/cartes/[id]/recu/page.tsx']) {
      expect(read(f)).toContain("requireStaff(locale, 'citizens.requests')")
    }
  })

  it('the printed card is the size of a bank card', () => {
    const css = read('styles/carte-face.css')
    expect(css).toContain('aspect-ratio: 85.6 / 54')
    expect(css).toContain('width: 85.6mm')
  })

  it('Arabic and French have the same new keys', () => {
    for (const part of ['face', 'receipt', 'mine', 'verify'] as const) {
      expect(Object.keys(CARTE_TEXT.fr[part]).sort()).toEqual(Object.keys(CARTE_TEXT.ar[part]).sort())
    }
    expect(Object.keys(CARTE_TEXT.fr.admin.act).sort()).toEqual(Object.keys(CARTE_TEXT.ar.admin.act).sort())
    expect(Object.keys(CARTE_TEXT.fr.admin.card).sort()).toEqual(Object.keys(CARTE_TEXT.ar.admin.card).sort())
  })
})
