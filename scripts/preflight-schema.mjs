// فحص ما قبل النشر على مشروع Supabase يحمل موقعاً آخر — قراءة فقط، لا يكتب شيئاً.
//
//   node scripts/preflight-schema.mjs <ملفّ البيئة>
//
// يقرأ DATABASE_URL و SUPABASE_DB_SCHEMA من ملفّ البيئة، ويقول:
//   · هل المخطّط موجود من قبل، وكم ترحيلاً طُبّق فيه
//   · أيّ أسماء من جداولنا ودوالّنا وأنواعنا موجودة في public هناك (التصادم)
//   · هل اسم سلّة من سلالنا مأخوذ
//   · هل المخطّط معروض على الـAPI (ما أمكن معرفته من القاعدة)
// الجلسة تُفتح «للقراءة فقط»: أيّ كتابة تُرفض من القاعدة نفسها.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import pg from 'pg'
import { SCHEMA_NAME } from './lib/retarget.mjs'

const envFile = process.argv[2] ?? '.env.local'
process.loadEnvFile(envFile)
const schema = (process.env.SUPABASE_DB_SCHEMA ?? '').trim()
const url = process.env.DATABASE_URL ?? ''
if (!SCHEMA_NAME.test(schema) || schema === 'public' || !url) {
  console.error(`${envFile}: DATABASE_URL و SUPABASE_DB_SCHEMA (غير public) مطلوبان.`)
  process.exit(1)
}

const dir = join('supabase', 'migrations')
const sql = readdirSync(dir)
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .map((f) => readFileSync(join(dir, f), 'utf8').replace(/--[^\n]*/g, ''))
  .join('\n')
const names = (re) => [...new Set([...sql.matchAll(re)].map((m) => m[1].toLowerCase()))]
const ours = {
  tables: names(/create\s+table\s+(?:if\s+not\s+exists\s+)?([a-z_][a-z0-9_]*)/gi),
  views: names(/create\s+(?:or\s+replace\s+)?view\s+([a-z_][a-z0-9_]*)/gi),
  types: names(/create\s+type\s+([a-z_][a-z0-9_]*)/gi),
  functions: names(/create\s+(?:or\s+replace\s+)?function\s+([a-z_][a-z0-9_]*)/gi),
}
const BUCKETS = ['citizen-docs', 'material-docs', 'material-photos', 'model-photos', 'offer-photos', 'partner-photos', 'project-docs', 'site-photos'] // lib/storage.ts

const local = /@(127\.0\.0\.1|localhost)[:/]/.test(url)
const client = new pg.Client({ connectionString: url, ssl: local ? false : { rejectUnauthorized: false } })
await client.connect()
try {
  await client.query('set default_transaction_read_only = on')
  const one = async (q, params = []) => (await client.query(q, params)).rows
  const who = (await one('select current_user as u, current_database() as d, version() as v'))[0]
  console.log(`متّصل: ${who.u} @ ${who.d} — ${who.v.split(' ').slice(0, 2).join(' ')}`)

  const exists = (await one('select 1 from information_schema.schemata where schema_name = $1', [schema])).length > 0
  console.log(`المخطّط ${schema}: ${exists ? 'موجود' : 'غير موجود (الاسم حرّ)'}`)
  if (exists) {
    const tracked = (await one('select 1 from information_schema.tables where table_schema = $1 and table_name = $2', [schema, 'schema_migrations'])).length > 0
    if (tracked) console.log(`  ترحيلات مطبَّقة فيه: ${(await one(`select count(*)::int as n from ${schema}.schema_migrations`))[0].n}`)
  }

  const pub = {
    tables: (await one("select tablename as n from pg_tables where schemaname = 'public'")).map((r) => r.n),
    views: (await one("select viewname as n from pg_views where schemaname = 'public'")).map((r) => r.n),
    types: (await one("select t.typname as n from pg_type t where t.typnamespace = 'public'::regnamespace and t.typtype in ('e', 'd')")).map((r) => r.n),
    functions: (await one("select distinct p.proname as n from pg_proc p where p.pronamespace = 'public'::regnamespace")).map((r) => r.n),
  }
  console.log(`public هناك: ${pub.tables.length} جدولاً، ${pub.views.length} عرضاً، ${pub.functions.length} دالّة.`)
  for (const kind of Object.keys(ours)) {
    const all = new Set([...pub.tables, ...pub.views])
    const hit = ours[kind].filter((n) => (kind === 'tables' || kind === 'views' ? all.has(n) : pub[kind].includes(n)))
    console.log(`  أسماء مشتركة (${kind}): ${hit.length ? hit.join(' · ') : 'لا شيء'}`)
  }

  const buckets = (await one('select id from storage.buckets')).map((r) => r.id)
  const taken = BUCKETS.filter((b) => buckets.includes(b))
  console.log(`سلال التخزين هناك: ${buckets.length} — من أسمائنا مأخوذ: ${taken.length ? taken.join(' · ') : 'لا شيء'}`)

  const cfg = await one("select unnest(coalesce(rolconfig, '{}')) as c from pg_roles where rolname = 'authenticator'")
  const inDb = cfg.map((r) => r.c).find((c) => c.startsWith('pgrst.db_schemas='))
  console.log(`إعداد Exposed schemas في القاعدة نفسها: ${inDb ?? 'لا شيء (الإعداد في اللوحة وحدها)'}`)
  console.log(`حسابات auth: ${(await one('select count(*)::int as n from auth.users'))[0].n}`)
} finally {
  await client.end()
}
