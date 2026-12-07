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
const CACHE = 'labina-offline-v4'
const OFFLINE = '/offline.html'

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.add(OFFLINE)))
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    Promise.all([
      self.registration.navigationPreload ? self.registration.navigationPreload.enable() : undefined,
      caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))),
    ]).then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  // التنقّل بين الصفحات (GET) برك: الأنترنت أوّلاً (الطلب اللي بعثو المتصفّح وعامل الخدمة يفيق، ولّا طلب جديد)،
  // والصفحة الصغيرة كي ما فمّاش
  if (request.mode !== 'navigate' || request.method !== 'GET') return
  event.respondWith(
    (async () => {
      try {
        return (await event.preloadResponse) || (await fetch(request))
      } catch {
        return (await caches.match(OFFLINE)) || Response.error()
      }
    })(),
  )
})
