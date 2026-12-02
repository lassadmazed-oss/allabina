/*
 * اللَّبنة — عامل الخدمة (25/11/2026، «ثبّت التطبيق»).
 * يخلّي الموقع يتثبّت كتطبيق على أندرويد، وكي ما فمّاش أنترنت يوري صفحة صغيرة في عوض صفحة المتصفّح.
 * ما يخبّي حتّى صفحة: كلّ تنقّل يمشي للخادم كيما العادة (الأسعار، الجلسة، والمعطيات ديما جديدة).
 */
// v2 (02/12/2026): صفحة «ما فمّاش أنترنت» بالشكل الجديد. الاسم الجديد يخلّي التليفونات اللي ثبّتت
// التطبيق تاخذ الصفحة الجديدة، والذاكرة القديمة (v1) تتنحّى في «activate».
const CACHE = 'labina-offline-v2'
const OFFLINE = '/offline.html'

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.add(OFFLINE)))
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  // التنقّل بين الصفحات (GET) برك: الأنترنت أوّلاً، والصفحة الصغيرة كي ما فمّاش
  if (request.mode !== 'navigate' || request.method !== 'GET') return
  event.respondWith(fetch(request).catch(() => caches.match(OFFLINE)))
})
