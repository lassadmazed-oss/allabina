// نماذج المساكن — يحمّل ما في content/modeles (النصوص من models.json والصور من مجلّد كلّ نموذج)
// إلى القاعدة وسلّة الصور:
//   npm run seed:models
//   ONLY_MODELS=slug1,slug2 npm run seed:models   (هذوما برك)
//
// يُعاد تشغيله بلا تكرار: النموذج الموجود (برمزه) تُحدَّث نصوصه ولا تُمسّ حالته، والصورة
// الموجودة من نفس النوع تُترك. النماذج الجديدة تدخل «منشورة» على القاعدة المحلّية، و«مسودّة»
// على غيرها: النشر هناك قرار يُؤخذ من اللوحة — أو يُطلب صراحةً بـ PUBLISH_MODELS=1
// (يوم التبديل 18/11: صاحب المشروع قال «بدّل»، والموقع يُفتح بما رآه على حاسوبه).
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { clientOptions } from './lib/auth-user.mjs'

// ملفّ البيئة: .env.local افتراضاً، أو ما يُعطى (npm run seed:models -- .env.production.local)
process.loadEnvFile(process.argv[2] ?? '.env.local')
const url = process.env.SUPABASE_URL ?? ''
const local = /127\.0\.0\.1|localhost/.test(url)
if (!local && process.env.ALLOW_REMOTE_SEED !== '1') {
  console.error('القاعدة ليست محلّية. للتحميل عليها عمداً: ALLOW_REMOTE_SEED=1 (النماذج تدخل مسودّات؛ منشورةً مع PUBLISH_MODELS=1).')
  process.exit(1)
}

const sb = createClient(url, process.env.SUPABASE_SECRET_KEY, clientOptions())
const must = ({ data, error }, what) => {
  if (error) throw new Error(`${what}: ${error.message}`)
  return data
}

const BUCKET = 'model-photos' // lib/storage.ts
const KINDS = ['exterior', 'plan3d', 'plan2d', 'interior']
const root = join('content', 'modeles')
// ONLY_MODELS=slug1,slug2 يحمّل هذوما برك: النماذج القديمة على الموقع ما تتمسّش (نصوصها ربّما تبدّلت من اللوحة)
const only = (process.env.ONLY_MODELS ?? '').split(',').map((s) => s.trim()).filter(Boolean)
const all = JSON.parse(readFileSync(join(root, 'models.json'), 'utf8'))
const unknown = only.filter((s) => !all.some((m) => m.slug === s))
if (unknown.length) {
  console.error(`ONLY_MODELS: نماذج موش في models.json: ${unknown.join(', ')}`)
  process.exit(1)
}
const models = only.length ? all.filter((m) => only.includes(m.slug)) : all

await sb.storage.createBucket(BUCKET, { public: false, fileSizeLimit: 5 * 1024 * 1024, allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'] }) // موجودة؟ الخطأ يُهمَل

for (const model of models) {
  const existing = must(await sb.from('house_models').select('id, status').eq('slug', model.slug).maybeSingle(), `find ${model.slug}`)
  let id = existing?.id
  if (existing) {
    must(await sb.from('house_models').update(model).eq('id', id), `update ${model.slug}`)
  } else {
    const status = local || process.env.PUBLISH_MODELS === '1' ? 'published' : 'draft'
    id = must(
      await sb
        .from('house_models')
        .insert({ ...model, status, published_at: status === 'published' ? new Date().toISOString() : null })
        .select('id')
        .single(),
      `insert ${model.slug}`
    ).id
  }

  const have = new Set(must(await sb.from('house_model_images').select('kind').eq('model_id', id), `images ${model.slug}`).map((i) => i.kind))
  let added = 0
  for (const [index, kind] of KINDS.entries()) {
    const file = join(root, model.slug, `${kind}.webp`)
    if (have.has(kind) || !existsSync(file)) continue
    const bytes = readFileSync(file)
    const path = `${crypto.randomUUID()}.webp`
    must(await sb.storage.from(BUCKET).upload(path, bytes, { contentType: 'image/webp' }), `upload ${model.slug}/${kind}`)
    must(
      await sb.from('house_model_images').insert({ model_id: id, kind, storage_path: path, mime: 'image/webp', size_bytes: bytes.length, sort: (index + 1) * 10 }),
      `image row ${model.slug}/${kind}`
    )
    added++
  }
  console.log(`${existing ? '=' : '+'} ${model.slug} — ${added} صورة جديدة`)
}
console.log('\nتمّ.')
