import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { freshHref } from '@/lib/fresh-nav'
import { RENDERED_PAGES } from '../scripts/warm-images.mjs'
// @ts-expect-error -- next.config.mjs جافاسكريبت بلا تعريف أنواع
import rawConfig from '../next.config.mjs'

vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase', () => ({ sb: () => ({ from: () => ({ select: async () => ({ count: 0 }) }) }) }))
vi.mock('@/lib/social-publish', () => ({ runDueSocialPosts: async () => undefined }))

const read = (p: string) => readFileSync(p, 'utf8')

/**
 * السرعة 10 (04/12/2026 — «كمّل شوف شنوّة يثقّل»): دالّة الصفحات تتسخّن (الـcron وبعد النشر)، والتطبيق المحلول يمشي
 * للنسخة الجديدة في الضغطة الجاية، و«/simulateur» بلا نوع يتحوّل في الحافّة.
 */
describe('دالّة الصفحات تقعد سخونة', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it('الـcron يرسم صفحة الدخول كاملة وتنقّل، GET بلا كعكات، ويبلع الغلطة', async () => {
    const { warmPages, warmUp, WARM_PAGES, WARM_AGENT } = await import('@/lib/warm')
    expect(WARM_PAGES).toContain('/ar/connexion')
    const calls: { url: string; init: RequestInit }[] = []
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      calls.push({ url, init })
      if (calls.length === 2) throw new Error('timeout')
      return new Response('ok')
    })
    await expect(warmPages('https://example.test')).resolves.toBeUndefined()
    expect(calls.map((c) => c.url)).toEqual(['https://example.test/ar/connexion', 'https://example.test/ar/connexion'])
    const headers = calls.map((c) => c.init.headers as Record<string, string>)
    expect(headers[0]).toEqual({ 'user-agent': WARM_AGENT })
    expect(headers[1]).toEqual({ 'user-agent': WARM_AGENT, RSC: '1' })
    for (const c of calls) {
      expect(c.init.method ?? 'GET').toBe('GET')
      expect(JSON.stringify(c.init.headers)).not.toMatch(/cookie/i)
    }

    // خارج الإنتاج (التجربة، المعاينة): ما يطلب شيء
    calls.length = 0
    vi.stubEnv('VERCEL_ENV', 'preview')
    await warmPages()
    await warmUp()
    expect(calls).toEqual([])
  })

  it('الـcron يستنّى الصفحات، والحماية قبلها كيما قبل', () => {
    const src = read('lib/warm.ts')
    expect(src).toContain("export async function warmPages(base: string = process.env.VERCEL_ENV === 'production' ? SITE_URL : '')")
    expect(src).toContain('const pages = warmPages()')
    expect(src).toContain('await pages')
    expect(src).toContain('signal: AbortSignal.timeout(15_000)')
    const route = read('app/api/cron/warm/route.ts')
    expect(route.indexOf("request.headers.get('authorization') !== `Bearer ${secret}`")).toBeLessThan(route.indexOf('await warmUp()'))
  })

  it('بعد النشر: الصفحات اللي ما تتخبّاش تترسم قبل التصاور', () => {
    expect(RENDERED_PAGES).toEqual(expect.arrayContaining(['/ar/connexion', '/fr/connexion', '/ar/choix', '/ar/projet']))
    const src = read('scripts/warm-images.mjs')
    expect(src.indexOf('RENDERED_PAGES.flatMap')).toBeLessThan(src.indexOf('sitemapPages(xml)'))
    expect(src).toContain("[`${path} (RSC)`, { RSC: '1' }]")
    // --dry ما يرسم شيء
    expect(src).toContain('if (!dry) {')
  })
})

describe('الضغطة الجاية على النسخة الجديدة', () => {
  const here = { origin: 'https://www.allabina.site', pathname: '/ar/admin', search: '' }
  const click = { button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, defaultPrevented: false }
  const a = (href: string, attrs: { target?: string; download?: boolean } = {}) => ({
    href,
    target: attrs.target ?? '',
    hasAttribute: (name: string) => name === 'download' && !!attrs.download,
  })

  it('رابط عادي في نفس الموقع يتحلّ كامل', () => {
    expect(freshHref(click, a('https://www.allabina.site/ar/admin/chantiers'), here)).toBe('https://www.allabina.site/ar/admin/chantiers')
    expect(freshHref(click, a('/ar/admin?tab=2'), here)).toBe('https://www.allabina.site/ar/admin?tab=2')
    expect(freshHref(click, a('/ar/admin/chantiers', { target: '_self' }), here)).toBe('https://www.allabina.site/ar/admin/chantiers')
  })

  it('الضغطات الأخرى تمشي كيف العادة', () => {
    expect(freshHref(click, null, here)).toBeNull()
    expect(freshHref({ ...click, button: 1 }, a('/ar/x'), here)).toBeNull()
    for (const key of ['metaKey', 'ctrlKey', 'shiftKey', 'altKey'] as const) expect(freshHref({ ...click, [key]: true }, a('/ar/x'), here), key).toBeNull()
    expect(freshHref({ ...click, defaultPrevented: true }, a('/ar/x'), here)).toBeNull()
    expect(freshHref(click, a('/ar/x', { target: '_blank' }), here)).toBeNull()
    expect(freshHref(click, a('/ar/x', { download: true }), here)).toBeNull()
    expect(freshHref(click, a('https://wa.me/21698124111'), here)).toBeNull()
    expect(freshHref(click, a('tel:+21698124111'), here)).toBeNull()
    expect(freshHref(click, a('/api/files/site/x'), here)).toBeNull()
    expect(freshHref(click, a('/ar/admin#contenu'), here)).toBeNull()
  })

  it('يسأل وهو يخدم (تنقّل، رجوع للنافذة) مرّة في الدقيقة، وما يقطعش الصفحة', () => {
    const src = read('components/FreshOnResume.tsx')
    expect(src).toContain('const ASK_EVERY_MS = 60_000')
    expect(src).toContain("ask.current?.('mark')")
    expect(src).toContain("if (mode === 'mark' && Date.now() - lastAsk < ASK_EVERY_MS) return")
    expect(src).toContain("window.addEventListener('focus', onFocus)")
    // التقاط على window: قبل ما Next يعمل تنقّل داخلي
    expect(src).toContain("window.addEventListener('click', onClick, true)")
    expect(src).toContain('if (!stale || typed.current) return')
    expect(src).toContain('window.location.assign(href)')
    // كتب حاجة: ما نقطعو شيء
    expect(src).toContain("if (mode === 'reload' && typed.current) return")
  })
})

describe('«/simulateur» بلا نوع يتحوّل في الحافّة', () => {
  it('نفس شرط الصفحة، تحويل دائم لـ«ابدأ مشروعك»', async () => {
    const rules = await (rawConfig as { redirects: () => Promise<unknown[]> }).redirects()
    expect(rules).toContainEqual({
      source: '/:locale(ar|fr)/simulateur',
      missing: ['kind', 'type', 'area', 'floors', 'stage', 'method'].map((key) => ({ type: 'query', key })),
      destination: '/:locale/commencer',
      permanent: true,
    })
    // الصفحة تقعد تحوّل اللي يفلت (kind غالط)
    expect(read('app/[locale]/simulateur/simulateur-view.tsx')).toContain('if (asked0 === null) permanentRedirect(start)')
  })

  it('روابط الموقع تمشي لـ«ابدأ مشروعك» طول', () => {
    for (const page of ['app/[locale]/admin/simulateur/page.tsx', 'app/[locale]/citoyen/(espace)/page.tsx']) {
      expect(read(page), page).not.toContain('href={`/${locale}/simulateur`}')
      expect(read(page), page).toContain('href={`/${locale}/commencer`}')
    }
  })
})
