// قيس كلّ صفحة: قدّاش من رحلة للقاعدة، وقدّاش منهم وحدة ورا وحدة (السرعة، 25/11/2026).
//
// محلّياً القاعدة حذانا (رحلة = جزء من الثانية)، فالصفحة اللي تعمل عشرة رحلات متتابعة تبان سريعة، وهي على Vercel
// تاخو عشرة مرّات وقت الرحلة. هذا يحطّ وسيط بين الموقع والقاعدة المحلّية يأخّر كلّ رحلة DELAY جزء من الثانية
// (كيما المسافة بين Vercel وSupabase)، يمشي على صفحات الموقع وحدة وحدة بحسابات التجربة، ويكتب لكلّ صفحة:
// الوقت، عدد الرحلات، وعدد «الموجات» (رحلات تبدا بعد ما وحدة قبلها كملت = تستنّى فيها).
//
// قراءة برك: يحلّ الصفحات بـGET، ما يبعث حتّى نموذج. يلزمو خادم «next start» يقرا القاعدة من الوسيط:
//   1) node scripts/profile-pages.mjs proxy            ← الوسيط (PROXY_PORT، افتراضياً 56399)
//   2) SUPABASE_URL=http://127.0.0.1:56399 next start -p 3373
//   3) SITE_URL=http://localhost:3373 node scripts/profile-pages.mjs crawl > تقرير
//
// .env.local: SUPABASE_URL (القاعدة المحلّية)، SUPABASE_PUBLISHABLE_KEY، DEMO_PASSWORD. ما يخدمش على الإنتاج.
import http from 'node:http'
import { createServerClient } from '@supabase/ssr'

process.loadEnvFile('.env.local')
const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, DEMO_PASSWORD } = process.env
const target = new URL(SUPABASE_URL)
if (!['127.0.0.1', 'localhost'].includes(target.hostname)) throw new Error('القاعدة المحلّية برك')
const PROXY_PORT = Number(process.env.PROXY_PORT ?? 56399)
const DELAY = Number(process.env.DELAY ?? 25)
const mode = process.argv[2]

// ───────────────────────── الوسيط: يأخّر كلّ رحلة، ويحفظ وقتها
if (mode === 'proxy') {
  const log = []
  http
    .createServer((req, res) => {
      if (req.url === '/__log') {
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify(log.splice(0)))
        return
      }
      // الصفحة وصلت كاملة: اللي يبدا بعدها (after()) ما يأخّرش حدّ — يتحسب وحدو
      if (req.url === '/__end') {
        log.push({ start: performance.now(), end: performance.now(), what: '__end' })
        res.end()
        return
      }
      const rec = { start: performance.now(), end: 0, what: `${req.method} ${req.url.split('?')[0].replace(/^\/(rest|auth|storage)\/v1\//, '$1:')}` }
      setTimeout(() => {
        const up = http.request({ host: target.hostname, port: target.port, method: req.method, path: req.url, headers: req.headers }, (r) => {
          res.writeHead(r.statusCode ?? 502, r.headers)
          r.pipe(res)
          r.on('end', () => {
            rec.end = performance.now()
            log.push(rec)
          })
        })
        up.on('error', () => {
          res.writeHead(502)
          res.end()
        })
        req.pipe(up)
      }, DELAY)
    })
    .listen(PROXY_PORT, '127.0.0.1', () => console.log(`الوسيط على ${PROXY_PORT} ← ${target.host}، تأخير ${DELAY} ms`))
} else if (mode === 'crawl') {
  const SITE = process.env.SITE_URL ?? 'http://localhost:3373'
  const PROXY = `http://127.0.0.1:${PROXY_PORT}`
  const COOKIE = 'labina-session'

  async function cookiesFor(email) {
    const jar = new Map()
    const client = createServerClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      cookieOptions: { name: COOKIE },
      cookies: {
        getAll: () => [...jar].map(([name, value]) => ({ name, value })),
        setAll: (list) => {
          for (const { name, value } of list) value ? jar.set(name, value) : jar.delete(name)
        },
      },
    })
    const { error } = await client.auth.signInWithPassword({ email, password: DEMO_PASSWORD })
    if (error) throw new Error(`${email}: ${error.message}`)
    return [...jar].map(([name, value]) => `${name}=${value}`).join('; ')
  }

  /** نفس الصفحة بمعرّفات أخرى = نفس الشكل: نقيسوها مرّة */
  const shape = (path) =>
    path
      .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, ':id')
      .replace(/\d{4}-\d{2}-\d{2}/g, ':date')
      .replace(/\b[A-Z]{2,5}-\d{3,6}\b/gi, ':ref')
      .replace(/\/\d+(?=\/|$)/g, '/:n')

  /** الموجات: رحلة تبدا بعد ما كملت أوّل رحلة من الموجة اللي قبلها = موجة جديدة */
  function waves(reqs) {
    const sorted = [...reqs].sort((a, b) => a.start - b.start)
    let count = 0
    let firstEnd = -Infinity
    for (const r of sorted) {
      if (r.start >= firstEnd) {
        count++
        firstEnd = r.end
      } else firstEnd = Math.min(firstEnd, r.end)
    }
    return count
  }

  const SKIP = /\/(api|_next)\/|confirmer|deconnexion|logout|mot-de-passe|\.(csv|pdf|xlsx)$/i
  const START = {
    anonyme: ['/ar', '/ar/choix', '/ar/partenaires', '/ar/architectes', '/ar/modeles', '/ar/methodes', '/ar/realisations', '/ar/packs', '/ar/simulateur', '/ar/commencer', '/ar/financement', '/ar/professionnels', '/ar/publicite', '/ar/offres', '/ar/contact'],
    direction: ['/ar/admin'],
    citoyen: ['/ar/citoyen'],
    fournisseur: ['/ar/fournisseur'],
  }
  const LIMIT = Number(process.env.LIMIT ?? 400)
  const rows = []

  // حسابات التجربة كيما scripts/check-access.mjs
  const EMAIL = { direction: 'direction@labina.test', fournisseur: 'fournisseur@labina.test', citoyen: 'tn29000001@citoyen.labina.invalid' }
  // «الانتقال»: كيما يعمل المتصفّح كي تضغط رابط من الصفحة الأولى متاع الفضاء — يبعث شجرة الصفحة اللي هو فيها،
  // والخادم يرسم برك اللي تبدّل (موش الإطار والقائمة)
  const page = (inner) => JSON.stringify(['', { children: [['locale', 'ar', 'd'], { children: inner }, null, null] }, null, null])
  const leaf = ['__PAGE__', {}, null, null]
  const TREE = {
    anonyme: page(leaf),
    direction: page(['admin', { children: leaf }, null, null]),
    citoyen: page(['citoyen', { children: ['(espace)', { children: leaf }, null, null] }, null, null]),
    fournisseur: page(['fournisseur', { children: ['(portal)', { children: leaf }, null, null] }, null, null]),
  }
  const measure = async (path, headers) => {
    await fetch(`${PROXY}/__log`) // نفرّغ
    const t0 = performance.now()
    const res = await fetch(SITE + path, { redirect: 'manual', headers })
    const body = await res.text()
    const ms = performance.now() - t0
    await fetch(`${PROXY}/__end`) // وصلت كاملة
    await new Promise((r) => setTimeout(r, 60)) // آخر الرحلات توصل للسجلّ
    const all = await (await fetch(`${PROXY}/__log`)).json()
    const endMark = all.find((r) => r.what === '__end')?.start ?? Infinity
    // اللي بدا بعد ما الصفحة وصلت (after()) ما يأخّرش: يتحسب وحدو
    const reqs = all.filter((r) => r.what !== '__end' && r.start < endMark)
    const later = all.filter((r) => r.what !== '__end' && r.start >= endMark).length
    const kinds = {}
    for (const r of reqs) kinds[r.what] = (kinds[r.what] ?? 0) + 1
    return { res, body, ms: Math.round(ms), requests: reqs.length, later, waves: waves(reqs), kinds }
  }
  // WHO=direction: حساب واحد برك (الإدارة وحدها، 11/12/2026)
  const ONLY = process.env.WHO ? process.env.WHO.split(',') : null
  for (const [who, starts] of Object.entries(START)) {
    if (ONLY && !ONLY.includes(who)) continue
    const cookie = who === 'anonyme' ? '' : await cookiesFor(EMAIL[who])
    const seen = new Set()
    const queue = [...starts]
    const space = who === 'anonyme' ? null : starts[0]
    while (queue.length && rows.length < LIMIT) {
      const path = queue.shift()
      const key = shape(path.split('?')[0])
      if (seen.has(key) || SKIP.test(path)) continue
      seen.add(key)
      const base = cookie ? { cookie } : {}
      await fetch(SITE + path, { redirect: 'manual', headers: base }).then((r) => r.text()) // أوّل مرّة: تحميل كود الصفحة، ما يتحسبش
      const doc = await measure(path, base)
      const nav = await measure(path, { ...base, RSC: '1', 'Next-Router-State-Tree': encodeURIComponent(TREE[who]) })
      const res = doc.res
      const html = doc.body
      rows.push({ who, page: key, status: res.status, ms: doc.ms, requests: doc.requests, later: doc.later, waves: doc.waves, kb: Math.round(html.length / 1024), navMs: nav.ms, navWaves: nav.waves, navKb: Math.round(nav.body.length / 1024), top: Object.entries(nav.kinds).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, n]) => `${n}×${k}`).join(' ') })
      if (res.status !== 200) continue
      // روابط نفس الفضاء
      for (const m of html.matchAll(/href="(\/ar\/[^"#]*)"/g)) {
        const next = m[1].replace(/&amp;/g, '&')
        if (space ? next.startsWith(space) : !/\/(admin|citoyen|fournisseur)(\/|$)/.test(next)) queue.push(next)
      }
    }
  }

  rows.sort((a, b) => b.navMs - a.navMs)
  console.log(`تأخير كلّ رحلة: ${DELAY} ms · ${rows.length} صفحة · «انتقال» = ضغطة رابط من داخل الفضاء، «فتحة» = الصفحة كاملة\n`)
  console.log('  nav ms  nav waves  navKB |  open ms  open waves  KB | who          page  — nav requests')
  for (const r of rows) console.log(`${String(r.navMs).padStart(8)} ${String(r.navWaves).padStart(10)} ${String(r.navKb).padStart(6)} | ${String(r.ms).padStart(8)} ${String(r.waves).padStart(11)} ${String(r.kb).padStart(4)} | ${r.who.padEnd(12)} ${r.page}${r.status !== 200 ? ` [${r.status}]` : ''}  — ${r.top}`)
  const avg = (k, f = () => true) => Math.round(rows.filter((r) => r.status === 200 && f(r)).reduce((s, r) => s + r[k], 0) / Math.max(1, rows.filter((r) => r.status === 200 && f(r)).length))
  console.log(`\nمعدّل: انتقال ${avg('navMs')} ms (${avg('navWaves')} موجات) · فتحة ${avg('ms')} ms · الإدارة: انتقال ${avg('navMs', (r) => r.who === 'direction')} ms، فتحة ${avg('ms', (r) => r.who === 'direction')} ms`)
} else if (mode === 'time') {
  // نفس الصفحة عدّة مرّات (الأولى فيها تحميل كود الصفحة): node scripts/profile-pages.mjs time <who> <path>…
  const [who, ...paths] = process.argv.slice(3)
  const SITE = process.env.SITE_URL ?? 'http://localhost:3373'
  const EMAIL = { direction: 'direction@labina.test', fournisseur: 'fournisseur@labina.test', citoyen: 'tn29000001@citoyen.labina.invalid' }
  const jar = new Map()
  const client = createServerClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    cookieOptions: { name: 'labina-session' },
    cookies: { getAll: () => [...jar].map(([name, value]) => ({ name, value })), setAll: (l) => l.forEach(({ name, value }) => (value ? jar.set(name, value) : jar.delete(name))) },
  })
  if (who !== 'anonyme') {
    const { error } = await client.auth.signInWithPassword({ email: EMAIL[who], password: DEMO_PASSWORD })
    if (error) throw new Error(error.message)
  }
  const cookie = [...jar].map(([n, v]) => `${n}=${v}`).join('; ')
  for (const path of paths) {
    const runs = []
    for (let i = 0; i < 4; i++) {
      const t0 = performance.now()
      const res = await fetch(SITE + path, { headers: cookie ? { cookie } : {} })
      const html = await res.text()
      runs.push(`${Math.round(performance.now() - t0)}`)
      if (i === 3) runs.push(`${res.status} ${Math.round(html.length / 1024)}KB`)
    }
    console.log(`${path.padEnd(46)} ${runs.join('  ')}`)
  }
} else if (mode === 'trace') {
  // رحلات صفحة وحدة بالترتيب: node scripts/profile-pages.mjs trace /ar/admin/compte direction
  const [path, who = 'anonyme'] = process.argv.slice(3)
  const SITE = process.env.SITE_URL ?? 'http://localhost:3373'
  const PROXY = `http://127.0.0.1:${PROXY_PORT}`
  const EMAIL = { direction: 'direction@labina.test', fournisseur: 'fournisseur@labina.test', citoyen: 'tn29000001@citoyen.labina.invalid' }
  let cookie = ''
  if (who !== 'anonyme') {
    const jar = new Map()
    const client = createServerClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      cookieOptions: { name: 'labina-session' },
      cookies: { getAll: () => [...jar].map(([name, value]) => ({ name, value })), setAll: (l) => l.forEach(({ name, value }) => (value ? jar.set(name, value) : jar.delete(name))) },
    })
    const { error } = await client.auth.signInWithPassword({ email: EMAIL[who], password: DEMO_PASSWORD })
    if (error) throw new Error(error.message)
    cookie = [...jar].map(([n, v]) => `${n}=${v}`).join('; ')
  }
  await fetch(SITE + path, { headers: cookie ? { cookie } : {} }) // نسخّنو
  await new Promise((r) => setTimeout(r, 100))
  await fetch(`${PROXY}/__log`)
  const res = await fetch(SITE + path, { headers: cookie ? { cookie } : {} })
  await res.text()
  await new Promise((r) => setTimeout(r, 100))
  const reqs = (await (await fetch(`${PROXY}/__log`)).json()).sort((a, b) => a.start - b.start)
  const t0 = reqs[0]?.start ?? 0
  for (const r of reqs) console.log(`${String(Math.round(r.start - t0)).padStart(5)} → ${String(Math.round(r.end - t0)).padStart(5)}  ${r.what}`)
} else {
  console.log('usage: node scripts/profile-pages.mjs proxy | crawl | trace <path> [who]')
}
