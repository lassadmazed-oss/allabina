import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { packOfferText } from '@/lib/i18n/v4/pack-offer'
import { notificationLine } from '@/lib/notifications'
import { TRIAL_EXCLUDED_TRADES, TRIAL_NOTICE_DAYS, TRIAL_PACK, isTrialCode, trialEligible, trialLastDay, trialsEnding } from '@/lib/partners'

/**
 * «التجربة 3 شهور ببلاش» (Saif 14/12/2026، «تعوّضها» ثمّ «إيه، ابدا»): تعوّض شهور الترحيب. للمزوّدين برك، مرّة وحدة قبل
 * أيّ باك، بلا فاتورة وبلا تجديد أوتوماتيكي؛ كي توفى الصفحة تتخبّى والمعطيات تقعد.
 */
const read = (p: string) => readFileSync(p, 'utf8')
const MIGRATION = '20270502090000_essai_3_mois.sql'
const SQL = read(`supabase/migrations/${MIGRATION}`)
const kinds = (file: string) => {
  const sql = read(`supabase/migrations/${file}`)
  const i = sql.indexOf('add constraint notifications_kind_check')
  return [...sql.slice(i, sql.indexOf('));', i)).matchAll(/'([^']+)'/g)].map((m) => m[1])
}

describe('the trial in the database', () => {
  it('adds a hidden trial pack that can never be sold', () => {
    expect(SQL).toContain('add column if not exists is_trial boolean not null default false')
    expect(SQL).toContain('check (not is_trial or (not is_active and not is_free))')
    // 6 photos and 10 products, phone shown; not featured, not sold, not free; 1 catalogue; no welcome, no branch, no free card
    expect(SQL).toContain("'essai', 'تجربة 3 شهور', 'Essai 3 mois', 0, null, true, false, 6, 10, true,\n  false, e.sort, false, false, e.trades, false, e.audience, 1,")
    expect(SQL).toContain("false, 0,\n  0, null, 0, true\nfrom packs e")
  })
  it('replaces the welcome months: they go to 0 on the three supplier packs', () => {
    expect(SQL).toContain("update packs set welcome_free_months = 0 where code in ('essentiel', 'pro', 'premium')")
    expect(SQL).toContain('alter table pack_settings\n  add column if not exists trial_months smallint not null default 3 check (trial_months between 0 and 12);')
  })
  it('lets one trial per company, for suppliers only, before any pack', () => {
    expect(SQL).toContain("create unique index if not exists partner_subscriptions_one_trial\n  on partner_subscriptions (supplier_id) where pack_code = 'essai' and status = 'active';")
    // a trial ever taken counts, even cancelled
    expect(SQL).toContain("(status <> 'cancelled' or pack_code = 'essai')")
    expect(SQL).toContain("pg_advisory_xact_lock(hashtextextended('start_partner_trial:'")
    expect(SQL).toContain("raise exception 'trial only before any pack'")
    expect(SQL).toContain("raise exception 'trial not offered to this trade'")
    expect(SQL).toContain("'banque', 'architecte', 'architecteinterieur'")
    expect(SQL).toContain("raise exception 'partner must be active'")
  })
  it('keeps every bell kind of the last rule and adds the two trial ones', () => {
    expect(kinds(MIGRATION)).toEqual([...kinds('20270501150000_fariq_points_akhbar.sql'), 'trial_ending', 'prospect_trial_ending'])
  })
  it('closes the new function to everyone but the server', () => {
    expect(SQL).toContain('revoke execute on all functions in schema public from public, anon, authenticated;')
    expect(SQL).toContain('grant execute on all functions in schema public to service_role;')
  })
})

describe('who can take it and when it ends', () => {
  it('is for suppliers that never had a pack (a cancelled one does not count)', () => {
    expect(TRIAL_PACK).toBe('essai')
    expect(isTrialCode('essai')).toBe(true)
    expect(isTrialCode('essentiel')).toBe(false)
    expect(trialEligible('materiaux', [], 3)).toBe(true)
    expect(trialEligible('materiaux', [{ status: 'cancelled' }], 3)).toBe(true)
    expect(trialEligible('materiaux', [{ status: 'active' }], 3)).toBe(false)
    expect(trialEligible('materiaux', [{ status: 'cancelled', pack_code: 'essai' }], 3)).toBe(false)
    for (const trade of TRIAL_EXCLUDED_TRADES) expect(trialEligible(trade, [], 3)).toBe(false)
    expect(trialEligible(null, [], 3)).toBe(false)
    // 0 months in the settings = the trial is closed
    expect(trialEligible('materiaux', [], 0)).toBe(false)
  })
  it('says the last day, not the first day out', () => {
    expect(trialLastDay('2027-03-14')).toBe('2027-03-13')
    expect(trialLastDay('2027-03-01')).toBe('2027-02-28')
  })
  it('warns once in the last 15 days, never before, never after', () => {
    const sub = (ends_on: string, status = 'active', pack_code = 'essai') => ({ pack_code, status, ends_on })
    const today = '2027-03-01'
    expect(TRIAL_NOTICE_DAYS).toBe(15)
    expect(trialsEnding([sub('2027-03-16')], today)).toHaveLength(1)
    expect(trialsEnding([sub('2027-03-17')], today)).toHaveLength(0)
    expect(trialsEnding([sub('2027-03-01')], today)).toHaveLength(0)
    expect(trialsEnding([sub('2027-03-10', 'cancelled')], today)).toHaveLength(0)
    expect(trialsEnding([sub('2027-03-10', 'active', 'pro')], today)).toHaveLength(0)
  })
})

describe('the words', () => {
  it('reads right in Tunisian Arabic and in French', () => {
    const a = packOfferText('ar')
    const f = packOfferText('fr')
    expect(a.trialTitle(3)).toBe('جرّب 3 شهور ببلاش')
    expect(a.trialShort).toBe('بلا بطاقة بنكية · بلا تجديد أوتوماتيكي')
    expect(a.trialLimits(6, 10)).toBe('6 تصاور · 10 منتوجات')
    expect(a.trialLimits(12, 20)).toBe('12 تصويرة · 20 منتوج')
    expect(a.trialDaysLeft(15, '13/03/2027')).toBe('التجربة: باقيلك 15 يوم، حتّى 13/03/2027')
    expect(a.trialDaysLeft(2, '13/03/2027')).toBe('التجربة: باقيلك يومين، حتّى 13/03/2027')
    expect(a.trialLine(3, 6, 10)).toContain('ابدا بتجربة 3 شهور ببلاش: 6 تصاور في الصفحة و10 منتوجات في الكاتالوج.')
    expect(f.trialTitle(3)).toBe('Essayez 3 mois gratuitement')
    expect(f.trialDaysLeft(1, '13/03/2027')).toBe('Essai : 1 jour restant, jusqu’au 13/03/2027')
  })
  it('has every flash and bell text in both languages', () => {
    for (const d of [ar, fr]) {
      for (const k of ['trial_requested', 'trial_started'] as const) expect((d.msg as Record<string, string>)[k]).toBeTruthy()
      for (const k of ['trial_used', 'trial_off', 'trial_trade'] as const) expect((d.err as Record<string, string>)[k]).toBeTruthy()
    }
    const row = (kind: string, payload: Record<string, string | number>) => ({ id: 1, kind, request_id: null, payload, link: '/fournisseur/abonnement', read_at: null, created_at: '2027-02-27T07:00:00Z' })
    expect(notificationLine(row('trial_ending', { sub: 'x', until: '2027-03-13', days: 15 }), ar, 'ar').text).toBe('تجربتك توفى قريب: اختار باك باش صفحتك تقعد تبان — \u206613/03/2027\u2069')
    expect(notificationLine(row('staff.pack_request', { ref: 'FRN-0001', name: 'Société X', pack: 'essai' }), ar, 'ar').text).toBe('شركة تستنّى موافقتك على التجربة ببلاش: Société X')
    expect(notificationLine(row('prospect_trial_ending', { sub: 'x', name: 'Société X', until: '2027-03-13' }), ar, 'ar').text).toBe('تجربة شركة من شركاتك توفى قريب: Société X — \u206613/03/2027\u2069')
  })
  it('the decks sell the trial, not the welcome months', () => {
    const deckFr = read('public/presentations/fournisseurs.html')
    const deckAr = read('public/presentations/fournisseurs-ar.html')
    expect(deckFr).not.toContain('mois offerts en plus')
    expect(deckAr).not.toContain('بلاش زيادة')
    expect(deckFr).toContain('Commencez par 3 mois d’essai gratuit, sans carte bancaire ni renouvellement automatique.')
    expect(deckAr).toContain('ابدا بتجربة 3 شهور ببلاش، بلا بطاقة بنكية وبلا تجديد أوتوماتيكي.')
  })
})

describe('the screens', () => {
  it('the team starts it in one click, from the partner file and from a trial request', () => {
    expect(read('components/admin/areas/partners/ApproveSheet.tsx')).toContain('<TrialStart ')
    expect(read('app/[locale]/admin/abonnements/page.tsx')).toContain('askedTrial && <TrialStart ')
    const action = read('lib/actions/partners.ts')
    expect(action).toContain("sb().rpc('start_partner_trial'")
    expect(action).toContain("audit(actor, 'pack.trial'")
  })
  it('the supplier asks for it from his page, without an e-mail that shows prices', () => {
    const page = read('lib/actions/partner-page.ts')
    const start = page.indexOf('export async function requestTrialAction')
    const body = page.slice(start, page.indexOf('\nexport async function', start + 10))
    // 19/12/2026: the trade's trial (an architect's is essai-archi)
    expect(body).toContain('const code = trialPackFor(trade)')
    expect(body).toContain('requested_pack: code')
    expect(body).not.toContain('emailPackRequested')
    expect(read('app/[locale]/fournisseur/(portal)/vitrine/page.tsx')).toContain('formAction={requestTrialAction}')
  })
  it('the daily run rings the bells 15 days before, no SMS', () => {
    const run = read('lib/trial-notices.ts')
    expect(run).toContain("'trial_ending'")
    expect(run).toContain("'prospect_trial_ending'")
    expect(run).not.toMatch(/from '@\/lib\/sms|sendSms/)
    expect(read('app/api/cron/emails/route.ts')).toContain('runTrialNotices()')
  })
  it('the public pages announce it to suppliers only', () => {
    expect(read('components/ds/packs/PacksDs.tsx')).toContain("trial && aud === 'catalogue'")
    expect(read('components/ds/pro/ProDs.tsx')).toContain('id="pro-trial"')
  })
})
