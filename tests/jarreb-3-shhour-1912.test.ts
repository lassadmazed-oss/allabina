import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { getDict } from '@/lib/i18n'
import { packOfferText } from '@/lib/i18n/v4/pack-offer'
import { TRIAL_EXCLUDED_TRADES, TRIAL_PACK, TRIAL_PACK_ARCHITECT, TRIAL_PACKS, isTrialCode, trialEligible, trialPackFor, trialsEnding } from '@/lib/partners'

// Saif 19/12/2026, on the home strip «عندك شركة؟ اعرضها معانا»: «chaneg hte cta button to جرّب 3 شهور ببلاش adn maek
// shure the 3free monthes work and the only hting we ned to hit is aproved super clean»; then «ابدا، والمعماريين زادة».
const read = (p: string) => readFileSync(p, 'utf8')

describe('the trial, architects too', () => {
  it('each trade its trial pack; only banks have none', () => {
    expect(TRIAL_PACKS).toEqual(['essai', 'essai-archi'])
    expect(trialPackFor('materiaux')).toBe(TRIAL_PACK)
    expect(trialPackFor('fournisseur')).toBe(TRIAL_PACK)
    expect(trialPackFor('architecte')).toBe(TRIAL_PACK_ARCHITECT)
    expect(trialPackFor('architecteinterieur')).toBe(TRIAL_PACK_ARCHITECT)
    expect(TRIAL_EXCLUDED_TRADES).toEqual(['banque'])
    expect(trialEligible('architecte', [], 3)).toBe(true)
    expect(trialEligible('architecteinterieur', [], 3)).toBe(true)
    expect(trialEligible('banque', [], 3)).toBe(false)
  })
  it('once per company, whichever trial; both are trials everywhere', () => {
    expect(isTrialCode('essai-archi')).toBe(true)
    expect(isTrialCode('architect-studio')).toBe(false)
    expect(isTrialCode(null)).toBe(false)
    expect(trialEligible('architecte', [{ status: 'cancelled', pack_code: 'essai-archi' }], 3)).toBe(false)
    const subs = [{ pack_code: 'essai-archi', status: 'active', ends_on: '2027-01-01' }]
    expect(trialsEnding(subs, '2026-12-20')).toHaveLength(1)
  })
  it('the database: the architects’ trial pack, one trial per company, the pack follows the trade', () => {
    const sql = read('supabase/migrations/20270509090000_jarreb_3_shhour.sql')
    expect(sql).toContain("'essai-archi', 'تجربة 3 شهور', 'Essai 3 mois', 0, null, true, false, 20, 0, true,")
    expect(sql).toContain("where s.code = 'architect-studio'")
    expect(sql).toContain("where pack_code in ('essai', 'essai-archi') and status = 'active'")
    expect(sql).toContain("if v_trade = 'banque' then")
    expect(sql).toContain("v_code := case when v_trade in ('architecte', 'architecteinterieur') then 'essai-archi' else 'essai' end;")
    expect(sql).toContain("(status <> 'cancelled' or pack_code in ('essai', 'essai-archi'))")
  })
  it('no single-code check left in the code', () => {
    for (const f of ['app/[locale]/admin/abonnements/page.tsx', 'app/[locale]/fournisseur/(portal)/abonnement/page.tsx', 'app/[locale]/fournisseur/(portal)/vitrine/page.tsx', 'components/admin/areas/partners/ApproveSheet.tsx', 'components/PartnerPackCard.tsx', 'lib/emails.ts', 'lib/partner-queries.ts', 'lib/trial-notices.ts', 'lib/notifications.ts']) {
      expect(read(f), f).not.toMatch(/=== TRIAL_PACK|=== 'essai'|eq\('pack_code', TRIAL_PACK\)/)
    }
    expect(read('lib/trial-notices.ts')).toContain(".in('pack_code', TRIAL_PACKS)")
  })
})

describe('the button: «جرّب 3 شهور ببلاش» → the sign-up, the trial chosen', () => {
  it('the words, in both languages', () => {
    expect(getDict('ar').v4public.home.bannerCta).toBe('جرّب 3 شهور ببلاش')
    expect(getDict('fr').v4public.home.bannerCta).toBe('Essayez 3 mois gratuits')
  })
  it('the home strip and the partners page go to the sign-up with the trial', () => {
    for (const f of ['components/ds/home/HomeShuraka.tsx', 'app/[locale]/partenaires/families-view.tsx']) {
      expect(read(f), f).toContain('<Link className="pn-banner-btn" href={to(`/fournisseur/inscription?pack=${TRIAL_PACK}`)}>')
    }
  })
})

describe('the sign-up asks for the trial', () => {
  it('the wizard: the trial card first and chosen, unless a paid pack was picked on /packs', () => {
    const page = read('app/[locale]/fournisseur/inscription/page.tsx')
    expect(page).toContain('const wizardPacks: WizardPack[] = trialCard ? [trialCard, ...paidPacks] : paidPacks')
    expect(page).toContain('trialEligible(k, [], settings.trial_months) ? trialPacks.find((x) => x.code === trialPackFor(k))')
    expect(page).toContain('getPacks(false)')
  })
  it('the visitor form (no code door) carries it and says it', () => {
    const page = read('app/[locale]/fournisseur/inscription/page.tsx')
    expect(page).toContain('trial={trialCard && isTrialCode(sp.pack) ? { code: TRIAL_PACK, line: po.trialSignupLine(settings.trial_months) } : null}')
    expect(read('components/SignupForm.tsx')).toContain('{trial && <input type="hidden" name="pack_code" value={trial.code} />}')
  })
  it('both sign-up actions write the request, the trade’s trial, no price e-mail', () => {
    expect(read('lib/actions/company-link.ts')).toContain('if (isTrialCode(packCode)) await requestSignupTrial(supplier.id as string, tradeForKind(values.trade, values.category), session)')
    expect(read('lib/actions/auth.ts')).toContain('if (trial) await requestSignupTrial(supplier.id as string, tradeForKind(values.trade, values.category), actor)')
    const helper = read('lib/signup-trial.ts')
    expect(helper).toContain('if (!trialEligible(trade, [], settings.trial_months)) return false')
    expect(helper).toContain('const code = trialPackFor(trade)')
    expect(helper).toContain("requested_pack: code, requested_period: 'month'")
    expect(helper).not.toContain('emailPackRequested')
  })
})

describe('the team: one button', () => {
  it('a company that asked for the trial: «وافق وابدا التجربة», straight to startTrialAction', () => {
    const file = read('components/admin/areas/partners/PartnerFile.tsx')
    expect(file).toContain("action === 'approve' && askedTrial && id ? (")
    expect(file).toContain('<form action={startTrialAction} id={`trial-approve-${id}`}>')
    expect(file).toContain("isTrialCode(account.requested_pack) && (status === 'active' || (status === 'pending' && canApprove))")
    expect(packOfferText('ar').trialActivateStart).toBe('وافق وابدا التجربة')
    expect(packOfferText('fr').trialActivateStart).toBe('Valider et lancer l’essai')
    // «طلبات الباكات»: a trial request reads «بلا فاتورة», never «بالشهر»
    expect(read('app/[locale]/admin/abonnements/page.tsx')).toContain('{askedTrial ? ` · ${packOfferText(locale).trialCardTag}` : period ?')
  })
  it('the bell reads «شركة», not «مزوّد»; the architect’s texts', () => {
    expect((getDict('ar').notify.kinds as Record<string, string>).trial_request).toContain('تستنّى موافقتك على التجربة')
    for (const l of ['ar', 'fr'] as const) {
      const o = packOfferText(l)
      expect(o.trialLineOffice(3, 20, 10).length).toBeGreaterThan(20)
      expect(o.trialEndedOffice.length).toBeGreaterThan(20)
      expect(o.trialSignupLine(3).length).toBeGreaterThan(20)
    }
  })
})
