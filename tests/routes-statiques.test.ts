import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { FILTER_KEYS, filterKey, readFilterKey } from '@/lib/filter-key'
// @ts-expect-error — سكريبت .mjs بلا أنواع
import { linksOf, pageLink } from '../scripts/warm-pages.mjs'

/**
 * سيف، 06/12/2026: «الروتينغ ثقيل… نحبّو سريع برشا وموثوق، كيف موقع ثابت؛ اختبر كلّ علاقة بين الصفحات».
 *
 * القيس (الموقع، 06/12): 324 صفحة، 903 رابط داخلي، 0 مكسور. الصفحات بلا «?…» من الكاش (70–300 ms)؛ الروابط بالفرز
 * (?specialite، ?metier، ?groupe، ?type) تترسم في كلّ ضغطة: 0,3 لـ3,8 ث. والتنقّل للصفحة اللي ما تحضّرتش 0,25–0,95 ث.
 */
const read = (f: string) => readFileSync(f, 'utf8')

describe('الفرز في قطعة من المسار (lib/filter-key.ts)', () => {
  it('نفس الفرز = نفس القطعة، بترتيب ثابت، والروابط من برّا (utm، fbclid) ما تحسبش', () => {
    expect(filterKey('architectes', new URLSearchParams('specialite=maison'))).toBe('specialite.maison')
    expect(filterKey('architectes', new URLSearchParams('zone=sfax&type=interieur'))).toBe('type.interieur~zone.sfax')
    expect(filterKey('architectes', new URLSearchParams('type=interieur&zone=sfax&utm_source=fb&fbclid=x'))).toBe('type.interieur~zone.sfax')
    expect(filterKey('partenaires', new URLSearchParams('groupe=architectes&p=2'))).toBe('groupe.architectes~p.2')
    expect(filterKey('commencer', new URLSearchParams('type=immeuble'))).toBe('type.immeuble')
  })

  it('اللي ما يتخبّاش: البحث بالكلام، القيم الغريبة، المفاتيح اللي ما نعرفوهاش، وبلا فرز', () => {
    expect(filterKey('partenaires', new URLSearchParams('q=béton'))).toBeNull()
    expect(filterKey('partenaires', new URLSearchParams('metier=beton&q=x'))).toBeNull()
    expect(filterKey('commencer', new URLSearchParams('ville=صفاقس'))).toBeNull()
    expect(filterKey('architectes', new URLSearchParams('specialite=MAISON'))).toBeNull()
    expect(filterKey('architectes', new URLSearchParams(`specialite=${'a'.repeat(41)}`))).toBeNull()
    expect(filterKey('architectes', new URLSearchParams('specialite=maison&autre=1'))).toBeNull()
    expect(filterKey('architectes', new URLSearchParams(''))).toBeNull()
    // فارغ = موش موجود
    expect(filterKey('architectes', new URLSearchParams('specialite=maison&zone='))).toBe('specialite.maison')
  })

  it('القطعة ← الفرز، والقطعة المكتوبة باليد (موش كيما يكتبها filterKey) ← 404', () => {
    expect(readFilterKey('architectes', 'type.interieur~zone.sfax')).toEqual({ type: 'interieur', zone: 'sfax' })
    expect(readFilterKey('partenaires', 'groupe.architectes~p.2')).toEqual({ groupe: 'architectes', p: '2' })
    expect(readFilterKey('architectes', 'zone.sfax~type.interieur')).toBeNull()
    expect(readFilterKey('architectes', 'specialite.maison~specialite.villa')).toBeNull()
    expect(readFilterKey('architectes', 'autre.x')).toBeNull()
    expect(readFilterKey('architectes', 'nimporte')).toBeNull()
    expect(readFilterKey('partenaires', 'q.beton')).toBeNull()
    expect(readFilterKey('architectes', 'specialite%2Emaison')).toEqual({ specialite: 'maison' })
    expect(readFilterKey('architectes', '%E0%A4%A')).toBeNull()
  })

  it('المفاتيح المخبّية هي اللي يبعثها الـmiddleware (و«q» وحدو يقعد للتوأم)', () => {
    const mw = read('middleware.ts')
    // المحاكي عندو فرعو (للزائر بلا جلسة برك، بعد «?kind=» وحدو): شوف تحت
    expect(mw).toContain("const key = filterKey('simulateur', params)")
    expect(mw).toContain('const url = to(`simulateur/r/${key}`)')
    for (const page of (Object.keys(FILTER_KEYS) as (keyof typeof FILTER_KEYS)[]).filter((p) => p !== 'simulateur')) {
      const line = mw.split('\n').find((l) => l.trimStart().startsWith(`${page}: [`)) ?? ''
      const sent = [...line.matchAll(/'(\w+)'/g)].map((m) => m[1]).filter((k) => k !== 'q').sort()
      expect([...FILTER_KEYS[page]].sort(), page).toEqual(sent)
    }
  })
})

describe('الصفحات المخبّية بالفرز («…/f/[key]»)', () => {
  for (const [page, view] of [
    ['architectes', 'ArchitectsView'],
    ['partenaires', 'PartnersView'],
    ['commencer', 'StartView'],
    ['choix', 'ChoicesView'],
  ] as const) {
    it(page, () => {
      const src = read(`app/[locale]/${page}/f/[key]/page.tsx`)
      expect(src).toContain('export const revalidate = 300')
      // الفروز اللي عندها رابط تتحضّر في البناء (والا next start يرسمها في كلّ طلب كي تجي من «?…»)؛ الأخرى أوّل مرّة
      expect(src).toMatch(/export (async )?function generateStaticParams\(\) \{/)
      expect(src).toContain(`filterKey('${page}', q)`)
      expect(src).toContain(`const sp = readFilterKey('${page}', key)`)
      expect(src).toContain('if (!sp) notFound()')
      expect(src).toContain(`<${view} locale={toLocale(locale)} sp={sp as `)
      // بلا جلسة وبلا رؤوس الطلب (والا تولّي تترسم في كلّ طلب)
      expect(src).not.toMatch(/getSession|session=|from 'next\/headers'|searchParams/)
      expect(src).toContain(`pageSeo(locale, '/${page}', t)`)
    })
  }

  it('«ابدأ مشروعك» لصاحب حساب يقعد يقرا جلستو (التوأم «…/filtre»)', () => {
    const mw = read('middleware.ts')
    expect(mw).toContain("const key = page === 'commencer' && signedIn ? null : filterKey(page as FilterPage, params)")
    expect(mw).toContain("url.search = ''")
  })
})

describe('الكاتالوج و«اطلب ديفي» مخبّيين للزائر', () => {
  const mw = read('middleware.ts')

  it('«/choix» للزائر بلا سلّة: المخبّية؛ الحساب والسلّة والمشروع المحمول والجواب بعد «زيد لمشروعي»: «/choix/filtre»', () => {
    const page = read('app/[locale]/choix/page.tsx')
    expect(page).toContain('export const revalidate = 300')
    expect(page).toContain('<ChoicesView locale={toLocale((await params).locale)} sp={{}} personal={false} />')
    expect(page).not.toMatch(/getSession|searchParams|session=/)
    expect(read('app/[locale]/choix/filtre/page.tsx')).toContain('<ChoicesView locale={toLocale(locale)} sp={sp} personal />')
    expect(mw).toContain("if (page === 'choix' && (signedIn || request.cookies.has(BASKET_COOKIE_NAME) || request.cookies.has(CARRY_COOKIE_NAME) || request.cookies.has(MAISON_COOKIE_NAME) || params.has('ok') || params.has('err'))) {")
    // الكعكة اللي يقراها الكاتالوج هي اللي يشوفها الـmiddleware
    expect(read('lib/journey-carry.ts')).toContain('export const CARRY_COOKIE = CARRY_COOKIE_NAME')
    const view = read('app/[locale]/choix/choix-view.tsx')
    expect(view).toContain('personal ? getSession() : undefined')
    expect(view).toContain('!personal ? Promise.resolve(new Set<string>())')
  })

  it('«اطلب ديفي»: النموذج الفارغ مخبّي، الاسم والإيميل في المتصفّح؛ بعد البعث «…/devis/suite»', () => {
    const page = read('app/[locale]/choix/[ref]/devis/page.tsx')
    expect(page).toContain('export const revalidate = 300')
    expect(page).toContain('<QuoteView locale={toLocale(locale)} slug={ref} sp={{}} />')
    expect(page).not.toMatch(/getSession|searchParams|session=/)
    expect(read('app/[locale]/choix/[ref]/devis/suite/page.tsx')).toContain('getSession()')
    expect(mw).toContain('url.pathname = `/${quote[1]}/choix/${quote[2]}/devis/suite`')
    expect(read('app/[locale]/choix/[ref]/devis/quote-view.tsx')).toContain("{session === undefined && <PrefillFromAccount fields={{ 'quote-name': 'fullName', 'quote-email': 'email' }} />}")
    // الإيميل الداخلي متاع حسابات التليفون ما يتعطاش
    expect(read('lib/header-account.ts')).toContain("email: session.citizenId && session.email && !session.email.endsWith('.invalid') ? session.email : null,")
    const fill = read('components/PrefillFromAccount.tsx')
    expect(fill).toContain('if (!user?.citizen) return')
    expect(fill).toContain('if (input && !input.value && value) input.value = value')
  })
})

describe('المحاكي من روابط النماذج، مخبّي للزائر', () => {
  it('«/simulateur?type=…&area=…» بلا جلسة ← «/simulateur/r/<قطعة>»؛ بالجلسة ولّا بالاختيارات: كلّ طلب', () => {
    expect(filterKey('simulateur', new URLSearchParams('type=villa&area=220&floors=2'))).toBe('type.villa~area.220~floors.2')
    expect(filterKey('simulateur', new URLSearchParams('type=villa&area=220&h_toit=1'))).toBeNull()
    expect(filterKey('simulateur', new URLSearchParams('kind=construction&area=120&edit=1'))).toBeNull()
    const cached = read('app/[locale]/simulateur/r/[key]/page.tsx')
    expect(cached).toContain('export const revalidate = 300')
    expect(cached).toContain('<SimulatorView locale={toLocale(locale)} sp={sp} />')
    expect(cached).not.toMatch(/getSession|searchParams|session=/)
    expect(read('app/[locale]/simulateur/page.tsx')).toContain('<SimulatorView locale={toLocale(locale)} sp={sp} known={session} />')
    expect(read('middleware.ts')).toContain("if (page === 'simulateur' && !signedIn) {")
  })
})

describe('التنقّل فوري: الصفحة تتحضّر قبل الضغطة', () => {
  it('المحضّر يقعد خمس دقايق (كيف تجدّد الصفحة في الخادم)', () => {
    expect(read('next.config.mjs')).toContain('staleTimes: { dynamic: 30, static: 300 },')
  })

  it('وقت الفراغ: كلّ صفحة في الرأس وقائمة التليفون، وحدة وحدة، بلا الفضاءات', () => {
    const bar = read('components/NavProgress.tsx')
    expect(bar).toContain("for (const a of document.querySelectorAll<HTMLAnchorElement>('header a[href], #mobile-menu a[href], #app-menu a[href]')) {")
    expect(bar).toContain('if (href && !PRIVATE.test(href) && href.startsWith(`/${locale}`)) list.add(href)')
    expect(bar).toContain('const PRIVATE = /^\\/(ar|fr)\\/(admin|citoyen|fournisseur|connexion|tache|notifications)(\\/|$)/')
    expect(bar).toContain('const IDLE_MAX = 18')
    expect(bar).toContain('timer = window.setTimeout(step, IDLE_GAP_MS)')
    // الاتّصال الضعيف ولّا saveData: ما يحضّر شيء
    expect(bar).toContain("if (nav.connection?.saveData || nav.connection?.effectiveType === '2g' || nav.connection?.effectiveType === 'slow-2g') return")
  })
})

describe('تسخين الصفحات وفحص الروابط بعد كلّ نشرة (scripts/warm-pages.mjs)', () => {
  it('يلمّ الروابط الداخلية برك (بلا ملفّات ولا API ولا #)', () => {
    const html = '<a href="/ar/partenaires?metier=beton&amp;p=2">x</a><a class="y" href="/ar/modeles#top">m</a><a href="https://x.tn/">e</a><a href="/api/files/a">f</a><a href="/app/allabina.apk">apk</a><a href="tel:+216">t</a><a href="//cdn.x/y">c</a>'
    expect([...linksOf(html)]).toEqual(['/ar/partenaires?metier=beton&p=2', '/ar/modeles'])
    expect(pageLink('/_next/static/x.js')).toBe(false)
    expect(pageLink('/ar/choix/art-00001/devis')).toBe(true)
  })

  it('الصفحة ومعطيات التنقّل (RSC) لكلّ رابط، ويفشل كي فمّا رابط مكسور', () => {
    const src = read('scripts/warm-pages.mjs')
    expect(src).toContain('const html = await get(target, false)')
    expect(src).toContain('const rsc = await get(target, true)')
    expect(src).toContain('if (broken.length) process.exitCode = 1')
    expect(read('package.json')).toContain('"warm:pages": "node scripts/warm-pages.mjs"')
  })
})
