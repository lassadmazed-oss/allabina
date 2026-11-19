// الشعار كما بعثه صاحب المشروع (19/11/2026، صورة 1536×1024 على خلفية بيضاء) → قطع شفّافة للموقع.
//
//   node scripts/extract-logo.mjs            ثمّ   npm run icons
//
// يكتب:
//   content/brand/logo-mark.png   الرمز وحده (الدار، العمارات، القوس) — مصدر أيقونات التطبيق
//   content/brand/logo-full.png   الشعار كاملاً (الرمز + AL LABINA + «اللبنة للبناء والإعمار»)
//   public/brand/mark.webp        الرمز للموقع (رأس الصفحات)، بارتفاع 144 بكسل
//   public/brand/logo.webp        الشعار كاملاً للموقع (الدخول والتسجيل، الوثائق المطبوعة)، بعرض 720
// (webp بشفافيته: أخفّ بثلاث مرّات من png على الهاتف)
//
// الخلفية البيضاء تصير شفّافة: ما قرب من الأبيض يختفي، وحوافّ الحروف تُستعاد ألوانها (بلا هالة
// بيضاء على خلفية زرقاء). الإحداثيات لهذا الملفّ بعينه: إن وصل ملفّ آخر (نسخة مرسومة بالخطوط
// عند المصمّم، وهي الأفضل للمتجرين)، تُقاس من جديد.
import { mkdirSync } from 'node:fs'
import sharp from 'sharp'

const SOURCE = 'content/brand/logo-original.webp'
/** الرمز: من الدار إلى طرف القوس، دون الخطّ الذهبي الرقيق الذي يفصله عن الكتابة */
const MARK = { left: 40, top: 246, width: 534, height: 422 }
/** الخطّ الفاصل (عمود رقيق) داخل مربّع الرمز: يُمحى، والقوس تحته يبقى */
const DIVIDER = { x0: 561, x1: 573, y0: 370, y1: 636 }
const FULL = { left: 36, top: 244, width: 1440, height: 426 }

/** أبيض → شفّاف. «ما يبعد عن الأبيض» = أكبر فرق بين قناة و255 */
function whiteToAlpha(data, width, height, erase) {
  const out = Buffer.alloc(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 3
      const o = (y * width + x) * 4
      if (erase?.(x, y)) continue
      const r = data[i]
      const g = data[i + 1]
      const b = data[i + 2]
      const far = Math.max(255 - r, 255 - g, 255 - b) / 255
      // تحت 4 %: ضجيج الخلفية. فوق 35 %: لون كامل. بينهما: حافّة
      const alpha = Math.min(1, Math.max(0, (far - 0.04) / 0.31))
      if (alpha === 0) continue
      // اللون الحقيقي تحت الحافّة: observed = alpha·c + (1 − alpha)·255
      const un = (c) => Math.max(0, Math.min(255, Math.round(255 - (255 - c) / alpha)))
      out[o] = alpha === 1 ? r : un(r)
      out[o + 1] = alpha === 1 ? g : un(g)
      out[o + 2] = alpha === 1 ? b : un(b)
      out[o + 3] = Math.round(alpha * 255)
    }
  }
  return out
}

async function cut(box, file, erase) {
  const { data, info } = await sharp(SOURCE).extract(box).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const rgba = whiteToAlpha(data, info.width, info.height, erase)
  // ما بقي من هامش شفّاف يُقصّ
  await sharp(rgba, { raw: { width: info.width, height: info.height, channels: 4 } }).trim({ threshold: 1 }).png({ compressionLevel: 9 }).toFile(file)
  const meta = await sharp(file).metadata()
  console.log(`${file} — ${meta.width}×${meta.height}`)
  return file
}

mkdirSync('content/brand', { recursive: true })
mkdirSync('public/brand', { recursive: true })
const mark = await cut(MARK, 'content/brand/logo-mark.png', (x, y) => {
  const ax = x + MARK.left
  const ay = y + MARK.top
  return ax >= DIVIDER.x0 && ax <= DIVIDER.x1 && ay >= DIVIDER.y0 && ay <= DIVIDER.y1
})
const full = await cut(FULL, 'content/brand/logo-full.png')
await sharp(mark).resize({ height: 144 }).webp({ quality: 92, alphaQuality: 100 }).toFile('public/brand/mark.webp')
console.log('public/brand/mark.webp — 144 px')
await sharp(full).resize({ width: 720 }).webp({ quality: 92, alphaQuality: 100 }).toFile('public/brand/logo.webp')
console.log('public/brand/logo.webp — 720 px')
