import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { SITE_PUBLIC_CACHE, cdnCache } from '@/lib/cdn-cache'
import { getDict } from '@/lib/i18n'

/**
 * السرعة (25/11/2026، «البلاتفورم ثقيلة… loading routing between pages»):
 * الصور العمومية في الـCDN، هيكل الصفحة فوراً، أرقام القائمة مع بعضها، حافظة للواجهة العمومية.
 */

const read = (p: string) => readFileSync(p, 'utf8')
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const p = join(dir, name)
    return statSync(p).isDirectory() ? walk(p) : [p]
  })

describe('الصور العمومية تتحفظ في الـCDN', () => {
  it('العمومية تاخو s-maxage بنفس المدّة، والخاصّة ما تتبدّلش', () => {
    expect(cdnCache('public, max-age=86400')).toBe('public, max-age=86400, s-maxage=86400, stale-while-revalidate=86400')
    expect(cdnCache('public, max-age=604800, immutable')).toBe('public, max-age=604800, immutable, s-maxage=604800, stale-while-revalidate=604800')
    expect(cdnCache('private, no-store')).toBe('private, no-store')
    // مدّة الـCDN مكتوبة وحدها (صور القصص، S3): ما تتبدّلش ولا تتعاود
    expect(cdnCache('public, max-age=604800, immutable, s-maxage=86400, stale-while-revalidate=86400')).toBe('public, max-age=604800, immutable, s-maxage=86400, stale-while-revalidate=86400')
    expect(cdnCache('private, max-age=86400, immutable')).toBe('private, max-age=86400, immutable')
    expect(cdnCache('private, max-age=600')).toBe('private, max-age=600')
  })

  it('مسار الملفّات يعدّي كلّ جواب على cdnCache', () => {
    const route = read('app/api/files/[kind]/[id]/route.ts')
    expect(route).toContain("'Cache-Control': cdnCache(cache),")
    expect(route).not.toMatch(/s-maxage/)
    // صور القصص المنشورة (السرعة S3، 10/12/2026): المتصفّح أسبوع، الـCDN نهار — المدّتين هنا في lib/cdn-cache.ts
    expect(SITE_PUBLIC_CACHE).toBe('public, max-age=604800, immutable, s-maxage=86400, stale-while-revalidate=86400')
    expect(cdnCache(SITE_PUBLIC_CACHE)).toBe(SITE_PUBLIC_CACHE)
  })
})

describe('الضغطة تبان فوراً، بلا كلفة على الخادم', () => {
  it('loading.tsx في الإدارة برك، تحت هيكلها: كلّ رابط في الشاشة يتحضّر مسبقاً، والهيكل ما يتعاودش', () => {
    // جرّبناه في 25/11/2026: التحضير المسبق ولّى 62 كيلو عوض 218 بايت لكلّ رابط، بأرقام القائمة كاملة.
    // V4 (07/12/2026, "a visible response under 100 ms"): one skeleton per admin click, INSIDE the admin layout (below the
    // shared frame, so a prefetch carries only the skeleton, never the menu). Measured in docs/v4/3-admin-core.md.
    // Owner 08/12/2026 («routing is super super slow»): the public pages that read the database get a page-shaped
    // skeleton too, each in its own page folder under the [locale] layout (never above a shared frame), and nowhere else.
    const loading = walk('app').filter((f) => f.endsWith('loading.tsx')).map((f) => f.split('\\').join('/'))
    expect(loading).toContain('app/[locale]/admin/loading.tsx')
    const PUBLIC: Record<string, string> = {
      'partenaires': 'grid',
      'partenaires/[ref]': 'detail',
      'projets': 'grid',
      'brique-par-brique': 'article',
      'presentation': 'article',
      'realisations': 'grid',
      'realisations/[slug]': 'article',
      'modeles': 'grid',
      'modeles/[slug]': 'detail',
      'prix': 'table',
      'annuaire': 'grid',
      'packs': 'packs',
    }
    const publicFiles = Object.keys(PUBLIC).map((d) => `app/[locale]/${d}/loading.tsx`)
    for (const f of loading) expect(publicFiles.includes(f) || /^app\/\[locale\]\/admin\//.test(f), f).toBe(true)
    for (const [d, kind] of Object.entries(PUBLIC)) {
      const src = read(`app/[locale]/${d}/loading.tsx`)
      expect(src, d).toContain("import PageSkeleton from '@/components/PageSkeleton'")
      expect(src, d).toContain(`<PageSkeleton kind="${kind}" />`)
      expect(src, d).not.toMatch(/await|async|use client/)
    }
    expect(read('app/[locale]/admin/loading.tsx')).not.toMatch(/await|async/)
    expect(existsSync('components/PageLoading.tsx')).toBe(false)
    // the skeleton reads nothing: no data, no session, only the locale for the screen-reader line
    const sk = read('components/PageSkeleton.tsx').replace(/\/\*[\s\S]*?\*\//g, '') // its comment says «بلا await»
    expect(sk).not.toMatch(/await|async|supabase|cookies\(|headers\(/)
    expect(read('components/SkeletonLabel.tsx')).toContain("<p className=\"sr-only\" role=\"status\">")
    expect(read('styles/v4/page-skeleton.css')).toContain('@media (prefers-reduced-motion: reduce)')
  })

  it('the skeleton shows the real header (logo, links, «ابدأ مشروعك», menu), without data, and it does not slide in', () => {
    // manager 08/12/2026: the blank dark pill «reads like a broken header»
    expect(read('components/PageSkeleton.tsx')).toContain('<SkeletonHeader />')
    expect(read('styles/v4/page-skeleton.css')).not.toMatch(/sk-pill|sk-top/)
    const hd = read('components/SkeletonHeader.tsx')
    expect(hd).toContain('<div className="ds ds-chrome sk-chrome" aria-hidden="true">')
    expect(hd).toContain('<header className="site-header hdr-solid">')
    expect(hd).toContain('<use href={iconHref(\'logo\')} />')
    expect(hd).not.toMatch(/fetch\(|await |useHeaderAccount|getSession|<a href|<Link/) // a picture: nothing to click
    // the same words as the page's header (components/PublicHeader.tsx and the French dictionary)
    const pub = read('components/PublicHeader.tsx')
    for (const ar of ['الشركاء', 'قصص النجاح', 'كيف تشتغل', 'من نحن', 'اكتشف', 'ابدأ مشروعك']) {
      expect(hd, ar).toContain(`'${ar}'`)
      expect(pub, ar).toContain(`L('${ar}'`)
    }
    const fr = getDict('fr')
    for (const word of [fr.partners.nav, fr.nav.stories, fr.site.how, fr.site.about, fr.app.groupDiscover, fr.journey.title]) expect(hd, word).toContain(`'${word}'`)
    // still, and the page's own header doesn't slide in again on top of it
    expect(read('styles/v4/page-skeleton.css')).toContain('html.sk-seen :where(.ds) .site-header { animation: none; }')
  })

  it('الخيط في كلّ الموقع', () => {
    const layout = read('app/[locale]/layout.tsx')
    expect(layout).toContain('<Suspense fallback={null}>\n          <NavProgress />\n        </Suspense>')
    const bar = read('components/NavProgress.tsx')
    // قبل React (Link يوقف الضغطة)، وما يقعدش للأبد
    expect(bar).toContain("window.addEventListener('click', onClick, true)")
    expect(bar).toContain('const GIVE_UP_MS = 12_000')
    expect(bar).toContain("url.pathname.startsWith('/api/')")
    // Owner 08/12/2026: the bar shows on the click itself (it waited 120 ms and started at 4 %, so a click looked dead),
    // glows a little, sits under a phone's notch, and the clicked link dims until the page is there
    expect(bar).toContain('const SHOW_AFTER_MS = 0')
    expect(bar).toContain('start: 0.12,')
    expect(bar).toContain("style={{ top: 'env(safe-area-inset-top, 0px)' }}")
    expect(bar).toContain("link.setAttribute('data-pending', 'true')")
    expect(bar).toContain("pending.current?.removeAttribute('data-pending')")
  })
})

describe('صفحة تحلّت من شويّة ترجع فوراً', () => {
  it('Next يحفظ الصفحة 30 ثانية في المتصفّح (كيما Next 14)، والعمومية المحضّرة خمس دقايق (06/12/2026)', () => {
    expect(read('next.config.mjs')).toContain('staleTimes: { dynamic: 30, static: 300 },')
  })
})

describe('أرقام القائمة مع بعضها', () => {
  it('الإدارة: Promise.all وحدة، ولا await على رقم وحدو', () => {
    // الأبواب الخمسة (V3، 02/12/2026): أرقام القائمة في lib/admin-nav.ts، والهيكل يستنّاها مع الجرس في رحلة وحدة
    const layout = (read('app/[locale]/admin/layout.tsx') + read('lib/admin-nav.ts') + read('lib/admin-nav-counts.ts'))
    // V4 (07/12/2026): the admin layout awaits the session only; the counters, the bell and the rest stream into the frame
    // 09/12/2026: the counters moved to lib/admin-nav-counts.ts, one Promise.all, kept 20 s in Next's shared cache
    expect(read('lib/admin-nav-counts.ts').match(/await Promise\.all\(/g)?.length).toBe(1)
    expect(read('lib/admin-nav.ts')).toContain('await readAdminCounts(keys, want.reports ? session.userId : null, tunisToday())')
    expect(read('lib/admin-nav-counts.ts')).toContain('{ revalidate: ADMIN_COUNTS_FOR_S },')
    expect(read('app/[locale]/admin/layout.tsx').match(/await /g)?.length).toBe(2)
    expect(read('app/[locale]/admin/layout.tsx')).toContain('const session = await requireStaff(locale, undefined, { allowTemporary: true })')
    expect(read('app/[locale]/admin/layout.tsx')).toContain('adminNavItems(session, t, base).then(')
    expect(layout).not.toMatch(/await count[A-Z]|await getBell|await sb\(\)/)
    for (const fn of ['countByStage', 'countPendingResets', 'countModelProposals', 'countPendingEstimates', 'countReportsToValidate', 'countPendingRequests', 'countPendingNeeds', 'countPendingTransports', 'countPackFollowup', 'countArticlesToDecide', 'countNewAdRequests', 'countNewProApplications', 'countPendingPrices', 'getBell']) {
      expect(layout, fn).toContain(`${fn}(`)
    }
  })
})

describe('الهويّة', () => {
  it('الـmiddleware يجدّد الكعكة بـgetClaims، والصفحة تتثبّت من الإمضاء ومن الجلسة في القاعدة', () => {
    const mw = read('middleware.ts')
    expect(mw).toContain('await supabase.auth.getClaims()')
    expect(mw).not.toContain('auth.getUser()')
    const auth = read('lib/auth.ts')
    expect(auth).toContain('await client.auth.getClaims()')
    expect(auth).not.toContain('auth.getUser()')
    // جلسة خرج منها، حساب ممسوح ولّا موقوف: لا
    expect(auth).toContain('if (!state?.alive) return null')
    const sql = read('supabase/migrations/20270115090000_session_state.sql')
    expect(sql).toContain('u.deleted_at is null')
    expect(sql).toContain('(u.banned_until is null or u.banned_until <= now())')
    expect(sql).toContain('where s.id = p_session\n          and s.user_id = p_user\n          and (s.not_after is null or s.not_after > now())')
    expect(sql).toContain('security definer\nset search_path = \'\'')
    expect(sql).toContain('revoke execute on all functions in schema public from public, anon, authenticated;')
  })

  it('ملفّ الشخص وأدوارو وصلاحياتو ومزوّدو ومواطنو والجلسة: رحلة وحدة', () => {
    const auth = read('lib/auth.ts')
    const getSession = auth.slice(auth.indexOf('export const getSession'), auth.indexOf('/** الصفحة التي يُرسَل إليها'))
    expect(getSession.match(/await /g)?.length).toBe(3)
    // speed #8 (09/12/2026): the trip is session_bundle, one call; the seven reads stay only as its way back
    expect(getSession).toContain('= await readSessionRows(sessionId, userId)')
    expect(auth).toContain("await sb().rpc('session_bundle', { p_session: sessionId, p_user: userId })")
    expect(auth).toContain("sb().from('suppliers').select('id, status, is_house').eq('user_id', userId).maybeSingle(),")
    expect(auth).toContain("sb().from('citizens').select('id').eq('user_id', userId).maybeSingle(),")
  })
})

describe('حافظة الواجهة العمومية', () => {
  const CACHE = read('lib/public-cache.ts')

  it('ما فيها حتّى معطى متاع شخص: لا جلسة، لا كعكة، لا سلّة', () => {
    expect(CACHE).not.toMatch(/getSession|cookies|authClient|readBasket|getMy|citizen|getSmsSettings/)
    expect(CACHE).toContain("const KEEP = { tags: [PUBLIC_TAG], revalidate: 300 }")
  })

  it('العمليات تاخو revalidatePath/revalidatePublic من lib/revalidate.ts، موش من next/cache', () => {
    const files = ['app', 'lib', 'components'].flatMap((d) => walk(d)).filter((f) => /\.tsx?$/.test(f))
    // lib/admin-nav-counts.ts: unstable_cache for the menu counters only (09/12/2026), no revalidate*
    const direct = files.filter((f) => !f.endsWith(join('lib', 'revalidate.ts')) && !f.endsWith(join('lib', 'public-cache.ts')) && !f.endsWith(join('lib', 'admin-nav-counts.ts')) && /from 'next\/cache'/.test(read(f)))
    expect(read('lib/admin-nav-counts.ts')).not.toMatch(/revalidate(Path|Tag)/)
    expect(direct).toEqual([])
    const users = files.filter((f) => /import \{ [^}]*revalidate(Path|Public)[^}]* \} from '@\/lib\/revalidate'/.test(read(f)))
    expect(users.length).toBeGreaterThan(30)
  })

  it('«حفظ» يرسم الصفحة مرّة: revalidatePath ما يعمل شيء، والعمليات العمومية وحدها تفرّغ الحافظة', () => {
    const wrapper = read('lib/revalidate.ts')
    // كلّ صفحات الموقع تترسم في كلّ طلب، وNext ينظّف ذاكرة المتصفّح وحدو بعد كلّ عملية
    expect(wrapper).toContain("export function revalidatePath(_path: string, _type?: 'layout' | 'page'): void {}")
    expect(wrapper).toContain('export function revalidatePublic(_path?: string, _type?: \'layout\' | \'page\'): void {\n  revalidateTag(PUBLIC_TAG)\n}')
    for (const name of ['ads', 'architect-models', 'articles', 'models', 'partners', 'simulator', 'story-media', 'suppliers', 'montage']) {
      const src = read(`lib/actions/${name}.ts`)
      expect(src, name).toContain("import { revalidatePublic } from '@/lib/revalidate'")
      expect(src, name).not.toContain('revalidatePath(')
    }
    const sites = read('lib/actions/sites.ts')
    for (const fn of ['saveStoryAction', 'setStoryMediaAction', 'publishStoryAction', 'removeSiteMediaAction']) {
      const body = sites.slice(sites.indexOf(`export async function ${fn}(`), sites.indexOf('\n}\n', sites.indexOf(`export async function ${fn}(`)))
      expect(body, fn).toContain('revalidatePublic(')
    }
    const portal = read('lib/actions/portal.ts')
    const company = portal.slice(portal.indexOf('export async function saveCompanyAction('), portal.indexOf('\n}\n', portal.indexOf('export async function saveCompanyAction(')))
    expect(company).toContain('revalidatePublic(')
  })

  it('جواب العملية يتحفظ بعنوانو كامل (x-nextjs-prerender على POST العمليات برك)', () => {
    const mw = read('middleware.ts')
    expect(mw).toContain("const action = request.method === 'POST' && request.headers.has('next-action')")
    expect(mw).toContain("if (action) response.headers.set('x-nextjs-prerender', '1')")
    // الجلسة تتجدّد زادة في الصفحات العمومية لمن عندو حساب (الزائر بلا حساب ما يدفع شيء)
    expect(mw).toContain('if (!isProtected && !signedIn) return done(next())')
    expect(mw).toContain('const done = (response: NextResponse) => withHint(afterAction(response, action), request, signedIn)')
    // مسار الصفحة للبحث ما عادش يتعدّى في رأس (كلّ صفحة تعطيه هي، pageSeo): الصفحات العمومية تتخبّى
    expect(mw).not.toContain("headers.set('x-labina-path'")
    expect(mw).toContain('        response = next()')
  })

  it('صفحات التفصيل العمومية من الحافظة: طريقة، نموذج، شريك، قصّة، قطعة', () => {
    expect(read('app/[locale]/methodes/[code]/page.tsx')).toContain('publicMethodDetail(code), publicStoriesByMethod(code)')
    expect(read('app/[locale]/modeles/[slug]/page.tsx')).toContain('publicModel(slug), getSimulatorConfig(), publicMethods()')
    expect(read('app/[locale]/partenaires/[ref]/page.tsx')).toContain('publicPartner(ref)')
    expect(read('app/[locale]/realisations/[slug]/page.tsx')).toContain('publicStoryMedia(story.project_id)')
    expect(read('app/[locale]/choix/[ref]/page.tsx')).toContain('publicArticle(ref), publicAllChoiceCategories(), getSmsSettings()')
  })

  it('الصفحة تتحضّر قبل الضغطة، و«حفظ» يبان', () => {
    const bar = read('components/NavProgress.tsx')
    expect(bar).toContain('router.prefetch(href, { kind: PrefetchKind.FULL })')
    expect(bar).toContain("document.addEventListener('pointerover', onOver, { passive: true })")
    expect(bar).toContain("document.addEventListener('touchstart', onTouch, { passive: true })")
    expect(bar).toContain("button.setAttribute('data-pending', 'true')")
    // الجواب كامل (موش أوّل سطر منو) قبل ما الخيط يكمل والنموذج يتحلّ (صاحب المشروع 09/12/2026: «عملتها من قبل»)
    expect(bar).toContain("if (headers.has('next-action')) {")
    expect(bar).toContain('return response.clone().arrayBuffer()')
    expect(bar).not.toContain("promise.finally(() => window.setTimeout(finish, 400))")
    expect(read('app/globals.css')).toContain("[data-pending='true'] {")
  })

  it('الصفحات العمومية الثقيلة تقرا من الحافظة', () => {
    const HOME = read('app/[locale]/page.tsx')
    // الصفحة الأولى = تصميمو (06/12/2026، «الصفحات اللي صمّمتها استعملهم كيما هوما»): أقسامها الجديدة، كلّها من الحافظة
    // «شركاؤنا» (07/12/2026): نفس الدليل المخبّي متاع /partenaires والولايات، في نفس الطلب
    expect(HOME).toMatch(/await Promise\.all\(\[\s*publicBanners\(\),\s*publicModelSettings\(\),\s*publicLbina\(\),\s*publicCatalogue\(undefined, undefined\),\s*publicChoiceCategories\(\),\s*publicAds\(\),\s*(\/\/[^\n]*\n\s*)?publicDirectory\(undefined, undefined, undefined\),\s*publicGovernorates\(\),\s*\]\)/)
    expect(HOME).toContain('export const revalidate = 300')
    expect(HOME).not.toMatch(/\b(getPublishedModels|getDirectory|getBanners|getConstructionMethods)\(/)
    expect(read('app/[locale]/choix/choix-view.tsx')).toContain('publicChoiceCategories(), publicCatalogue(undefined, undefined), publicGovernorates()')
    expect(read('app/[locale]/partenaires/partenaires-view.tsx')).toContain('publicDirectory(undefined, undefined, undefined)')
    expect(read('components/AdShowcase.tsx')).toContain('publicAds(), publicShowcaseProducts()')
    expect(read('components/BannerStrip.tsx')).toContain('publicAds(), publicBanners()')
  })

  it('الإدارة وفضاءات الشريك والحريف ما تقراش من الحافظة', () => {
    const spaces = ['app/[locale]/admin', 'app/[locale]/client', 'app/[locale]/fournisseur'].flatMap((d) => walk(d))
    expect(spaces.filter((f) => read(f).includes('@/lib/public-cache'))).toEqual([])
  })
})

describe('الصور بالمقاس اللي تتعرض بيه', () => {
  it('fileImage: مقاسات محدودة، والرابط اللي موش من /api/files يقعد كيما هو', async () => {
    const { fileImage, isImageWidth, sizedFile } = await import('@/lib/file-image')
    expect(fileImage('/api/files/partner/abc', 'thumb')).toEqual({ src: '/api/files/partner/abc?w=160' })
    const card = fileImage('/api/files/model/abc', 'card')
    expect(card.src).toBe('/api/files/model/abc?w=640')
    expect(card.srcSet).toBe('/api/files/model/abc?w=320 320w, /api/files/model/abc?w=640 640w, /api/files/model/abc?w=960 960w')
    expect(sizedFile('/api/files/offer/x?v=1', 320)).toBe('/api/files/offer/x?v=1&w=320')
    expect(fileImage('/accueil/maison.webp', 'card')).toEqual({ src: '/accueil/maison.webp' })
    expect(isImageWidth(640)).toBe(true)
    expect(isImageWidth(641)).toBe(false)
    expect(isImageWidth(5000)).toBe(false)
  })

  it('المسار يصغّر بعد نفس الفحص، الصور برك، وكان ما نجحش يرجّع الأصلية', () => {
    const route = read('app/api/files/[kind]/[id]/route.ts')
    // نفس الفحص قبل أيّ قراية: serve يعرف المقاس، وimageResponse يقرا بعد ما الفرع يقبل (04/12/2026: النسخة الصغيرة
    // تتحفظ في التخزين — tests/vitesse-9.test.ts)
    expect(route).toContain("const want: Want = isImageWidth(width) ? { width, ext: f === 'jpg' ? 'jpg' : f === 'avif' ? 'avif' : 'webp' } : null")
    expect(route).toContain('return serve(context, want)')
    expect(route).toContain('const RESIZABLE = /^image\\/(jpeg|png|webp)$/')
    expect(route).toContain('if (!want || !RESIZABLE.test(mime)) {')
    // التصغير ولّى في مصدر وحيد (lib/photo-resize.ts)، يستعملوه الخادم والرفع (U3)
    expect(read('lib/photo-resize.ts')).toContain('resize({ width, withoutEnlargement: true })')
    expect(route).toContain('return fileResponse(original, mime, name, cache)')
  })

  it('حتّى <img> ما ياخو صورة من /api/files بلا مقاس', () => {
    const files = ['app', 'components'].flatMap((d) => walk(d)).filter((f) => f.endsWith('.tsx'))
    const raw = files.filter((f) => /<img[^>]*\ssrc=\{`\/api\/files\//.test(read(f)) || /^\s*src=\{`\/api\/files\//m.test(read(f)))
    expect(raw).toEqual([])
  })
})

describe('الأنماط اللي تتعاود: اسم قصير، نفس الشكل (الدفعة الثالثة)', () => {
  const CSS = read('app/globals.css')
  const UI = read('components/ui.tsx')
  const applied = (name: string) => new Set((new RegExp(`\\.${name} \\{\\s*@apply ([^;]+);`).exec(CSS)?.[1] ?? '').split(/\s+/))
  const constant = (name: string) => {
    const m = new RegExp(`export const ${name} =\\s*'([^']+)'`).exec(UI)
    return new Set((m?.[1] ?? '').split(/\s+/))
  }

  it('ui-td / ui-th / ui-input = نفس أنماط tdCls / thCls / inputCls بالضبط', () => {
    for (const [cls, name] of [['ui-td', 'tdCls'], ['ui-th', 'thCls'], ['ui-input', 'inputCls']] as const) {
      const a = applied(cls)
      const b = constant(name)
      expect(b.size, name).toBeGreaterThan(4)
      expect([...a].sort(), cls).toEqual([...b].sort())
    }
    // في طبقة components: نمط مكتوب حذاها يغلبها، كيما قبل في أيّ استعمال وحدها
    expect(CSS).toMatch(/@layer components \{\s*\.ui-th/)
  })

  it('وحدها تاخو الاسم القصير؛ مع نمط زايد تقعد كيما هي (الترتيب بينهم يقرّر الشكل)', () => {
    const files = ['app', 'components'].flatMap((d) => walk(d)).filter((f) => f.endsWith('.tsx'))
    const alone = files.filter((f) => /className=\{(tdCls|thCls|inputCls)\}/.test(read(f)))
    expect(alone).toEqual([])
    expect(files.filter((f) => read(f).includes('className="ui-input"')).length).toBeGreaterThan(50)
  }, 60_000) // يقرا كلّ ملفّات المستودع: 5 ثواني ما تكفيش كي يخدمو أربعة وكلاء على نفس الجهاز (V4، 07/12/2026)

  it('مصفوفة صلاحيات الأدوار يرسمها المتصفّح من معطيات قصيرة، بنفس الأسماء', () => {
    const page = read('app/[locale]/admin/utilisateurs/page.tsx')
    expect(page).toContain('<RoleMatrix')
    expect(page).not.toContain('name={`grant:${r.code}`}')
    const matrix = read('components/RoleMatrix.tsx')
    expect(matrix).toContain("'use client'")
    expect(matrix).toContain('name={`grant:${r.code}`}')
    expect(matrix).toContain('value={p.code}')
    expect(matrix).toContain('{!r.editable || p.locked ? (')
  })
})
