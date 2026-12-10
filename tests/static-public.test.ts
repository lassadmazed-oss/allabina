import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ACCOUNT_HINT_CLASS, ACCOUNT_HINT_COOKIE, ACCOUNT_HINT_SCRIPT, BASKET_COOKIE_NAME, hasAccountHint, hintChange } from '@/lib/account-hint'
import { AREA_BANDS } from '@/lib/models'

/**
 * الصفحات العمومية المخبّية (04/12/2026، «سرعة الصفحات العمومية»، المرحلة الأولى: الصفحة الأولى والنماذج).
 * الصفحة تتحضّر مرّة وتتبعث جاهزة لكلّ زائر، فما لازمهاش تقرا الطلب (جلسة، كعكات، رؤوس، ?…)؛ الحساب يجي في
 * المتصفّح، والبحث ياخذ مسار كلّ صفحة منها هي.
 */
const read = (file: string) => readFileSync(file, 'utf8')

const CACHED_PAGES = [
  'app/[locale]/page.tsx',
  'app/[locale]/modeles/page.tsx',
  'app/[locale]/modeles/s/[band]/page.tsx',
  'app/[locale]/modeles/[slug]/page.tsx',
  // المرحلة 2 (04/12/2026): صفحات النصّ، الطرق، الشركاء والقطع، والقوائم بلا فرز
  ...['presentation', 'comment-ca-marche', 'confidentialite', 'financement', 'application', 'realisations', 'methodes', 'methodes/[code]', 'contact', 'pro', 'professionnels', 'publicite'].map(
    (page) => `app/[locale]/${page}/page.tsx`,
  ),
  ...['packs', 'packs/m/[audience]', 'partenaires', 'architectes', 'commencer', 'choix/[ref]', 'partenaires/[ref]'].map((page) => `app/[locale]/${page}/page.tsx`),
]
// اللي يترسم داخلها (من غير المكوّنات المشتركة). «ما لقيناهاش» زادة: Next يرسم حدودها مع كلّ صفحة تحت [locale]،
// وكي كانت تقرا الجلسة حتّى صفحة ما تخبّات (لقيناها في البناء التجريبي، 04/12/2026)
const CACHED_BODIES = [...CACHED_PAGES, 'app/[locale]/modeles/models-list.tsx', 'app/[locale]/packs/packs-view.tsx', 'app/[locale]/not-found.tsx', 'app/[locale]/layout.tsx']
// القوائم بالفرز (المرحلة 2): الصفحة بلا فرز مخبّية، والتوأم «…/filtre» يترسم في كلّ طلب بالجلسة — والملفّ المشترك
// ياخذ الجلسة من الصفحة، ما يقراها حتّى مرّة وحدو
const TWINS = ['partenaires', 'architectes', 'commencer']

const pagesUnder = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return pagesUnder(path)
    return name === 'page.tsx' ? [path.replace(/\\/g, '/')] : []
  })

describe('الصفحات العمومية المخبّية', () => {
  it('الصفحة الأولى والنماذج تتخبّى خمس دقايق وما تقراش الطلب', () => {
    for (const file of CACHED_PAGES) expect(read(file), file).toContain('export const revalidate = 300')
    for (const file of CACHED_BODIES) {
      const source = read(file)
      expect(source, file).not.toMatch(/getSession|from 'next\/headers'|cookies\(\)|headers\(\)|searchParams|useSearchParams/)
      // الرأس بلا جلسة: الحساب يجي في المتصفّح (components/HeaderAccount.tsx)
      expect(source, file).not.toContain('session={')
    }
  })

  it('الفرز بالمساحة: ?s= يمشي لصفحة مخبّية لكلّ فرز، والبحث يعرفها كـ/modeles', () => {
    const mw = read('middleware.ts')
    expect(mw).toContain('const match = /^\\/(ar|fr)\\/([a-z]+)\\/?$/.exec(request.nextUrl.pathname)')
    expect(mw).toContain("return band && isAreaBand(band) ? to(`modeles/s/${band}`, 's') : null")
    expect(mw).toContain('url.pathname = `/${locale}/${path}`')
    expect(mw).toContain('if (drop) url.searchParams.delete(drop)')
    expect(mw).toContain('return twin ? NextResponse.rewrite(twin, init) : NextResponse.next(init)')
    const band = read('app/[locale]/modeles/s/[band]/page.tsx')
    expect(band).toContain('export const dynamicParams = false')
    expect(band).toContain('AREA_BANDS.map((band) => ({ band }))')
    expect(band).toContain("pageSeo(locale, '/modeles', t)")
    expect(AREA_BANDS).toEqual(['small', 'medium', 'large'])
    // التصميم (07/12/2026): الأزرار تفرز في المتصفّح وتكتب ?s= في العنوان (كيما modeles.js)، والنسخة المخبّية تبدا منو
    expect(read('app/[locale]/modeles/models-list.tsx')).toContain("initialSize={band ?? ''}")
    expect(read('components/ds/modeles/ModelsDs.tsx')).toContain("([['s', st.size], ['t', st.type], ['a', st.arch], ['m', model]] as const)")
  })

  it('الباكات: كلّ جمهور صفحة مخبّية (?metier= ← /packs/m/…)، والمزوّد يقعد على /packs', () => {
    const mw = read('middleware.ts')
    expect(mw).toContain("const audience = packAudience(params.get('metier'))")
    expect(mw).toContain("return audience === 'catalogue' ? null : to(`packs/m/${audience}`, 'metier')")
    const audience = read('app/[locale]/packs/m/[audience]/page.tsx')
    expect(audience).toContain('export const dynamicParams = false')
    expect(audience).toContain('PACK_AUDIENCES.map((audience) => ({ audience }))')
    expect(audience).toContain("pageSeo(locale, '/packs', t)")
    expect(read('app/[locale]/packs/page.tsx')).toContain('<PacksView locale={toLocale((await params).locale)} audience="catalogue" />')
    // packs.html (07/12/2026): المهنة تتبدّل في المتصفّح والعنوان يتبدّل معاها (?metier=…، نفس الروابط المخبّية)، و«اشتراكي»
    // للشريك يتختار في المتصفّح
    expect(read('app/[locale]/packs/packs-view.tsx')).toContain('<PacksDs')
    const ds = read('components/ds/packs/PacksDs.tsx')
    expect(ds).toContain("u.searchParams.set('metier', tradeOf(a).k)")
    expect(ds).toContain("supplierHref={to('/fournisseur/abonnement')}")
    expect(ds).toContain('visitorHref={signup(p.code)}') // the pack and the period chosen go to the sign-up (10/12/2026)
  })

  it('القوائم بالفرز: بلا فرز مخبّية، الفرز بالرموز مخبّي («…/f/<قطعة>»)، والكلام الحرّ للتوأم «…/filtre»', () => {
    const mw = read('middleware.ts')
    // السرعة (06/12/2026): الفرز بالرموز ← «…/f/<قطعة>» (tests/routes-statiques.test.ts)، الباقي ← «…/filtre» كيف قبل
    expect(mw).toContain("if (!keys || !keys.some((key) => (params.get(key) ?? '').trim() !== '')) return null")
    expect(mw).toContain("const key = page === 'commencer' && signedIn ? null : filterKey(page as FilterPage, params)")
    expect(mw).toContain('const url = to(`${page}/f/${key}`)')
    expect(mw).toContain('return to(`${page}/filtre`)')
    for (const page of TWINS) {
      const dir = `app/[locale]/${page}`
      const view = read(`${dir}/${page}-view.tsx`)
      // الملفّ المشترك ما يقرا حتّى شيء من الطلب: الفرز والجلسة يجيوه من الصفحة
      expect(view, page).not.toMatch(/getSession|from 'next\/headers'|cookies\(\)|headers\(\)|searchParams|useSearchParams/)
      expect(view, page).toContain('session?: Session | null')
      expect(view, page).toContain('<PublicHeader locale={locale} t={t} session={session} ')
      // المخبّية: بلا فرز وبلا جلسة (الرأس في المتصفّح)
      const cached = read(`${dir}/page.tsx`)
      // «/partenaires» بلا فرز = «شركاؤنا» بالعائلات (صاحب المشروع 09/12/2026)؛ الدليل في التوأمين برك
      expect(cached, page).toContain(page === 'partenaires' ? '<FamiliesView locale={toLocale((await params).locale)} />' : 'sp={{}} />')
      expect(cached, page).not.toContain('session=')
      // التوأم: بالفرز والجلسة، كيف قبل، والبحث يعرفو بالمسار الأصلي
      const twin = read(`${dir}/filtre/page.tsx`)
      expect(twin, page).toContain('const [{ locale }, sp, session] = await Promise.all([params, searchParams, getSession()])')
      expect(twin, page).toContain('sp={sp} session={session} />')
      expect(twin, page).toContain(`pageSeo(locale, '/${page}', t)`)
      // الفروز اللي يبعثها الـmiddleware هي بالضبط اللي تقراها القائمة
      const line = mw.split('\n').find((l) => l.trimStart().startsWith(`${page}: [`)) ?? ''
      const sent = [...line.matchAll(/'(\w+)'/g)].map((m) => m[1]).sort()
      const used = [...new Set([...view.matchAll(/\bsp\.(\w+)/g)].map((m) => m[1]))].sort()
      expect(sent, page).toEqual(used)
    }
  })

  it('صفحة القطعة والشركة: «زيد لمشروعي»، المعماري والاسم يتعرفو في المتصفّح', () => {
    const picks = read('components/PublicPicks.tsx')
    // الزائر بلا علامة (بلا حساب ولا سلّة) ما يطلب شيء؛ بعد ما يختار، يطلب ديما (أوّل قطعة تجي قبل العلامة)
    expect(picks).toContain('if (!force && !readAccountHint()) {')
    expect(picks).toContain("fetch('/api/projet/mine', { cache: 'no-store', credentials: 'same-origin' })")
    expect(picks).toContain('loadPicks(true)')
    expect(picks).toContain('reloadHeaderAccount(locale)')
    const api = read('app/api/projet/mine/route.ts')
    expect(api).toContain("export const dynamic = 'force-dynamic'")
    expect(api).toContain("'Cache-Control': 'private, no-store'")
    // الحريف اختياراتو هو، الزائر سلّتو هو (كعكتو)، والحساب الآخر لا شيء
    expect(api).toContain('session?.citizenId ? await myPicks(session.citizenId) : { articles: session ? [] : await readBasket(), architect: null }')
    const article = read('app/[locale]/choix/[ref]/page.tsx')
    expect(article).toContain('export function generateStaticParams(): { ref: string }[] {')
    expect(article).toContain('<UrlFlash')
    expect(article).toContain('flashTexts(')
    expect(article).not.toContain('<Flash ')
    const partner = read('app/[locale]/partenaires/[ref]/page.tsx')
    expect(partner).toContain('export function generateStaticParams(): { ref: string }[] {')
    // صفحة الشريك والمعماري = partenaire.html وarchitecte.html (07/12/2026): «اختارو» واللي اختارو و«+» في المتصفّح،
    // والاسم معبّي للحريف، و?ok=/?err= يتقراو في المتصفّح بالنصوص اللي تلزم برك (flashTexts)، موش القاموس الكلّ
    const archi = read('components/ds/architecte/ArchitectDs.tsx')
    const ds = read('components/ds/partenaire/PartnerDs.tsx')
    expect(archi).toContain('<ArchitectPick locale={locale} architectId={partner.supplier_id} back={here}')
    expect(ds).toContain('<PvAdd locale={locale} articleId={a.article_id} back={here}')
    for (const ask of ['components/ds/architecte/ArchitectAsk.tsx', 'components/ds/partenaire/PartnerAsk.tsx']) {
      const src = read(ask)
      expect(src, ask).toContain('if (user?.citizen && user.fullName) setName((n) => n || user.fullName)')
      expect(src, ask).toContain('useSearchParams()')
    }
    for (const page of [archi, ds]) {
      expect(page).toContain('flashTexts(')
      expect(page).not.toContain('<Flash ')
      expect(page).not.toMatch(/getSession|cookies\(|headers\(/)
    }
  })

  it('صفحة النموذج: التقدير بكلّ طريقة مسبقاً، والطريقة تتبدّل في المتصفّح', () => {
    const page = read('app/[locale]/modeles/[slug]/page.tsx')
    // «من… إلى…» حسب الجهات (قرار 05/12/2026): بكلّ طريقة، بالجهة الأرخص والأغلى، مسبقاً
    expect(page).toContain('if (!spread) return { code, run: await at(null), high: null }')
    expect(page).toContain('const [low, high] = await Promise.all([at(spread.low.wilaya), at(spread.high.wilaya)])')
    expect(page).toContain('<MethodPanel key={code} code={code}>')
    expect(page).toContain('<MethodLink href={simulator}')
    // الحريف يمشي طول، الزائر يسجّل، والحساب اللي موش حريف ما يشوفش «يهمّني»
    expect(page).toContain('<CitizenOrVisitor>')
    expect(page).toContain('<CitizenLink {...interest}')
    const methods = read('components/ModelMethods.tsx')
    expect(methods).toContain("new URLSearchParams(window.location.search).get('methode')")
    expect(methods).toContain("url.searchParams.set('methode', code)")
    expect(methods).toContain('hidden={code !== selected}')
  })

  it('كلّ صفحة عمومية تعطي مسارها للبحث، والفضاءات الخاصّة noindex', () => {
    const PRIVATE = /\/(admin|citoyen|fournisseur|tache|connexion)\//
    const pages = pagesUnder('app/[locale]').filter((file) => !PRIVATE.test(file))
    expect(pages.length).toBeGreaterThan(25)
    for (const file of pages) {
      const source = read(file)
      // ولّا noindex بعنوان للتبويب («احجز استشارة»، 05/12/2026): { ...NOINDEX, title }
      expect(source, file).toMatch(/pageSeo\(locale, |export const metadata = NOINDEX|return \{ \.\.\.NOINDEX, title: /)
      expect(source, file).not.toContain('seoFor(')
    }
    for (const layout of ['admin', 'citoyen', 'fournisseur', 'tache', 'connexion']) expect(read(`app/[locale]/${layout}/layout.tsx`), layout).toContain('export const metadata = NOINDEX')
    const root = read('app/[locale]/layout.tsx')
    expect(root).toContain("return [{ locale: 'ar' }, { locale: 'fr' }]")
    expect(root).not.toMatch(/headers\(\)|getSession|cookies\(\)/)
  })

  it('العلامة «عندو حساب ولّا سلّة»: تتحطّ وتتنحّى كي تتبدّل برك', () => {
    expect(hintChange(true, false, false)).toBe('set')
    expect(hintChange(false, true, false)).toBe('set')
    expect(hintChange(true, true, true)).toBeNull()
    expect(hintChange(false, false, true)).toBe('clear')
    expect(hintChange(false, false, false)).toBeNull()
    expect(hasAccountHint(`a=b; ${ACCOUNT_HINT_COOKIE}=1; c=d`)).toBe(true)
    expect(hasAccountHint(`${ACCOUNT_HINT_COOKIE}=0`)).toBe(false)
    expect(hasAccountHint('')).toBe(false)
    // نفس اسم كعكة السلّة (lib/visitor-basket.ts)
    expect(read('lib/visitor-basket.ts')).toContain(`export const BASKET_COOKIE = '${BASKET_COOKIE_NAME}'`)
    // مقروءة (موش httpOnly)، وفيها «1» برك
    expect(read('middleware.ts')).toContain("response.cookies.set(ACCOUNT_HINT_COOKIE, '1', { path: '/', sameSite: 'lax', secure: process.env.NODE_ENV === 'production', httpOnly: false")
  })

  it('«ادخل» ما يبرقش لصاحب الحساب: الكلاس يتحطّ قبل ما تتصوّر الصفحة', () => {
    expect(ACCOUNT_HINT_SCRIPT).toContain(`'${ACCOUNT_HINT_COOKIE}=1'`)
    expect(ACCOUNT_HINT_SCRIPT).toContain(`classList.add('${ACCOUNT_HINT_CLASS}')`)
    expect(read('app/[locale]/layout.tsx')).toContain('<script dangerouslySetInnerHTML={{ __html: ACCOUNT_HINT_SCRIPT }} />')
    expect(read('app/globals.css')).toContain('.has-account .acct-visitor {')
    // الجافاسكريبت تخدم كيف تتكتب
    const classes = new Set<string>()
    const run = new Function('document', ACCOUNT_HINT_SCRIPT)
    run({ cookie: `x=1; ${ACCOUNT_HINT_COOKIE}=1`, documentElement: { classList: { add: (c: string) => classes.add(c) } } })
    expect([...classes]).toEqual([ACCOUNT_HINT_CLASS])
    classes.clear()
    run({ cookie: 'x=1', documentElement: { classList: { add: (c: string) => classes.add(c) } } })
    expect(classes.size).toBe(0)
  })

  it('«ما لقيناهاش»: من هو داخل يرجع لفضائه، والحساب يتعرف في المتصفّح', () => {
    const view = read('components/ds/v4/NotFoundV4.tsx')
    expect(view).toContain('<AccountLoader locale={locale} />')
    expect(view).toContain('href={user ? user.home : `/${locale}`}')
    expect(view).toContain('{signedIn ? x.goHome : x.home}')
  })

  it('الحساب من /api/session: لصاحبو برك، ما يتخبّاش', () => {
    const api = read('app/api/session/route.ts')
    expect(api).toContain("export const dynamic = 'force-dynamic'")
    expect(api).toContain("'Cache-Control': 'private, no-store'")
    const loader = read('components/HeaderAccount.tsx')
    // الزائر بلا علامة ما يطلب شيء
    expect(loader).toContain('if (!readAccountHint()) {')
    expect(loader).toContain("fetch(`/api/session?locale=${locale}`, { cache: 'no-store', credentials: 'same-origin' })")
  })
})
