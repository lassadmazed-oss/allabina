// يأخذ أحدث صورة نزّلها Gemini، ويضعها في صور فيديوهات الديمو:
//   node demo-videos/grab-image.mjs <slug>
// لا يأخذ إلّا صورة نُزّلت في ربع الساعة الأخير (في التنزيلات صور Gemini أخرى ليست لنا).
import { mkdirSync, readdirSync, renameSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'

const [slug] = process.argv.slice(2)
if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug ?? '')) {
  console.error('usage: node demo-videos/grab-image.mjs <slug>')
  process.exit(1)
}
const downloads = join(homedir(), 'Downloads')
const newest = readdirSync(downloads)
  .filter((f) => /^Gemini_Generated_Image_.*\.(jpe?g|png)$/i.test(f))
  .map((f) => ({ f, at: statSync(join(downloads, f)).mtimeMs }))
  .sort((a, b) => b.at - a.at)[0]
if (!newest || Date.now() - newest.at > 15 * 60 * 1000) {
  console.error('no Gemini image downloaded in the last 15 minutes')
  process.exit(1)
}
const dir = join('demo-videos', 'assets', 'images')
const raw = join(dir, '_raw')
mkdirSync(raw, { recursive: true })
const source = join(raw, `${slug}${newest.f.slice(newest.f.lastIndexOf('.'))}`)
renameSync(join(downloads, newest.f), source)
const out = join(dir, `${slug}.webp`)
const info = await sharp(source).resize({ width: 1400, withoutEnlargement: true }).webp({ quality: 82 }).toFile(out)
console.log(`${out} ${info.width}x${info.height} ${Math.round(info.size / 1024)}KB`)
