import { existsSync, readFileSync, readdirSync } from 'node:fs'
import type { NextConfig } from 'next'
import { describe, expect, it, vi } from 'vitest'
// @ts-expect-error -- next.config.mjs جافاسكريبت بلا تعريف أنواع
import rawConfig, { PUBLIC_ASSETS, PUBLIC_ASSET_CACHE } from '../next.config.mjs'

const nextConfig = rawConfig as NextConfig

/**
 * السرعة 16 (05/12/2026، «كمّل شوف شنوّة يثقّل») — الزيارة الثانية:
 * - عامل الخدمة كان يستنّى يفيق باش يبعث طلب الصفحة؛ توّا «navigation preload»: المتصفّح يبعث الطلب وهو يفيق.
 * - الشعار وتصاور الرئيسية وأيقونات التطبيق كانو «max-age=0»: كلّ زيارة تسأل الخادم على كلّ وحدة قبل ما تبينها.
 */

type Handler = (event: Record<string, unknown>) => void

/** يشغّل public/sw.js في «self» مزيّف ويرجّع المعالجات متاعو */
function loadWorker(net: { fetch: (r: unknown) => Promise<Response> }) {
  const handlers: Record<string, Handler> = {}
  const enable = vi.fn(() => Promise.resolve())
  const offline = new Response('offline')
  const self = {
    addEventListener: (type: string, fn: Handler) => (handlers[type] = fn),
    location: { origin: 'https://www.allabina.site' },
    skipWaiting: vi.fn(),
    registration: { navigationPreload: { enable } },
    clients: { claim: vi.fn(() => Promise.resolve()) },
  }
  const caches = {
    open: vi.fn(() => Promise.resolve({ add: vi.fn(() => Promise.resolve()) })),
    keys: vi.fn(() => Promise.resolve(['labina-offline-v3', 'labina-offline-v4'])),
    delete: vi.fn(() => Promise.resolve(true)),
    match: vi.fn(() => Promise.resolve(offline)),
  }
  const fetchSpy = vi.fn(net.fetch)
  new Function('self', 'caches', 'fetch', 'Response', readFileSync('public/sw.js', 'utf8'))(self, caches, fetchSpy, Response)
  return { handlers, enable, caches, fetchSpy, offline, claim: self.clients.claim }
}

/** يبعث «fetch» ويرجّع الجواب اللي عطاه عامل الخدمة (ولّا undefined كي ما يتدخّلش) */
async function navigate(handlers: Record<string, Handler>, request: { mode: string; method: string } & Record<string, unknown>, preloadResponse: Promise<unknown>) {
  let answer: Promise<Response> | undefined
  handlers.fetch({ request, preloadResponse, respondWith: (p: Promise<Response>) => (answer = p) })
  return answer ? await answer : undefined
}

describe('عامل الخدمة: navigation preload', () => {
  it('«activate» يشعل navigation preload وينحّي الذاكرة القديمة', async () => {
    const w = loadWorker({ fetch: () => Promise.reject(new Error('unused')) })
    let done: Promise<unknown> = Promise.resolve()
    w.handlers.activate({ waitUntil: (p: Promise<unknown>) => (done = p) })
    await done
    expect(w.enable).toHaveBeenCalledOnce()
    expect(w.caches.delete).toHaveBeenCalledWith('labina-offline-v3')
    expect(w.caches.delete).not.toHaveBeenCalledWith('labina-offline-v4')
    expect(w.claim).toHaveBeenCalledOnce()
  })

  it('الجواب اللي جا مع الإفاقة يتعطى كيما هو، بلا طلب ثاني', async () => {
    const w = loadWorker({ fetch: () => Promise.resolve(new Response('again')) })
    const page = new Response('preloaded')
    expect(await navigate(w.handlers, { mode: 'navigate', method: 'GET' }, Promise.resolve(page))).toBe(page)
    expect(w.fetchSpy).not.toHaveBeenCalled()
  })

  it('بلا preload (أوّل مرّة، ولّا متصفّح ما يعرفوش): طلب عادي', async () => {
    const page = new Response('fetched')
    const w = loadWorker({ fetch: () => Promise.resolve(page) })
    expect(await navigate(w.handlers, { mode: 'navigate', method: 'GET' }, Promise.resolve(undefined))).toBe(page)
    expect(w.fetchSpy).toHaveBeenCalledOnce()
  })

  it('ما فمّاش أنترنت: الصفحة الصغيرة، سواء طاح الـpreload ولّا الطلب', async () => {
    const w = loadWorker({ fetch: () => Promise.reject(new TypeError('offline')) })
    expect(await navigate(w.handlers, { mode: 'navigate', method: 'GET' }, Promise.reject(new TypeError('offline')))).toBe(w.offline)
    expect(await navigate(w.handlers, { mode: 'navigate', method: 'GET' }, Promise.resolve(undefined))).toBe(w.offline)
  })

  // 23/12/2026: التصاور وملفّات التطبيق ولّاو يتحفظو (tests/sw-tsawer.test.ts)؛ الصفحات والـRSC وPOST لا
  it('ما يتدخّلش في الـRSC ولا POST: المتصفّح يخدم وحدو', async () => {
    const w = loadWorker({ fetch: () => Promise.resolve(new Response('x')) })
    const rsc = { mode: 'cors', method: 'GET', cache: 'default', headers: new Headers({ RSC: '1' }), url: 'https://www.allabina.site/ar/modeles?_rsc=1x2y' }
    expect(await navigate(w.handlers, rsc, Promise.resolve(undefined))).toBeUndefined()
    expect(await navigate(w.handlers, { mode: 'navigate', method: 'POST' }, Promise.resolve(undefined))).toBeUndefined()
    expect(w.fetchSpy).not.toHaveBeenCalled()
  })
})

describe('تصاور الرئيسية والأيقونات: المتصفّح يحفظهم', () => {
  it('نهار، ومن بعد يوري ويثبّت في الخلفية — موش «immutable» (الأسماء ما فيهاش بصمة)', () => {
    expect(PUBLIC_ASSET_CACHE).toBe('public, max-age=86400, stale-while-revalidate=604800')
    expect(PUBLIC_ASSET_CACHE).not.toContain('immutable')
  })

  it('الهيدر يخرج للمجلّدين، والمجلّدين موجودين وفيهم تصاور', async () => {
    // الشعار النهائي (06/12/2026) مرسوم SVG في الصفحة: مجلّد /brand ما عادش موجود
    // السرعة 18 (21/12/2026): صور التصميم وصور المنزل الاقتصادي زادة
    expect(PUBLIC_ASSETS).toEqual(['/accueil/:file*', '/icons/:file*', '/ds/:file*', '/maison-eco/:file*'])
    const rules = await nextConfig.headers!()
    for (const source of PUBLIC_ASSETS as string[]) {
      const rule = rules.find((r) => r.source === source)
      expect(rule?.headers, source).toContainEqual({ key: 'Cache-Control', value: PUBLIC_ASSET_CACHE })
      const dir = `public${source.replace('/:file*', '')}`
      expect(existsSync(dir), dir).toBe(true)
      expect(readdirSync(dir).length, dir).toBeGreaterThan(0)
    }
  })

  it('عامل الخدمة، صفحة «ما فمّاش أنترنت» والـmanifest برّا المجلّدات هاذي (المتصفّح لازم يشوف الجديد)', () => {
    const folders = (PUBLIC_ASSETS as string[]).map((s) => s.replace(':file*', ''))
    for (const file of ['/sw.js', '/offline.html', '/manifest.webmanifest']) {
      expect(folders.some((f) => file.startsWith(f)), file).toBe(false)
    }
  })
})
