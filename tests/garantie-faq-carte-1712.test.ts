import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { faqItems, faqJsonLd } from '@/lib/faq'
import { GUARANTEE } from '@/lib/garantie'
import { computeHasiba, choicesFromRecord, HASIBA_DEFAULTS } from '@/lib/hasiba'
import { hasibaParts, hasibaRange } from '@/lib/hasiba-stages'
import { PUBLIC_SECTIONS } from '@/lib/public-paths'
import { PUBLIC_PATHS } from '@/lib/seo'

const read = (p: string) => readFileSync(p, 'utf8')

/** Saif 17/12/2026: الضمان واضح، «الأسئلة المتكرّرة»، البطاقة مخبّية، الحاسبة في الصفحة الأولى، والأرقام ما تتقلبش. */
describe('الضمان: عشر سنين على الهيكل، والباقي على الشريك ولّا موش علينا', () => {
  it('ثلاثة أسطر بالترتيب، والجملة القصيرة فيها «على الهيكل»', () => {
    expect(GUARANTEE.lines.map((l) => l.kind)).toEqual(['ours', 'partner', 'not'])
    expect(GUARANTEE.short.ar).toBe('ضمان عشر سنين على الهيكل (الغروزوفر)')
    expect(GUARANTEE.lines[0].body.ar).toContain('نصلحوه على حسابنا')
    expect(GUARANTEE.lines[1].body.ar).toContain('ضمانها عند الشريك')
  })

  it('ما عادش «ضمان عشر سنين» من غير «على الهيكل» في الموقع والعروض', () => {
    for (const f of ['components/ds/home/HomeMiddle.tsx', 'app/[locale]/commencer/commencer-view.tsx', 'lib/i18n/v4/espaces.ts', 'lib/i18n/ar.ts']) {
      expect(read(f), f).not.toMatch(/ضمان عشر سنين\.|ضمان عشر سنين\.'|والضمان عشر سنين\./)
    }
    expect(read('components/ds/home/HomeTop.tsx')).not.toContain("'جودة مضمونة'")
    expect(read('public/presentations/client-ar.html')).toContain('<b>ضمان 10 سنوات</b><span>على الهيكل (الغروزوفر)</span>')
    expect(read('public/presentations/client.html')).toContain('<b>Garantie 10 ans</b><span>Sur le gros œuvre</span>')
  })

  it('الصندوق في «كيف تشتغل» (#garantie) وفي صفحة الدار الاقتصادية', () => {
    expect(read('app/[locale]/comment-ca-marche/page.tsx')).toContain('<Garantie locale={locale} id="garantie" />')
    expect(read('app/[locale]/maison-eco/page.tsx')).toContain('<Garantie locale={locale} id="mx-garantie" as="h3" compact />')
  })
})

describe('«الأسئلة المتكرّرة»', () => {
  const items = faqItems()
  it('صفحة عمومية في الخريطة وفي أسفل الصفحة، وستّة أسئلة في الصفحة الأولى', () => {
    expect(PUBLIC_SECTIONS).toContain('questions')
    expect(PUBLIC_PATHS).toContain('/questions')
    expect(read('components/SiteFooter.tsx')).toContain("to('/questions')")
    expect(items.filter((i) => i.home)).toHaveLength(6)
    expect(items[0].garantie).toBe(true)
    expect(read('app/[locale]/page.tsx')).toContain('<HomeFaq locale={locale} />')
  })

  it('الأسئلة اللي تستنّى جوابو موش مكتوبة', () => {
    const qs = items.map((i) => i.q.ar).join(' | ')
    for (const wait of ['وين تخدمو', 'نبطّل', 'رخصة البناء', 'الرسم العقاري']) expect(qs).not.toContain(wait)
  })

  it('الأرقام في العربي معزولة (30 %، التليفون)، والـ JSON-LD بلا علامات العزل', () => {
    const ar = items.map((i) => i.a.ar).join(' ')
    expect(ar).toContain('⁦30 %⁩')
    // 22/12/2026: البلوك موش أقلّ، والدار الاقتصادية بلا 690 مكتوبة
    expect(ar).not.toMatch(/690|ينقّص|أرخص/)
    expect(ar).toMatch(/⁦98 120 630⁩/)
    const ld = JSON.stringify(faqJsonLd('ar', items))
    expect(ld).not.toMatch(/[⁦-⁩]/)
    expect(ld).toContain('"@type":"FAQPage"')
  })
})

describe('«بطاقة اللّبنة» مخبّية بزرّ في الإدارة', () => {
  it('الصفحة الأولى، أسفل الصفحة، الخريطة وصفحتها يقراو الزرّ', () => {
    expect(read('app/[locale]/page.tsx')).toContain('{cardOffers && <HomeCarte')
    expect(read('components/SiteFooter.tsx')).toContain("...(cardOpen ? [{ href: to('/carte-labina')")
    expect(read('app/[locale]/carte-labina/page.tsx')).toContain('if (!(await publicCardOpen())) notFound()')
    expect(read('app/sitemap.ts')).toContain('publicCardOpen()')
    expect(read('supabase/migrations/20270506090000_carte_publique.sql')).toMatch(/public_open boolean not null default false/)
  })
})

describe('«احسب دارك في دقيقة» = نفس حساب المحاكي', () => {
  it('المحاكي يستعمل نفس hasibaParts/hasibaRange', () => {
    const data = read('lib/simulator-data.ts')
    expect(data).toContain('const parts = hasibaParts(amounts)')
    expect(data).toContain('hasibaRange(parts, x, params.rangePercent, input.area)')
    expect(read('components/ds/home/HomeCalc.tsx')).toContain('hasibaRange(parts, stage, params.rangePercent, area)')
  })

  it('المرحلة تحمل اللي قبلها، والمدى ± النسبة', () => {
    const p = HASIBA_DEFAULTS
    const r = computeHasiba({ ...choicesFromRecord({}, p), area: 100, floors: 1 }, p, 0.19, 0)
    const parts = hasibaParts(r.ht)
    const go = hasibaRange(parts, 'gros_oeuvre', p.rangePercent, 100)
    const semi = hasibaRange(parts, 'semi_fini', p.rangePercent, 100)
    expect(semi.total).toBeGreaterThan(go.total)
    expect(semi.low).toBeLessThan(semi.total)
    expect(semi.high).toBeGreaterThan(semi.total)
    expect(Math.round(semi.perM2)).toBe(Math.round(semi.total / 100))
  })
})
