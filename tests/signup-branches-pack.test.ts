import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { SIGNUP_BRANCHES, signupBranchCap } from '@/lib/branch-drafts'
import { packOfferText } from '@/lib/i18n/v4/pack-offer'
import { branchAllowed } from '@/lib/partners'

const read = (file: string) => readFileSync(file, 'utf8')
const essentiel = { is_free: false, branches_included: 0, branch_monthly_price: null }
const pro = { is_free: false, branches_included: 0, branch_monthly_price: 30 }
const premium = { is_free: false, branches_included: 1, branch_monthly_price: 30 }
const twoFree = { is_free: false, branches_included: 2, branch_monthly_price: null }

describe('sign-up agencies follow the pack chosen (owner via manager 10/12/2026: «the same rule as add an agency»)', () => {
  it('none without a pack or on essentiel; pro and premium up to the sign-up rows (the rest from «فروعك»)', () => {
    expect(signupBranchCap(null)).toBe(0)
    expect(signupBranchCap(undefined)).toBe(0)
    expect(signupBranchCap({ is_free: true, branches_included: 2, branch_monthly_price: 30 })).toBe(0)
    expect(signupBranchCap(essentiel)).toBe(0)
    expect(signupBranchCap(pro)).toBe(SIGNUP_BRANCHES)
    expect(signupBranchCap(premium)).toBe(SIGNUP_BRANCHES)
    expect(signupBranchCap(twoFree)).toBe(2)
    // every row the cap opens is one «add a branch» would let him add, and no other
    for (const pack of [essentiel, pro, premium, twoFree])
      for (let n = 0; n < SIGNUP_BRANCHES; n++) expect(n < signupBranchCap(pack), `${JSON.stringify(pack)} at ${n}`).toBe(branchAllowed(pack, n))
  })

  it('the words, in both languages, as the packs say them', () => {
    const ar = packOfferText('ar')
    const fr = packOfferText('fr')
    expect(fr.signupClosed('Essentiel', 'Pro / Premium')).toBe('Le pack Essentiel comprend votre siège seulement. Pour vos autres agences, choisissez Pro / Premium.')
    expect(fr.signupLater('Pro / Premium')).toBe('Vos autres agences s’ajoutent depuis votre espace, avec le pack Pro / Premium.')
    expect(fr.branchesBilled(1, '30 DT')).toBe('1 agence en plus du pack : 30 DT par mois')
    expect(fr.branchesBilled(2, '30 DT')).toBe('2 agences en plus du pack : 30 DT par mois chacune')
    // the Arabic names carry their article: «الباك الأساسي»
    expect(ar.signupClosed('الأساسي', 'المهني / المميّز')).toBe('الباك الأساسي فيه مقرّك برك. باش تزيد فروعك الأخرى، اختار الباك المهني / المميّز.')
    expect(ar.signupLater('المهني / المميّز')).toBe('فروعك الأخرى تزيدهم من فضاءك، مع الباك المهني / المميّز.')
    expect(ar.signupLater('برو')).toBe('فروعك الأخرى تزيدهم من فضاءك، مع باك برو.')
    expect(ar.branchesBilled(1, '30 د.ت')).toBe('فرع زايد على الباك: 30 د.ت في الشهر')
    expect(ar.branchesBilled(2, '30 د.ت')).toBe('زوز فروع زايدين على الباك: 30 د.ت في الشهر على كلّ فرع')
    // the rule said above the rows is the packs' own line
    expect(fr.branches(1, '30 DT')).toBe('Votre siège et 1 agence de plus dans le pack, puis 30 DT par mois par agence')
    expect(fr.branches(0, '30 DT')).toBe('Ajoutez des agences, 30 DT par mois chacune')
  })

  it('the wizard asks under the pack, its price first; the visitor form (no pack) names the packs; the server caps both', () => {
    const wizard = read('components/CompanyWizard.tsx')
    expect(wizard.indexOf('<BranchFields')).toBeGreaterThan(wizard.indexOf('className="cw-packs"'))
    expect(wizard).toContain('max={chosen?.branchCap ?? 0}')
    expect(wizard).toContain("rule={chosen ? (shownPeriod === 'year' ? po.branchesYear(chosen.branchesIncluded, chosen.branchPriceYear ?? null) : po.branches(chosen.branchesIncluded, chosen.branchPrice)) : null}")
    expect(wizard).toContain('for (const n of [1, 2, 3] as Step[]) if (!checkStep(n)) return move(n)')
    const fields = read('components/BranchFields.tsx')
    expect(fields.indexOf('id="su-branches-rule"')).toBeGreaterThan(0)
    expect(fields.indexOf('id="su-branches-rule"')).toBeLessThan(fields.indexOf('id="su-has-branches"'))
    expect(fields).toContain('Array.from({ length: Math.min(max, SIGNUP_BRANCHES) }')
    expect(read('components/SignupForm.tsx')).toContain('max={0} closed={branchLater}')
    expect(read('app/[locale]/fournisseur/inscription/page.tsx')).toContain('branchCap: signupBranchCap(pack),')
    expect(read('lib/actions/company-link.ts')).toContain('values.branches.slice(0, branchCap)')
    expect(read('lib/actions/company-link.ts')).toContain("select('code, is_free, trades, sells_monthly, sells_annual, branches_included, branch_monthly_price')")
    expect(read('lib/actions/auth.ts')).toContain('values.branches.slice(0, signupBranchCap(null))')
  })
})
