// تسخين الصفحات وفحص الروابط (السرعة، 06/12/2026: «اختبر كلّ علاقة بين الصفحات… سريعة كيف موقع ثابت»).
//
//   node scripts/warm-pages.mjs [https://www.allabina.site]       ← بعد كلّ promote، من هذا الحاسوب
//   node scripts/warm-pages.mjs http://localhost:3481             ← بناء محلّي (next start)
//
// يقرا الـsitemap، يجيب كلّ صفحة، يلمّ كلّ رابط داخلي فيها (الفروز ?metier=… و?specialite=… زادة)، ومن بعد يطلب كلّ
// هدف مرّتين: الصفحة (HTML) ومعطياتها للتنقّل داخل الموقع (RSC). كاش Vercel مربوط بالنشرة: بعد كلّ نشرة، أوّل زائر
// لكلّ صفحة ولّا فرز كان يخلّص بنايتها (0,3 لـ3,8 ث). هذا يخلّصها هو. قراءة برك: GET، بلا كعكات، بلا نماذج.
//
// يطبع الروابط المكسورة (4xx/5xx)، والتحويلات، واللي ما تخبّاتش، والأبطأ؛ ويرجع 1 كي فمّا رابط مكسور.
const SITE = (process.argv[2] ?? 'https://www.allabina.site').replace(/\/$/, '')
const CONC = Number(process.env.CONC ?? 4)
const UA = 'Mozilla/5.0 (allabina warm-pages)'

/** رابط داخلي لصفحة (موش ملفّ، موش API) */
export function pageLink(href) {
  if (!href || !href.startsWith('/') || href.startsWith('//')) return false
  if (href.startsWith('/api/') || href.startsWith('/_next/')) return false
  return !/\.(pdf|apk|png|jpe?g|webp|avif|svg|xml|txt|ico|webmanifest)(\?|$)/.test(href)
}

/** شكل الرابط (بلا اللغة والأرقام والقيم): «/choix/art-00012/devis» ← «/choix/:ref/devis» */
export function pattern(href) {
  const [path, query = ''] = href.split('?')
  const shape = path
    .replace(/^\/(ar|fr)(?=\/|$)/, '')
    .replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, ':id')
    .replace(/\/[a-z]+-\d{3,}/g, '/:ref')
    .replace(/\/\d+(?=\/|$)/g, '/:n')
  const keys = [...new URLSearchParams(query).keys()].sort()
  return (shape || '/') + (keys.length ? `?${keys.join('&')}` : '')
}

/** الروابط الداخلية في صفحة HTML (بلا #…) */
export function linksOf(html) {
  const out = new Set()
  for (const m of html.matchAll(/<a\b[^>]*\shref="([^"#]*)(?:#[^"]*)?"/g)) {
    const href = m[1].replaceAll('&amp;', '&')
    if (pageLink(href)) out.add(href)
  }
  return out
}

async function get(path, rsc) {
  const t0 = performance.now()
  try {
    const res = await fetch(SITE + path, { redirect: 'manual', headers: { 'user-agent': UA, ...(rsc ? { RSC: '1' } : {}) } })
    const ms = Math.round(performance.now() - t0)
    const body = await res.text()
    // Vercel: x-vercel-cache. next start محلّي: x-nextjs-cache للصفحات المخبّية، وno-store للّي تترسم في كلّ طلب
    const cache = res.headers.get('x-vercel-cache') ?? res.headers.get('x-nextjs-cache') ?? (/no-store/.test(res.headers.get('cache-control') ?? '') ? 'DYNAMIC' : '')
    return { status: res.status, ms, cache, location: res.headers.get('location'), body }
  } catch (error) {
    return { status: 0, ms: -1, cache: 'ERR', error: String(error), body: '' }
  }
}

async function pool(items, run) {
  const out = new Array(items.length)
  let next = 0
  await Promise.all(Array.from({ length: CONC }, async () => {
    while (next < items.length) {
      const k = next++
      out[k] = await run(items[k])
    }
  }))
  return out
}

async function main() {
  const t0 = Date.now()
  const sitemap = await (await fetch(`${SITE}/sitemap.xml`, { headers: { 'user-agent': UA } })).text()
  const pages = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname)
  const from = new Map()
  for (const p of pages) from.set(p, new Set(['sitemap']))
  await pool(pages, async (page) => {
    const r = await get(page, false)
    for (const href of linksOf(r.body)) {
      if (!from.has(href)) from.set(href, new Set())
      from.get(href).add(page)
    }
  })
  const targets = [...from.keys()].sort()
  const results = await pool(targets, async (target) => {
    const html = await get(target, false)
    const rsc = await get(target, true)
    return { target, html: { status: html.status, ms: html.ms, cache: html.cache, location: html.location }, rsc: { status: rsc.status, ms: rsc.ms, cache: rsc.cache } }
  })
  const broken = results.filter((x) => x.html.status === 0 || x.html.status >= 400 || x.rsc.status === 0 || x.rsc.status >= 400)
  const redirects = results.filter((x) => x.html.status >= 300 && x.html.status < 400)
  const cached = (c) => ['HIT', 'STALE', 'PRERENDER'].includes(c)
  // أوّل طلب لصفحة ما تحضّرتش (MISS) يحضّرها؛ اللي تقعد ما تتخبّاش في الطلب الثاني هي اللي تترسم في كلّ ضغطة
  const missed = results.filter((x) => x.html.status === 200 && x.html.cache && !cached(x.html.cache))
  const again = await pool(missed, async (x) => ({ ...x, second: await get(x.target, false) }))
  const uncached = again.filter((x) => !cached(x.second.cache)).map((x) => ({ ...x, html: { ...x.html, cache: x.second.cache, ms: x.second.ms } }))
  const slow = results.filter((x) => x.html.status === 200).sort((a, b) => b.html.ms - a.html.ms).slice(0, 12)
  const median = (list) => {
    const s = list.filter((v) => v >= 0).sort((a, b) => a - b)
    return s[Math.floor(s.length / 2)] ?? 0
  }
  console.log(`${SITE}: ${pages.length} صفحة في الـsitemap، ${targets.length} رابط داخلي مختلف، ${Math.round((Date.now() - t0) / 1000)} ث`)
  console.log(`الوسيط: الصفحة ${median(results.map((x) => x.html.ms))} ms، معطيات التنقّل ${median(results.map((x) => x.rsc.ms))} ms`)
  console.log(`مكسورة: ${broken.length}`)
  for (const x of broken) console.log(`  ✗ ${x.html.status}/${x.rsc.status} ${x.target}  ← ${[...from.get(x.target)].slice(0, 3).join(' · ')}`)
  console.log(`تحويلات: ${redirects.length}`)
  for (const x of redirects) console.log(`  → ${x.html.status} ${x.target} ⇒ ${x.html.location}`)
  if (uncached.length) console.log(`تترسم في كلّ طلب (موش مخبّية): ${uncached.length}، بالشكل:`)
  const groups = new Map()
  for (const x of uncached) {
    const shape = pattern(x.target)
    groups.set(shape, [...(groups.get(shape) ?? []), x.html.ms])
  }
  for (const [shape, list] of [...groups].sort((a, b) => b[1].length - a[1].length)) console.log(`  · ${String(list.length).padStart(3)} × ${shape}  (وسيط ${median(list)} ms)`)
  if (process.env.OUT) (await import('node:fs')).writeFileSync(process.env.OUT, JSON.stringify(results, null, 1))
  console.log('الأبطأ (الطلب الأوّل، قبل ما يتخبّى):')
  for (const x of slow) console.log(`  ${x.html.ms} ms ${x.html.cache} ${x.target}`)
  if (broken.length) process.exitCode = 1
}

// يخدم كي يتشغّل وحدو برك (الاختبارات تقرا linksOf وpageLink بلا ما تطلب الموقع)
if (process.argv[1]?.replaceAll('\\', '/').endsWith('scripts/warm-pages.mjs')) {
  await main()
}
