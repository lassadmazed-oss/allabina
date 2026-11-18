// ورقة معاينة لنموذج: صوره جنباً إلى جنب في ملفّ واحد — ليُنظر فيها قبل النشر.
//   node scripts/model-sheet.mjs <slug> <مجلّد الإخراج>
import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'

const [slug, outDir] = process.argv.slice(2)
const kinds = ['exterior', 'plan3d', 'plan2d', 'interior'].filter((k) => existsSync(join('content', 'modeles', slug, `${k}.webp`)))
if (kinds.length === 0) {
  console.error('لا صور لهذا النموذج.')
  process.exit(1)
}
const W = 640
const H = 480
const tiles = await Promise.all(
  kinds.map((k) => sharp(join('content', 'modeles', slug, `${k}.webp`)).resize({ width: W, height: H, fit: 'contain', background: '#ffffff' }).toBuffer())
)
mkdirSync(outDir, { recursive: true })
const out = join(outDir, `${slug}-sheet.jpg`)
await sharp({ create: { width: W * kinds.length, height: H, channels: 3, background: '#ffffff' } })
  .composite(tiles.map((input, i) => ({ input, left: i * W, top: 0 })))
  .jpeg({ quality: 72 })
  .toFile(out)
console.log(out, kinds.join(' | '))
