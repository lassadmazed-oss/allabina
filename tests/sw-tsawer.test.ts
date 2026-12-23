import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * عامل الخدمة يحفظ التصاور (23/12/2026، Saif: «can we cache images… the pwa should be able to cache and load faster»).
 * public/sw.js يخدم هنا في «self» مزيّف، بذاكرة (Cache Storage) مزيّفة كاملة، وبوقت نتحكّمو فيه.
 */

const ORIGIN = 'https://www.allabina.site'
const DAY = 86_400_000

type Handler = (event: Record<string, unknown>) => void

/** Cache مزيّف: Map بالرابط، يرجّع نسخ (clone) كيما المتصفّح، بترتيب الزيادة */
class FakeCache {
  map = new Map<string, Response>()
  key = (r: Request | string | { url: string }) => (typeof r === 'string' ? r : r.url)
  match = vi.fn(async (r: Request | string) => this.map.get(this.key(r))?.clone())
  put = vi.fn(async (r: Request, res: Response) => void this.map.set(this.key(r), res))
  delete = vi.fn(async (r: Request | string | { url: string }) => this.map.delete(this.key(r)))
  keys = vi.fn(async () => [...this.map.keys()].map((url) => ({ url })))
  add = vi.fn(async () => undefined)
}

function loadWorker(net: (r: Request) => Promise<Response>, opts: { broken?: boolean } = {}) {
  const handlers: Record<string, Handler> = {}
  const stores = new Map<string, FakeCache>()
  const open = (name: string) => {
    if (opts.broken) return Promise.reject(new Error('SecurityError'))
    if (!stores.has(name)) stores.set(name, new FakeCache())
    return Promise.resolve(stores.get(name)!)
  }
  const caches = {
    open: vi.fn(open),
    keys: vi.fn(async () => ['labina-offline-v3', 'labina-offline-v4', 'labina-app-v1', 'labina-photos-v1', 'labina-design-v1', 'labina-photos-v0']),
    delete: vi.fn(async () => true),
    match: vi.fn(async () => new Response('offline')),
  }
  const self = {
    addEventListener: (type: string, fn: Handler) => (handlers[type] = fn),
    location: { origin: ORIGIN },
    skipWaiting: vi.fn(),
    registration: { navigationPreload: { enable: vi.fn(async () => undefined) } },
    clients: { claim: vi.fn(async () => undefined) },
  }
  const fetchSpy = vi.fn(net)
  new Function('self', 'caches', 'fetch', 'Response', readFileSync('public/sw.js', 'utf8'))(self, caches, fetchSpy, Response)
  return { handlers, stores, caches, fetchSpy }
}

/** يبعث «fetch» لعامل الخدمة: الجواب (ولّا undefined كي ما يتدخّلش)، ويستنّى كلّ waitUntil */
async function get(w: ReturnType<typeof loadWorker>, url: string, init?: RequestInit) {
  const request = new Request(url.startsWith('http') ? url : ORIGIN + url, init)
  const later: Promise<unknown>[] = []
  let answer: Promise<Response> | undefined
  w.handlers.fetch({ request, respondWith: (p: Promise<Response>) => (answer = p), waitUntil: (p: Promise<unknown>) => later.push(p) })
  const res = answer ? await answer : undefined
  for (let i = 0; i < later.length; i++) await later[i]
  return res
}

const img = (cache: string, body = 'px', type = 'image/webp') => new Response(body, { headers: { 'content-type': type, 'cache-control': cache } })
const PUBLIC_PHOTO = 'public, max-age=604800, immutable, s-maxage=604800, stale-while-revalidate=604800'
const DESIGN_CACHE = 'public, max-age=86400, stale-while-revalidate=604800'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-23T10:00:00Z'))
})
afterEach(() => vi.useRealTimers())

describe('التصاور العمومية: من التليفون', () => {
  it('تصويرة شريك: المرّة الأولى من الأنترنت وتتحفظ، والثانية من التليفون بلا أنترنت', async () => {
    const w = loadWorker(async () => img(PUBLIC_PHOTO, 'photo-1'))
    expect(await (await get(w, '/api/files/partner/abc?w=320'))!.text()).toBe('photo-1')
    expect(w.fetchSpy).toHaveBeenCalledOnce()
    expect(await (await get(w, '/api/files/partner/abc?w=320'))!.text()).toBe('photo-1')
    expect(w.fetchSpy).toHaveBeenCalledOnce()
    expect(w.stores.get('labina-photos-v1')!.map.size).toBe(1)
  })

  it('القياس (?w=) جزء من الرابط: كلّ قياس وحدو', async () => {
    const w = loadWorker(async (r) => img(PUBLIC_PHOTO, new URL(r.url).search))
    await get(w, '/api/files/model/m1?w=320')
    await get(w, '/api/files/model/m1?w=640')
    expect([...w.stores.get('labina-photos-v1')!.map.keys()]).toEqual([`${ORIGIN}/api/files/model/m1?w=320`, `${ORIGIN}/api/files/model/m1?w=640`])
  })

  it('الخاصّ ما يتحفظش أبداً: تصاور الحضيرة، الوثائق، «no-store»', async () => {
    for (const cache of ['private, max-age=86400, immutable', 'private, max-age=300', 'private, no-store', 'public, no-store', 'no-cache']) {
      const w = loadWorker(async () => img(cache))
      await get(w, '/api/files/site/s1')
      await get(w, '/api/files/site/s1')
      expect(w.fetchSpy, cache).toHaveBeenCalledTimes(2)
      expect(w.stores.get('labina-photos-v1')!.map.size, cache).toBe(0)
    }
  })

  it('غير التصاور ما يتحفظش (وثيقة PDF عمومية، فيديو)، ولا ملفّ أكبر من 3 ميغا', async () => {
    const pdf = loadWorker(async () => img(PUBLIC_PHOTO, 'pdf', 'application/pdf'))
    await get(pdf, '/api/files/document/d1')
    expect(pdf.stores.get('labina-photos-v1')!.map.size).toBe(0)
    const big = loadWorker(async () => new Response('x', { headers: { 'content-type': 'image/jpeg', 'cache-control': PUBLIC_PHOTO, 'content-length': String(4 * 1024 * 1024) } }))
    await get(big, '/api/files/partner/big')
    expect(big.stores.get('labina-photos-v1')!.map.size).toBe(0)
  })

  it('غلطة (500) ولّا جواب ناقص (206) ما يتحفظوش', async () => {
    const w = loadWorker(async () => new Response('err', { status: 500, headers: { 'content-type': 'image/webp', 'cache-control': PUBLIC_PHOTO } }))
    expect((await get(w, '/api/files/partner/x'))!.status).toBe(500)
    expect(w.stores.get('labina-photos-v1')!.map.size).toBe(0)
  })
})

describe('قدّ ما يقول الخادم، كيما ذاكرة المتصفّح', () => {
  it('تصاور التصميم: نهار من التليفون، ومن بعد تتورّى وتتثبّت في الخلفية (stale-while-revalidate)', async () => {
    let version = 'v1'
    const w = loadWorker(async () => img(DESIGN_CACHE, version, 'image/svg+xml'))
    await get(w, '/ds/i/arrow.svg?v=e22a833aa0')
    vi.setSystemTime(Date.now() + DAY / 2)
    version = 'v2'
    expect(await (await get(w, '/ds/i/arrow.svg?v=e22a833aa0'))!.text()).toBe('v1')
    expect(w.fetchSpy).toHaveBeenCalledTimes(1)
    vi.setSystemTime(Date.now() + DAY)
    expect(await (await get(w, '/ds/i/arrow.svg?v=e22a833aa0'))!.text()).toBe('v1')
    expect(w.fetchSpy).toHaveBeenCalledTimes(2)
    expect(await (await get(w, '/ds/i/arrow.svg?v=e22a833aa0'))!.text()).toBe('v2')
  })

  it('قديم برشا (بعد max-age + stale-while-revalidate): من الأنترنت، والقديمة كان ما فمّاش أنترنت', async () => {
    let online = true
    const w = loadWorker(async () => (online ? img(DESIGN_CACHE, 'fresh-' + Date.now()) : Promise.reject(new TypeError('offline'))))
    const first = await (await get(w, '/maison-eco/terrains/a/stages/1.webp'))!.text()
    vi.setSystemTime(Date.now() + 9 * DAY)
    const second = await (await get(w, '/maison-eco/terrains/a/stages/1.webp'))!.text()
    expect(second).not.toBe(first)
    vi.setSystemTime(Date.now() + 9 * DAY)
    online = false
    expect(await (await get(w, '/maison-eco/terrains/a/stages/1.webp'))!.text()).toBe(second)
  })

  it('تصويرة تنحّات (404) ولّا ولّات خاصّة: تخرج من الذاكرة كي تتجدّد', async () => {
    let answer = () => img('public, max-age=3600, s-maxage=3600, stale-while-revalidate=3600', 'ad')
    const w = loadWorker(async () => answer())
    await get(w, '/api/files/ad/p1')
    expect(w.stores.get('labina-photos-v1')!.map.size).toBe(1)
    vi.setSystemTime(Date.now() + 2 * 3_600_000 + 1)
    answer = () => new Response('gone', { status: 404 })
    expect((await get(w, '/api/files/ad/p1'))!.status).toBe(404)
    expect(w.stores.get('labina-photos-v1')!.map.size).toBe(0)
  })

  it('ملفّات التطبيق (/_next/static): بالبصمة، ما يتبدّلوش — من التليفون ديما', async () => {
    const w = loadWorker(async () => new Response('js', { headers: { 'content-type': 'application/javascript', 'cache-control': 'public, max-age=31536000, immutable' } }))
    await get(w, '/_next/static/chunks/app-abc123.js')
    vi.setSystemTime(Date.now() + 200 * DAY)
    await get(w, '/_next/static/chunks/app-abc123.js')
    expect(w.fetchSpy).toHaveBeenCalledOnce()
    expect(w.stores.get('labina-app-v1')!.map.size).toBe(1)
  })
})

describe('حدود: البلاصة، والحاجات اللي ما يمسّهاش', () => {
  it('سقف لكلّ ذاكرة: 400 تصويرة، والقدم يتنحّاو', async () => {
    const w = loadWorker(async () => img(PUBLIC_PHOTO))
    for (let i = 0; i < 405; i++) await get(w, `/api/files/partner/p${i}`)
    const keys = [...w.stores.get('labina-photos-v1')!.map.keys()]
    expect(keys).toHaveLength(400)
    expect(keys[0]).toBe(`${ORIGIN}/api/files/partner/p5`)
    expect(keys.at(-1)).toBe(`${ORIGIN}/api/files/partner/p404`)
  })

  it('السقوف الثلاثة مكتوبين', () => {
    expect(readFileSync('public/sw.js', 'utf8')).toContain('const LIMIT = { [APP]: 300, [PHOTOS]: 400, [DESIGN]: 250 }')
  })

  it('ما يتدخّلش: الصفحات والـRSC، الـAPI الأخرى، المواقع الأخرى، POST، Range (الفيديو)، no-store', async () => {
    const w = loadWorker(async () => img(PUBLIC_PHOTO))
    expect(await get(w, '/ar/modeles?_rsc=x1', { headers: { RSC: '1' } })).toBeUndefined()
    expect(await get(w, '/api/version')).toBeUndefined()
    expect(await get(w, 'https://images.example.com/ds/a.webp')).toBeUndefined()
    expect(await get(w, '/api/files/partner/p1', { method: 'POST', body: 'x' })).toBeUndefined()
    expect(await get(w, '/api/files/site/video1', { headers: { Range: 'bytes=0-' } })).toBeUndefined()
    expect(await get(w, '/ds/images/px/maison-900.webp', { cache: 'no-store' })).toBeUndefined()
    expect(await get(w, '/offline.html')).toBeUndefined()
    expect(w.fetchSpy).not.toHaveBeenCalled()
  })

  it('كي الذاكرة تطيح (Safari خاصّ، بلاصة مكمّلة): التصويرة من الأنترنت كيما قبل', async () => {
    const w = loadWorker(async () => img(PUBLIC_PHOTO, 'net'), { broken: true })
    expect(await (await get(w, '/api/files/partner/p1'))!.text()).toBe('net')
  })

  it('ما فمّاش أنترنت وما تحفظتش: غلطة شبكة عادية (كيما بلا عامل الخدمة)', async () => {
    const w = loadWorker(async () => Promise.reject(new TypeError('offline')))
    await expect(get(w, '/api/files/partner/new')).rejects.toThrow('offline')
  })

  it('«activate»: الذاكرات الأربعة يقعدو، القديمة تتنحّى', async () => {
    const w = loadWorker(async () => img(PUBLIC_PHOTO))
    let done: Promise<unknown> = Promise.resolve()
    w.handlers.activate({ waitUntil: (p: Promise<unknown>) => (done = p) })
    await done
    const deleted = w.caches.delete.mock.calls.map((c) => (c as unknown[])[0])
    expect(deleted.sort()).toEqual(['labina-offline-v3', 'labina-photos-v0'])
  })
})
