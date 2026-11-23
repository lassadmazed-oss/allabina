// يأخذ أحدث صورة نزّلها Gemini (شبكة منتوجات) ويقسّمها إلى صور منفردة لشركاء «المثال»:
//   node scripts/grab-example-grid.mjs <slug> [أعمدة=2] [صفوف=2] [--again] [--logos]
//
//   --again  يعيد القصّ من الصورة الأصلية المحفوظة في _raw، بلا انتظار تنزيل جديد
//   --logos  ورقة شعارات: هامش أكبر (خطوط الشبكة ليست متساوية تماماً)، ثمّ قصّ البياض وتوسيط الرمز في مربّع
//
// صورة واحدة فيها أربعة منتوجات (2×2) = توليد واحد بدل أربعة. الخانات تُقصّ مع هامش صغير
// حتّى لا يدخل الخطّ الفاصل ولا طرف الخانة المجاورة.
// لا يأخذ إلّا صورة نُزّلت في الدقائق الأخيرة: في مجلّد التنزيلات صور Gemini أخرى ليست لنا.
import { existsSync, mkdirSync, readdirSync, renameSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'

const flags = process.argv.slice(2).filter((a) => a.startsWith('--'))
const [slug, colsArg = '2', rowsArg = '2'] = process.argv.slice(2).filter((a) => !a.startsWith('--'))
const again = flags.includes('--again')
const logos = flags.includes('--logos')
const cols = Number(colsArg)
const rows = Number(rowsArg)
if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug ?? '') || !(cols >= 1 && cols <= 6) || !(rows >= 1 && rows <= 6)) {
  console.error('usage: node scripts/grab-example-grid.mjs <slug> [cols] [rows]')
  process.exit(1)
}
const downloads = join(homedir(), 'Downloads')
const MAX_AGE = 4 * 60 * 1000
const newest = () =>
  readdirSync(downloads)
    .filter((f) => /^Gemini_Generated_Image_.*\.(jpe?g|png)$/i.test(f))
    .map((f) => ({ f, at: statSync(join(downloads, f)).mtimeMs, size: statSync(join(downloads, f)).size }))
    .filter((x) => Date.now() - x.at < MAX_AGE)
    .sort((a, b) => b.at - a.at)[0]

const root = join('content', 'exemples')
mkdirSync(join(root, '_raw'), { recursive: true })
let source = ['.png', '.jpg', '.jpeg'].map((ext) => join(root, '_raw', `${slug}${ext}`)).find((f) => existsSync(f))
if (!again || !source) {
  // التنزيل يأخذ إلى نصف دقيقة بعد الضغط: ننتظر الملفّ، ثمّ نتأكّد أنّ حجمه استقرّ
  let found = null
  for (let i = 0; i < 45 && !found; i++) {
    const n = newest()
    if (n) {
      await new Promise((r) => setTimeout(r, 1500))
      const size = statSync(join(downloads, n.f)).size
      if (size === n.size && size > 50_000) found = n
    } else await new Promise((r) => setTimeout(r, 2000))
  }
  if (!found) {
    console.error('no Gemini image downloaded in the last minutes')
    process.exit(1)
  }
  source = join(root, '_raw', `${slug}${found.f.slice(found.f.lastIndexOf('.'))}`)
  renameSync(join(downloads, found.f), source)
}

const meta = await sharp(source).metadata()
const cw = meta.width / cols
const ch = meta.height / rows
const inset = logos ? 0.09 : 0.025
const dir = join(root, slug)
mkdirSync(dir, { recursive: true })
let n = 0
for (let r = 0; r < rows; r++) {
  for (let c = 0; c < cols; c++) {
    n++
    const left = Math.round(c * cw + cw * inset)
    const top = Math.round(r * ch + ch * inset)
    const width = Math.round(cw * (1 - 2 * inset))
    const height = Math.round(ch * (1 - 2 * inset))
    const cell = sharp(source).extract({ left, top, width, height })
    if (logos) {
      // الرمز وحده، ثمّ مربّع أبيض بهامش: هكذا يُعرض في دائرة الشعار بلا قصّ
      // القصّ أوّلاً في مرحلة وحده: sharp يطبّق trim قبل extract إن جُمعا في سلسلة واحدة
      const cut = await cell.png().toBuffer()
      const mark = await sharp(cut).trim({ background: '#ffffff', threshold: 24 }).toBuffer({ resolveWithObject: true })
      const side = Math.round(Math.max(mark.info.width, mark.info.height) * 1.5)
      await sharp({ create: { width: side, height: side, channels: 3, background: '#ffffff' } })
        .composite([{ input: mark.data, gravity: 'center' }])
        .webp({ quality: 90 })
        .toBuffer()
        .then((b) => sharp(b).resize(360, 360).webp({ quality: 90 }).toFile(join(dir, `${n}.webp`)))
    } else {
      await cell.resize({ width: 900, withoutEnlargement: true }).webp({ quality: 82 }).toFile(join(dir, `${n}.webp`))
    }
  }
}
// صورة مصغّرة للمراجعة بالعين قبل الاستعمال
const preview = join(root, '_raw', `${slug}.preview.jpg`)
await sharp(source).resize({ width: 640 }).jpeg({ quality: 70 }).toFile(preview)
console.log(`${slug}: ${meta.width}x${meta.height} -> ${n} images in ${dir} · preview ${preview}`)
