// يأخذ أحدث صورة نزّلها Gemini إلى مجلّد التنزيلات، ويضعها في مكانها من نماذج المساكن:
//   node scripts/grab-model-image.mjs <slug> <exterior|plan3d|plan2d|interior> [مجلّد المعاينة] [الترتيب: 0 = الأحدث]
//
// الصورة تُحوَّل إلى WebP بعرض 1800 على الأكثر (ما يكفي لشاشة كبيرة، وخفيف على الهاتف)،
// وتُكتب نسخة صغيرة للمعاينة. الملفّ الأصلي يُنقل من التنزيلات ولا يبقى فيها.
import { mkdirSync, readdirSync, renameSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'

const [slug, kind, previewDir, nthArg] = process.argv.slice(2)
const nth = Number.parseInt(nthArg ?? '0', 10) || 0
const KINDS = ['exterior', 'plan3d', 'plan2d', 'interior']
if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug ?? '') || !KINDS.includes(kind)) {
  console.error('usage: node scripts/grab-model-image.mjs <slug> <exterior|plan3d|plan2d|interior> [previewDir]')
  process.exit(1)
}

const downloads = join(homedir(), 'Downloads')
const candidates = readdirSync(downloads)
  .filter((f) => /^Gemini_Generated_Image_.*\.(jpe?g|png)$/i.test(f))
  .map((f) => ({ f, at: statSync(join(downloads, f)).mtimeMs }))
  .sort((a, b) => b.at - a.at)
if (candidates.length === 0) {
  console.error('لا صورة Gemini في التنزيلات.')
  process.exit(1)
}
// صورة قديمة ليست ما طُلب الآن: لا نخلط
const newest = candidates[nth]
if (!newest || Date.now() - newest.at > 15 * 60 * 1000) {
  console.error('لا صورة بهذا الترتيب نُزّلت في ربع الساعة الأخير.')
  process.exit(1)
}

const dir = join('content', 'modeles', slug)
const raw = join('content', 'modeles', '_raw')
mkdirSync(dir, { recursive: true })
mkdirSync(raw, { recursive: true })
const source = join(raw, `${slug}-${kind}${newest.f.slice(newest.f.lastIndexOf('.'))}`)
renameSync(join(downloads, newest.f), source)

const out = join(dir, `${kind}.webp`)
const info = await sharp(source).resize({ width: 1800, withoutEnlargement: true }).webp({ quality: 82 }).toFile(out)
console.log(`${out} — ${info.width}×${info.height}, ${Math.round(info.size / 1024)} Ko`)

if (previewDir) {
  mkdirSync(previewDir, { recursive: true })
  const preview = join(previewDir, `${slug}-${kind}.jpg`)
  await sharp(source).resize({ width: 900 }).jpeg({ quality: 70 }).toFile(preview)
  console.log(preview)
}
