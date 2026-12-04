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

const CACHED_PAGES = ['app/[locale]/page.tsx', 'app/[locale]/modeles/page.tsx', 'app/[locale]/modeles/s/[band]/page.tsx', 'app/[locale]/modeles/[slug]/page.tsx']
// اللي يترسم داخلها (من غير المكوّنات المشتركة). «ما لقيناهاش» زادة: Next يرسم حدودها مع كلّ صفحة تحت [locale]،
// وكي كانت تقرا الجلسة حتّى صفحة ما تخبّات (لقيناها في البناء التجريبي، 04/12/2026)
const CACHED_BODIES = [...CACHED_PAGES, 'app/[locale]/modeles/models-list.tsx', 'app/[locale]/not-found.tsx', 'app/[locale]/layout.tsx']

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
    expect(mw).toContain("if (!/^\\/(ar|fr)\\/modeles\\/?$/.test(request.nextUrl.pathname)) return null")
    expect(mw).toContain('url.pathname = `/${first}/modeles/s/${band}`')
    expect(mw).toContain("url.searchParams.delete('s')")
    expect(mw).toContain('return NextResponse.rewrite(url, init)')
    const band = read('app/[locale]/modeles/s/[band]/page.tsx')
    expect(band).toContain('export const dynamicParams = false')
    expect(band).toContain('AREA_BANDS.map((band) => ({ band }))')
    expect(band).toContain("pageSeo(locale, '/modeles', t)")
    expect(AREA_BANDS).toEqual(['small', 'medium', 'large'])
    // الأزرار تقعد روابط ?s= كيف قبل
    expect(read('app/[locale]/modeles/models-list.tsx')).toContain('href={`${base}?s=${b}`}')
  })

  it('صفحة النموذج: التقدير بكلّ طريقة مسبقاً، والطريقة تتبدّل في المتصفّح', () => {
    const page = read('app/[locale]/modeles/[slug]/page.tsx')
    expect(page).toContain('method: code }).then((run) => ({ code, run }))')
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
    const PRIVATE = /\/(admin|citoyen|fournisseur|connexion)\//
    const pages = pagesUnder('app/[locale]').filter((file) => !PRIVATE.test(file))
    expect(pages.length).toBeGreaterThan(25)
    for (const file of pages) {
      const source = read(file)
      expect(source, file).toMatch(/pageSeo\(locale, |export const metadata = NOINDEX/)
      expect(source, file).not.toContain('seoFor(')
    }
    for (const layout of ['admin', 'citoyen', 'fournisseur', 'connexion']) expect(read(`app/[locale]/${layout}/layout.tsx`), layout).toContain('export const metadata = NOINDEX')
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
    const view = read('components/NotFoundView.tsx')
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
