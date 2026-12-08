import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { COMPANY, TEAM_PHOTO } from '@/lib/company'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * وجهة صاحب المشروع، 24/11/2026:
 *   «نقدّموا اللبنة من أوّل شاشة كفريق مسؤول على مشروعك. عوض ما نحطّوا المورّدين في الواجهة، نحطّوا تصويرة
 *   حقيقية لفريق اللبنة في الورشة، ومعاها توضيح شكون يتابع الحريف.
 *   اللبنة للبناء والإعمار · مقاولة بناء
 *   تتعاقد مع اللبنة، وتعرف شكون يتابع مشروعك
 *   العقد مع اللبنة. نتّفقوا معاك على الأشغال والكلفة، وكي تبدأ الورشة، مسؤول المشروع من فريقنا يتابع التنفيذ
 *   ويعلّمك وين وصلنا حتى التسليم.
 *   [احكيلنا على مشروعك] [تعرّف على فريقنا]
 *   بجنب التصويرة: بطاقة صغيرة بعنوان «مع شكون تتعامل؟» فيها سطرين: فريق اللبنة يحضّرلك الديفي والعقد، ومسؤول
 *   الورشة يتابع الأشغال ويجاوبك على أسئلتك.
 *   الكاتالوج يبقى ظاهر في القائمة، وواجهة الشركاء والإعلانات تجي بعد تقديم الفريق وأعماله. هكّا الحريف
 *   يتعرّف على الناس اللي باش تخدم معاه قبل ما يشوف شكون يزوّد المواد.»
 */

const read = (file: string) => readFileSync(file, 'utf8')
const HOME = read('app/[locale]/page.tsx')
const ABOUT = read('app/[locale]/presentation/page.tsx')
const WHO = read('components/TeamWho.tsx')
const HEADER = read('components/PublicHeader.tsx')
/** الصفحة الأولى = index.html متاع التصميم (06/12/2026، «الصفحات اللي صمّمتها استعملهم كيما هوما»): أقسامها في components/ds/home */
const TOP = read('components/ds/home/HomeTop.tsx')
const MIDDLE = read('components/ds/home/HomeMiddle.tsx')
const BOTTOM = read('components/ds/home/HomeBottom.tsx')
/** اسم العلامة يُكتب بشدّته في الموقع كلّه: المقارنة بكلامه تتجاهل الحركات */
const plain = (text: string) => text.replace(/[ً-ْ]/g, '')

describe('أوّل شاشة: اللَّبنة كفريق مسؤول على مشروعك', () => {
  it('النصوص نصوصه، حرفاً بحرف', () => {
    const a = ar.accueil
    expect(`${COMPANY.legalName.ar} · ${a.heroKind}`).toBe('اللبنة للبناء والإعمار · مقاولة بناء')
    // الشعار في الواجهة (05/12/2026، سيف: «نحسبوها قبل ما نبنيوها. دونك هي اللي نخليوها في بلاصه تتعاقد مع اللبنه»)
    expect(`${a.heroTitle} ${a.heroTitleHl}.`).toBe('نحسبوها قبل ما نبنيوها.')
    expect(plain(a.heroBody)).toBe(plain('العقد مع اللبنة. نتّفقوا معاك على الأشغال والكلفة، وكي تبدأ الورشة، مسؤول المشروع من فريقنا يتابع التنفيذ ويعلّمك وين وصلنا حتى التسليم.'))
    expect(a.heroTalk).toBe('احكيلنا على مشروعك')
    expect(a.heroTeam).toBe('تعرّف على فريقنا')
    expect(a.whoTitle).toBe('مع شكون تتعامل؟')
    expect(a.whoLines.map(plain)).toEqual([plain('فريق اللبنة يحضّرلك الديفي والعقد.'), plain('مسؤول الورشة يتابع الأشغال ويجاوبك على أسئلتك.')])
  })

  it('الفرنسية تحمل نفس المفاتيح ونفس عدد الأسطر', () => {
    const keys = ['heroKind', 'heroTitle', 'heroTitleHl', 'heroBody', 'heroTalk', 'heroTeam', 'whoTitle', 'teamTitle', 'teamPhotoAlt'] as const
    for (const key of keys) expect(fr.accueil[key].length, key).toBeGreaterThan(3)
    expect(fr.accueil.whoLines).toHaveLength(2)
    expect(`${fr.accueil.heroTitle} ${fr.accueil.heroTitleHl}.`).toBe('On chiffre avant de construire.')
  })

  // التصميم (06/12/2026): الواجهة بلا الاسم الاجتماعي ولا بطاقة «مع شكون تتعامل؟» — «مع شكون تتعامل؟» قسم وحدو تحت (#team)
  // صاحب المشروع 08/12/2026 («get this back»): الواجهة رجعت كيما الموقع المنشور (6ffcbfb7)، وHomeIntro (أمر F) تنحّى
  it('الواجهة كيما التصميم: السؤال، «نحسبوها قبل ما نبنيوها»، جملة العقد، فعلان، ثمّ صور الورشة والشارات', () => {
    const hero = TOP.slice(TOP.indexOf('export function HomeHero'), TOP.indexOf('RIBBONS'))
    const order = ['<p className="hero-chip">', "'تحبّ تبني، تكمّل ولا تجدّد؟'", '<h1 className="hero-title" id="hero-title">', '<span>نحسبوها</span>', '<span>نبنيوها</span>', '<p className="hero-lead">', "'العقد مع اللّبنة: نتّفقوا معاك على الأشغال والكلفة", "<Link className=\"btn-hero magnetic\" href={to('/commencer')}>", "'احكيلنا على مشروعك'", '<a className="btn-glass" href="#team">', "'تعرّف على فريقنا'", '<div className="hero-slides"', '<ul className="hero-badges">', "ar: 'شريك تثق فيه'", "ar: 'احترام الآجال'", "ar: 'جودة مضمونة'"]
    const at = order.map((piece) => hero.indexOf(piece))
    for (const [i, piece] of order.entries()) expect(at[i], piece).toBeGreaterThan(-1)
    expect([...at].sort((x, y) => x - y)).toEqual(at)
    // ما يتعاود حتّى شيء: لا HomeIntro ولا «مشروع آخر»، و«احسب داري» موش زرّ ثالث جنب الزرّين. صاحب المشروع 08/12/2026
    // («Yes, add it»): «احسب داري» يرجع، صغير، أوّل سطر الأنواع تحت الزرّين (نفس الكلمة calc.homeCta)
    expect(TOP).not.toContain('export function HomeIntro')
    expect(HOME).not.toContain('HomeIntro')
    expect(hero).not.toMatch(/hero-other|hero-ctas--calc|words\./)
    const ctas = hero.slice(hero.indexOf('<div className="hero-ctas">'), hero.indexOf('<nav className="hero-kinds"'))
    expect(ctas).not.toContain('calc')
    expect(HOME).toContain('<HomeHero locale={locale} calc={t.v4public.calc.homeCta} />')
    // لا موّرد ولا نموذج في أوّل شاشة
    expect(hero).not.toMatch(/AdShowcase|HomePartners|\/partenaires|\/modeles|featured/)
  })

  // صاحب المشروع 08/12/2026: «مشاريعكم» تنحّى؛ سطر صغير تحت الزرّين، كلّ نوع لبدايتو، و«كلّ أنواع المشاريع» ← /projets
  it('سطر الأنواع تحت الزرّين: «احسب داري» أوّلو، الستّة الأخرين كلّ واحد لبدايتو، و«كلّ أنواع المشاريع» في آخرو', () => {
    const hero = TOP.slice(TOP.indexOf('export function HomeHero'), TOP.indexOf('RIBBONS'))
    const row = hero.slice(hero.indexOf('<nav className="hero-kinds"'), hero.indexOf('</nav>'))
    expect(hero.indexOf('<div className="hero-ctas">')).toBeLessThan(hero.indexOf('<nav className="hero-kinds"'))
    expect(hero.indexOf('</nav>')).toBeLessThan(hero.indexOf('<div className="hero-slides"'))
    expect(row.indexOf('<Link className="hk-item hk-calc" href={to(CALC_HREF)}>')).toBeGreaterThan(-1)
    expect(row.indexOf('<Link className="hk-item hk-calc" href={to(CALC_HREF)}>')).toBeLessThan(row.indexOf('{KINDS.map('))
    expect(row).toContain('<Ic3d name="calculator" size={24} eager />')
    expect(TOP).toContain('const CALC_HREF = `/commencer/maison?${NEW_PROJECT_QUERY}`')
    expect(row).toContain('<Link className="hk-item" href={to(k.href)}>')
    expect(row).toContain("<Link className=\"hk-all\" href={to('/projets')}>")
    expect(row).toContain("{L('كلّ أنواع المشاريع', 'Tous les projets')}")
    const kinds = TOP.slice(TOP.indexOf('const KINDS'), TOP.indexOf('export function HomeHero'))
    expect([...kinds.matchAll(/href: [`'](\/[^`']+)[`']/g)].map((x) => x[1])).toEqual([
      '/commencer?type=immeuble',
      '/simulateur?kind=amenagement',
      '/simulateur?kind=cloture',
      '/commencer?type=extension',
      '/commencer?type=usine',
      '/commencer?type=existant',
    ])
    // الحاسوب (≥ 1100، المدير 08/12/2026): بلا بطاقة مقصوصة، والروليت يحرّك السطر؛ التليفون يقعد بالسحب والتضبيب
    const RUNTIME = read('lib/ds/runtime.ts')
    const behaviour = RUNTIME.slice(RUNTIME.indexOf("const kindsRow = $('.hk-list')"), RUNTIME.indexOf('/* ---------- ribbons'))
    expect(behaviour).toContain("window.matchMedia('(min-width: 1100px)')")
    expect(behaviour).toContain("li.classList.toggle('is-cut', wide.matches && (r.left < box.left - 1 || r.right > box.right + 1))")
    expect(behaviour).toContain("kindsRow.addEventListener('wheel', (e) => {")
    expect(behaviour).toContain('}, L({ passive: false }))')
    expect(behaviour).toContain('if (Math.abs(next - pos) < 2) return;') // في الطرف، الصفحة هي اللي تتحرّك
    const CSS = read('styles/ds-v4.css')
    const desk = CSS.slice(CSS.indexOf('@media (min-width: 1100px) {\n  :where(.ds) .hk-list'))
    expect(desk).toContain(':where(.ds) .hk-list > li.is-cut { opacity: 0; pointer-events: none; }')
    // صاحب المشروع 08/12/2026 («get them back but put them in the bottom»): «مشاريعكم» رجعت، في آخر الصفحة
    expect(TOP).toContain('export function HomeProjects')
    expect(HOME).toContain('<HomeProjects locale={locale} />')
    // كرتها الرابع «كلّ أنواع المشاريع» يحلّ نفس الصفحة متاع السطر (المدير 08/12/2026)
    const projects = TOP.slice(TOP.indexOf('export function HomeProjects'))
    expect(projects).toContain("href: to('/projets'),")
    expect(projects).not.toContain("to('/commencer')")
    // «compact this in much simpler, less space and easy to see» (صاحب المشروع 08/12/2026): أربع بطاقات متساويين، كلّ
    // بطاقة رابط كامل (بلا «ابدأ من هنا» ولا أرقام ولا شريط الكلمات)، سطر على الحاسوب و2 × 2 في التليفون
    expect(projects).toContain('<section className="pjx" id="projects" aria-labelledby="projects-title" data-animate>')
    expect(projects).toContain('<Link className={`pjx-card pjx-card--${c.kind}`} href={c.href}>')
    expect([...projects.matchAll(/kind: '(\w+)'/g)].map((m) => m[1])).toEqual(['house', 'building', 'shop', 'all'])
    expect(projects).not.toMatch(/pj-go|pj-num|pj-tags|data-loop|padStart|ابدأ من هنا/)
    const PJX = CSS.slice(CSS.indexOf(':where(.ds) .pjx {'))
    expect(PJX).toContain(':where(.ds) .pjx-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr));')
    expect(PJX).toContain('height: 176px;')
    expect(PJX).toContain(':where(.ds) .pjx-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }')
  })

  it('البطاقة: سطراه من القاموس وحده، بلا اسم ولا دور زائد', () => {
    expect(WHO).toContain('{a.whoTitle}')
    expect(WHO).toContain('{a.whoLines.map((line, i) => (')
    expect(ar.accueil.whoLines).toHaveLength(2)
    // لا اسم شخص في نصوص الواجهة (اسم الوكيل لا يُنشر — lib/company.ts)
    for (const dict of [ar, fr]) expect(JSON.stringify(dict.accueil)).not.toMatch(/Mazed|مزاد|Lassad|الأسعد|لسعد/i)
  })
})

describe('التصويرة: الحقيقية وحدها تُقدَّم على أنّها الفريق', () => {
  it('ما دامت لم تصل: لا وصف «فريق اللَّبنة» على صورة مصنوعة، ولا تُعرض تحت عنوان الفريق', () => {
    expect(TEAM_PHOTO.isTeam).toBe(false)
    expect(TEAM_PHOTO.src).toBe('/accueil/chantier-hero.webp')
    // الصفحة الأولى (التصميم): صور الورشة زينة (aria-hidden، alt فارغ)، وما فمّاش تصويرة تحت «مع شكون تتعامل؟»
    expect(HOME).not.toContain('TEAM_PHOTO')
    expect(TOP).toContain('<div className="hero-media" aria-hidden="true">')
    expect(TOP).toMatch(/<img className="hero-img"[^>]* alt=""/)
    const team = MIDDLE.slice(MIDDLE.indexOf('export function HomeTeam'))
    expect(team.length).toBeGreaterThan(100)
    expect(team).not.toMatch(/<img |TEAM_PHOTO|teamPhotoAlt/)
    // في «من نحن؟» التصويرة تحت عنوان «فريق اللَّبنة»: تُعرض للتصويرة الحقيقية فقط
    // «من نحن» = presentation.html (07/12/2026): جنب «فريق اللّبنة» التصويرة الحقيقية وحدها بوصفها، وإلّا تصويرة التصميم زينة (alt فارغ)
    expect(ABOUT).toContain('{TEAM_PHOTO.isTeam ? (')
    expect(ABOUT).toContain('<img src={TEAM_PHOTO.src} alt={t.accueil.teamPhotoAlt}')
    expect(ABOUT).toMatch(/<img src="\/ds\/images\/px\/chantier-3-1000\.webp"[^>]* alt=""/)
    expect(ABOUT).not.toMatch(/فريق من الخدّامة/)
  })
})

describe('«تعرّف على فريقنا» يفتح شاشة جديدة: «من نحن؟» على الفريق', () => {
  it('الرابط إلى القسم، والقسم بكلامه', () => {
    // التصميم (06/12/2026): «تعرّف على فريقنا» ينزل لـ«مع شكون تتعامل؟» في نفس الصفحة؛ «من نحن؟» تقعد بقسم الفريق.
    // صاحب المشروع 08/12/2026: القسم رجع في آخر الصفحة الأولى، والزرّ يهبط ليه كيما في الموقع المنشور
    expect(TOP).toContain('<a className="btn-glass" href="#team">')
    expect(MIDDLE).toContain('<section className="team" id="team" aria-labelledby="team-title" data-animate>')
    expect(HOME).toContain('<HomeTeam locale={locale} />')
    // «من نحن» = presentation.html: القسم #equipe متاع التصميم، و«مع شكون تتعامل؟» سطرين بكلامو (نفس accueil.whoLines)
    expect(ABOUT).toContain('<section className="ap-team" id="equipe" aria-labelledby="ap-team-t" data-animate>')
    expect(ABOUT).toContain("{L('فريق اللّبنة', t.accueil.teamTitle)}")
    expect(ABOUT.match(/<li data-up style=\{v\(\{ '--d': '\.(16|22)s' \}\)\}>/g)?.length).toBe(2)
    expect(ar.accueil.whoLines.join(' ')).toMatch(/الديفي والعقد/)
  })
})

describe('المورّدون بعد الفريق وأعماله، والقائمة كما هي', () => {
  it('«شركاؤنا» القسم الثاني، و«واجهة الشركاء» (القطع والإعلانات) تحت الفريق: أقسام التصميم بالترتيب', () => {
    // التصميم (06/12/2026): نفس القاعدة متاع 24/11 — الحريف يعرف شكون يخدم معاه قبل ما يشوف شكون يزوّد المواد.
    // أمر صاحب المشروع 07/12/2026 (أحدث): «شركاؤنا» (#shuraka في index.html) القسم الثاني بعد الواجهة، وشريط
    // الشعارات القديم اللي كان تحت الفريق تلمّ فيه (الشركاء ما يتعاودوش). الواجهة (HomeOffers) تقعد تحت الفريق.
    // صاحب المشروع 08/12/2026: «مشاريعكم»، «من فكرتك… إلى دارك» و«مع شكون تتعامل؟» رجعو تحت منتوجات الشركاء
    const order = ['<HomeHero ', '<HomeShuraka ', '<HomeLbinaDs ', '<HomePhasesDs ', '<HomeOffers ', '<HomeProjects ', '<HomeLbinaPromo ', '<HomeJourney ', '<HomeTeam ', '<HomeCta ']
    const at = order.map((piece) => HOME.indexOf(piece))
    for (const [i, piece] of order.entries()) expect(at[i], piece).toBeGreaterThan(-1)
    expect([...at].sort((x, y) => x - y)).toEqual(at)
    expect(HOME).not.toContain('<HomePartnersDs ')
    // الواجهة الكبيرة القديمة ولّات «واجهة الشركاء» متاع التصميم
    expect(HOME).not.toContain('<AdShowcase ')
    expect(BOTTOM).toContain('<section className="offers" id="offers"')
  })

  it('«الكاتالوج يبقى ظاهر في القائمة»: القائمة لم تُمسّ — الشركاء فيها، والاختيارات داخل «ابدأ مشروعك»', () => {
    // رأس التصميم: «الشركاء» أوّل رابط على الحاسوب وأوّل سطر في قائمة الهاتف، و«ابدأ مشروعك» الفعل
    expect(HEADER).toContain("<Link href={to('/partenaires')}>{L('الشركاء', t.partners.nav)}</Link>")
    expect(HEADER).toContain("{ href: to('/partenaires'), label: L('الشركاء', t.partners.nav), icon: 'handshake' },")
    expect(HEADER).toContain("<Link className=\"nav-cta magnetic\" href={to('/commencer/maison')}>")
    // وفي الصفحة الأولى: «كلّ الشركاء» في رأس «شركاؤنا» (07/12/2026)، زرّ فحمي باين (08/12)
    expect(read('components/ds/home/HomeShuraka.tsx')).toContain("<Link className=\"pn-all pn-all--solid\" href={to('/partenaires')}>")
  })
})
