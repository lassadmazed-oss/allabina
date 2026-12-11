import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CARD_MONTHS, CARD_PRICE_TTC, CARD_STATUSES, byDiscount, cardDiscountLabel, cardDiscountOf, cardTermsIn, isCardStatus, isOpenCardRequest, parseCardDiscount, parseCardTerms } from '@/lib/carte'
import { citizenNext } from '@/lib/form'
import { fillText } from '@/lib/format'
import { ar } from '@/lib/i18n/ar'
import { CARTE_TEXT } from '@/lib/i18n/carte'
import { fr } from '@/lib/i18n/fr'
import { notificationLine, type NotificationRow } from '@/lib/notifications'
import { PUBLIC_SECTIONS } from '@/lib/public-paths'
import { PUBLIC_PATHS } from '@/lib/seo'

/**
 * «بطاقة اللّبنة» — القطعة الأولى (Saif 11/12/2026، على دراسة «ALLABINA HOME+»: «السوم 50 دينار تو تاكس … يخلص
 * الحريف كاش … اسم اللبنة … الشعار دارك تستاهل أكثر وانت تخلص أقل … الشركاء الكل وكل حد قداش يعطي تخفيض»، ثمّ «باهي
 * ابدا بالقطعة الأولى»).
 */

const read = (f: string) => readFileSync(f, 'utf8')
const MIGRATION = '20270422090000_bitaqa.sql'
const kinds = (file: string) => {
  const sql = read(`supabase/migrations/${file}`)
  const i = sql.indexOf('add constraint notifications_kind_check')
  return [...sql.slice(i, sql.indexOf('));', i)).matchAll(/'([^']+)'/g)].map((m) => m[1])
}
const keys = (o: unknown, at = ''): string[] =>
  o && typeof o === 'object' && !Array.isArray(o) ? Object.entries(o as Record<string, unknown>).flatMap(([k, v]) => keys(v, `${at}.${k}`)) : [at]

describe('his words', () => {
  it('50 DT TTC a year, 12 months, his slogan, his name', () => {
    expect(CARD_PRICE_TTC).toBe(50)
    expect(CARD_MONTHS).toBe(12)
    expect(`${CARTE_TEXT.ar.slogan1} ${CARTE_TEXT.ar.slogan2}`).toBe('دارك تستاهل أكثر، وإنت تخلّص أقل')
    expect(CARTE_TEXT.ar.name).toBe('بطاقة اللَّبنة')
    expect(CARTE_TEXT.fr.name).toBe('Carte Al Labina')
    expect(CARTE_TEXT.ar.pub.cash).toContain('كاش')
    expect(fillText(CARTE_TEXT.ar.ask.validValue, { n: CARD_MONTHS })).toBe('12 شهر من نهار الخلاص')
    expect(fillText(CARTE_TEXT.fr.ask.validValue, { n: CARD_MONTHS })).toBe('12 mois à partir du paiement')
  })

  it('no study figure on the site (the 9.5/10 score, the 35 000 DT house)', () => {
    const all = JSON.stringify(CARTE_TEXT) + read('app/[locale]/carte-labina/page.tsx')
    for (const bad of ['9.5', '9,5', '35 000', '35000', 'HOME+', 'Home+']) expect(all).not.toContain(bad)
  })

  it('the site slogan stays the site slogan', () => {
    expect(read('app/[locale]/carte-labina/page.tsx')).not.toContain('نحسبوها')
  })

  it('Arabic and French have the same keys', () => {
    expect(keys(CARTE_TEXT.fr)).toEqual(keys(CARTE_TEXT.ar))
    expect(CARTE_TEXT.fr.pub.steps).toHaveLength(CARTE_TEXT.ar.pub.steps.length)
    expect(CARTE_TEXT.fr.admin.how).toHaveLength(CARTE_TEXT.ar.admin.how.length)
  })
})

describe('the partner discount', () => {
  it('1 to 50, one decimal at most, as the partner types it', () => {
    expect(parseCardDiscount('10')).toBe(10)
    expect(parseCardDiscount(' 7,5 ')).toBe(7.5)
    expect(parseCardDiscount('7.5 %')).toBe(7.5)
    expect(parseCardDiscount('١٥')).toBe(15)
    expect(parseCardDiscount('')).toBeNull()
    for (const bad of ['0', '0.5', '51', '100', '7.55', 'abc', '-5', '1e1']) expect(parseCardDiscount(bad)).toBe('invalid')
  })

  it('a short condition, 2 to 160, or none', () => {
    expect(parseCardTerms('  على   مواد الدهن برك ')).toBe('على مواد الدهن برك')
    expect(parseCardTerms('')).toBeNull()
    expect(parseCardTerms('x')).toBe('invalid')
    expect(parseCardTerms('x'.repeat(161))).toBe('invalid')
  })

  it('read back from the database (numeric may come as text), the biggest first', () => {
    expect(cardDiscountOf('12.5')).toBe(12.5)
    expect(cardDiscountOf(null)).toBeNull()
    expect(cardDiscountOf('80')).toBeNull()
    const list = [
      { discount: 5, name: 'ب' },
      { discount: 15, name: 'ج' },
      { discount: 5, name: 'أ' },
    ].sort(byDiscount)
    expect(list.map((x) => x.name)).toEqual(['ج', 'أ', 'ب'])
  })

  it('the condition in the page language, the original when no French', () => {
    expect(cardTermsIn('fr', { card_terms: 'ع', card_terms_fr: null })).toBe('ع')
    expect(cardTermsIn('fr', { card_terms: 'ع', card_terms_fr: 'F' })).toBe('F')
    expect(cardTermsIn('ar', { card_terms: null, card_terms_fr: 'F' })).toBe('F')
  })

  it('the percentage never flips: the minus and the number inside one isolate, a no-break space before %', () => {
    expect(cardDiscountLabel(12.5)).toBe('\u2066−12,5\u202F%\u2069')
    expect(cardDiscountLabel(10)).toBe('\u2066−10\u202F%\u2069')
    expect(cardDiscountLabel(10)).not.toMatch(/\d %/)
  })
})

describe('the table and the bell', () => {
  const sql = read(`supabase/migrations/${MIGRATION}`)

  it('card columns on suppliers, separate from the admin-only perk', () => {
    expect(sql).toContain('add column if not exists card_discount numeric(4, 1)')
    expect(sql).toContain('card_discount >= 1 and card_discount <= 50')
    expect(sql).toContain('char_length(card_terms) between 2 and 160')
    expect(sql).not.toMatch(/perk_/)
  })

  it('one row per request, never deleted, one open request per client, server-only', () => {
    expect(sql).toContain('create table card_requests (')
    expect(sql).toContain("phone text not null check (phone ~ '^[0-9]{8}$')")
    expect(sql).toContain("status text not null default 'new' check (status in ('new', 'called', 'closed'))")
    expect(sql).toContain("where status <> 'closed' and citizen_id is not null")
    expect(sql).toContain('alter table card_requests enable row level security;')
    expect(sql).not.toMatch(/delete from|drop table/i)
  })

  it('the bell rule keeps every kind of the last one (the agent story), and adds the card request', () => {
    expect(kinds(MIGRATION)).toEqual([...kinds('20270421090000_prospect_stories.sql'), 'staff.card_request'])
    expect(kinds('20270421090000_prospect_stories.sql')).toEqual([...kinds('20270420090000_prospect_missions.sql'), 'staff.prospect_story', 'prospect_story_decided'])
    expect(sql).toContain("('staff.card_request', 'citizens.requests')")
  })

  it('reads as one line with the client name, and opens the request', () => {
    const row: NotificationRow = { id: 1, kind: 'staff.card_request', request_id: null, payload: { name: 'تجربة' }, link: '/admin/cartes/x', read_at: null, created_at: '2026-12-11T08:00:00Z' }
    expect(notificationLine(row, ar, 'ar').text).toContain('حريف طلب بطاقة اللَّبنة')
    expect(notificationLine(row, ar, 'ar').text).toContain('تجربة')
    expect(notificationLine(row, fr, 'fr').text).toContain('carte Al Labina')
    expect(notificationLine(row, ar, 'ar').href).toContain('/admin/cartes/x')
  })

  it('statuses', () => {
    expect(CARD_STATUSES).toEqual(['new', 'called', 'closed'])
    expect(isCardStatus('called')).toBe(true)
    expect(isCardStatus('paid')).toBe(false)
    expect(isOpenCardRequest('new')).toBe(true)
    expect(isOpenCardRequest('closed')).toBe(false)
  })
})

describe('the actions', () => {
  const actions = read('lib/actions/carte.ts')
  const body = (name: string) => actions.slice(actions.indexOf(`export async function ${name}`), actions.indexOf('\n}\n', actions.indexOf(`export async function ${name}`)))

  it('the client asks with the name and phone of his own file, once, and the team hears the bell — no SMS, no e-mail', () => {
    const b = body('requestCardAction')
    expect(b).toContain('requireCitizen(locale)')
    expect(b).toContain(".from('citizens').select('full_name, phone').eq('id', session.citizenId)")
    expect(b).toContain(".neq('status', 'closed')")
    expect(b).toContain("notifyStaffExcept('citizens.requests', 'staff.card_request'")
    expect(actions).not.toMatch(/sendSms|sms\(|emailUser|sendMail|outbox/i)
  })

  it('the partner sets only his own discount; the team corrects any; both leave a trace and refresh the public page', () => {
    const mine = body('saveMyCardDiscountAction')
    expect(mine).toContain('requireSupplier(locale)')
    expect(mine).toContain(".eq('id', session.supplierId)")
    expect(mine).toContain("audit(session, 'supplier.card'")
    expect(mine).toContain('revalidatePublic(page)')
    const staff = body('saveSupplierCardAction')
    expect(staff).toContain("requireStaff(locale, 'suppliers.file')")
    expect(staff).toContain("audit(actor, 'supplier.card'")
    expect(staff).toContain('revalidatePublic(base)')
    expect(actions).not.toContain('perk_')
  })

  it('the status: for who follows requests, traced, nothing deleted', () => {
    const b = body('setCardRequestStatusAction')
    expect(b).toContain("requireStaff(locale, 'citizens.requests')")
    expect(b).toContain("audit(session, 'card_request.status'")
    expect(actions).not.toMatch(/\.delete\(/)
  })

  it('every code the actions return has its words, in both languages', () => {
    for (const code of ['card_requested', 'card_saved', 'card_removed', 'card_status']) {
      expect((ar.msg as Record<string, string>)[code]).toBeTruthy()
      expect((fr.msg as Record<string, string>)[code]).toBeTruthy()
    }
    for (const code of ['card_discount_invalid', 'card_terms_invalid', 'card_open_exists']) {
      expect((ar.err as Record<string, string>)[code]).toBeTruthy()
      expect((fr.err as Record<string, string>)[code]).toBeTruthy()
    }
    expect((ar.journal.actions as Record<string, string>)['card_request.status']).toBeTruthy()
    expect((fr.journal.actions as Record<string, string>)['supplier.card']).toBeTruthy()
  })
})

describe('the screens', () => {
  it('the public page is public, cached, in the sitemap and the footer, and reads no session', () => {
    expect(PUBLIC_SECTIONS).toContain('carte-labina')
    expect(PUBLIC_PATHS).toContain('/carte-labina')
    const page = read('app/[locale]/carte-labina/page.tsx')
    expect(page).toContain('export const revalidate = 300')
    expect(page).not.toMatch(/getSession|requireCitizen|cookies\(/)
    expect(page).toContain('<AmountWords amount={CARD_PRICE_TTC}')
    expect(read('components/SiteFooter.tsx')).toContain("to('/carte-labina')")
    expect((ar.seo.pages as Record<string, string>)['/carte-labina']).toBeTruthy()
    expect((fr.seo.pages as Record<string, string>)['/carte-labina']).toBeTruthy()
  })

  it('«I want the card» opens its own screen: a visitor signs in and comes back to it, and only to it', () => {
    expect(read('app/[locale]/carte-labina/page.tsx')).toContain('/carte-labina/demande')
    expect(citizenNext('/ar/carte-labina/demande', 'ar')).toBe('/ar/carte-labina/demande')
    expect(citizenNext('/ar/carte-labina', 'ar')).toBe('/ar/citoyen')
    expect(citizenNext('/ar/carte-labina/demande?x=//evil', 'ar')).toBe('/ar/citoyen')
    const ask = read('app/[locale]/carte-labina/demande/page.tsx')
    expect(ask).toContain('citoyen/entrer?next=')
    expect(ask).toContain('citoyen/inscription?next=')
    expect(ask).toContain('NOINDEX')
  })

  it('the partner tab lives under the page door; the admin list under requests, for the same right', () => {
    expect(read('components/espaces/partner/PageTabs.tsx')).toContain('`${base}/carte`')
    expect(read('app/[locale]/fournisseur/(portal)/layout.tsx')).toContain('pageAlso.push(`${base}/carte`)')
    expect(read('app/[locale]/admin/demandes/page.tsx')).toContain('id="requests-cards"')
    expect(read('app/[locale]/admin/cartes/page.tsx')).toContain("requireStaff(locale, 'citizens.requests')")
    expect(read('app/[locale]/admin/cartes/[id]/page.tsx')).toContain("requireStaff(locale, 'citizens.requests')")
    expect(read('components/admin/areas/partners/FileSection.tsx')).toContain('action={saveSupplierCardAction}')
  })
})
