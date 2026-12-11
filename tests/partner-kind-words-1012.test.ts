import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { getDict } from '@/lib/i18n'
import { ep } from '@/lib/i18n/esp-partenaire'

/**
 * Saif 10/12/2026, «كمّل لوّج على حاجات أخرى ما تركبش»: in the bank's and the architect's spaces, words written for a
 * company that sells. An architect reads «المكتب» everywhere (as in the sign-up), a bank is not asked for payment
 * terms nor shows «its work», and a year subscription says it is one next to its monthly price.
 */
const read = (p: string) => readFileSync(p, 'utf8')
const ENTREPRISE = read('app/[locale]/fournisseur/(portal)/entreprise/page.tsx')
const VITRINE = read('app/[locale]/fournisseur/(portal)/vitrine/page.tsx')
const ABONNEMENT = read('app/[locale]/fournisseur/(portal)/abonnement/page.tsx')

describe('the architect reads «المكتب» in his space', () => {
  it('the tab, the title and the name field', () => {
    for (const locale of ['ar', 'fr'] as const) {
      const v = getDict(locale).v4espaces
      expect(v.page.tabs.office).toBe(locale === 'ar' ? 'ملفّ المكتب' : 'Fiche cabinet')
      expect(v.company.titleOffice).toBe(v.page.tabs.office)
      expect(v.form.nameOffice).toBe(locale === 'ar' ? 'اسم المكتب' : 'Nom du cabinet')
    }
    expect(read('components/espaces/partner/PageTabs.tsx')).toContain("label: kind === 'architect' ? g.office : g.company")
    expect(ENTREPRISE).toContain("state.kind === 'architect' ? w.titleOffice : w.title")
    expect(ENTREPRISE).toContain(".kind === 'architect' ? c.titleOffice : c.title")
    expect(VITRINE).toContain("space === 'architect' ? v.form.nameOffice : space === 'bank' ? v.form.nameBank : k.who.name")
    expect(read('components/espaces/partner/StepSheets.tsx')).toContain("state.kind === 'architect' ? f.nameOffice : state.kind === 'bank' ? f.nameBank : f.name")
  })

  it('the tags hint no longer says «صفحة شركتك»', () => {
    expect(getDict('ar').safhati.who.tagsHint).toContain('تبان في صفحتك.')
    expect(getDict('ar').safhati.who.tagsHint).not.toContain('شركتك')
    expect(getDict('fr').safhati.who.tagsHint).toContain('sur votre page.')
  })
})

describe('the bank', () => {
  it('is not asked for payment terms, and what was written is kept', () => {
    expect(ENTREPRISE).toMatch(/state\.kind === 'bank' \? \(\s*<input type="hidden" name="payment_terms"/)
    expect(ENTREPRISE).toContain('id="c-terms"')
  })

  it('shows the photos of its place, not «its work»', () => {
    expect(getDict('ar').v4espaces.page.photosBank).toBe('تصاور مؤسّستي')
    expect(getDict('fr').v4espaces.page.photosBank).toBe('Photos de mon établissement')
    expect(VITRINE).toContain("space === 'bank' ? w.photosBank : w.photos")
    expect(getDict('ar').v4espaces.form.nameBank).toBe('اسم البنك')
  })
})

describe('a year subscription says so on the pack card', () => {
  it('«اشتراك 12 شهر» next to the monthly price', () => {
    expect(ep('ar').pack.term).toBe('اشتراك {months}')
    expect(ep('fr').pack.term).toBe('Abonnement de {months}')
    expect(ABONNEMENT).toContain("x.status === 'active' && x.pack_code === running.pack_code && x.starts_on <= today && x.ends_on >= today")
    expect(ABONNEMENT).toContain('{current && current.months > 1 && (')
    expect(ABONNEMENT).toContain('<span id="pack-term">{fill(e.term, { months: monthsText(t.lbina, current.months) })}</span>')
  })
})

describe('Arabic counts of years, designs and the fence', () => {
  it('«5 سنوات», «15 سنة», «12 سنة خبرة»: 3 to 10 plural, 11 and more singular', async () => {
    const { yearsWord } = await import('@/lib/format')
    expect([1, 3, 5, 7, 10, 11, 12, 15, 25].map((n) => yearsWord('ar', n))).toEqual(['سنة', 'سنوات', 'سنوات', 'سنوات', 'سنوات', 'سنة', 'سنة', 'سنة', 'سنة'])
    expect([1, 5].map((n) => yearsWord('fr', n))).toEqual(['an', 'ans'])
    expect(read('components/ds/partenaire/PartnerAsk.tsx')).toContain("{`${y} ${yearsWord(fr ? 'fr' : 'ar', y)}`}")
    expect(read('components/espaces/partner/LeadCard.tsx')).toContain('{yearsWord(locale, l.duration_years)}')
    expect(read('app/[locale]/fournisseur/(portal)/contacts/[id]/page.tsx')).toContain('{yearsWord(locale, lead.duration_years)}')
    const arch = read('components/ds/architecte/ArchitectDs.tsx')
    expect(arch).toContain("const yearsWord = `${yearsUnit(locale, years ?? 5)} ${L('خبرة', 'd’expérience')}`")
    // 11/12/2026: نفس القاعدة متاع الموقع الكلّ (arCount): من 3 لـ10 «تصاميم»، والباقي «تصميم»
    expect(arch).toContain("arCount(n, 'تصميم', 'تصاميم')")
    expect(arch).not.toContain("L('سنين خبرة'")
    expect(getDict('ar').v4adminAreas.apps.years).toBe('{n} {unit} خبرة')
  })

  it('a fence request has no empty «المساحة المطلوبة —» row', () => {
    expect(read('app/[locale]/citoyen/(espace)/demandes/[id]/page.tsx')).toContain("{(request.work_kind !== 'cloture' || !!request.desired_area_m2) && (")
  })
})

describe('the public pages of a bank and an architect', () => {
  it('a bank\'s reviews come from a financing, an architect\'s example is an office', () => {
    const page = read('components/ds/partenaire/PartnerDs.tsx')
    expect(page).toContain("L('الآراء تجي كي يتعامل الحريف معاهم في تمويل مشروعه.'")
    expect(page).toContain("L('مكتب تجريبي حضّرتو اللّبنة، باش تشوف كيفاش تبان صفحة المعماري.'")
  })
})

describe('more counts found by the page scan (10/12/2026)', () => {
  it('«3 شركاء», «x / 20 مرحلة مكتملة», «7 سنوات خبرة», «12 تصويرة»', () => {
    expect(read('components/ds/home/HomeShuraka.tsx')).toContain("total <= 10 ? 'شركاء في اللَّبنة' : 'شريك في اللَّبنة'")
    const lbina = read('components/ds/home/HomeLbinaDs.tsx')
    expect(lbina).toContain("L('مرحلة مكتملة', 'étapes terminées')")
    expect(lbina).not.toContain("L('مراحل مكتملة'")
    expect(read('app/[locale]/architectes/architectes-view.tsx')).toContain("{yearsWord(locale, x.experience_years)} {L('خبرة', 'd’expérience')}")
    expect(read('components/admin/fariq/PositionCard.tsx')).toContain('{yearsWord(locale, years)}')
    expect(getDict('ar').v4espaces.page.atOnce).toBe('تنجم تختار حتى {n} {n|تصويرة|تصاور} في مرّة.')
  })

  it('one spelling: «كاتالوج», never «كاتالوغ»', () => {
    for (const p of ['lib/i18n/ar.ts', 'lib/i18n/esp-partenaire.ts', 'app/[locale]/presentation/page.tsx']) expect(read(p)).not.toMatch(/كاتالوغ|كتالوغ/)
  })
})
