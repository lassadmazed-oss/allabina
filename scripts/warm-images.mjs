// تسخين التصاور بعد كلّ نشر (السرعة، 04/12/2026، «إيه، اعملها»).
//
// الكاش متاع Vercel (CDN) مفتاحو فيه رابط النشر: كلّ ترقية تبدا بكاش فارغ، وأوّل زائر يخلّص كلّ تصويرة نصّ ثانية
// (الفحص + التخزين) عوض 60–80 ms. هذا يقرا صفحات الموقع العمومية من الخريطة، يلقى فيها روابط التصاور بالمقاس
// (/api/files/<نوع>/<معرّف>?w=…)، ويطلبهم مرّة باش يتحفظو في الكاش قبل ما يوصلو الناس.
//
//   node scripts/warm-images.mjs          ← بعد كلّ «vercel promote» (وبعد ما www يولّي على النشر الجديد)
//   node scripts/warm-images.mjs --dry    ← يحسب الصفحات والتصاور برك، بلا ما يطلبهم
//
// يلزم يتخدّم من تونس (نفس الجهاز اللي ينشر): كاش Vercel بالجهة، والناس في تونس يمرّو بنفس الجهة (cdg1).
// قراية برك (GET بلا كعكات): الصفحات العمومية والتصاور اللي تبان فيها للعموم، لا حساب ولا نموذج.
//
// السرعة 10 (04/12/2026): قبل التصاور، يرسم الصفحات اللي ما تتخبّاش (الدخول، الكاتالوج، السلّة، المحاكي) كاملة وتنقّل.
// دالّة الصفحات في النشر الجديد باردة: أوّل صفحة فيها تاخو قرابة ثانيتين (كود الرسم يتحمّل)، واللي بعدها 0.3–0.6.
// هكّا أوّل ضغطة في الإدارة ولّا فضاء الشريك بعد النشر ما تخلّصهاش (نفس الحكاية يعملها الـcron كلّ خمس دقايق).
import { pathToFileURL } from 'node:url'

const SITE = process.env.SITE_URL ?? 'https://www.allabina.site'
const CONCURRENCY = Number(process.env.WARM_CONCURRENCY ?? 6)
const HEADERS = { 'user-agent': 'Mozilla/5.0 (compatible; AlLabinaWarm/1.0)', accept: 'image/avif,image/webp,*/*' }
/** صفحات بلا حساب تترسم في كلّ طلب (دالّة الصفحات)، كاملة (HTML) وتنقّل (RSC) */
export const RENDERED_PAGES = ['/ar/connexion', '/fr/connexion', '/ar/choix', '/ar/projet', '/ar/simulateur?kind=construction']

/**
 * روابط التصاور بالمقاس في صفحة (src، srcSet، preload، ومعطيات React) — بلا تكرار.
 * بالنسخة زادة (15/12/2026، Saif: «اي صلّح سكريبت التسخين»): `<source type="image/avif">` (AvifPicture) يطلب
 * `?w=…&f=avif`، وهي اللي يجيبها Chrome وSafari؛ قبل كنّا نسخّنو `?w=…` (WebP) برك، فنسخة AVIF تقعد باردة بعد كلّ
 * نشر. الـ`&` تجي `&amp;` في الـHTML و`\u0026` في معطيات React: ترجع `&` كيما يطلبها المتصفّح.
 */
export function imageUrlsIn(html) {
  const found = html.matchAll(/\/api\/files\/(?:photo|offer|model|partner|ad|site)\/[0-9a-f-]{36}\?w=\d{2,4}(?:(?:&amp;|\\u0026|&)f=(?:avif|webp|jpg))?/g)
  return [...new Set([...found].map((m) => m[0].replace(/(?:&amp;|\\u0026|&)f=/, '&f=')))]
}

/** الروابط اللي في الخريطة متاع نفس الموقع */
export function sitemapPages(xml, site = SITE) {
  return [...new Set([...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim()))].filter((u) => u.startsWith(`${site}/`))
}

/** يخدّم fn على القائمة، CONCURRENCY في نفس الوقت */
async function pool(items, fn) {
  const out = new Array(items.length)
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const i = next++
      out[i] = await fn(items[i])
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, items.length) }, worker))
  return out
}

async function get(url, extra = {}) {
  const t0 = performance.now()
  try {
    const res = await fetch(url, { headers: { ...HEADERS, ...extra }, redirect: 'manual', signal: AbortSignal.timeout(30_000) })
    const body = await res.arrayBuffer()
    return { status: res.status, cache: res.headers.get('x-vercel-cache') ?? '', ms: performance.now() - t0, body }
  } catch (e) {
    return { status: 0, cache: '', ms: performance.now() - t0, error: String(e?.message ?? e) }
  }
}

async function main() {
  const dry = process.argv.includes('--dry')
  const started = performance.now()
  const version = await get(`${SITE}/api/version`)
  const build = version.status === 200 ? JSON.parse(Buffer.from(version.body).toString('utf8')).build : '?'
  console.log(`${SITE} — النشر ${build}`)

  if (!dry) {
    // دالّة الصفحات: كلّ صفحة كاملة وتنقّل، بالتوازي (الأولى تحمّل كود الرسم)
    const jobs = RENDERED_PAGES.flatMap((path) => [[path, {}], [`${path} (RSC)`, { RSC: '1' }]])
    const rendered = await pool(jobs, ([label, extra]) => get(`${SITE}${label.replace(' (RSC)', '')}`, { accept: '*/*', ...extra }).then((r) => [label, r]))
    const slow = rendered.reduce((m, [, r]) => Math.max(m, r.ms), 0)
    const bad = rendered.filter(([, r]) => r.status === 0 || r.status >= 500)
    console.log(`دالّة الصفحات: ${rendered.length} طلب، الأبطأ ${slow.toFixed(0)} ms${bad.length ? ` · غلطات ${bad.map(([l, r]) => `${l} ${r.status}`).join('، ')}` : ''}`)
    if (bad.length) process.exitCode = 1
  }

  const xml = Buffer.from((await get(`${SITE}/sitemap.xml`)).body ?? []).toString('utf8')
  const listed = sitemapPages(xml)
  if (listed.length === 0) throw new Error('الخريطة فارغة: الموقع ما جاوبش؟')
  const pages = [...new Set([`${SITE}/ar`, `${SITE}/fr`, ...listed])]

  // الصفحات زادة تتسخّن في الجهة كي نقراوها
  const images = new Set()
  let pageErrors = 0
  await pool(pages, async (url) => {
    const r = await get(url)
    if (r.status !== 200) {
      pageErrors++
      return
    }
    for (const u of imageUrlsIn(Buffer.from(r.body).toString('utf8'))) images.add(u)
  })
  console.log(`${pages.length} صفحة (${pageErrors} ما جاوبتش 200) · ${images.size} تصويرة بالمقاس`)
  if (dry) return

  const results = await pool([...images], (path) => get(`${SITE}${path}`))
  const count = (pred) => results.filter(pred).length
  const failed = results.map((r, i) => [r, [...images][i]]).filter(([r]) => r.status !== 200)
  const median = (pred) => {
    const ms = results.filter(pred).map((r) => r.ms).sort((a, b) => a - b)
    return ms.length ? ms[Math.floor(ms.length / 2)].toFixed(0) : '-'
  }
  const cold = (r) => r.cache === 'MISS'
  const warm = (r) => r.cache === 'HIT' || r.cache === 'STALE'
  console.log(`تسخّنو ${count(cold)} (وسط ${median(cold)} ms) · كانو سخونين ${count(warm)} (وسط ${median(warm)} ms) · غلطات ${failed.length}`)
  for (const [r, path] of failed.slice(0, 10)) console.log(`  ✗ ${r.status} ${path} ${r.error ?? ''}`)
  console.log(`الوقت: ${((performance.now() - started) / 1000).toFixed(0)} ث`)
  if (failed.length > images.size * 0.05) process.exitCode = 1
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main()
