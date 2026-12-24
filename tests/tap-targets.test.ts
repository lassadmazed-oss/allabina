import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * نشرة التليفون والوصول (04/12/2026) — بعد «اعمل لي اوديت allabina.site» ثمّ «ابدا بنشرة التليفون والوصول».
 * الأوديت قاس الأزرار والروابط على 390 px: «شوف» في بطاقة الشريك 20 px، تليفون وإيميل الأسفل 20 px،
 * روابط الأسفل وأسطر الفلاتر 36 px، الفلاتر المدوّرة 26–34 px. الهدف: 44 px على الأقلّ.
 * - رابط نصّ يكبر بالحقّ (`min-h-11`) كي ما يدفعش الصفحة.
 * - رقعة صغيرة (فلتر، «سلّتي»، «شوف»، اسم البطاقة) تاخذ `tap`: مساحة شفّافة 44 px حولها، والشكل يقعد هو هو.
 * - «انتقل إلى المحتوى» أوّل رابط في كلّ صفحة فيها رأس.
 */

const read = (file: string) => readFileSync(file, 'utf8')
const CSS = read('app/globals.css')
const HEADER = read('components/PublicHeader.tsx')
const SHELL = read('components/Shell.tsx')
const FOOTER = read('components/SiteFooter.tsx')
const FILTERS = read('components/CatalogueFilters.tsx')

describe('مساحة اللمس `tap`', () => {
  it('تكبّر المساحة لـ 44 px (2.75rem) في الطول والعرض، بلا ما تبدّل الشكل', () => {
    const rule = CSS.slice(CSS.indexOf('.tap::after {'), CSS.indexOf('}', CSS.indexOf('.tap::after {')))
    expect(rule).toContain("content: ''")
    expect(rule).toContain('position: absolute')
    expect(rule).toContain('width: max(100%, 2.75rem)')
    expect(rule).toContain('height: max(100%, 2.75rem)')
    expect(rule).toContain('translate: -50% -50%')
    expect(CSS).toMatch(/\.tap \{\s*position: relative;\s*\}/)
  })

  it.each([
    ['components/ds/modeles/ModelsDs.tsx', 'className="md-chip tap"'],
    ['app/[locale]/choix/choix-view.tsx', 'className="ch-chip tap"'],
    ['components/ds/choix/ChoixClient.tsx', 'className="tap" href={x.href}'],
    ['components/ModelMethods.tsx', '`tap cursor-pointer rounded-full border px-3 py-1 text-xs'],
  ])('فلاتر %s تاخذ `tap`', (file, needle) => {
    expect(read(file)).toContain(needle)
  })

  it('«شوف» واسم الشريك في بطاقة الدليل، واسم القطعة في بطاقة الاختيارات', () => {
    // «شركاء اللّبنة» = partenaires.html (07/12/2026): البطاقة كاملة رابط — البطاقة كاملة هي مساحة اللمس
    const partners = read('components/ds/partenaires/PartnersDirectory.tsx')
    expect(partners).toContain("<a className={`pc${p.word ? ' pc--real' : ''}${p.top ? ' pc--top' : ''}`} href={href}")
    // الفلاتر في الدليل (الأزرار المختارة، طريقة العرض، «أصناف أخرى»): 44 px في الشاشات باللمس
    expect(read('styles/ds-b2/partenaires.css')).toMatch(/@media \(pointer: coarse\) \{\s*:where\(\.ds-c-partenaires\) \.pp-chip, :where\(\.ds-c-partenaires\) \.ds-pp-layout label \{ min-height: 44px; \}/)
    // الكاتالوج (choix.html، 07/12/2026): اسم القطعة و«شوف القطعة» ياخذو `tap` بلا ما يتبدّل شكل التصميم
    expect(read('app/[locale]/choix/choix-view.tsx')).toContain('<Link className="tap" href={href}>\n              {a.name}')
    expect(read('app/[locale]/choix/choix-view.tsx')).toContain('<Link className="ch-see tap" href={href}>')
  })

  it('«سلّتي» في الرأس، «أعلن هنا»، رقم الشريك وروابط الرجوع فوق العنوان', () => {
    expect(read('components/HeaderAccount.tsx')).toContain('className="tap me-1 inline-flex min-h-9')
    // «الكلّ» في رأس أقسام الأولى القديمة راح مع الأقسام (06/12/2026، «الصفحات اللي صمّمتها استعملهم كيما هوما»)
    expect(read('app/[locale]/page.tsx')).not.toContain('SectionHead')
    expect(read('components/AdShowcase.tsx')).toContain('className="ad-cta tap ')
    // صفحة الشريك = partenaire.html (07/12/2026): رقم الفرع 44 px في الشاشات باللمس (رقم الشركة: زرّ التصميم 52 px)
    expect(read('styles/ds-b2/partenaire.css')).toContain(':where(.ds-c-partenaire) .ds-pv-branches small a { display: inline-flex; align-items: center; min-height: 44px; }')
    expect(read('app/[locale]/modeles/[slug]/page.tsx')).toContain('href={`/${locale}/modeles`} className="tap inline-block')
    // صفحة القطعة (catalogue.html، 07/12/2026): الرجوع للصنف حبّة التصميم (44 px)، وروابط الشركة تاخذ `tap`
    expect(read('app/[locale]/choix/[ref]/page.tsx')).toContain('<Link className="pt-chip ds-art-cat" href={`/${locale}/choix?categorie=${article.category_code}`}>')
    expect(read('app/[locale]/choix/[ref]/page.tsx')).toContain('<Link className="tap" href={companyCatalogue}>')
  })

  it('الباقي بعد القيس المحلّي: اسم المعماري، الرجوع في صفحة الشريك، «أنت معماري؟»، الخصوصية في «اتّصل بنا»، «نسيت كلمة السرّ؟»', () => {
    // «شكون باش يرسم دارك؟» = architectes.html (07/12/2026): الأزرار والروابط 44 px في الشاشات باللمس (الاختصاصات 46–50 في التصميم)
    expect(read('styles/ds-b2/architectes.css')).toContain(':where(.ds-c-architectes) .ah-go, :where(.ds-c-architectes) .ah-alt, :where(.ds-c-architectes) .ah-seg button { min-height: 44px; }')
    // الرجوع في صفحة الشريك = مسار التصميم («الشركاء › الصنف»)، 44 px باللمس
    expect(read('styles/ds-b2/partenaire.css')).toContain(':where(.ds-c-partenaire) .pv-bc a, :where(.ds-c-partenaire) .ds-pv-print, ')
    expect(read('app/[locale]/modeles/[slug]/page.tsx')).toContain('className="tap mt-2 inline-block text-sm font-semibold text-brand underline underline-offset-4">\n                  {t.archi.exampleCta}')
    // «اتّصل بنا» = contact.html (07/12/2026): الخصوصية زرّ .lg-btn (48 px)، وروابط المواضيع و«انسخ» 44 px باللمس (ds-b4.css)
    expect(read('app/[locale]/contact/page.tsx')).toContain('<Link className="lg-btn lg-btn--line" href={`/${locale}/confidentialite`}>')
    expect(read('styles/ds-b4.css')).toMatch(/@media \(pointer: coarse\) \{[^}]*\.ct-topic-acts a[^}]*height: 44px/)
    // الدخول = connexion.html (07/12/2026): «نسيتها؟» رابط .ax-link (يحلّ الشاشة هنا، وبلا سكريبت صفحة الاسترجاع)،
    // و«بالتليفون / بالإيميل» خيارين (ax-seg) بطولهم في التصميم. باللمس: الروابط الصغار والعين 44 px (ds-b4.css)
    // الشاشتين في LoginViews (السرعة #4، 10/12/2026): الصفحة الحيّة ونسختها المخبّية connexion/porte يستعملوها
    expect(read('components/ds/auth/LoginViews.tsx')).toContain('forgotHref={`/${locale}/client/mot-de-passe`}')
    expect(read('components/ds/auth/LoginFormDs.tsx')).toContain('<a className="ax-link" href={forgotHref} data-go="reset">')
    expect(read('components/ds/auth/LoginFormDs.tsx')).toContain('<div className="ax-seg" role="radiogroup" aria-label={x.by}>')
    const touch = read('styles/ds-b4.css')
    expect(touch).toContain(':where(.ds-c-auth) .ax-l .ax-link, :where(.ds-c-auth) .ax-swap a, :where(.ds-c-auth) .ax-help a, :where(.ds-c-auth) .ax-sub .ax-link { display: inline-block; padding-block: 12px; margin-block: -12px; }')
    expect(touch).toContain(':where(.ds-c-auth) .ax-eye { width: 44px; height: 44px; margin-inline-end: -10px; }')
  })
})

describe('روابط تكبر بالحقّ (44 px)', () => {
  it('الأسفل: التليفون والإيميل والمكتب — الرابط يغطّي البطاقة الكلّ (أسفل التصميم، 06/12/2026)', () => {
    const DS = read('styles/ds/style.css')
    expect(FOOTER.match(/className="fc-link"/g)?.length).toBe(3)
    expect(DS).toContain(':where(.ds) .fc-link::after { content: ""; position: absolute; inset: 0; z-index: 1; border-radius: 24px; }')
    expect(FOOTER).not.toContain('min-h-9')
  })

  // التصميم (06/12/2026) خلّاهم بطول السطر (~24 px): في الشاشات باللمس يكبرو لـ 44 px، والحاسوب يقعد كيما التصميم
  it('الأسفل: روابط الأعمدة والروابط القانونية تكبر لـ 44 px (باللمس)', () => {
    const EXTRA = read('styles/ds-extra.css')
    const touch = EXTRA.slice(EXTRA.indexOf('@media (pointer: coarse) {'))
    expect(touch).toContain(':where(.ds) .site-footer ul { gap: 0; }')
    expect(touch).toContain(':where(.ds) .site-footer ul a, :where(.ds) .ft-legal a { display: inline-flex; align-items: center; min-height: 44px; }')
  })

  it('أسطر الفلاتر (الأصناف والمهن) واحد تحت الآخر: الطول بالحقّ، موش مساحة شفّافة تركب على الجار', () => {
    expect(FILTERS).toContain('`flex min-h-11 items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm')
    expect(FILTERS).not.toContain(' tap ')
  })

  // «.brand» في التصميم ~34 px، و«.nu-item» (التليفون، السلّة، اللغة، الدخول) 36 px: باللمس 44 px؛ والسلّة في التليفون دائرة 44 px
  it('اسم اللَّبنة وكبسولة الرأس (التليفون، السلّة، اللغة، الدخول) بطول 44 px', () => {
    const EXTRA = read('styles/ds-extra.css')
    const touch = EXTRA.slice(EXTRA.indexOf('@media (pointer: coarse) {'))
    expect(touch).toContain(':where(.ds) .brand { min-height: 44px; }')
    expect(touch).toContain(':where(.ds) .nu-item { height: 44px; }')
    expect(EXTRA).toMatch(/\.ds-basket-phone \{[^}]*height: 44px; min-width: 44px;/)
    expect(HEADER).toContain('<DsBasket locale={locale} initial={initial} label={t.nav.basket} className="ds-basket-phone" />')
  })

  it('أسطر «تفاصيل» في صفحة الشريك', () => {
    // «شركاء اللّبنة» (05/12/2026): الفروع مفتوحة في تبويب «العنوان»، والتبويبات نفسها طولها ≥ 44 px
    const partner = read('app/[locale]/partenaires/[ref]/page.tsx')
    expect(partner).not.toContain('<summary')
    // الفروع (أسطر «تفاصيل» القديمة) مفتوحة في «وين تلقاهم»، وروابطها 44 px في الشاشات باللمس
    expect(read('styles/ds-b2/partenaire.css')).toContain(':where(.ds-c-partenaire) .ds-pv-branches small a { display: inline-flex; align-items: center; min-height: 44px; }')
    expect(CSS).not.toContain('.shuraka-tabbar')
  })
})

describe('«انتقل إلى المحتوى»', () => {
  it('النصّ بالعربي والفرنسي', () => {
    expect(ar.common.skip).toBe('انتقل إلى المحتوى')
    expect(fr.common.skip).toBe('Aller au contenu')
  })

  it('الرأس العمومي: أوّل رابط، والهدف بعد الرأس وقائمة الهاتف (والا Tab يطيح في «الرئيسية» موش في المحتوى)', () => {
    // رأس التصميم (06/12/2026): ما عادش فمّا شريط سفلي ولا ورقة؛ قائمة الهاتف (.mobile-menu) هي اللي قبل المحتوى
    const body = HEADER.slice(HEADER.indexOf('  return (\n    <>'))
    const skip = body.indexOf('<a className="skip-link" href="#contenu">')
    expect(skip).toBeGreaterThan(0)
    expect(skip).toBeLessThan(body.indexOf('<header'))
    expect(body.slice(0, skip)).not.toMatch(/<(a|Link|button)\b/)
    const target = body.indexOf('<span id="contenu" className="block scroll-mt-24" />')
    expect(target).toBeGreaterThan(body.indexOf('<div className="mobile-menu"'))
    expect(target).toBeGreaterThan(body.indexOf('<AccountLoader '))
    expect(body.slice(target)).toMatch(/^<span id="contenu" className="block scroll-mt-24" \/>\s*<\/>/)
    // والتصميم يخبّيه حتّى يوصلو الكلافيي
    expect(read('styles/ds/style.css')).toContain(':where(.ds) .skip-link:focus { top: 12px; }')
  })

  it('الفضاءات: أوّل رابط في الغلاف، والهدف هو المحتوى', () => {
    const shell = SHELL.slice(SHELL.indexOf('<div className="space-shell'))
    expect(shell.indexOf('<a href="#contenu" className="skip-link">')).toBeGreaterThan(0)
    expect(shell.indexOf('<a href="#contenu"')).toBeLessThan(shell.indexOf('<header'))
    expect(SHELL).toContain('<main id="contenu" ')
  })

  it('مخبّي حتّى يوصلو الكلافيي، وفوق الرأس اللاصق', () => {
    const rule = CSS.slice(CSS.indexOf('.skip-link {'), CSS.indexOf('}', CSS.indexOf('.skip-link {')))
    expect(rule).toContain('-translate-y-[200%]')
    expect(rule).toContain('focus:translate-y-0')
    expect(rule).toContain('z-[70]')
  })

  it('ما يتطبعش: الطابعة كانت تحطّو في آخر كلّ ورقة (07/12/2026)', () => {
    const start = CSS.indexOf('@media print {')
    const hidden = CSS.slice(start, CSS.indexOf('display: none !important;', start))
    expect(hidden).toContain('.skip-link,')
  })
})
