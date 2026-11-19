// يأخذ أحدث صورة نزّلها Gemini إلى مجلّد التنزيلات، ويضعها مع صور المساحة الإشهارية:
//   node scripts/grab-ad-image.mjs <slug> [مجلّد المعاينة]
//
// الصورة تُحوَّل إلى WebP بعرض 1200 على الأكثر (بطاقة إشهارية، لا صورة شاشة كاملة)، وتُكتب نسخة
// صغيرة للمعاينة. الملفّ الأصلي يُنقل من التنزيلات ولا يبقى فيها.
// لا يأخذ إلّا صورة نُزّلت في ربع الساعة الأخير: في التنزيلات صور Gemini أخرى ليست لنا.
import { mkdirSync, readdirSync, renameSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'

const [slug, previewDir] = process.argv.slice(2)
if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug ?? '')) {
  console.error('usage: node scripts/grab-ad-image.mjs <slug> [previewDir]')
  process.exit(1)
}

const downloads = join(homedir(), 'Downloads')
const newest = readdirSync(downloads)
  .filter((f) => /^Gemini_Generated_Image_.*\.(jpe?g|png)$/i.test(f))
  .map((f) => ({ f, at: statSync(join(downloads, f)).mtimeMs }))
  .sort((a, b) => b.at - a.at)[0]
if (!newest || Date.now() - newest.at > 15 * 60 * 1000) {
  console.error('لا صورة Gemini نُزّلت في ربع الساعة الأخير.')
  process.exit(1)
}

const dir = join('content', 'publicite')
const raw = join(dir, '_raw')
mkdirSync(raw, { recursive: true })
const source = join(raw, `${slug}${newest.f.slice(newest.f.lastIndexOf('.'))}`)
renameSync(join(downloads, newest.f), source)

const out = join(dir, `${slug}.webp`)
const info = await sharp(source).resize({ width: 1200, withoutEnlargement: true }).webp({ quality: 80 }).toFile(out)
console.log(`${out} — ${info.width}×${info.height}, ${Math.round(info.size / 1024)} Ko`)

if (previewDir) {
  mkdirSync(previewDir, { recursive: true })
  const preview = join(previewDir, `ad-${slug}.jpg`)
  await sharp(source).resize({ width: 700 }).jpeg({ quality: 70 }).toFile(preview)
  console.log(preview)
}
