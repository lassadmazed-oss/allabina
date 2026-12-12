import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { packOfferLines, packOfferText } from '@/lib/i18n/v4/pack-offer'
import { branchAllowed, branchState, packBranches, quoteSubscription, welcomeMonths, type Pack } from '@/lib/partners'
import { UNLIMITED } from '@/lib/pack-limits'

// owner 10/12/2026: «99 gives 2 months free, 199 gives 3 months free, 299 gives 4 months free… they pay one month and
// they get the 2 or 3 or 4 free»; «PACK 299: catalog and post images UNLIMITED, and can create ANOTHER AGENCY»; «Extra
// agency place 30 TND for the pack 199», per month (confirmed: recurring, on the paid months)
const read = (file: string) => readFileSync(file, 'utf8')
const SQL = read('supabase/migrations/20270417090000_packs_bienvenue_illimite_agences.sql')
// premium's limits → NULL in a file of its own, applied on live only after this code (manager 10/12/2026: A → code → B)
const SQL_B = read('supabase/migrations/20270417090100_premium_illimite.sql')
const pack = (over: Partial<Pack>) => ({ code: 'x', is_active: true, is_free: false, welcome_free_months: 0, branches_included: 0, branch_monthly_price: null, ...over }) as Pack
const essentiel = pack({ code: 'essentiel', welcome_free_months: 2, max_photos: 6, max_catalogs: 2 })
const pro = pack({ code: 'pro', welcome_free_months: 3, branch_monthly_price: 30, max_photos: 20, max_catalogs: 5 })
const premium = pack({ code: 'premium', welcome_free_months: 4, branches_included: 1, branch_monthly_price: 30, max_photos: UNLIMITED, max_catalogs: UNLIMITED })

describe('the welcome months: once, on the first paid subscription, never back in time', () => {
  it('a partner with none (or only cancelled ones) gets the pack’s months; anyone else none', () => {
    expect(welcomeMonths(premium, [])).toBe(4)
    expect(welcomeMonths(pro, [{ status: 'cancelled' }])).toBe(3)
    expect(welcomeMonths(premium, [{ status: 'cancelled' }, { status: 'active' }])).toBe(0)
    expect(welcomeMonths(null, [])).toBe(0)
  })

  it('the quote: nothing more to pay, the months said; whatever the length', () => {
    const one = quoteSubscription(199, 1, 19, null, 0, null, null, 4)
    expect(one).toEqual({ freeMonths: 4, full: 199, discount: 0, branches: 0, ht: 199, vat: 37.81, ttc: 236.81, discountMonths: 0, kind: null })
    expect(quoteSubscription(119, 12, 19, null, 0, null, null, 3).ht).toBe(quoteSubscription(119, 12, 19, null).ht)
  })

  it('the database: on the first one only, in the end date and the overlap, on the subscription and its invoice', () => {
    expect(SQL).toContain("update packs set welcome_free_months = 2, branches_included = 0, branch_monthly_price = null where code = 'essentiel';")
    expect(SQL).toContain("update packs set welcome_free_months = 3, branches_included = 0, branch_monthly_price = 30 where code = 'pro';")
    expect(SQL).toContain("update packs set welcome_free_months = 4, branches_included = 1, branch_monthly_price = 30 where code = 'premium';")
    expect(SQL).toContain("and not exists (select 1 from partner_subscriptions where supplier_id = p_supplier and status <> 'cancelled') then")
    expect(SQL).toContain('and (p_start + make_interval(months => p_months + v_free))::date > starts_on')
    expect(SQL).toContain('p_supplier, p_pack, p_start, p_months, v_free, (p_start + make_interval(months => p_months + v_free))::date,')
    expect(SQL).toContain('v_sub, p_supplier, current_date, pk.name_ar, pk.name_fr, p_months, v_free, pk.monthly_price,')
    // issued, it does not change
    expect(SQL).toContain('or new.free_months is distinct from old.free_months then')
    // the 46 existing subscriptions keep 0
    expect(SQL).toContain('add column if not exists free_months smallint not null default 0 check (free_months between 0 and 12);')
  })

  it('the papers and the email say it, at 0; «start today» keeps them', () => {
    for (const file of ['components/PackInvoice.tsx', 'components/PackProforma.tsx']) {
      expect(read(file), file).toContain('<span className="font-semibold">{o.invoiceFree(')
    }
    expect(read('components/ApproveRequestForm.tsx')).toContain('<dt className="min-w-0">{o.invoiceFree(quote.freeMonths)}</dt>')
    // the email (12/12/2026): «مجّاناً» / «Offerts» instead of «0,000 د.ت» — tests/email-fixes-1212.test.ts
    expect(read('lib/email-templates.ts')).toContain('...(d.freeMonths ? ([[packOfferText(locale).invoiceFree(d.freeMonths), w.free]] as Row[]) : []),')
    expect(read('lib/actions/partners.ts')).toContain('const ends = addMonthsIso(today, Number(sub.months) + Number(sub.free_months ?? 0))')
    expect(packOfferText('ar').invoiceFree(3)).toBe('3 أشهر مجّانية — هدية أوّل اشتراك')
    expect(packOfferText('fr').invoiceFree(4)).toBe('4 mois offerts — cadeau du 1er abonnement')
    expect(packOfferText('ar').freeMonths(2)).toBe('شهرين مجّانيين')
  })
})

describe('the split (manager 10/12/2026): the columns first, premium NULL only after the code', () => {
  it('the first file lets the limits take NULL but leaves premium’s numbers; the second only turns them to NULL', () => {
    expect(SQL).toContain('alter table packs alter column max_photos drop not null;')
    expect(SQL).toContain('where x.max_articles is null or x.rank_in_partner <= x.max_articles;')
    expect(SQL).not.toMatch(/max_photos = null/)
    expect(SQL_B).toContain('APPLY ONLY AFTER THE CODE THAT READS NULL AS UNLIMITED IS LIVE')
    expect(SQL_B).toContain("   set max_photos = null, max_articles = null, max_catalogs = null, max_article_photos = null\n where code = 'premium';")
    // the files sort in that order
    expect('20270417090000' < '20270417090100').toBe(true)
  })
})

describe('the agencies, per pack: premium its own and one more; 30 a month for each one more; essentiel its own only', () => {
  it('billed on the paid months: the ones beyond those included, at the pack’s price', () => {
    expect(packBranches(premium, 1)).toBeNull()
    expect(packBranches(premium, 3)).toEqual({ count: 2, monthlyPrice: 30 })
    expect(packBranches(pro, 1)).toEqual({ count: 1, monthlyPrice: 30 })
    expect(packBranches(essentiel, 3)).toBeNull()
    const q = quoteSubscription(199, 1, 19, null, 0, null, packBranches(premium, 3), 4)
    // as the dry run of subscribe_partner: 199 + 2 × 30 × 1 month = 259, the four free months not billed
    expect([q.full, q.branches, q.ht, q.freeMonths]).toEqual([199, 60, 259, 4])
    expect(SQL).toContain('v_extra := greatest(v_branches - pk.branches_included, 0);')
    expect(SQL).toContain('v_branches_amount := round(v_branch_price * v_extra * p_months, 3);')
  })

  it('adding one: within the included, or the pack bills it; none on essentiel or with no pack', () => {
    expect(branchAllowed(premium, 0)).toBe(true)
    expect(branchAllowed(pack({ branches_included: 1 }), 1)).toBe(false)
    expect(branchAllowed(pro, 5)).toBe(true)
    expect(branchAllowed(essentiel, 0)).toBe(false)
    expect(branchAllowed(null, 0)).toBe(false)
    const st = branchState([essentiel, pro, premium], 'essentiel', 0)
    expect(st.can).toBe(false)
    expect(st.others.map((x) => x.code)).toEqual(['pro', 'premium'])
    expect(read('lib/actions/partners.ts')).toContain("if (!branchState(packs, running?.pack_code, count ?? 0).can) redirect(at(withFlash(page, 'err', 'branches_pack')))")
  })
})

describe('every place that shows a pack says it', () => {
  it('the lines under a pack: welcome, agencies, unlimited', () => {
    const lines = packOfferLines('ar', premium)
    expect(lines).toHaveLength(4)
    expect(lines[0]).toBe('أوّل اشتراك: تخلّص شهر وتاخذ معاه 4 أشهر بلاش')
    // the price as /packs writes it (its number isolated left-to-right)
    expect(lines[1]).toMatch(/^مقرّك وفرع آخر في الباك، وكلّ فرع زايد بـ\D?30\D? د\.ت في الشهر$/)
    expect(lines.slice(2)).toEqual(['تصاورك بلا حدود', 'كاتالوجاتك بلا حدود'])
    expect(packOfferLines('fr', essentiel)).toEqual(['1er abonnement : 1 mois payé, 2 mois offerts en plus'])
    // between the two files on live, premium still at 60 photos and 12 catalogues: numbers, no «unlimited» line
    expect(packOfferLines('ar', { ...premium, max_photos: 60, max_catalogs: 12 })).toHaveLength(2)
    expect(packOfferLines('ar', pack({ is_free: true, welcome_free_months: 3 }))).toEqual([])
  })

  it('/packs, /pro, the partner’s pages, the admin, the prospect’s page and the pitch', () => {
    expect(read('components/ds/packs/perks.ts')).toContain('o.welcome(')
    expect(read('components/ds/packs/PacksDs.tsx')).toContain('packOfferText(locale).freeMonths(quote.freeMonths)')
    expect(read('components/ds/pro/ProDs.tsx')).toContain('packOfferText(locale).welcome(')
    expect(read('components/PackBenefits.tsx')).toContain('{welcome > 0 && <li className="font-semibold text-gold">{year ? o.welcomeYear(welcome) : o.welcome(welcome)}</li>}')
    expect(read('components/CommercialPitch.tsx')).toContain('welcome(')
    expect(read('app/[locale]/admin/prospection/[ref]/pack/page.tsx')).toContain("{packOfferLines(locale, p, undefined, { bank: prospect.trade === 'banque' }).map((line) => (")
    expect(read('app/[locale]/admin/packs/page.tsx')).toContain('name="welcome_free_months"')
    expect(read('components/PartnerPackCard.tsx')).toContain('o.welcomeTag(x.welcome_free_months ?? 0)')
  })
})
