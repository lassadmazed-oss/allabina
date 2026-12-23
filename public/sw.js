/*
 * اللَّبنة — عامل الخدمة (25/11/2026، «ثبّت التطبيق»).
 * يخلّي الموقع يتثبّت كتطبيق على أندرويد، وكي ما فمّاش أنترنت يوري صفحة صغيرة في عوض صفحة المتصفّح.
 * ما يخبّي حتّى صفحة: كلّ تنقّل يمشي للخادم كيما العادة (الأسعار، الجلسة، والمعطيات ديما جديدة).
 */
// v2 (02/12/2026): صفحة «ما فمّاش أنترنت» بالشكل الجديد. الاسم الجديد يخلّي التليفونات اللي ثبّتت
// التطبيق تاخذ الصفحة الجديدة، والذاكرة القديمة (v1) تتنحّى في «activate».
// السرعة 16 (05/12/2026): «navigation preload». قبل، كلّ زيارة جديدة (ولّا فتحة التطبيق) تستنّى عامل الخدمة
// يفيق باش يبعث طلب الصفحة؛ توّا المتصفّح يبعث الطلب وهو يفيق، وعامل الخدمة ياخذ الجواب اللي جا.
// v3 (06/12/2026): الشعار النهائي وألوان الهويّة الصفراء في صفحة «ما فمّاش أنترنت».
// v4 (07/12/2026، الدفعة 6 من التصميم): الصفحة بلبنات التصميم، والعلامة مرسومة فيها (حتّى طلب للخارج).
// التصاور (23/12/2026، Saif: «the pwa should be able to cache and load faster»): ذاكرة المتصفّح العاديّة تتمحى
// بالساهل (خاصّة في الآيفون)، والحريف اللي يرجع يعاود يجيب كلّ تصويرة. توّا عامل الخدمة يحفظ في التليفون:
//   · ملفّات التطبيق (/_next/static: الجافاسكريبت، الـCSS، الخطوط) — أساميهم بالبصمة، ما يتبدّلوش أبداً؛
//   · تصاور الموقع العمومية (/api/files اللي يجاوب «public»: الشركاء، النماذج، القصص المنشورة، الإشهار الظاهر)؛
//   · تصاور التصميم (/ds، /maison-eco، /accueil، /icons).
// كلّ ملفّ يقعد قدّ ما يقول الخادم (max-age) كيما ذاكرة المتصفّح، وبعدها يتجدّد في الخلفية (stale-while-revalidate)
// ولّا يتجاب من جديد. الخاصّ (تصاور الحضيرة، الوثائق، «private») ما يتحفظش أبداً. فمّا سقف لكلّ ذاكرة، والقدم
// يتنحّاو. وكي تصير أيّ غلطة في الذاكرة، الملفّ يتجاب من الأنترنت كيما قبل.
const CACHE = 'labina-offline-v4'
const OFFLINE = '/offline.html'
const APP = 'labina-app-v1'
const PHOTOS = 'labina-photos-v1'
const DESIGN = 'labina-design-v1'
const KEEP = [CACHE, APP, PHOTOS, DESIGN]
const LIMIT = { [APP]: 300, [PHOTOS]: 400, [DESIGN]: 250 }
/** ملفّ أكبر من هكّا (فيديو، ملفّ ثقيل) ما يتحفظش */
const MAX_BYTES = 3 * 1024 * 1024
/** وقت الحفظ، مكتوب على النسخة اللي في الذاكرة (باش نعرفو عمرها) */
const SAVED = 'x-labina-saved'

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.add(OFFLINE)))
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    Promise.all([
      self.registration.navigationPreload ? self.registration.navigationPreload.enable() : undefined,
      caches.keys().then((keys) => Promise.all(keys.filter((key) => !KEEP.includes(key)).map((key) => caches.delete(key)))),
    ]).then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.mode === 'navigate') {
    // التنقّل بين الصفحات (GET) برك: الأنترنت أوّلاً (الطلب اللي بعثو المتصفّح وعامل الخدمة يفيق، ولّا طلب جديد)،
    // والصفحة الصغيرة كي ما فمّاش
    if (request.method !== 'GET') return
    event.respondWith(
      (async () => {
        try {
          return (await event.preloadResponse) || (await fetch(request))
        } catch {
          return (await caches.match(OFFLINE)) || Response.error()
        }
      })(),
    )
    return
  }
  const store = storeOf(request)
  if (!store) return
  event.respondWith(fromStore(event, store).catch(() => fetch(request)))
})

/** وين يتحفظ الطلب هذا (ولّا null: يمشي للأنترنت كيما العادة، بلا عامل الخدمة) */
function storeOf(request) {
  if (request.method !== 'GET' || request.cache === 'no-store' || request.headers.has('range')) return null
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return null
  if (url.pathname.startsWith('/_next/static/')) return APP
  if (url.pathname.startsWith('/api/files/')) return PHOTOS
  if (/^\/(ds|maison-eco|accueil|icons)\//.test(url.pathname)) return DESIGN
  return null
}

/** max-age و stale-while-revalidate متاع الجواب، بالميلّي ثانية */
function lifetimes(response) {
  const cc = (response.headers.get('cache-control') || '').toLowerCase()
  const seconds = (name) => {
    const match = new RegExp('(?:^|[,\\s])' + name + '=(\\d+)').exec(cc)
    return match ? Number(match[1]) * 1000 : 0
  }
  return { fresh: seconds('max-age'), stale: seconds('stale-while-revalidate') }
}

/** الجواب ينجم يتحفظ؟ 200 كامل، موش كبير، والتصاور: تصويرة، و«public» برك */
function keepable(store, response) {
  if (!response || response.status !== 200 || response.type === 'opaque') return false
  if (Number(response.headers.get('content-length') || 0) > MAX_BYTES) return false
  if (store === APP) return true
  if (!(response.headers.get('content-type') || '').startsWith('image/')) return false
  const cc = (response.headers.get('cache-control') || '').toLowerCase()
  return /\bpublic\b/.test(cc) && !/\b(private|no-store|no-cache)\b/.test(cc) && lifetimes(response).fresh > 0
}

async function fromStore(event, store) {
  const request = event.request
  const cache = await caches.open(store)
  const hit = await cache.match(request)
  const refresh = () => fetch(request).then((response) => {
    event.waitUntil(save(cache, store, request, response.clone()).catch(() => undefined))
    return response
  })
  if (!hit) return refresh()
  const age = Date.now() - Number(hit.headers.get(SAVED) || 0)
  const { fresh, stale } = lifetimes(hit)
  if (age < fresh) return hit
  if (age < fresh + stale) {
    event.waitUntil(refresh().catch(() => undefined))
    return hit
  }
  // قديم برشا: من الأنترنت، والنسخة القديمة كان ما فمّاش أنترنت
  return refresh().catch(() => hit)
}

async function save(cache, store, request, response) {
  if (!keepable(store, response)) {
    // تصويرة ولّات خاصّة ولّا تنحّات (404): تخرج من الذاكرة زادة
    if (store !== APP && (response.status === 404 || response.status === 410 || response.status === 200)) await cache.delete(request)
    return
  }
  const headers = new Headers(response.headers)
  headers.set(SAVED, String(Date.now()))
  const body = await response.blob()
  await cache.put(request, new Response(body, { status: 200, statusText: response.statusText, headers }))
  const keys = await cache.keys()
  for (let i = 0; i < keys.length - LIMIT[store]; i++) await cache.delete(keys[i])
}
