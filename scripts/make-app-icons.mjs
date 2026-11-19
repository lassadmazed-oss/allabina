// أيقونات التطبيق من صورة واحدة — «هاتو نبعثلك اللوجو» (صاحب المشروع، 19/11/2026)؛ وصل الشعار
// نفس الليلة، ورمزه (الدار والعمارات والقوس) يُقطع منه بـ scripts/extract-logo.mjs.
//
//   npm run icons                                   (الرمز: content/brand/logo-mark.png، على أبيض)
//   npm run icons -- chemin/vers/symbole.png [--fond=#ffffff]
//
// يكتب كلّ ما يطلبه المتصفّح والهاتف والمتجران من نفس المصدر، حتّى لا تختلف أيقونة عن أخرى:
//   app/icon.png (التبويب) · app/apple-icon.png (شاشة الآيفون، بلا شفافية) ·
//   public/icons/icon-192.png · icon-512.png · icon-maskable-512.png (أندرويد: الرمز داخل الدائرة
//   الآمنة) · content/brand/store-icon-1024.png (المتجران: 1024، بلا شفافية).
// الرمز أزرق وذهبي: على خلفية بيضاء يبقى كما في الشعار. على الأزرق يختفي نصفه.
import { mkdirSync } from 'node:fs'
import sharp from 'sharp'

const args = process.argv.slice(2)
const source = args.find((a) => !a.startsWith('--')) ?? 'content/brand/logo-mark.png'
const background = args.find((a) => a.startsWith('--fond='))?.slice(7) ?? '#ffffff'

/** الرمز بنسبة `fill` من الضلع، في وسط مربّع ملوَّن */
async function icon(size, fill, file) {
  const inner = Math.round(size * fill)
  const logo = await sharp(source, { density: 600 }).resize(inner, inner, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer()
  await sharp({ create: { width: size, height: size, channels: 4, background } })
    .composite([{ input: logo, gravity: 'centre' }])
    .flatten({ background })
    .png({ compressionLevel: 9 })
    .toFile(file)
  console.log(`${file} — ${size}×${size}`)
}

mkdirSync('public/icons', { recursive: true })
mkdirSync('content/brand', { recursive: true })
// التبويب صغير: الرمز يملأه
await icon(96, 0.92, 'app/icon.png')
// الآيفون يدوّر الزوايا: هامش حتّى لا يُقصّ طرفا القوس
await icon(180, 0.78, 'app/apple-icon.png')
await icon(192, 0.8, 'public/icons/icon-192.png')
await icon(512, 0.8, 'public/icons/icon-512.png')
// أندرويد يقصّ الأيقونة دائرةً: الرمز كلّه داخل الدائرة الآمنة (قطرها 80 % من الضلع)
await icon(512, 0.6, 'public/icons/icon-maskable-512.png')
// المتجران: 1024. المصدر عرضه 525: نسبة 0.7 تكبّره قليلاً فقط (نسخة مرسومة بالخطوط أحسن)
await icon(1024, 0.7, 'content/brand/store-icon-1024.png')
