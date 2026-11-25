// IndexNow (البحث، 25/11/2026): بعد كلّ نشر، نقولو لبينغ (ولكلّ محرّك يقبل IndexNow) على صفحات الموقع الكلّ.
//
//   node scripts/indexnow.mjs            ← يقرا https://www.allabina.site/sitemap.xml ويبعث الروابط
//   node scripts/indexnow.mjs --dry      ← يحسب ويوري برك
//
// المفتاح موش سرّ: هو ملفّ عمومي (public/<المفتاح>.txt) باش بينغ يتأكّد اللي الموقع متاعنا.
import { readdirSync, readFileSync } from 'node:fs'

const SITE = 'https://www.allabina.site'
const dry = process.argv.includes('--dry')

const keyFile = readdirSync('public').find((name) => /^[0-9a-f]{32}\.txt$/.test(name))
if (!keyFile) throw new Error('IndexNow key file missing in public/')
const key = readFileSync(`public/${keyFile}`, 'utf8').trim()
if (`${key}.txt` !== keyFile) throw new Error('IndexNow key file content does not match its name')

const xml = await (await fetch(`${SITE}/sitemap.xml`, { cache: 'no-store' })).text()
const urls = [...new Set([...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim()))].filter((u) => u.startsWith(`${SITE}/`))
console.log(`${urls.length} URL dans le sitemap`)
if (dry || urls.length === 0) process.exit(0)

for (let i = 0; i < urls.length; i += 10000) {
  const res = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'content-type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host: 'www.allabina.site', key, keyLocation: `${SITE}/${keyFile}`, urlList: urls.slice(i, i + 10000) }),
  })
  console.log(`IndexNow ${i / 10000 + 1}: HTTP ${res.status}`)
}
