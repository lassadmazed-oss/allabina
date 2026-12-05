// أيقونات التطبيق من الشعار النهائي — «اعتمد اللوجو هذاك هو الأساسي والفينال … نحبّ اللوجو يتبدّل في أيّ حاجة
// موجود فيها» (صاحب المشروع، 06/12/2026). الرسم هو اللي في ملفّو `al_labina (2).html`: قوس أصفر مفتوح من اليمين
// وفي وسطو مربّع، على الفحمي — نفس `MARK_PATH` و`MARK_SQUARE` اللي في components/Brand.tsx (tests/logo.test.ts يقارن).
//
//   npm run icons                              (أصفر #f6c225 على فحمي #1b1f22)
//   npm run icons -- [--fond=#1b1f22] [--couleur=#f6c225]
//
// يكتب كلّ ما يطلبه المتصفّح والهاتف والمتجران من نفس الرسم، حتّى لا تختلف أيقونة عن أخرى:
//   app/icon.png (التبويب) · app/favicon.ico (16، 32، 48) · app/apple-icon.png (شاشة الآيفون، بلا شفافية) ·
//   public/icons/labina-192.png · labina-512.png · labina-maskable-512.png (أندرويد: الرمز داخل الدائرة الآمنة) ·
//   content/brand/store-icon-1024.png (المتجران: 1024، بلا شفافية) · content/brand/labina-mark.svg (الرسم الأصلي).
// الأسماء `labina-*` جديدة عن قصد: مجلّد /icons يتحفظ نهار في المتصفّح (السرعة 16)، وتصويرة تتبدّل بنفس الاسم
// تقعد قديمة عند اللي زار قبل؛ والهاتف يبدّل أيقونة التطبيق المثبّت كي يتبدّل عنوانها في الـmanifest.
import { mkdirSync, writeFileSync } from 'node:fs'
import sharp from 'sharp'

const MARK_PATH = 'M 84.6 35 A 38 38 0 1 0 84.6 65'
const MARK_STROKE = 16
const MARK_SQUARE = { x: 39, y: 39, size: 22 }
/** الدائرة الخارجية متاع القوس: مركزها (49.686، 50) ونصف قطرها 46 — إطارها 92 × 92 يبدا من (3.686، 4) */
const MARK_BOX = { x: 3.686, y: 4, size: 92 }

const args = process.argv.slice(2)
const background = args.find((a) => a.startsWith('--fond='))?.slice(7) ?? '#1b1f22'
const colour = args.find((a) => a.startsWith('--couleur='))?.slice(10) ?? '#f6c225'

function shapes(stroke) {
  const { x, y, size } = MARK_SQUARE
  return `<path d="${MARK_PATH}" fill="none" stroke="${stroke}" stroke-width="${MARK_STROKE}"/><rect x="${x}" y="${y}" width="${size}" height="${size}" fill="${stroke}"/>`
}

/** مربّع فحمي ضلعو `size`، زواياه `corner` (نسبة من الضلع)، والرمز في وسطو بنسبة `fill` من الضلع */
function tile(size, fill, corner) {
  const inner = size * fill
  const offset = (size - inner) / 2
  const scale = inner / MARK_BOX.size
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">` +
      `<rect width="${size}" height="${size}" rx="${size * corner}" fill="${background}"/>` +
      `<g transform="translate(${offset} ${offset}) scale(${scale}) translate(${-MARK_BOX.x} ${-MARK_BOX.y})">${shapes(colour)}</g>` +
      `</svg>`,
  )
}

/**
 * `corner` 0 = مربّع كامل بلا شفافية (الآيفون والمتجران يرفضانها، وأندرويد يقصّ الـmaskable وحدو).
 * `palette`: 192 و96 بـ256 لون (السرعة 14): لونين برك، فالملفّ يجي بالكيلو.
 */
async function icon(size, fill, file, { corner = 0, palette = false } = {}) {
  let image = sharp(tile(size, fill, corner))
  if (corner === 0) image = image.flatten({ background })
  const buffer = await image.png(palette ? { palette: true, colours: 64, compressionLevel: 9 } : { compressionLevel: 9 }).toBuffer()
  if (file) {
    writeFileSync(file, buffer)
    console.log(`${file} — ${size}×${size} · ${buffer.length} o`)
  }
  return buffer
}

/** ملفّ ICO فيه PNG لكلّ قياس: رأس 6 بايت، سطر 16 بايت لكلّ صورة، ثمّ الصور */
async function ico(sizes, file) {
  const images = await Promise.all(sizes.map((size) => icon(size, 0.8, null, { corner: 0.2, palette: true })))
  const head = Buffer.alloc(6 + 16 * sizes.length)
  head.writeUInt16LE(0, 0)
  head.writeUInt16LE(1, 2)
  head.writeUInt16LE(sizes.length, 4)
  let offset = head.length
  sizes.forEach((size, i) => {
    const at = 6 + 16 * i
    head.writeUInt8(size, at)
    head.writeUInt8(size, at + 1)
    head.writeUInt16LE(1, at + 4)
    head.writeUInt16LE(32, at + 6)
    head.writeUInt32LE(images[i].length, at + 8)
    head.writeUInt32LE(offset, at + 12)
    offset += images[i].length
  })
  writeFileSync(file, Buffer.concat([head, ...images]))
  console.log(`${file} — ${sizes.join('، ')}`)
}

mkdirSync('public/icons', { recursive: true })
mkdirSync('content/brand', { recursive: true })
// التبويب صغير: الرمز يعمّر المربّع، والزوايا مدوّرة
await icon(96, 0.76, 'app/icon.png', { corner: 0.2, palette: true })
await ico([16, 32, 48], 'app/favicon.ico')
// الآيفون يدوّر الزوايا وحدو: مربّع كامل، والرمز بهامش
await icon(180, 0.62, 'app/apple-icon.png')
await icon(192, 0.66, 'public/icons/labina-192.png', { corner: 0.2, palette: true })
await icon(512, 0.66, 'public/icons/labina-512.png', { corner: 0.2 })
// أندرويد يقصّ الأيقونة دائرةً: الرمز كلّه داخل الدائرة الآمنة (قطرها 80 % من الضلع)
await icon(512, 0.54, 'public/icons/labina-maskable-512.png')
// المتجران: 1024، مربّع كامل
await icon(1024, 0.6, 'content/brand/store-icon-1024.png')
// الرسم نفسو، لمن يحتاجو (مطبعة، لافتة): أصفر على شفّاف، في إطار ملفّ صاحب المشروع (0 0 100 100)
writeFileSync('content/brand/labina-mark.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${shapes(colour)}</svg>\n`)
console.log('content/brand/labina-mark.svg')
