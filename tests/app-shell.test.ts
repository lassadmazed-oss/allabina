import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import manifest, { APP_COLORS } from '@/app/manifest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * وجهة صاحب المشروع، 19/11/2026 ليلاً (كلام منطوق):
 *   «الواجهة متاع البلاتفورم على الآيفون، بصفة عامّة البورتابلوات، نحبّو نحسّنوها: برشا كتيبة،
 *   ماهيش منظّمة … هاتو نبعثلك اللوجو … غدوة إذا كان نقلبوها أبليكاسيون، نحبّوها تبدا منظّمة من
 *   الأوّل، معناها تتقبل عند البلاي ستور والآب ستور … باش ما نبداوش من الأوّل: نخدموها صحيح».
 */

const read = (file: string) => readFileSync(file, 'utf8')
/** الصفحة ومعاها الملفّ المشترك اللي ترسمو (./models-list، ./partenaires-view…: الصفحة المخبّية وتوأمها، 04/12/2026) */
const withShared = (file: string): string => {
  const source = readFileSync(file, 'utf8')
  const shared = [...source.matchAll(/from '((?:\.\.?\/)+[\w-]+-(?:view|list))'/g)].map((m) => readFileSync(join(dirname(file), `${m[1]}.tsx`), 'utf8'))
  return [source, ...shared].join('\n')
}
const HEADER = read('components/PublicHeader.tsx')
const SHELL = read('components/Shell.tsx')
const NAV = read('components/AppNav.tsx')
const CSS = read('app/globals.css')
const LAYOUT = read('app/[locale]/layout.tsx')
const HOME = read('app/[locale]/page.tsx')
// الأيقونات تُقرأ من المصدر: ملفّ JSX لا يُستورد في الاختبارات
const ICON_NAMES = [...read('components/Icon.tsx').matchAll(/^ {2}(\w+): \[/gm)].map((m) => m[1])

function tsxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? tsxFiles(path) : path.endsWith('.tsx') ? [path] : []
  })
}

describe('بطاقة التطبيق: ما يأخذه الهاتف والمتجران', () => {
  const m = manifest()

  it('يُثبَّت ويُفتح بلا شريط المتصفّح، بالعربية ومن اليمين', () => {
    expect(m.display).toBe('standalone')
    // بلا قفل دوران: «portrait» يحطّ التطبيق بين جنبين كحل في التابلات بالعرض (06/12/2026)
    expect(m.orientation).toBeUndefined()
    expect(m.start_url).toBe('/ar')
    expect(m.scope).toBe('/')
    expect(m.lang).toBe('ar')
    expect(m.dir).toBe('rtl')
    expect(m.short_name).toBe('اللَّبنة')
    expect(m.name).toContain('AL LABINA')
    // نفس لون الهوية في البطاقة وفي رأس الصفحة (اللون هو القاعدة، موش حجم الحروف: #14171A = #14171a)
    expect(m.theme_color).toBe(APP_COLORS.theme)
    expect(LAYOUT.toLowerCase()).toContain(`themecolor: '${APP_COLORS.theme.toLowerCase()}'`)
    expect(CSS.toLowerCase()).toContain(`--color-brand: ${APP_COLORS.theme.toLowerCase()};`)
  })

  it('الأيقونات كلّها موجودة، ومنها واحدة «maskable» لأندرويد', () => {
    const icons = m.icons ?? []
    expect(icons.map((i) => `${i.sizes} ${i.purpose}`)).toEqual(['192x192 any', '512x512 any', '512x512 maskable'])
    for (const icon of icons) expect(existsSync(`public${icon.src}`), icon.src).toBe(true)
    // التبويب، شاشة الآيفون، وأيقونة المتجرين (1024) — كلّها من سكريبت واحد ومصدر واحد
    for (const file of ['app/icon.png', 'app/apple-icon.png', 'content/brand/store-icon-1024.png']) expect(existsSync(file), file).toBe(true)
    const script = read('scripts/make-app-icons.mjs')
    for (const file of ['app/icon.png', 'app/apple-icon.png', 'public/icons/labina-192.png', 'public/icons/labina-512.png', 'public/icons/labina-maskable-512.png', 'content/brand/store-icon-1024.png']) expect(script, file).toContain(`'${file}'`)
    // بلا شفافية: الآيفون والمتجران يرفضانها
    expect(script).toContain('.flatten({ background })')
    expect(read('package.json')).toContain('"icons": "node scripts/make-app-icons.mjs"')
  })

  it('البطاقة والأيقونات لا يحوّلها الوسيط إلى «/ar/…»', () => {
    const matcher = read('middleware.ts').match(/matcher: \['(.+)'\]/)![1].replace(/\\\\/g, '\\')
    const guarded = new RegExp(`^${matcher}$`)
    for (const path of ['/manifest.webmanifest', '/icon.png', '/apple-icon.png', '/icons/labina-192.png', '/icons/labina-maskable-512.png', '/og-labina.jpg']) expect(guarded.test(path), path).toBe(false)
    // والصفحات تبقى محروسة
    for (const path of ['/', '/ar', '/admin', '/ar/citoyen', '/ar/partenaires/frn-0007']) expect(guarded.test(path), path).toBe(true)
    // الدوسيات اللي تبدا بنقطة تمشي للـ404 الصغيرة، موش لـ«/ar/…» (أوديت 06/12/2026)
    for (const path of ['/.git/config', '/.aws/credentials', '/ar/.git/HEAD']) expect(guarded.test(path), path).toBe(false)
  })

  it('رأس الصفحة: يمتدّ تحت نتوء الآيفون، يُثبَّت كتطبيق، والتكبير يبقى مفتوحاً', () => {
    expect(LAYOUT).toContain("viewportFit: 'cover'")
    expect(LAYOUT).toContain('appleWebApp: { capable: true')
    // iOS لا يحوّل ثمناً أو مرجعاً إلى رابط هاتف
    expect(LAYOUT).toContain('formatDetection: { telephone: false')
    expect(LAYOUT).not.toMatch(/userScalable|maximumScale/)
  })
})

describe('الحواف الآمنة واللمس', () => {
  it('الرأس تحت النتوء، والأبواب فوق خطّ الآيفون السفلي', () => {
    expect(CSS).toMatch(/\.app-bar \{\s+padding-top: env\(safe-area-inset-top\);/)
    const bar = CSS.slice(CSS.indexOf('.app-tabbar {'), CSS.indexOf('}', CSS.indexOf('.app-tabbar {')))
    expect(bar).toContain('position: fixed;')
    expect(bar).toContain('padding-bottom: env(safe-area-inset-bottom);')
    expect(CSS).toMatch(/\.app-sheet-panel \{[^}]*padding-bottom: env\(safe-area-inset-bottom\);/)
  })

  it('آخر الصفحة لا يختبئ تحت الأبواب، والكتابة في خانة لا تكبّر الصفحة', () => {
    const phone = CSS.slice(CSS.indexOf('@media (max-width: 1023.98px) {'), CSS.indexOf('/* الورقة:'))
    expect(phone).toContain('body:has([data-tabbar]) {')
    expect(phone).toContain('padding-bottom: calc(3.5rem + env(safe-area-inset-bottom));')
    expect(phone).toMatch(/input,\s+select,\s+textarea \{\s+font-size: 16px;/)
    // الشريط يختفي على الحاسوب، في نفس الملفّ الذي يُظهره: صنف `lg:hidden` كان سيخسر أمام `display: flex`
    expect(CSS).toMatch(/@media \(min-width: 1024px\) \{\s+\.app-tabbar \{\s+display: none;/)
    expect(NAV).toContain('data-tabbar className="app-tabbar"')
    expect(NAV).not.toContain('app-tabbar lg:hidden')
  })

  it('الصفحة لا تتحرّك جانباً: شبكة بلا أعمدة مكتوبة عمودٌ واحد لا يتمدّد مع نصّه', () => {
    // وُجد في الصفحة الأولى بالفرنسية: سطر اختصاصات طويل (مقصوص بـtruncate) كان يوسّع الشبكة والصفحة
    expect(CSS).toMatch(/@layer base \{\s+\.grid \{\s+grid-template-columns: minmax\(0, 1fr\);/)
    // في طبقة base لا خارجها: خارج الطبقات كانت ستغلب كلّ `grid-cols-*` في الموقع
    const outside = CSS.replace(/@layer base \{[\s\S]*?\n\}\n/, '')
    expect(outside).not.toMatch(/^\.grid \{/m)
  })

  it('الحركة تتوقّف لمن طلب تقليلها، والورقة والأشرطة لا تُطبع', () => {
    expect(CSS).toMatch(/prefers-reduced-motion: reduce\) \{\s+\.app-sheet\[open\] \{\s+animation: none;/)
    const print = CSS.slice(CSS.indexOf('@media print {'))
    for (const cls of ['.app-bar,', '.app-tabbar,', '.app-sheet,']) expect(print, cls).toContain(cls)
    expect(print).toContain('padding-bottom: 0 !important;')
  })

  it('زرٌّ يحمل `inline-flex` لا يُخفى بـ`hidden` في نفس القائمة: الإخفاء في غلافه', () => {
    // في Tailwind 4 الصنفان يتنازعان `display` و`inline-flex` يغلب: الزرّ يبقى ظاهراً على الهاتف
    const clash = /className=\{`[^`]*(\$\{btn\w+\}[^`]*(?<![:\w-])hidden(?![\w-])|(?<![:\w-])hidden(?![\w-])[^`]*\$\{btn\w+\})[^`]*`\}/
    for (const file of [...tsxFiles('app'), ...tsxFiles('components')]) expect(read(file).match(clash)?.[0], file).toBeUndefined()
    // ونفس الشيء لصفّ الأزرار: `.chips` يضع `display` من عنده
    for (const file of tsxFiles('app')) expect(read(file), file).not.toMatch(/className="[^"]*\bchips\b[^"]*(?<![:\w-])hidden(?![\w-])/)
  })
})

describe('الصفحات العمومية: رأس التصميم، روابطه، وقائمته', () => {
  // رأس التصميم (06/12/2026، «الصفحات اللي صمّمتها استعملهم كيما هوما»): رأس واحد لكلّ الشاشات — روابط على الحاسوب،
  // وزرّ يحلّ «القائمة» (mobile-menu) تحت 1100px. ما عادش شريط أبواب تحت ولا ورقة PUBLIC_MENU في الصفحات العمومية.
  const FOOTER = read('components/SiteFooter.tsx')
  const DS_CSS = read('styles/ds/style.css')

  it('الهاتف له زرّ قائمته، والحاسوب روابطه: نفس الرأس', () => {
    expect(HEADER).toContain("<header className={`site-header${solid ? ' hdr-solid' : ''}`} id=\"top\">")
    expect(HEADER).toContain('<nav className="nav-links" aria-label=')
    expect(HEADER).toContain('aria-controls="mobile-menu"')
    expect(HEADER).toContain('<div className="mobile-menu" id="mobile-menu">')
    expect(DS_CSS).toMatch(/@media \(max-width: 1100px\) \{\s+:where\(\.ds\) \.nav-links, :where\(\.ds\) \.nav-util \{ display: none; \}\s+:where\(\.ds\) \.nav-toggle \{ display: inline-flex; \}/)
    expect(HEADER).not.toMatch(/HeaderTabBar|PUBLIC_MENU|<Sheet[ >]/)
    // حسابو ولّا الدخول يتعرف في المتصفّح: الصفحات المخبّية (04/12/2026)
    expect(HEADER).toMatch(/<DsLogin\s+initial=\{initial\}/)
    expect(HEADER).toMatch(/<DsMenuAccount\s+locale=\{locale\}\s+initial=\{initial\}/)
    expect(HEADER).toContain('<AccountLoader locale={locale} initial={initial} />')
    expect(read('components/ds/DsAccount.tsx')).toContain('const user = useHeaderAccount(initial)?.user')
  })

  it('مسار واحد (21/11/2026): «ابدأ مشروعك» فعل الرأس وأوّل زرّ في القائمة، والكلفة والاختيارات خطوتان داخله', () => {
    // أمر F (07/12/2026): «ابدأ مشروعك» ← الحاسبة (/commencer/maison)، وتكمّل من وين وقف كيما /commencer قبل
    expect(HEADER).toContain("<Link className=\"nav-cta magnetic\" href={to('/commencer/maison')}>")
    expect(HEADER).toContain("<Link className=\"btn btn-primary\" href={to('/commencer/maison')}>")
    for (const step of ['/simulateur', '/choix']) expect(HEADER + FOOTER, step).not.toContain(`to('${step}')`)
    // «فضاءاتك» (08/12/2026): حساب بأكثر من فضاء ← «فضائي» يفتح القائمة؛ فضاء واحد ← homeOf كيما قبل
    expect(read('lib/header-account.ts')).toContain('home: spacesOf(session).length > 1 ? `/${locale}/connexion/espaces` : homeOf(session, locale),\n          citizen: !!session.citizenId,\n          supplier: !!session.supplierId,')
  })

  it('كلّ الصفحات العمومية: في الرأس (الروابط، «اكتشف»، القائمة) ولّا في أسفل الصفحة', () => {
    const linked = [...(HEADER + FOOTER).matchAll(/to\('(\/[a-z/-]+)'\)/g)].map((x) => x[1])
    // كلّ صفحة عمومية لها مجلّد — ما عدا التتبّع (رابط خاصّ)، العروض السكنية (مخبّاة بكلمته، 21/11/2026)،
    // والمحاكي والكاتالوج (خطوتان داخل «ابدأ مشروعك»: «مسار واحد»، 21/11/2026).
    // و«[...introuvable]» موش صفحة: يلقف العناوين المكسورة لـ«ما لقيناهاش» (25/11/2026)
    // و«notifications» موش صفحة: فتح إشعار يعلّمو مقروء ويحوّل لصفحتو (29/11/2026)
    // و«application»: رأس التصميم وأسفله ما فيهمش رابط ليها — القاعدة محروسة في tests/seo.test.ts («ثبّت التطبيق»)
    // و«maison-eco» («المنزل الاقتصادي السريع»، 13/12/2026): الرابط ليها في الصفحة الأولى (HomeMaisonEco،
    // tests/maison-eco-live-1512)، موش في الرأس؛ من 15/12/2026 تلبس رأس الموقع وأسفله كيما «النماذج»
    const folders = readdirSync('app/[locale]').filter((name) => statSync(`app/[locale]/${name}`).isDirectory() && !['admin', 'citoyen', 'fournisseur', 'tache', 'connexion', 'interdit', 'projet', 'offres', 'simulateur', 'choix', '[...introuvable]', 'notifications', 'application', 'maison-eco'].includes(name))
    expect(linked).not.toContain('/offres')
    expect(linked).not.toContain('/simulateur')
    expect(linked).not.toContain('/choix')
    expect(linked).toContain('/commencer/maison')
    // مجلّد = رابط ليه ولّا لصفحة فيه («ابدأ مشروعك» ← /commencer/maison، أمر F)
    for (const folder of folders) expect(linked.some((l) => l === `/${folder}` || l.startsWith(`/${folder}/`)), folder).toBe(true)
    expect(linked).toContain('/fournisseur/inscription')
  })

  it('كلّ صفحة عمومية تحمل هذا الرأس — فتحمل الأبواب والورقة', () => {
    const pages = tsxFiles('app/[locale]')
      .map((p) => p.replace(/\\/g, '/'))
      .filter((p) => p.endsWith('/page.tsx') && !/\/(admin|citoyen|fournisseur|tache|connexion|interdit|\[\.\.\.introuvable\])\//.test(p))
    expect(pages.length).toBeGreaterThanOrEqual(20)
    // الصفحات المخبّية (revalidate، 04/12/2026): الرأس بلا جلسة، الحساب في المتصفّح؛ الباقي (والتوائم «…/filtre») يعطيه
    // الجلسة. الرأس ينجّم يكون في الملفّ المشترك (./models-list، ./partenaires-view…)
    for (const page of pages) {
      const own = read(page)
      // صفحة ما تعرض شي وتحوّل برك (/commencer/maison، صاحب المشروع 08/12/2026): ما عندهاش رأس تحملو
      if (own.includes('redirect(') && !/return\s*[(<]/.test(own)) continue
      const source = withShared(page)
      // صفحة القصّة (realisation.html، 07/12/2026) ما تتخبّاش على خاطر روابط الفيديو الموقّعة، أما ما تقراش الجلسة
      // زادة: الرأس بلا جلسة والحساب في المتصفّح، كيما الصفحات المخبّية
      const sessionless = own.includes("export const dynamic = 'force-dynamic'") && !own.includes('getSession(')
      if (own.includes('export const revalidate = 300') || sessionless) {
        expect(source, page).toContain('<PublicHeader locale={locale} t={t} ')
        expect(own, page).not.toContain('session={')
      } else expect(source, page).toContain('<PublicHeader locale={locale} t={t} session={session}')
    }
  })

  it('تسميات الأبواب قصيرة: خمسٌ في عرض هاتف صغير', () => {
    for (const dict of [ar, fr]) {
      const a = dict.app
      for (const label of [a.tabHome, a.tabStart, a.tabModels, a.tabAccount, a.tabLogin, a.more, ...Object.values(a.short)]) expect(label.length, label).toBeLessThanOrEqual(11)
    }
    for (const icon of ['home', 'helmet', 'calc', 'choices', 'plan', 'user', 'more', 'menu', 'close'] as const) expect(ICON_NAMES).toContain(icon)
  })
})

describe('الفضاءات (المواطن، المزوّد، الإدارة) على الهاتف', () => {
  it('خمسة أبواب على الأكثر؛ وما زاد يدخل ورقة «المزيد» برقمه', () => {
    expect(SHELL).toContain('const TABS_MAX = 5')
    expect(SHELL).toContain('const all = items.length <= TABS_MAX')
    expect(SHELL).toContain('items.slice(0, all ? TABS_MAX : TABS_MAX - 1)')
    // رقمٌ ينتظر في صفحة خارج الشريط يظهر على «المزيد»
    // العلامة النصّية («35%»، «★») ما تتحسبش؛ الأرقام برك (07/12/2026)
    expect(SHELL).toContain("items.slice(TABS_MAX - 1).reduce((sum, item) => sum + (typeof item.badge === 'number' ? item.badge : 0), 0)")
    expect(SHELL).toContain('more={all ? undefined : { target: SPACE_MENU, label: a.more, badge: hidden || undefined }}')
    // والورقة فيها كلّ الصفحات، لا الباقي وحده
    expect(SHELL).toMatch(/<ul id="space-menu-items"[^>]*>\s+\{items\.map\(/)
  })

  it('القائمة الجانبية للحاسوب وحده، والرأس القصير للهاتف وحده', () => {
    expect(SHELL).toContain('<header className="app-bar sticky top-0 z-30 bg-brand text-white lg:hidden">')
    // القائمة تتكبّر وتتصغّر (21/11/2026): عرضها متغيّر، وحاشيتها تتسحب
    expect(SHELL).toContain('<aside className="relative hidden bg-brand text-white lg:sticky lg:top-0 lg:flex')
  })

  it('فضاء المواطن: صفحات الحساب، بأيقوناتها الثلاثية الأبعاد', () => {
    // owner, 08/12/2026 («something like profile»): the hub's pages مشروعي · وثائقي · اختياراتي · الإعدادات (was three doors)
    const layout = read('app/[locale]/citoyen/(espace)/layout.tsx')
    // «بطاقتي» (بطاقة اللّبنة، 11/12/2026): قبل الإعدادات، وفي «حسابي» على الهاتف (menu)
    expect(layout.match(/ai: '(\w+)'/g)).toEqual(["ai: 'house'", "ai: 'upload'", "ai: 'sofa'", "ai: 'wallet'", "ai: 'key'"])
  })
})

describe('الورقة والشريط: ما يحتاج المتصفّح وحده', () => {
  it('`<dialog>` الأصلي: يحبس التنقّل بالمفاتيح، ويُغلق بالخروج، بالضغط خارجه، وعند الانتقال', () => {
    expect(NAV.startsWith("'use client'")).toBe(true)
    expect(NAV).toContain('<dialog')
    expect(NAV).toContain('?.showModal()')
    expect(NAV).toMatch(/useEffect\(\(\) => \{\s+ref\.current\?\.close\(\)\s+\}, \[pathname\]\)/)
    expect(NAV).toContain("if (target === ref.current || target.closest('a')) ref.current?.close()")
    expect(CSS).toMatch(/html:has\(dialog\[open\]\) \{\s+overflow: hidden;/)
  })

  it('الباب المفتوح معلَّم للعين وللقارئ الآلي؛ والرئيسية لا تبتلع غيرها', () => {
    expect(NAV).toContain("aria-current={on ? 'page' : undefined}")
    // المطابقة في lib/nav-match.ts (07/12/2026): الأطول يربح، و`exact` للرئيسية — tests/espaces-client.test.ts
    expect(NAV).toContain('const active = activeNav(pathname, tabs)')
    expect(read('lib/nav-match.ts')).toContain('if (have.length < want.length || (exact && have.length !== want.length)) return -1')
  })
})

describe('«برشا كتيبة»: الصفحة الأولى على الهاتف', () => {
  // الواجهة = واجهة التصميم (06/12/2026، «الصفحات اللي صمّمتها استعملهم كيما هوما») في components/ds/home/HomeTop.tsx؛
  // نصّها وترتيبها حرفاً بحرف في tests/accueil-equipe.test.ts
  const TOP = read('components/ds/home/HomeTop.tsx')

  // صاحب المشروع 08/12/2026: الواجهة رجعت كيما الموقع المنشور (6ffcbfb7)
  it('أوّل شاشة: سطر صغير، عنوان، فقرة واحدة، وفعلان', () => {
    const hero = TOP.slice(TOP.indexOf('export function HomeHero'), TOP.indexOf('RIBBONS'))
    expect(hero.match(/<p className="hero-chip">/g)).toHaveLength(1)
    expect(hero.match(/<h1 /g)).toHaveLength(1)
    expect(hero.match(/<p className="hero-lead">/g)).toHaveLength(1)
    const ctas = hero.slice(hero.indexOf('<div className="hero-ctas">'), hero.indexOf('<div className="hero-slides"'))
    expect(ctas.match(/className="(btn-hero magnetic|btn-glass)"/g)).toEqual(['className="btn-hero magnetic"', 'className="btn-glass"'])
    for (const dict of [ar, fr]) expect(dict.accueil.heroBody.length).toBeLessThan(260)
  })

  // التصميم (06/12/2026، «الصفحات اللي صمّمتها استعملهم كيما هوما»): الأبواب السريعة وشريط النماذج و«الخطوات»
  // ما عادش في الأولى — أقسامها هي أقسام التصميم، وكلّ واحد عندو صفحتو (/modeles، /comment-ca-marche…)
  it('الأقسام القديمة (الأبواب السريعة، شريط النماذج، الخطوات) ما عادش في الصفحة الأولى', () => {
    for (const gone of ['home-quick', '<ModelsRoll ', '<Steps ', '<div className="rail">']) expect(HOME, gone).not.toContain(gone)
  })

  // المعرض = modeles.html متاع التصميم (07/12/2026): بطاقة md-card، و«مثال» (md-tag) تبقى ظاهرة في كلّ مقاس
  it('المعرض: بطاقات التصميم، و«مثال» تبقى ظاهرة', () => {
    expect(read('app/[locale]/modeles/models-list.tsx')).toContain('<ModelsDs locale={locale} models={models}')
    const ds = read('components/ds/modeles/ModelsDs.tsx')
    expect(ds).toContain('<li key={m.s} className="md-card is-new"')
    expect(ds).toContain("{m.ex && <em className=\"md-tag\">{L('مثال', 'Exemple')}</em>}")
    const card = read('components/ModelCard.tsx')
    expect(card).toContain("row ? 'grid grid-cols-[42%_minmax(0,1fr)] grid-rows-[auto_1fr] sm:flex sm:flex-col' : 'flex flex-col'")
    // شارة «مثال» لا تُخفى في أيّ مقاس
    expect(card).toContain('{!model.architect_name && <span className="shrink-0 rounded-full bg-gold-soft px-2 py-0.5 text-[11px] font-bold text-gold">{t.archi.exampleTag}</span>}')
  })
})

describe('الشعار في الصفحات (النهائي، 06/12/2026 — تفاصيل الرسم في tests/logo.test.ts)', () => {
  const BRAND = read('components/Brand.tsx')

  it('الشعار القديم (الدار والعمارات) ما عادش في الموقع: لا صور، لا سكريبت القصّ', () => {
    // ملفّه الأصلي محفوظ في content/ (ما يتبعثش للزوّار)
    expect(existsSync('content/brand/logo-original.webp')).toBe(true)
    for (const gone of ['scripts/extract-logo.mjs', 'content/brand/logo-mark.png', 'content/brand/logo-full.png', 'public/brand', 'content/brand/icone-provisoire.svg']) {
      expect(existsSync(gone), gone).toBe(false)
    }
    // الأيقونات من الرسم نفسو: أصفر على الفحمي
    const icons = read('scripts/make-app-icons.mjs')
    expect(icons).toContain("?? '#1b1f22'")
    expect(icons).toContain("?? '#f6c225'")
  })

  it('في رأس كلّ صفحة: الرمز بجانب الاسم؛ وفي المربّع أصفر على الفحمي', () => {
    // الصفحات العمومية (التصميم، 06/12/2026): علامة التصميم — رمز الشريحة (#i-logo) بجانب «اللَّبنة» و«AL LABINA»،
    // رأس واحد لكلّ الشاشات فمرّة وحدة في الرأس ومرّة في الأسفل
    for (const [name, file] of [['header', HEADER], ['footer', read('components/SiteFooter.tsx')]] as const) {
      expect(file.match(/<Link className="brand" href=\{to\(''\)\}/g)?.length, name).toBe(1)
      expect(file, name).toMatch(/<svg className="brand-mark" aria-hidden="true">\s+<use href=\{iconHref\('logo'\)\} \/>/)
      expect(file, name).toContain('<span className="brand-ar">{BRAND_AR}</span>')
    }
    expect(read('components/ds/sprite.generated.ts')).toMatch(/<symbol id=\\?"i-logo\\?"/)
    // الفضاءات (الدفعة 5، 07/12/2026): نفس علامة التصميم — الرمز الأصفر بجانب «اللَّبنة» فوق «AL LABINA»، في الرأس وفي القائمة
    expect(SHELL.match(/<SpaceBrand locale=\{locale\}( small)? \/>/g)?.length).toBe(2)
    expect(SHELL).toContain("<BrandMark className={small ? 'size-[30px]' : 'size-[34px]'} />")
    expect(SHELL).toMatch(/\{BRAND_AR\}<\/span>\s+<span[^>]*dir="ltr">\s+AL LABINA/)
    // مرسوم بـSVG (موش صورة): حادّ في كلّ قدّ وما يتحمّلش
    expect(BRAND).toContain('<svg viewBox={MARK_BOX}')
    expect(BRAND).toContain('rounded-lg bg-brand-deep p-1.5 text-gold-light')
    // الرمز زينة: الاسم المكتوب بجانبه هو الذي يُقرأ
    expect(BRAND).toContain('aria-hidden="true" focusable="false"')
  })

  it('الشعار كاملاً في الدخول والتسجيل وفي الوثائق المطبوعة، باسم المنصّة لمن لا يرى الصورة', () => {
    expect(read('components/AccountGate.tsx')).toContain('<BrandLogo alt={t.brand} className="h-16 w-auto sm:h-20" />')
    // الدخول، «أنشئ حسابك»، الكود، «نسيت كلمة السرّ» و«سجّل شركتك» في إطار التصميم (connexion.html وinscription.html،
    // 07/12/2026): العلامة رسمة (aria-hidden)، والاسم مكتوب بجنبها وفي اسم الرابط
    for (const file of [
      'app/[locale]/connexion/page.tsx',
      'app/[locale]/citoyen/entrer/page.tsx',
      'app/[locale]/citoyen/entrer/code/page.tsx',
      'app/[locale]/citoyen/inscription/page.tsx',
      'app/[locale]/citoyen/mot-de-passe/page.tsx',
      'app/[locale]/fournisseur/inscription/page.tsx',
    ]) {
      expect(read(file), file).toContain('<AuthShell')
    }
    const shell = read('components/ds/auth/AuthShell.tsx')
    expect(shell).toContain('<svg className="brand-mark" aria-hidden="true">')
    expect(shell).toContain('<span className="brand-ar">{BRAND_AR}</span>')
    expect(shell).toContain("aria-label={L(`${BRAND_AR} — الصفحة الرئيسية`, 'AL LABINA — Accueil')}")
    for (const file of ['components/PackInvoice.tsx', 'app/[locale]/admin/commandes/[id]/imprimer/page.tsx', 'components/EstimateDocument.tsx']) {
      expect(read(file), file).toContain('<BrandLogo alt={t.brand} className="h-14 w-auto" />')
    }
  })
})
