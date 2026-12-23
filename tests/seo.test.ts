import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { browserOf, deviceOf, fromAd, quietPath } from '@/lib/install-prompt'
import { PUBLIC_PATHS, SITE_URL, isPrivatePath, languagesOf, organizationJsonLd, seoFor, splitPath } from '@/lib/seo'

/**
 * البحث والتطبيق — صاحب المشروع (25/11/2026): «let do seo … super powerful and smart and clean on google and bing … from
 * a to z … some powerful ai result geo», ثمّ «any one that come from the ads first we want max conversion so all of them
 * install the pwa depend on the client phone ios or android».
 */

const read = (file: string) => readFileSync(file, 'utf8')

describe('الرابط الأصلي واللغتين', () => {
  it('المسار بلا اللغة، والعربية افتراضية', () => {
    expect(splitPath('/ar/contact')).toEqual({ locale: 'ar', path: '/contact' })
    expect(splitPath('/fr')).toEqual({ locale: 'fr', path: '' })
    expect(splitPath('/en/x')).toBeNull()
    expect(languagesOf('/simulateur')).toEqual({ ar: `${SITE_URL}/ar/simulateur`, fr: `${SITE_URL}/fr/simulateur`, 'x-default': `${SITE_URL}/ar/simulateur` })
  })

  it('صفحة عمومية: canonical، hreflang، وصفها، وصورة المشاركة', () => {
    const meta = seoFor('fr', '/fr/simulateur', fr)
    expect(meta.alternates?.canonical).toBe(`${SITE_URL}/fr/simulateur`)
    expect(meta.description).toBe(fr.seo.pages['/simulateur'])
    expect(meta.robots).toMatchObject({ index: true, follow: true })
    expect(JSON.stringify(meta.openGraph)).toContain('/og-labina.jpg')
  })

  it('الفضاءات الخاصّة ما تدخلش للبحث', () => {
    for (const path of ['/admin', '/admin/montage', '/client', '/fournisseur/demandes', '/connexion', '/projet/abc', '/choix/ART-1/devis']) expect(isPrivatePath(path), path).toBe(true)
    for (const path of ['', '/simulateur', '/choix', '/choix/ART-1', '/realisations/villa']) expect(isPrivatePath(path), path).toBe(false)
    expect(seoFor('ar', '/ar/admin/montage', ar).robots).toEqual({ index: false, follow: false })
    // بلا مسار (فضاء محمي، الـmiddleware ما بعثوش): noindex
    expect(seoFor('ar', null, ar).robots).toEqual({ index: false, follow: false })
    // كلّ صفحة تعطي مسارها (pageSeo)، والـlayout ما يقراش الطلب: الصفحات العمومية تتخبّى (04/12/2026)
    expect(read('middleware.ts')).not.toContain("headers.set('x-labina-path'")
    expect(read('app/[locale]/layout.tsx')).not.toMatch(/headers\(\)|x-labina-path/)
    for (const layout of ['admin', 'client', 'fournisseur', 'connexion']) expect(read(`app/[locale]/${layout}/layout.tsx`), layout).toContain('export const metadata = NOINDEX')
  })

  it('كلّ صفحة عمومية في الخريطة لها وصف باللغتين، ولها صفحة', () => {
    for (const path of PUBLIC_PATHS) {
      const key = path || '/'
      expect((ar.seo.pages as Record<string, string>)[key], key).toBeTruthy()
      expect((fr.seo.pages as Record<string, string>)[key], key).toBeTruthy()
      const dir = path ? `app/[locale]${path}` : 'app/[locale]'
      expect(readdirSync(dir), dir).toContain('page.tsx')
    }
    // «العروض السكنية» مخبّية بكلمتو: موش في الخريطة
    expect(PUBLIC_PATHS as readonly string[]).not.toContain('/offres')
  })
})

describe('robots، sitemap، والذكاء الاصطناعي', () => {
  it('robots: الواجهة مفتوحة (حتّى لمحرّكات الذكاء الاصطناعي)، الفضاءات والـAPI مسكّرة، والخريطة', () => {
    const robots = read('app/robots.ts')
    for (const bot of ['GPTBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended', 'Bingbot']) expect(robots, bot).toContain(`'${bot}'`)
    for (const closed of ["'/api/'", "'/ar/admin'", "'/ar/fournisseur'", "'/ar/client'"]) expect(robots, closed).toContain(closed)
    expect(robots).toContain('sitemap: `${SITE_URL}/sitemap.xml`')
  })

  it('sitemap: الصفحات باللغتين وتفاصيلها العمومية من نفس الحافظة', () => {
    const map = read('app/sitemap.ts')
    for (const source of ['publicStories(500)', 'publicModels()', 'publicMethods()', 'publicDirectory(undefined, undefined, undefined)', 'publicCatalogue(undefined, undefined)']) expect(map, source).toContain(source)
    // صفحة فرنسية مازالت بالعربي ما تدخلش (النصوص بالفرنسية، 04/12/2026): hreflang بلا fr
    expect(map).toContain('const languages = french ? languagesOf(path) :')
    expect(map).toContain('alternates: { languages }')
  })

  it('llms.txt: الشركة، الخدمات، والروابط — بلا إسم المسيّر', () => {
    const llms = read('public/llms.txt')
    expect(llms.startsWith('# AL LABINA')).toBe(true)
    for (const piece of ['RNE 2005254J', '+216 98 120 630', 'contact@allabina.site', 'https://www.allabina.site/ar/commencer']) expect(llms, piece).toContain(piece)
  })

  it('IndexNow: المفتاح ملفّ عمومي باسمو، والسكريبت يقرا الخريطة', () => {
    const key = readdirSync('public').find((f) => /^[0-9a-f]{32}\.txt$/.test(f))
    expect(key).toBeTruthy()
    expect(read(`public/${key}`).trim()).toBe(key!.replace('.txt', ''))
    expect(read('scripts/indexnow.mjs')).toContain("'https://api.indexnow.org/indexnow'")
  })

  it('بطاقة الشركة: GeneralContractor، العنوان، الهاتف، الشبكات، بلا إسم المسيّر', () => {
    const graph = JSON.stringify(organizationJsonLd('ar', ar))
    for (const piece of ['GeneralContractor', '"addressLocality":"Sfax"', '+21698120630', 'instagram.com/allabina11', '2005254J']) expect(graph, piece).toContain(piece)
    expect(read('app/[locale]/page.tsx')).toContain('organizationJsonLd(locale, t)')
  })
})

describe('ثبّت التطبيق', () => {
  const IPHONE_SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
  const IPHONE_CHROME = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1'
  const ANDROID_CHROME = 'Mozilla/5.0 (Linux; Android 14; SM-A546B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36'
  const FB_IN_APP = 'Mozilla/5.0 (Linux; Android 14; SM-A546B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/480.0]'
  const INSTA_IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0'
  const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15'

  it('التليفون والمتصفّح', () => {
    expect(deviceOf(IPHONE_SAFARI)).toBe('ios')
    expect(deviceOf(IPAD, 5)).toBe('ios')
    expect(deviceOf(IPAD, 0)).toBe('desktop')
    expect(deviceOf(ANDROID_CHROME)).toBe('android')
    expect(browserOf(IPHONE_SAFARI)).toBe('safari')
    expect(browserOf(IPHONE_CHROME)).toBe('chrome')
    expect(browserOf(ANDROID_CHROME)).toBe('chrome')
    expect(browserOf(FB_IN_APP)).toBe('in-app')
    expect(browserOf(INSTA_IOS)).toBe('in-app')
  })

  it('الجاي من الإشهار: Google، Meta، TikTok، Microsoft، ولّا utm مدفوع', () => {
    for (const search of ['?gclid=x', '?fbclid=x', '?ttclid=x', '?msclkid=x', '?utm_source=facebook&utm_medium=paid_social', '?utm_medium=cpc']) expect(fromAd(search), search).toBe(true)
    for (const search of ['', '?utm_source=newsletter&utm_medium=email', '?ref=home']) expect(fromAd(search), search).toBe(false)
  })

  it('ما يبانش في الإدارة وفضاء الشريك والدخول', () => {
    for (const path of ['/ar/admin', '/fr/admin/montage', '/ar/fournisseur', '/ar/connexion', '/ar/application']) expect(quietPath(path), path).toBe(true)
    for (const path of ['/ar', '/ar/simulateur', '/ar/client']) expect(quietPath(path), path).toBe(false)
  })

  it('عامل الخدمة: التنقّل للأنترنت أوّلاً، وما يخبّي حتّى صفحة', () => {
    const sw = read('public/sw.js')
    expect(sw).toContain("if (request.mode === 'navigate') {")
    expect(sw).toContain("if (request.method !== 'GET') return")
    // السرعة 16: الطلب اللي بعثو المتصفّح وعامل الخدمة يفيق (navigation preload)، ولّا طلب جديد، والصفحة الصغيرة كي يطيح
    expect(sw).toContain('return (await event.preloadResponse) || (await fetch(request))')
    expect(sw).toContain('return (await caches.match(OFFLINE)) || Response.error()')
    // 23/12/2026: يحفظ التصاور العمومية وملفّات التطبيق برك (tests/sw-tsawer.test.ts) — حفظة وحدة، في save()، ولا صفحة
    expect(sw.match(/cache\.(put|addAll)\(/g)).toHaveLength(1)
    expect(sw).not.toMatch(/\/(ar|fr)\b/)
    expect(read('components/InstallApp.tsx')).toContain("navigator.serviceWorker.register('/sw.js')")
  })

  it('ما يتحفظ حتّى شيء على الجهاز (سياسة الخصوصية): ذاكرة الزيارة برك', () => {
    const install = read('components/InstallApp.tsx')
    expect(install).not.toMatch(/localStorage|document\.cookie/)
    expect(install).toContain('sessionStorage')
  })

  it('آيفون: الخطوات الجديدة (⋯ ← مشاركة ← الشاشة الرئيسية)، وداخل فيسبوك: حلّ المتصفّح', () => {
    expect(ar.install.iosSteps.join(' ')).toContain('«⋯»')
    expect(ar.install.iosSteps.join(' ')).toContain('إضافة إلى الشاشة الرئيسية')
    expect(fr.install.iosSteps.join(' ')).toContain('Sur l’écran d’accueil')
    expect(ar.install.inApp).toContain('فتح في المتصفّح')
    // صفحة «ثبّت التطبيق» يوصلها الزائر من الرأس (قائمته) ولّا من أسفل الصفحة — رأس التصميم وأسفله (06/12/2026)
    // ما فيهمش رابط ليها: هذا الاختبار يبقى أحمر حتى يتزاد الرابط
    const chrome = read('components/PublicHeader.tsx') + read('components/SiteFooter.tsx')
    expect(chrome).toContain("to('/application')")
  })
})
