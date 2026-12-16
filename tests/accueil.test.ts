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
const MIDDLE = read('components/ds/home/HomeMiddle.tsx')

describe('الصفحة الأولى على الحاسوب', () => {
  // التصميم الجديد (06/12/2026، «الصفحات اللي صمّمتها استعملهم كيما هوما»): الصفحة الأولى = index.html متاع
  // التصميم، نفس الأقسام في كلّ الشاشات (styles/ds/style.css يبدّل العرض)، بلا نسخة للحاسوب ونسخة للهاتف
  it('صفحة وحدة لكلّ الشاشات: أقسام التصميم داخل جذره، بلا «hidden lg:block»', () => {
    expect(HOME).toMatch(/<div className="ds">\s+<main id="main">/)
    expect(HOME).not.toMatch(/lg:hidden|hidden lg:block|max-sm:hidden|sm:hidden/)
    expect(HOME).not.toContain('HomeDesk')
    // «مراحل الأشغال» تنحّات من الصفحة الأولى (صاحب المشروع 08/12/2026: «remove this section»)، وما كانت في حتّى صفحة
    // أخرى: الكود متاعها تفسخ. تصاورها تقعد في public (متاع التصميم)
    expect(MIDDLE).not.toMatch(/HomePhasesDs|className="phases"|phase-structure/)
    expect(HOME).not.toMatch(/HomePhasesDs|id="phases"/)
    for (const name of ['phase-structure', 'phase-equip', 'phase-finish']) {
      for (const w of [520, 800, 1200]) expect(existsSync(`public/ds/images/${name}-${w}.webp`), `${name}-${w}`).toBe(true)
    }
  })

  it('الأقسام في الصفحة، بالترتيب: أقسام التصميم من الواجهة لـ«عندك مشروع؟»', () => {
    // «شركاؤنا» القسم الثاني (أمر صاحب المشروع 07/12/2026، #shuraka في index.html)؛ الشريط القديم تحت الفريق تلمّ فيه.
    // صاحب المشروع 08/12/2026: سطر أنواع صغير في الواجهة والتفاصيل في /projets؛ «مشاريعكم»، «من فكرتك… إلى دارك»
    // و«مع شكون تتعامل؟» رجعو في آخر الصفحة، بعد منتوجات الشركاء وقبل «عندك مشروع؟»
    // صاحب المشروع 08/12/2026 («flip these places»): كارطة البرنامج (HomeLbinaPromo) بعد «شركاؤنا»، و«دارك تتبنى» (HomeLbinaDs) بعد «مشاريعكم»
    // صاحب المشروع 08/12/2026 («remove this section»): «مراحل الأشغال» (HomePhasesDs) تنحّات
    // صاحب المشروع 08/12/2026: «من فكرتك… إلى دارك» (HomeJourney) تحت كارطة «لبنة بلبنة» طول
    // Saif 16/12/2026: «المنزل الاقتصادي السريع» ← كارطة «لبنة بلبنة» ← «شركاؤنا»
    const order = ['<HomeHero ', '<HomeMaisonEco ', '<HomeLbinaPromo ', '<HomeShuraka ', '<HomeJourney ', '<HomeOffers ', '<HomeProjects ', '<HomeLbinaDs ', '<HomeTeam ', '<HomeCta ']
    const at = order.map((x) => HOME.indexOf(x))
    for (const [i, x] of order.entries()) expect(at[i], x).toBeGreaterThan(-1)
    expect([...at].sort((a, b) => a - b)).toEqual(at)
    expect(HOME).not.toContain('<HomePartnersDs ')
    // الرأس شفّاف فوق الصورة (التصميم)، قبل جذر الصفحة
    // بلا جلسة: الصفحة الأولى مخبّية، والحساب يجي في المتصفّح (04/12/2026، tests/static-public.test.ts)
    expect(HOME).toContain('<PublicHeader locale={locale} t={t} overlay />')
    expect(HOME.indexOf('<PublicHeader ')).toBeLessThan(HOME.indexOf('<main id="main">'))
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
    // speed 10/12/2026: these rules moved from app/globals.css to styles/v4/home-legacy.css, imported by HomeDesk.tsx
    const LEGACY = read('styles/v4/home-legacy.css')
    const block = LEGACY.slice(LEGACY.indexOf('الصفحة الأولى على الحاسوب'))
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
