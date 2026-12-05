import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * الصفحة الأولى على الحاسوب (24/11/2026): «نحبّها قريبة» من موقع شركة بناء أوروبية بعثو صاحب
 * المشروع — المراحل، «من نحن؟»، المشاريع بالصور، المهنيين، الشركاء و«اتّصل بنا».
 */
const read = (file: string) => readFileSync(file, 'utf8')
const HOME = read('app/[locale]/page.tsx')
const DESK = read('components/HomeDesk.tsx')
const CSS = read('app/globals.css')

describe('الصفحة الأولى على الحاسوب', () => {
  it('الأقسام الجديدة على الحاسوب وحده: الهاتف واللوحة ما تبدّلوش', () => {
    for (const id of ['home-about', 'home-works', 'home-join', 'home-partners', 'home-contact']) {
      expect(DESK, id).toMatch(new RegExp(`<section id="${id}"[^>]*className="[^"]*\\bhidden\\b[^"]*\\blg:block\\b`))
    }
    // الهويّة الصفراء (05/12/2026): البلوك الفحمي بالبطاقات الثلاث يبان في كلّ الشاشات، التليفون زادة. الشعار
    // «نحسبوها قبل ما نبنيوها.» طلع للواجهة (العنوان الكبير)، وهنا اسم البطاقات باش ما يتعاودش مرّتين
    expect(DESK).toContain('<section id="home-phases" aria-labelledby="calc-title" className="calc-band">')
    expect(DESK).toContain('{a.phasesLabel}\n          </h2>')
    expect(DESK).not.toContain('calcTitle')
    // تصاور البطاقات الثلاث في public/accueil (تتحفظ نهار، السرعة 16)
    for (const name of ['haykal', 'tajhiz', 'tashtib']) {
      expect(DESK).toContain(`'/accueil/calc-${name}.webp'`)
      expect(existsSync(`public/accueil/calc-${name}.webp`), name).toBe(true)
    }
    expect(DESK).toContain('className="home-totop hidden lg:grid"')
    // الأبواب الثلاثة تحت تبقى للهاتف واللوحة؛ على الحاسوب في بلاصتها «اتّصل بنا»
    expect(HOME).toContain('<section className="border-t border-line bg-canvas lg:hidden">')
    // والتنسيق كلّو من 1024 بكسل فما فوق
    const block = CSS.slice(CSS.indexOf('الصفحة الأولى على الحاسوب'), CSS.indexOf('/* ── الطباعة:'))
    expect(block).toMatch(/^الصفحة الأولى على الحاسوب[\s\S]*?\*\/\n@media \(min-width: 1024px\) \{/)
  })

  it('الأقسام في الصفحة، بالترتيب: الواجهة، المراحل، «من نحن؟»، … «اتّصل بنا»', () => {
    // 24/11/2026: «واجهة الشركاء والإعلانات تجي بعد تقديم الفريق وأعماله» — الواجهة الإشهارية بعد المشاريع والقصص
    // الواجهة متاع الحاسوب (الهاتف عندو وحدة قبل الأبواب، 25/11/2026)
    const order = ['<section className="home-hero', '<HomePhases ', '<HomeAbout ', '<HomeWorks ', '<AdShowcase locale={locale} t={t} className="max-sm:hidden" media="(min-width: 640px)" />', '<HomeJoin ', '<HomePartners ', '<HomeContact ', '<HomeToTop ']
    const at = order.map((x) => HOME.indexOf(x))
    for (const [i, x] of order.entries()) expect(at[i], x).toBeGreaterThan(-1)
    expect([...at].sort((a, b) => a - b)).toEqual(at)
    // الرأس شفّاف فوق الصورة على الحاسوب: ملفوف، لا مبدَّل
    // بلا جلسة: الصفحة الأولى مخبّية، والحساب يجي في المتصفّح (04/12/2026، tests/static-public.test.ts)
    expect(HOME).toMatch(/<div className="home-over">\s+<PublicHeader locale=\{locale\} t=\{t\} \/>\s+<\/div>/)
    expect(HOME).toContain('<div id="top" className="min-h-dvh bg-ground">')
  })

  it('المراحل الثلاث: الكبرى والثانوية لصفحة الطريقتين، والتشطيبات للكاتالوج', () => {
    for (const dict of [ar, fr]) {
      expect(dict.accueil.phases.map((p) => p.title)).toEqual([dict.sim.grosOeuvre, dict.sim.secondOeuvre, dict.sim.finitions])
      expect(dict.accueil.aboutPoints.length).toBe(4)
    }
    expect(DESK).toContain('const hrefs = [`/${locale}/methodes`, `/${locale}/methodes`, `/${locale}/choix`]')
  })

  it('المشاريع بالصور تمشي لنفس الأبواب متاع «ابدأ مشروعك»', () => {
    expect(DESK).toContain("href: `/${locale}/simulateur?kind=construction`")
    expect(DESK).toContain("href: `/${locale}/commencer?type=immeuble`")
    expect(DESK).toContain("href: `/${locale}/simulateur?kind=amenagement`")
    for (const name of ['maison', 'immeuble', 'amenagement', 'apropos', 'chantier-hero', 'chantier-1', 'chantier-2', 'chantier-3', 'chantier-4']) {
      expect(existsSync(`public/accueil/${name}.webp`), name).toBe(true)
    }
  })

  it('الواجهة على الحاسوب: التصويرة خلفية على كامل العرض، ونسختها تحت النصّ للهاتف واللوحة وحدهم', () => {
    const block = CSS.slice(CSS.indexOf('الصفحة الأولى على الحاسوب'), CSS.indexOf('/* ── الطباعة:'))
    expect(block).toContain("url('/accueil/chantier-hero.webp') center / cover no-repeat")
    expect(block).toMatch(/section\.home-hero:has\(#hero-actions\) \.home-hero-team > img \{\s+display: none;/)
  })

  it('ما ينكتبش اللي ما عندناش: لا شهادات، لا فروع، لا فريق، ولا «يثقوا فينا»', () => {
    for (const dict of [ar, fr]) {
      const text = JSON.stringify(dict.accueil)
      expect(text).not.toMatch(/QUALIBAT|RGE|certifi|شهادة|فروع|agences|confiance|يثقوا|وثقوا/i)
    }
    // الشريك يبان باسمه تحت شعارو: «(مثال)» ما يتخبّاش
    expect(DESK).toContain('<span>{p.company_name}</span>')
    // ونفس النظرة متاع الشريط الدوّار، لا جدول آخر
    expect(HOME).toContain('publicBanners()')
    expect(read('lib/public-cache.ts')).toContain("kept('banners', () => getBanners())")
    expect(DESK).not.toMatch(/from\('|sb\(\)/)
  })

  it('«اتّصل بنا»: هاتف اللَّبنة وبريدها ومقرّها، وأبواب الطلبات — بلا نموذج حرّ وبلا رقم شريك', () => {
    expect(DESK).toContain('href={companyPhoneHref()}')
    expect(DESK).toMatch(/dir="ltr" className="num[^"]*"[^>]*>\s*\{companyPhoneLabel\(\)\}/)
    expect(DESK).toContain('href={`mailto:${COMPANY.email}`}')
    expect(DESK).not.toContain('<form')
    for (const path of ['/commencer', '/professionnels', '/fournisseur/inscription', '/publicite']) expect(DESK, path).toContain(`href: \`/\${locale}${path}\``)
  })
})
