// بطاقات التجربة للمساحة الإشهارية — «تصنع لنا برودويات تونس: دهن، بيبان، أرضيات، وخلّيهم يدورو …
// تيست واضح، اكتب عليهم تيست» (صاحب المشروع، 19/11/2026).
//
//   npm run seed:ads-test                         (القاعدة المحلّية)
//   ALLOW_REMOTE_SEED=1 npm run seed:ads-test -- .env.production.local
//   … --retirer   يخفي بطاقات التجربة كلّها (لا يمحو شيئاً)
//
// ستّ بطاقات بصور مولَّدة (content/publicite)، كلّها `is_test`: يُكتب عليها «تجربة · TEST» أينما
// ظهرت. بلا ثمن ولا علامة تجارية ولا رقم هاتف: منتجات للعرض، لا منتجات تُباع. يُعاد تشغيله بلا
// تكرار (البطاقة الموجودة بعنوانها تُترك).
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { clientOptions } from './lib/auth-user.mjs'

const args = process.argv.slice(2)
const hide = args.includes('--retirer')
process.loadEnvFile(args.find((a) => !a.startsWith('--')) ?? '.env.local')
const url = process.env.SUPABASE_URL ?? ''
const local = /127\.0\.0\.1|localhost/.test(url)
if (!local && process.env.ALLOW_REMOTE_SEED !== '1') {
  console.error('القاعدة ليست محلّية. لتحميل بطاقات التجربة عليها عمداً: ALLOW_REMOTE_SEED=1')
  process.exit(1)
}

const sb = createClient(url, process.env.SUPABASE_SECRET_KEY, clientOptions())
const must = ({ data, error }, what) => {
  if (error) throw new Error(`${what}: ${error.message}`)
  return data
}

if (hide) {
  const rows = must(await sb.from('ads').update({ is_active: false }).eq('is_test', true).select('ref'), 'hide test ads')
  console.log(`أُخفيت بطاقات التجربة: ${rows.length}`)
  process.exit(0)
}

const BUCKET = 'ad-photos' // lib/storage.ts
const ADVERTISER = 'إعلان تجربة'
const SUBTITLE = 'بطاقة تجربة: هكذا يظهر إعلانك'
/** العنوان، الصورة، والمساحة: الستّ في «الواجهة الكبيرة» (فتدور في الشريط كذلك) */
const CARDS = [
  ['دهن داخلي أبيض مطفي', 'peinture-interieure'],
  ['باب خشب تونسي بالمسامير', 'porte-traditionnelle'],
  ['جليز تونسي منقوش', 'carrelage-traditionnel'],
  ['دهن واجهات أبيض', 'peinture-facade'],
  ['باب مدخل عصري', 'porte-moderne'],
  ['أرضية بورسلان عصرية', 'carrelage-moderne'],
]

await sb.storage.createBucket(BUCKET, { public: false, fileSizeLimit: 4 * 1024 * 1024, allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'] }) // موجودة؟ الخطأ يُهمَل

const existing = new Set(must(await sb.from('ads').select('title').eq('is_test', true), 'read test ads').map((r) => r.title))
let added = 0
for (const [index, [title, slug]] of CARDS.entries()) {
  if (existing.has(title)) continue
  const file = join('content', 'publicite', `${slug}.webp`)
  if (!existsSync(file)) throw new Error(`الصورة ناقصة: ${file}`)
  const bytes = readFileSync(file)
  const path = `${crypto.randomUUID()}.webp`
  must(await sb.storage.from(BUCKET).upload(path, bytes, { contentType: 'image/webp' }), `upload ${slug}`)
  must(
    await sb.from('ads').insert({
      space_code: 'vitrine',
      advertiser_name: ADVERTISER,
      title,
      subtitle: SUBTITLE,
      // بطاقة التجربة تفتح صفحة «أعلن معنا»: من يضغط يفهم ما هذه المساحة
      link_url: '/publicite',
      storage_path: path,
      mime: 'image/webp',
      size_bytes: bytes.length,
      is_test: true,
      sort: index,
    }),
    `insert ${slug}`
  )
  added++
}
console.log(`بطاقات التجربة: ${added} أُضيفت، ${CARDS.length - added} موجودة من قبل.`)
