import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
// @ts-expect-error -- next.config.mjs جافاسكريبت بلا تعريف أنواع
import rawConfig, { PRESENTATION_DECKS } from '../next.config.mjs'

/**
 * العروض التجارية على التابلات (06/12/2026) — صاحب المشروع: «للثلاثة عروض نحبّ نحلّهم على التابلات … زيد
 * راوتر باش نحلّهم في البراوزر … اعمل اللي يلزم». الملفّات جاهزة من دوسي `allabina-presentations` في
 * public/presentations، والتصاور والأيقونات داخل نفس الدوسي (ما فمّاش «../»).
 */

type Redirect = { source: string; destination: string; permanent: boolean }
type HeaderRule = { source: string; headers: { key: string; value: string }[] }
const config = rawConfig as { redirects: () => Promise<Redirect[]>; headers: () => Promise<HeaderRule[]> }

const DIR = 'public/presentations'
const PAGES = ['index', 'index-ar', ...(PRESENTATION_DECKS as string[])]

describe('العروض التجارية (public/presentations)', () => {
  it('الثلاثة عروض وصفحة الاختيار موجودين، بالفرنسي وبالعربي', () => {
    expect(PRESENTATION_DECKS).toEqual(['client', 'fournisseurs', 'architectes', 'client-ar', 'fournisseurs-ar', 'architectes-ar'])
    for (const page of PAGES) expect(existsSync(join(DIR, `${page}.html`)), page).toBe(true)
  })

  it('كلّ ملفّ تطلبو الصفحات موجود في نفس الدوسي، وما فمّا حتّى «../»', () => {
    for (const page of PAGES) {
      const html = readFileSync(join(DIR, `${page}.html`), 'utf8')
      expect(html, page).not.toContain('../')
      const local = [...html.matchAll(/(?:src|href)="([^"#:?]+\.(?:webp|png|jpg|css|js|html))"/g)].map((m) => m[1])
      expect(local.length, page).toBeGreaterThan(0)
      for (const file of local) expect(existsSync(join(DIR, file)), `${page} → ${file}`).toBe(true)
    }
    for (const file of ['deck.css', 'deck-rtl.css', 'deck.js', 'demos.js']) expect(readFileSync(join(DIR, file), 'utf8')).not.toContain('../')
  })

  it('ما يبعثو شيء لحتّى خادم: لا fetch ولا فورم، والخطّ من Google برك', () => {
    for (const file of readdirSync(DIR).filter((f) => /\.(html|js)$/.test(f))) {
      const text = readFileSync(join(DIR, file), 'utf8')
      expect(text, file).not.toMatch(/fetch\(|XMLHttpRequest|sendBeacon|<form|localStorage|document\.cookie/)
      const hosts = new Set([...text.matchAll(/(?:src|href)="https:\/\/([^/"]+)/g)].map((m) => m[1]))
      for (const host of hosts) expect(['fonts.googleapis.com', 'fonts.gstatic.com'], `${file}: ${host}`).toContain(host)
    }
  })

  it('/presentations وروابطها القصيرة تتحوّل للملفّات (قبل الـmiddleware)', async () => {
    const redirects = await config.redirects()
    expect(redirects).toContainEqual({ source: '/presentations', destination: '/presentations/index.html', permanent: false })
    expect(redirects).toContainEqual({ source: '/presentations/ar', destination: '/presentations/index-ar.html', permanent: false })
    const deck = redirects.find((r) => r.source.startsWith('/presentations/:deck('))
    expect(deck?.destination).toBe('/presentations/:deck.html')
    for (const name of PRESENTATION_DECKS as string[]) expect(deck?.source).toContain(name)
  })

  it('الخطّ من Google مسموح في العروض وحدها، وما تطلعش في Google', async () => {
    const rules = await config.headers()
    const site = rules.find((r) => r.source === '/((?!api/).*)')?.headers.find((h) => h.key === 'Content-Security-Policy')?.value ?? ''
    const index = rules.findIndex((r) => r.source === '/presentations/:path*')
    expect(index).toBeGreaterThan(rules.findIndex((r) => r.source === '/((?!api/).*)'))
    const deck = rules[index].headers
    const csp = deck.find((h) => h.key === 'Content-Security-Policy')?.value ?? ''
    expect(csp).toContain('https://fonts.googleapis.com')
    expect(csp).toContain('https://fonts.gstatic.com')
    // باقي القواعد كيما الموقع: سكريبتات الموقع وحدو، ولا إطار من برّا
    expect(csp).toContain("script-src 'self'")
    expect(csp).toContain("frame-ancestors 'self'")
    expect(site).not.toContain('fonts.g')
    expect(deck).toContainEqual({ key: 'X-Robots-Tag', value: 'noindex, nofollow' })
  })

  /**
   * النسخ العربية (07/12/2026، «create ar vertion»): نفس الشاشات والأرقام، من اليمين لليسار.
   * الأرقام: مسافة عادية بين الآلاف تقسم «179 294» على رقمين يتقلبو من اليمين لليسار («294 179»)؛ المسافة
   * الضيّقة (&#8239;) وحدها تخلّي الرقم كامل. والهاتف بـ&nbsp; لنفس السبب.
   */
  describe('النسخ العربية', () => {
    const AR = ['client', 'fournisseurs', 'architectes']

    it('كلّ عرض عربي: lang=ar وdir=rtl، deck-rtl.css بعد deck.css، ونفس عدد الشاشات والعروض الحيّة', () => {
      for (const name of AR) {
        const fr = readFileSync(join(DIR, `${name}.html`), 'utf8')
        const ar = readFileSync(join(DIR, `${name}-ar.html`), 'utf8')
        expect(ar, name).toContain('<html lang="ar" dir="rtl">')
        expect(ar.indexOf('href="deck-rtl.css"'), name).toBeGreaterThan(ar.indexOf('href="deck.css"'))
        const demos = (html: string) => [...html.matchAll(/<section class="slide[^"]*"[^>]*?(?:data-demo="([^"]+)")?[^>]*>/g)].map((m) => m[1] ?? '')
        expect(demos(ar), name).toEqual(demos(fr))
      }
    })

    it('الأرقام والهاتف ما يتقلبوش: لا مسافة عادية بين الآلاف، والهاتف بـ&nbsp;', () => {
      for (const name of AR) {
        // النصّ الظاهر وحدو (موش أرقام الرسوم SVG)
        const text = readFileSync(join(DIR, `${name}-ar.html`), 'utf8').replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]*>/g, ' ')
        expect(text, name).not.toMatch(/\d \d{3}\b/)
        expect(text, name).not.toContain('98 124 111')
        expect(text, name).toContain('98&nbsp;124&nbsp;111')
        expect(text, name).toContain('/ar/')
        expect(text, name).not.toContain('/fr/')
      }
    })

    it('deck.js يعرف العربي: سهم «التالي» لليسار، الآلاف بمسافة ضيّقة، وزرّ الشبكة يرجع لصفحة الاختيار العربية', () => {
      const js = readFileSync(join(DIR, 'deck.js'), 'utf8')
      expect(js).toContain("document.documentElement.lang === 'ar'")
      expect(js).toContain('${RTL ? BACK : FWD}')
      expect(js).toContain("AR ? '\\u202F'")
      expect(js).toContain("index: 'index-ar.html'")
      const demos = readFileSync(join(DIR, 'demos.js'), 'utf8')
      expect(demos).toContain("D.lang === 'ar'")
      expect(demos).not.toMatch(/textContent = '[^']*(?:DT|m²)/)
    })

    it('صفحتي الاختيار تربطو بين بعضهم', () => {
      expect(readFileSync(join(DIR, 'index.html'), 'utf8')).toContain('href="index-ar.html"')
      const ar = readFileSync(join(DIR, 'index-ar.html'), 'utf8')
      expect(ar).toContain('<html lang="ar" dir="rtl">')
      expect(ar).toContain('href="index.html"')
      for (const name of AR) expect(ar).toContain(`href="${name}-ar.html"`)
    })
  })

  // Packs v2 (afcd229, 06/12): نفس السعات بالفرنسي وبالعربي، والمعماري بروفايل مجّاني + Studio بلا «−20 %».
  describe('الباكات v2 في العروض', () => {
    const page = (name: string) => readFileSync(join(DIR, `${name}.html`), 'utf8').replace(/<!--[\s\S]*?-->/g, '')
    // manager 10/12: the suppliers' free pack is off on live → no «Profil gratuit» band under the supplier packs; the
    // packs' extras are the team's services (service_fr / service_ar), said as such, never as self-serve tools
    it('المزوّدين: 25 / 120 / بلا حدّ، بلا بروفايل مجّاني، والخدمات يعملها الفريق، في الزوز', () => {
      for (const name of ['fournisseurs', 'fournisseurs-ar']) {
        const html = page(name)
        expect(html, name).not.toContain('class="free-band"')
        expect(html, name).not.toMatch(/(?:10 articles|10 قطع|60 articles|60 قطعة)/)
      }
      // the owner's new limits (12/12/2026): 5 / 10 catalogues
      expect(page('fournisseurs')).toContain('5 catalogues · 25 produits')
      expect(page('fournisseurs-ar')).toContain('5 كاتالوجات · 25 منتوج')
      expect(page('fournisseurs')).toContain('Notre équipe s’en charge : import Excel')
      expect(page('fournisseurs-ar')).toContain('فريق اللّبنة يدخّل ملفّ Excel')
      expect(page('architectes')).toContain('Notre équipe s’en charge : études de cas')
      expect(page('architectes-ar')).toContain('فريق اللّبنة يحضّرلك دراسات حالة')
    })
    it('المعماريين: بروفايل مجّاني + Studio، وما عادش «−20 %» في حتّى بلاصة', () => {
      for (const name of ['architectes', 'architectes-ar']) {
        const html = page(name)
        expect(html, name).toContain('Studio')
        expect(html, name).not.toMatch(/−20|20 ?%/)
      }
      expect(page('architectes')).toContain('Profil gratuit')
      expect(page('architectes-ar')).toContain('بروفايل مجّاني')
    })
    it('صورة الجليز الإسمنتي الجديدة في العروض الأربعة، والقديمة ما عادش', () => {
      for (const name of ['client', 'client-ar', 'fournisseurs', 'fournisseurs-ar']) {
        const html = page(name)
        expect(html, name).toContain('img/tiles-cour-')
        expect(html, name).not.toMatch(/tiles-700|tile-marble-300/)
      }
    })
  })
})
