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
    // نفس لون الهوية في البطاقة وفي رأس الصفحة
    expect(m.theme_color).toBe(APP_COLORS.theme)
    expect(LAYOUT).toContain(`themeColor: '${APP_COLORS.theme}'`)
    expect(CSS).toContain(`--color-brand: ${APP_COLORS.theme};`)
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

describe('الصفحات العمومية: رأس قصير، خمسة أبواب، وورقة للباقي', () => {
  it('الهاتف له رأسه، والحاسوب قائمته كما كانت', () => {
    expect(HEADER).toContain('<header className="app-bar sticky top-0 z-30 border-b border-line bg-surface lg:static">')
    expect(HEADER).toContain('<div className="flex h-14 items-center justify-between gap-2 ps-4 pe-2 lg:hidden">')
    expect(HEADER).toMatch(/<div className="mx-auto hidden max-w-6xl [^"]* lg:flex">/)
    expect(HEADER).toContain('<SheetButton target={PUBLIC_MENU} label={a.menu}')
    expect(HEADER).toContain('<Sheet id={PUBLIC_MENU} title={a.menu} closeLabel={a.close}>')
    // الباب الأخير (حسابو ولّا الدخول) يتعرف في المتصفّح: الصفحات المخبّية (04/12/2026)
    expect(HEADER).toContain("<HeaderTabBar initial={initial} tabs={tabs} visitorTab={{ href: to('/connexion'), label: a.tabLogin, icon: 'user' }} accountLabel={a.tabAccount} label={a.tabs} />")
    expect(read('components/HeaderAccount.tsx')).toContain('<TabBar tabs={[...tabs, user ? { href: user.home, label: accountLabel, icon: \'user\' } : visitorTab]} label={label} />')
  })

  it('الأبواب أربعة: الرئيسية، مشروعك (مسار واحد، 21/11/2026)، النماذج، وحسابه أو الدخول', () => {
    const tabs = HEADER.slice(HEADER.indexOf('const tabs: Tab[] = ['), HEADER.indexOf('// الورقة:'))
    // الرابع (حسابو ولّا الدخول) في <HeaderTabBar> (الاختبار اللي قبلو)
    expect(tabs.match(/icon: '\w+'/g)).toEqual(["icon: 'home'", "icon: 'helmet'", "icon: 'plan'"])
    // الكلفة والاختيارات خطوتان داخل «ابدأ مشروعك»: لا باب لكلّ واحدة، والباب يبقى معلَّماً فيهما
    expect(tabs).toContain("{ href: to('/commencer'), label: a.tabStart, icon: 'helmet', also: [to('/simulateur'), to('/choix')] },")
    expect(tabs).toContain("{ href: to(''), label: a.tabHome, icon: 'home', exact: true },")
    expect(read('lib/header-account.ts')).toContain('fullName: session.fullName,\n          home: homeOf(session, locale),\n          citizen: !!session.citizenId,\n          supplier: !!session.supplierId,')
  })

  it('الورقة فيها كلّ الصفحات العمومية، في ثلاث مجموعات', () => {
    const groups = HEADER.slice(HEADER.indexOf('const groups:'), HEADER.indexOf("const link = '"))
    expect(groups.match(/title: a\.\w+/g)).toEqual(['title: a.groupBuild', 'title: a.groupDiscover', 'title: a.groupPros'])
    const linked = [...groups.matchAll(/to\('(\/[a-z/-]+)'\)/g)].map((x) => x[1])
    // كلّ صفحة عمومية لها مجلّد — ما عدا التتبّع (رابط خاصّ)، العروض السكنية (مخبّاة بكلمته، 21/11/2026)،
    // والمحاكي والكاتالوج (خطوتان داخل «ابدأ مشروعك»: «مسار واحد»، 21/11/2026) — تُفتح من الورقة.
    // و«[...introuvable]» موش صفحة: يلقف العناوين المكسورة لـ«ما لقيناهاش» (25/11/2026)
    // و«notifications» موش صفحة: فتح إشعار يعلّمو مقروء ويحوّل لصفحتو (29/11/2026)
    const folders = readdirSync('app/[locale]').filter((name) => statSync(`app/[locale]/${name}`).isDirectory() && !['admin', 'citoyen', 'fournisseur', 'tache', 'connexion', 'interdit', 'projet', 'offres', 'simulateur', 'choix', '[...introuvable]', 'notifications'].includes(name))
    expect(linked).not.toContain('/offres')
    expect(linked).not.toContain('/simulateur')
    expect(linked).not.toContain('/choix')
    expect(linked).toContain('/commencer')
    for (const folder of folders) expect(linked, folder).toContain(`/${folder}`)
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
      const source = withShared(page)
      if (own.includes('export const revalidate = 300')) {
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

  it('فضاء المواطن: صفحاته الخمس هي الأبواب الخمسة، بأيقوناتها', () => {
    // «استوديو التصميم» C1 (07/12/2026): تقدّم مشروعي · الديفي والعقد · صور الورشة · اختياراتي وحسابي · اقتراحي وتجربتي
    const layout = read('app/[locale]/citoyen/(espace)/layout.tsx')
    expect(layout.match(/icon: '(\w+)'/g)).toEqual(["icon: 'home'", "icon: 'file'", "icon: 'camera'", "icon: 'basket'", "icon: 'star'"])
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
  it('أوّل شاشة: سطر صغير، عنوان، فقرة واحدة، وفعلان', () => {
    // 24/11/2026: نصّ الواجهة كتبه صاحب المشروع (فقرة واحدة لكلّ الشاشات) — tests/accueil-equipe.test.ts
    expect(HOME).toContain('<h1 className="display mt-1 max-w-3xl text-[1.7rem] font-extrabold text-brand sm:mt-2 sm:text-5xl">\n                {a.heroTitle} <span className="hero-hl">{a.heroTitleHl}</span>.\n              </h1>')
    expect(HOME).toContain('<p className="mt-3 max-w-2xl text-[0.95rem] leading-7 text-ink-soft sm:mt-4 sm:text-lg sm:leading-8">{a.heroBody}</p>')
    for (const dict of [ar, fr]) expect(dict.accueil.heroBody.length).toBeLessThan(260)
  })

  it('أبواب بالأيقونات، صفوف تُسحب، وشرح الأقسام للشاشات الأوسع', () => {
    expect(HOME).toContain('<section id="home-quick" aria-label={t.app.quickTitle} className="mx-auto max-w-6xl px-4 pt-6 sm:hidden">')
    // في سطر واحد يتسحب، والواجهة قبلو على الهاتف (25/11/2026)
    expect(HOME).toContain('<ul id="home-quick-row" className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1 swipe-row">')
    expect(HOME.indexOf('id="ad-showcase-phone"')).toBeLessThan(HOME.indexOf('<section id="home-quick"'))
    // النماذج ما عادش صفّ يتسحب: شريط يدور وحدو، الأحدث في الأوّل (29/11/2026) — tests/modeles-defile.test.ts
    // وقصص النجاح ما عادش صفّ: لوحة تدور (05/12/2026) — tests/histoires-show.test.ts
    expect(HOME).not.toContain('<div className="rail">')
    // العدد من الإدارة (30/11/2026) — tests/modeles-nombre.test.ts
    expect(HOME).toContain('<ModelsRoll models={firstModels(models, modelSettings.home_count)} works={works} logos={logos} locale={locale} t={t} id="home-models-roll" />')
    expect(CSS).toMatch(/\.rail \{[^}]*scroll-snap-type: x mandatory;/)
    expect(HOME).toContain('{lede && <p className={`mt-1 hidden max-w-2xl text-sm sm:block')
    expect(HOME).toContain('<Steps t={t} compact />')
  })

  it('المعرض: صفّ قصير لكلّ نموذج على الهاتف، و«مثال» تبقى ظاهرة', () => {
    expect(read('app/[locale]/modeles/models-list.tsx')).toContain('<ModelCard key={m.id} model={m} logo={m.architect_id ? logos.get(m.architect_id) : null} locale={locale} t={t} row />')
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
    expect(HEADER.match(/<BrandMark className="h-(8|10) w-auto" \/>/g)?.length).toBe(2)
    expect(SHELL.match(/<BrandMark tile className="size-(9|11)( shrink-0)?" \/>/g)?.length).toBe(2)
    // مرسوم بـSVG (موش صورة): حادّ في كلّ قدّ وما يتحمّلش
    expect(BRAND).toContain('<svg viewBox={MARK_BOX}')
    expect(BRAND).toContain('rounded-lg bg-brand-deep p-1.5 text-gold-light')
    // الرمز زينة: الاسم المكتوب بجانبه هو الذي يُقرأ
    expect(BRAND).toContain('aria-hidden="true" focusable="false"')
  })

  it('الشعار كاملاً في الدخول والتسجيل وفي الوثائق المطبوعة، باسم المنصّة لمن لا يرى الصورة', () => {
    for (const file of ['app/[locale]/citoyen/mot-de-passe/page.tsx', 'components/AccountGate.tsx']) {
      expect(read(file), file).toContain('<BrandLogo alt={t.brand} className="h-16 w-auto sm:h-20" />')
    }
    // الدخول والتسجيل على طريقة مزاد (03/12/2026): الشعار في كارت AuthScreen
    expect(read('components/AuthScreen.tsx')).toContain('<BrandLogo alt={t.brand} className="h-14 w-auto sm:h-16" />')
    for (const file of ['app/[locale]/connexion/page.tsx', 'app/[locale]/citoyen/inscription/page.tsx', 'app/[locale]/citoyen/entrer/page.tsx', 'app/[locale]/citoyen/entrer/code/page.tsx', 'app/[locale]/fournisseur/inscription/page.tsx']) {
      expect(read(file), file).toContain('<AuthScreen')
    }
    for (const file of ['components/PackInvoice.tsx', 'app/[locale]/admin/commandes/[id]/imprimer/page.tsx', 'components/EstimateDocument.tsx']) {
      expect(read(file), file).toContain('<BrandLogo alt={t.brand} className="h-14 w-auto" />')
    }
  })
})
