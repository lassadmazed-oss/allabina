// ترحيلات المنصّة داخل مخطّط (schema) خاصّ بها — لمشروع Supabase يحمل منصّة
// أخرى في `public` (الموقع القديم، وله ثلاثة جداول بنفس أسمائنا).
//
//   node scripts/migrate-schema.mjs <ملفّ البيئة> [--dry]
//
// يقرأ من ملفّ البيئة:
//   DATABASE_URL         اتّصال Postgres (المباشر، أو الـpooler في وضع session)
//   SUPABASE_DB_SCHEMA   اسم المخطّط — غير public (لـpublic: npm run db:migrate)
//
// ما يفعله، ولا شيء غيره:
//   1. ينشئ المخطّط إن لم يوجد، وجدولاً فيه يحفظ ما طُبّق (schema_migrations).
//   2. يطبّق كلّ ملفّ من supabase/migrations لم يُطبَّق بعد، كلٌّ في معاملة،
//      ومسار البحث مقصور على المخطّط: لا اسم يقع على جدول من `public`.
//   3. يعطي المخطّط لدور الخادم وحده (service_role). anon و authenticated
//      لا يدخلانه أصلاً.
// لا يلمس `public` ولا auth ولا storage. والرجوع عنه: drop schema <الاسم> cascade.
//
// بعده مرّة واحدة، من لوحة Supabase: Project Settings ← Data API ←
// Exposed schemas ← أضف اسم المخطّط. بدونها الموقع لا يرى جداوله.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import pg from 'pg'
import { SCHEMA_NAME, retarget } from './lib/retarget.mjs'

const args = process.argv.slice(2)
const dry = args.includes('--dry')
const envFile = args.find((a) => !a.startsWith('--')) ?? '.env.local'
process.loadEnvFile(envFile)

const schema = (process.env.SUPABASE_DB_SCHEMA ?? '').trim()
const url = process.env.DATABASE_URL ?? ''
if (!SCHEMA_NAME.test(schema) || schema === 'public') {
  console.error('SUPABASE_DB_SCHEMA: اسم مخطّط خاصّ مطلوب (مثلاً v1). لـpublic استعمل npm run db:migrate.')
  process.exit(1)
}
if (!url) {
  console.error(`DATABASE_URL ناقص في ${envFile}.`)
  process.exit(1)
}
const local = /@(127\.0\.0\.1|localhost)[:/]/.test(url)
if (!local && !dry && process.env.ALLOW_REMOTE_MIGRATE !== '1') {
  console.error('القاعدة ليست محلّية. للتطبيق عليها عمداً: ALLOW_REMOTE_MIGRATE=1 — وخذ نسخة احتياطية قبلها.')
  process.exit(1)
}

const dir = join('supabase', 'migrations')
const files = readdirSync(dir)
  .filter((f) => /^\d{14}_.+\.sql$/.test(f))
  .sort()

/** بصمة `public`: كلّ جدول ودالّة وصلاحية فيه. تتبدّل؟ نتراجع قبل التثبيت. */
const FINGERPRINT = `
  select md5(coalesce(string_agg(x, '|' order by x), '')) as print from (
    select 'R:' || c.relname::text || ':' || c.relkind::text || ':' || coalesce(c.relacl::text, '') as x
      from pg_class c where c.relnamespace = 'public'::regnamespace
    union all
    -- أنواع الوسائط بأرقامها: كتابتها بالأسماء تتبدّل مع مسار البحث
    select 'F:' || p.proname::text || ':' || p.proargtypes::text || ':' || coalesce(p.proacl::text, '')
      from pg_proc p where p.pronamespace = 'public'::regnamespace
    union all
    select 'D:' || d.defaclrole::text || ':' || d.defaclobjtype::text || ':' || coalesce(d.defaclacl::text, '')
      from pg_default_acl d where d.defaclnamespace = 'public'::regnamespace
    union all
    select 'N:' || coalesce(n.nspacl::text, '') from pg_namespace n where n.nspname = 'public'
  ) s`

const client = new pg.Client({ connectionString: url, ssl: local ? false : { rejectUnauthorized: false } })
await client.connect()

try {
  const { rows: found } = await client.query('select 1 from information_schema.schemata where schema_name = $1', [schema])
  let applied = new Set()
  if (found.length > 0) {
    const { rows: table } = await client.query('select 1 from information_schema.tables where table_schema = $1 and table_name = $2', [schema, 'schema_migrations'])
    if (table.length > 0) {
      const { rows } = await client.query(`select version from ${schema}.schema_migrations`)
      applied = new Set(rows.map((r) => r.version))
    }
  }
  const pending = files.filter((f) => !applied.has(f.slice(0, 14)))
  console.log(`المخطّط ${schema}: ${applied.size} مطبَّق، ${pending.length} في الانتظار.`)
  if (dry) {
    for (const f of pending) console.log('  ·', f)
    process.exit(0)
  }

  await client.query(`create schema if not exists ${schema}`)
  await client.query(
    `create table if not exists ${schema}.schema_migrations (version text primary key, name text not null, applied_at timestamptz not null default now())`
  )

  // كلّ الملفّات تُحوَّل وتُفحص قبل أن يُطبَّق أوّلها
  const prepared = pending.map((file) => [file, retarget(readFileSync(join(dir, file), 'utf8'), schema, file)])
  const before = (await client.query(FINGERPRINT)).rows[0].print

  for (const [file, sql] of prepared) {
    await client.query('begin')
    try {
      // extensions: دوالّ الإضافات. public خارج المسار عمداً — اسم ناقص يُخطئ هنا، ولا يقع على جدول الموقع القديم
      await client.query(`set local search_path to ${schema}, extensions`)
      await client.query(sql)
      await client.query(`insert into ${schema}.schema_migrations (version, name) values ($1, $2)`, [file.slice(0, 14), file])
      const after = (await client.query(FINGERPRINT)).rows[0].print
      if (after !== before) throw new Error('الملفّ بدّل شيئاً في public (جدول، دالّة أو صلاحية) — تراجعنا عنه.')
      await client.query('commit')
      console.log('  +', file)
    } catch (error) {
      await client.query('rollback')
      throw new Error(`${file}: ${error.message}`)
    }
  }

  // الخادم وحده يدخل المخطّط. RLS مفعَّل بلا سياسات كما في public: حزام ثانٍ.
  await client.query(`
    grant usage on schema ${schema} to service_role;
    grant all on all tables in schema ${schema} to service_role;
    grant all on all sequences in schema ${schema} to service_role;
    grant execute on all functions in schema ${schema} to service_role;
    alter default privileges in schema ${schema} grant all on tables to service_role;
    alter default privileges in schema ${schema} grant all on sequences to service_role;
    alter default privileges in schema ${schema} grant execute on functions to service_role;
    revoke all on schema ${schema} from anon, authenticated;
  `)
  await client.query(`notify pgrst, 'reload schema'`)
  console.log('انتهى. إن كانت هذه أوّل مرّة: أضف المخطّط إلى Exposed schemas في لوحة Supabase.')
} finally {
  await client.end()
}
