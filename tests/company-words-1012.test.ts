import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { getDict } from '@/lib/i18n'
import { companyDoorText, forCompany } from '@/lib/i18n/v4/company-door'

/**
 * Saif 10/12/2026: «in the company وين موجودة الشركة not where you are going to build … find all these kind of problems
 * they don't make sense», then «the button شوف الباكات not that visible, make it more visible and add it in more places».
 */
const read = (p: string) => readFileSync(p, 'utf8')

describe('«أنشئ حسابك» on the road of «سجّل شركتك»', () => {
  it('knows the company road from the destination', () => {
    expect(forCompany('/ar/fournisseur/inscription', 'ar')).toBe(true)
    expect(forCompany('/fr/fournisseur/inscription?metier=architecte', 'fr')).toBe(true)
    expect(forCompany('/ar/client', 'ar')).toBe(false)
    expect(forCompany('/ar/fournisseur/inscriptionx', 'ar')).toBe(false)
    expect(forCompany('', 'ar')).toBe(false)
  })

  it('asks where the company is, not where he builds — and only once (Saif 10/12/2026: not in the account step)', () => {
    // the password road (no SMS) still asks it, in the company's words
    expect(companyDoorText('ar').govTitle).toBe('وين موجودة الشركة؟')
    expect(companyDoorText('fr').govTitle).toBe('Où se trouve votre société ?')
    const form = read('components/ds/auth/SignupFormDs.tsx')
    expect(form).toMatch(/\{!company && \(\s*<div className="ax-f" data-picker>/)
    expect(form).toContain('data-pk-title={govTitle}')
    expect(form).not.toContain('companyDoorText')
  })

  it('every step of the road speaks of the company, and hides «عندك شركة؟» for one who is signing his up', () => {
    const door = read('app/[locale]/client/entrer/page.tsx')
    expect(door).toContain('const company = forCompany(next, locale)')
    expect(door).toContain('pro={!company}')
    expect(door).toContain('company={company}')
    expect(read('app/[locale]/client/entrer/code/page.tsx')).toContain("pro={!forCompany(pending.next ?? '', locale)}")
    const email = read('app/[locale]/client/entrer/email/page.tsx')
    for (const k of ['c.emailLede', 'c.emailSavedLede', 'c.emailLaterHint', 'pro={!company}']) expect(email).toContain(k)
    const pass = read('app/[locale]/client/inscription/page.tsx')
    for (const k of ['c.passLede', 'c.govTitle', 'c.emailHint', 'pro={!company}']) expect(pass).toContain(k)
    expect(read('components/ds/auth/AuthShell.tsx')).toContain("{L('عندك شركة؟', ")
  })

  it('has the same keys in both languages, with no «ديفي» or «دار» in the company words', () => {
    expect(Object.keys(companyDoorText('fr')).sort()).toEqual(Object.keys(companyDoorText('ar')).sort())
    for (const text of Object.values(companyDoorText('ar'))) expect(text).not.toMatch(/ديفي|دار|تبني|حضيرة/)
  })
})

describe('client words a partner used to see', () => {
  const ar = getDict('ar')
  it('login, company sign-up, lead e-mail, invitation, notifications', () => {
    expect(read('components/ds/auth/LoginViews.tsx')).toContain("{L('ادخل لحسابك', 'Connectez-vous à votre compte')}")
    expect(ar.portal.signupTitle).toBe('سجّل في فضاء الشركاء')
    expect(ar.notify.email.leadSubject).not.toContain('ديفي')
    expect(ar.prospects.invite.text).not.toContain('إيميل تأكّدو')
    expect(ar.notify.kinds.article_published_mine).toBe('قطعتك تنشرت')
    expect(ar.err.choice_client_only).not.toContain('اخرج')
  })

  it('the contact name error asks for his name, not «بالعربية وبالفرنسية»', () => {
    expect(read('lib/actions/auth.ts')).toContain("if (values.contact.length < 2) return { error: 'your_name_required', values }")
    expect(read('lib/actions/company-link.ts')).toContain("if (values.contact.length < 2) return { error: 'your_name_required', values }")
  })
})

describe('«شوف الباكات» is a button, in more places', () => {
  it('on /pro: a button next to «افتح شركتك», at the top and at the end', () => {
    const pro = read('components/ds/pro/ProLive.tsx')
    expect(pro).toContain("{packsBtn('pro-packs')}")
    expect(pro).toContain("{packsBtn('pro-packs-end', true)}")
    expect(pro).not.toContain('<a className="po-link" href={packsHref} data-packs-link>')
    expect(read('styles/ds/pro.css')).toContain(':where(.ds-c-pro) .po-packs-btn {')
  })

  it('in the menu, in «اكتشف», and on the home page', () => {
    const header = read('components/PublicHeader.tsx')
    expect(header.match(/\{ href: to\('\/packs'\), label: L\('باكات الشركات', 'Packs entreprises'\), icon: 'coins' \}/g)).toHaveLength(2)
    expect(read('components/ds/home/HomeBottom.tsx')).toContain('<Link className="of-ad-packs" href={to(\'/packs\')}>')
  })
})

describe('the yearly plan has its own words (Saif 10/12/2026: «the context should change in the yearly plan»)', () => {
  it('the welcome months and the branches say the year', async () => {
    const { packOfferText } = await import('@/lib/i18n/v4/pack-offer')
    const { perkRows } = await import('@/components/ds/packs/perks')
    const ar = packOfferText('ar')
    expect(ar.welcome(3)).toContain('تخلّص شهر')
    expect(ar.welcomeYear(3)).toContain('تخلّص العام')
    expect(ar.welcomeYear(3)).toContain('15 شهر')
    expect(ar.branchesYear(1, '360 د.ت')).toContain('في العام')
    expect(packOfferText('fr').welcomeYear(2)).toContain('14 mois')
    const pack = { max_photos: 6, max_articles: 10, shows_phone: true, has_banner: false, featured: false, welcome_free_months: 3, branches_included: 1, branch_monthly_price: 30 }
    // formatNumber wraps a figure in bidi isolates (U+2066…U+2069): read the words without them
    const plain = (s: string) => s.replace(/[⁦-⁩]/g, '')
    const month = plain(perkRows(pack, 'catalogue', 'ar').map((r) => r.t).join(' | '))
    const year = plain(perkRows(pack, 'catalogue', 'ar', true).map((r) => r.t).join(' | '))
    expect(month).toContain('تخلّص شهر')
    expect(month).toContain('30 د.ت في الشهر')
    expect(year).toContain('تخلّص العام')
    expect(year).toContain('360 د.ت في العام')
    expect(year).not.toContain('في الشهر')
  })
})

describe('the pack and the period chosen on /packs go to the sign-up (Saif 10/12/2026: «الباك والمدّة يتعدّاو للتسجيل»)', () => {
  it('the path keeps them, clean, through the phone door', async () => {
    const { companySignupPath } = await import('@/lib/spaces')
    expect(companySignupPath('ar', undefined, 'banque', { pack: 'pro', bill: 'year' })).toBe('/ar/fournisseur/inscription?metier=banque&pack=pro&bill=year')
    expect(companySignupPath('ar', undefined, undefined, { pack: 'pro', bill: 'month' })).toBe('/ar/fournisseur/inscription?pack=pro')
    expect(companySignupPath('fr', undefined, undefined, { pack: 'x&y=1', bill: 'year' })).toBe('/fr/fournisseur/inscription?bill=year')
    const { citizenNext } = await import('@/lib/form')
    const next = '/ar/fournisseur/inscription?pack=pro&bill=year'
    expect(citizenNext(next, 'ar')).toBe(next)
  })
  it('/packs links with them, the page passes them, the wizard opens on them', () => {
    const ds = read('components/ds/packs/PacksDs.tsx')
    expect(ds).toContain("if (code) q.set('pack', code)")
    expect(ds).toContain("if (yearOn) q.set('bill', 'year')")
    expect(ds).toContain('visitorHref={signup(p.code)}')
    expect(ds).toContain('visitorHref={signup(sel)}')
    const page = read('app/[locale]/fournisseur/inscription/page.tsx')
    expect(page).toContain('companySignupPath(locale, invited ? sp.invitation : undefined, sp.metier, { pack: sp.pack, bill: sp.bill })')
    // 19/12/2026: else the trial card («جرّب 3 شهور ببلاش»)
    expect(page).toContain('defaultPack: wizardPacks.some((x) => x.code === sp.pack) ? sp.pack : trialCard ? TRIAL_PACK : undefined')
    expect(page).toContain("defaultPeriod: sp.bill === 'year' ? 'year' : 'month'")
    const wizard = read('components/CompanyWizard.tsx')
    expect(wizard).toContain('fitting.find((p) => p.code === defaultPack) ?? fitting.find((p) => p.featured) ?? fitting[0]')
    expect(wizard).toContain("useState<'month' | 'year'>(defaultPeriod)")
  })
})

describe('his word of 10/12/2026: the bank answers in its words, the architect opens his office', () => {
  it('a financing request: the monthly payment and the final answer, never «للوحدة»', async () => {
    const { v4espacesAr, v4espacesFr } = await import('@/lib/i18n/v4/espaces')
    expect(v4espacesAr.requests.priceFinancing).toBe('القسط الشهري التقريبي (د.ت)')
    expect(v4espacesAr.requests.delayFinancing).toBe('أجل الردّ النهائي (بالأيّام)')
    expect(v4espacesFr.requests.priceFinancing).toBe('Mensualité estimée (DT)')
    const card = read('components/espaces/partner/LeadCard.tsx')
    expect(card).toContain("const fin = l.kind === 'financing'")
    expect(card).toContain('<span>{priceLabel}</span>')
    expect(card).toContain('<span>{delayLabel}</span>')
    const { ep } = await import('@/lib/i18n/esp-partenaire')
    for (const k of ['sentFinancing', 'sentFinancingNoDays', 'waTextFinancing', 'sentPlain', 'sentPlainNoDays', 'waTextPlain'] as const) expect(ep('ar').req[k], k).not.toContain('للوحدة')
    for (const k of ['sentFinancing', 'waTextFinancing', 'sentPlain', 'waTextPlain'] as const) expect(ep('fr').req[k], k).not.toContain('l’unité')
    const page = read('app/[locale]/fournisseur/(portal)/contacts/[id]/page.tsx')
    expect(page).toContain("lead.kind === 'financing'")
    expect(page).toContain('fill(words.wa, {')
    expect(page).toContain('fill(words.subject, { item, company: st.company })')
  })
  it('an architect: «مكتبك» in the steps, the name, the button and the title', () => {
    const w = read('components/CompanyWizard.tsx')
    expect(w).toContain("const office = kind === 'architecte' || kind === 'architecteinterieur'")
    for (const k of ["L('مكتبك', 'Cabinet')", "L('عرّفنا بمكتبك', 'Votre cabinet')", "L('اسم المكتب', 'Nom du cabinet')", "L('افتح مكتبك', 'Ouvrir mon cabinet')", '{office && titleOffice ? titleOffice : title}']) expect(w).toContain(k)
    expect(getDict('ar').proSpace.wizardTitleOffice).toBe('افتح مكتبك')
    expect(read('app/[locale]/fournisseur/inscription/page.tsx')).toContain('titleOffice={s.wizardTitleOffice}')
  })
})
