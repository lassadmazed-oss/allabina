// ترحيلة قبل كودها (النشر التلقائي، 08/12/2026، Saif: «Set up auto-deploy»). بناية الإنتاج على Vercel توقف كان
// فمّا ملفّ في supabase/migrations ما تطبّقش على القاعدة: لا النشر التلقائي (scripts/release-ci.mjs) لا النشر اليدوي
// يحطّو في الموقع كود يستنّى جدول ولّا عمود مازال ما كانش. يقرا القاعدة برك (schema_migrations متاع
// scripts/migrate-schema.mjs)؛ الترحيلة تتطبّق باليد، بنسخة احتياطية قبل، ومن بعد نعاودو النشر.
//
// يخدم في `npm run build` كي VERCEL_ENV=production برك: البناية المحلّية والـpreview ما يمسّهمش.
// كي ما ينجمش يقرا القاعدة، يوقف زادة (ثلاث محاولات قبل).
// باب الطوارئ (نشر يدوي، بعلم صاحب المشروع): vercel deploy … --build-env SKIP_MIGRATION_CHECK=1
import { readdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

/** ترحيلات المستودع اللي موش في القاعدة (الرقم = أوّل 14 حرف من اسم الملفّ، كيما migrate-schema.mjs) */
export function pendingMigrations(files, applied) {
  const done = new Set(applied)
  return files.filter((file) => file.endsWith('.sql') && !done.has(file.slice(0, 14))).sort()
}

/** 'skip' موش بناية إنتاج · 'bypass' باب الطوارئ · 'check' */
export function checkMode(env) {
  if (env.VERCEL_ENV !== 'production') return 'skip'
  if (env.SKIP_MIGRATION_CHECK === '1') return 'bypass'
  return 'check'
}

async function appliedVersions(env) {
  const { createClient } = await import('@supabase/supabase-js')
  const schema = (env.SUPABASE_DB_SCHEMA ?? '').trim() || 'public'
  const client = createClient(env.SUPABASE_URL ?? '', env.SUPABASE_SECRET_KEY ?? '', {
    db: { schema },
    auth: { persistSession: false, autoRefreshToken: false },
  })
  let failure = ''
  for (let attempt = 1; attempt <= 3; attempt++) {
    const { data, error } = await client.from('schema_migrations').select('version').order('version')
    if (!error && data) return data.map((row) => row.version)
    failure = error?.message ?? 'بلا جواب'
    await new Promise((resolve) => setTimeout(resolve, 2000 * attempt))
  }
  throw new Error(`ما نجمتش نقرا ${schema}.schema_migrations: ${failure}`)
}

async function main() {
  const mode = checkMode(process.env)
  if (mode === 'skip') return
  if (mode === 'bypass') return console.warn('[check-migrations] SKIP_MIGRATION_CHECK=1: فحص الترحيلات تفات (باب الطوارئ)')
  const files = readdirSync('supabase/migrations').filter((file) => file.endsWith('.sql'))
  const pending = pendingMigrations(files, await appliedVersions(process.env))
  if (pending.length) {
    console.error(`[check-migrations] ترحيلات ما تطبّقتش على القاعدة: ${pending.join('، ')}`)
    console.error('[check-migrations] طبّقها باليد (نسخة احتياطية قبل، scripts/migrate-schema.mjs)، ومن بعد عاود النشر. الموقع ما تبدّلش.')
    process.exitCode = 1
    return
  }
  console.log(`[check-migrations] ${files.length} ترحيلة، الكلّ مطبّق على القاعدة`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(`[check-migrations] ${error.message} — البناية وقفت، الموقع ما تبدّلش.`)
    process.exitCode = 1
  })
}
