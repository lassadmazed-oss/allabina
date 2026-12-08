// يسكّر مخطّط `public` (الموقع القديم) في وجه المفتاح العمومي — أوديت 08/12/2026، كلمة صاحب المشروع
// «ابدا بالأولى، سكّر الجداول القديمة».
//
//   node scripts/close-old-public.mjs <ملفّ البيئة> --out <مجلّد> [--dry]
//   node scripts/close-old-public.mjs <ملفّ البيئة> --rollback <ملفّ rollback.sql>
//
// الموقع القديم تنحّى من 18/11/2026، وجداولو ما تكتبتش من 15/11. المنصّة (v1) ما تقراش منها
// (الخادم يقرا بالمفتاح السرّي في مخطّطها، والمتصفّح ما يكلّمش القاعدة). لكن anon و authenticated
// مازالو يقراو ويكتبو فيها عبر الـAPI (REST وGraphQL): 87 جدول، 8 views، 40 sequence، 16 دالّة،
// وصور `case-photos` عمومية.
//
// ما يعمل، في معاملة وحدة:
//   1. يحفظ الصلاحيات الحاليّة (جداول، أعمدة، sequences، دوالّ، الافتراضية، والـbucket) في
//      <out>/public-acl-before.json، ويكتب <out>/public-acl-rollback.sql اللي يرجّعها كما كانت.
//   2. يسحب من anon و authenticated (والدوالّ من PUBLIC زادة) كلّ صلاحية على أشياء `public`،
//      والصلاحيات الافتراضية متاع postgres في `public`، ويرجّع bucket `case-photos` خاصّ.
//   3. يتثبّت داخل المعاملة إنّو حتّى صلاحية ما بقات؛ وإلّا يتراجع.
// ما يمسّش service_role ولا postgres: البيانات القديمة تبقى، والنسخ الاحتياطية تقراها.
// ما يفسخ حتّى سطر وحتّى تصويرة.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import pg from 'pg'

const args = process.argv.slice(2)
const flag = (name) => {
  const i = args.indexOf(name)
  return i >= 0 ? args[i + 1] : undefined
}
const dry = args.includes('--dry')
const out = flag('--out')
const rollback = flag('--rollback')
const envFile = args.find((a, i) => !a.startsWith('--') && !['--out', '--rollback'].includes(args[i - 1])) ?? '.env.local'
process.loadEnvFile(envFile)

const url = process.env.DATABASE_URL ?? ''
if (!url) {
  console.error(`DATABASE_URL ناقص في ${envFile}.`)
  process.exit(1)
}
const local = /@(127\.0\.0\.1|localhost)[:/]/.test(url)
if (!local && !dry && process.env.ALLOW_REMOTE_MIGRATE !== '1') {
  console.error('القاعدة ليست محلّية. للتطبيق عليها عمداً: ALLOW_REMOTE_MIGRATE=1 — وخذ نسخة احتياطية قبلها.')
  process.exit(1)
}
if (!rollback && !out) {
  console.error('--out <مجلّد> مطلوب: فيه تتكتب الصلاحيات القديمة وملفّ الرجوع.')
  process.exit(1)
}

const ROLES = ['anon', 'authenticated']
const BUCKET = 'case-photos'
const q = (name) => `"${name.replaceAll('"', '""')}"`

/** كلّ ما يقدر anon / authenticated يعملو في public توّا */
const OPEN = `
  select
    (select count(*) from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','v','m','p','f')
       and (has_table_privilege('anon', c.oid, 'select,insert,update,delete,truncate,references,trigger')
         or has_table_privilege('authenticated', c.oid, 'select,insert,update,delete,truncate,references,trigger')
         or has_any_column_privilege('anon', c.oid, 'select,insert,update,references')
         or has_any_column_privilege('authenticated', c.oid, 'select,insert,update,references'))) as relations,
    (select count(*) from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'S'
       and (has_sequence_privilege('anon', c.oid, 'usage,select,update') or has_sequence_privilege('authenticated', c.oid, 'usage,select,update'))) as sequences,
    (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
       and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))) as functions,
    (select count(*) from storage.buckets b where b.id = '${BUCKET}' and b.public) as public_bucket`

async function snapshot(c) {
  const rel = await c.query(`
    select c.relname as name, c.relkind as kind, a.grantee::regrole::text as role, array_agg(a.privilege_type order by a.privilege_type) as privs
      from pg_class c, aclexplode(c.relacl) a
     where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','v','m','p','f','S')
       and a.grantee in ('anon'::regrole, 'authenticated'::regrole)
     group by 1, 2, 3 order by 1, 3`)
  const col = await c.query(`
    select c.relname as name, at.attname as col, a.grantee::regrole::text as role, array_agg(a.privilege_type order by a.privilege_type) as privs
      from pg_class c join pg_attribute at on at.attrelid = c.oid and at.attnum > 0 and not at.attisdropped, aclexplode(at.attacl) a
     where c.relnamespace = 'public'::regnamespace and a.grantee in ('anon'::regrole, 'authenticated'::regrole)
     group by 1, 2, 3 order by 1, 2, 3`)
  const fn = await c.query(`
    select p.proname as name, pg_get_function_identity_arguments(p.oid) as args, p.proacl is null as default_acl,
           coalesce((select array_agg(case when a.grantee = 0 then 'public' else a.grantee::regrole::text end order by 1)
                       from aclexplode(p.proacl) a where a.privilege_type = 'EXECUTE' and (a.grantee = 0 or a.grantee in ('anon'::regrole, 'authenticated'::regrole))), '{}') as roles
      from pg_proc p where p.pronamespace = 'public'::regnamespace order by 1, 2`)
  const def = await c.query(`
    select d.defaclobjtype as type, a.grantee::regrole::text as role, array_agg(a.privilege_type order by a.privilege_type) as privs
      from pg_default_acl d, aclexplode(d.defaclacl) a
     where d.defaclnamespace = 'public'::regnamespace and d.defaclrole = 'postgres'::regrole
       and a.grantee in ('anon'::regrole, 'authenticated'::regrole)
     group by 1, 2 order by 1, 2`)
  const bucket = await c.query(`select public from storage.buckets where id = $1`, [BUCKET])
  return { relations: rel.rows, columns: col.rows, functions: fn.rows, defaults: def.rows, bucketPublic: bucket.rows[0]?.public ?? null }
}

function rollbackSql(s) {
  const lines = ['-- يرجّع صلاحيات public كما كانت قبل close-old-public.mjs', 'begin;']
  for (const r of s.relations) lines.push(`grant ${r.privs.join(', ')} on ${r.kind === 'S' ? 'sequence' : 'table'} public.${q(r.name)} to ${r.role};`)
  for (const r of s.columns) lines.push(`grant ${r.privs.join(', ')} (${q(r.col)}) on table public.${q(r.name)} to ${r.role};`)
  for (const f of s.functions) {
    // proacl فارغ = الافتراضي متاع Postgres، يعني EXECUTE لـPUBLIC
    const roles = f.default_acl ? ['public'] : f.roles
    if (roles.length) lines.push(`grant execute on function public.${q(f.name)}(${f.args}) to ${roles.join(', ')};`)
  }
  const kinds = { r: 'tables', S: 'sequences', f: 'functions', T: 'types', n: 'schemas' }
  for (const d of s.defaults) {
    if (!kinds[d.type]) continue
    lines.push(`alter default privileges for role postgres in schema public grant ${d.privs.join(', ')} on ${kinds[d.type]} to ${d.role};`)
  }
  if (s.bucketPublic) lines.push(`update storage.buckets set public = true where id = '${BUCKET}';`)
  lines.push(`notify pgrst, 'reload schema';`, 'commit;', '')
  return lines.join('\n')
}

const CLOSE = `
  revoke all on all tables in schema public from ${ROLES.join(', ')};
  revoke all on all sequences in schema public from ${ROLES.join(', ')};
  revoke execute on all functions in schema public from public, ${ROLES.join(', ')};
  alter default privileges for role postgres in schema public revoke all on tables from ${ROLES.join(', ')};
  alter default privileges for role postgres in schema public revoke all on sequences from ${ROLES.join(', ')};
  -- PUBLIC يجي من الافتراضي العامّ متاع Postgres: ما يتسحبش لمخطّط وحدو، يتسحب من كلّ دالّة فوق
  alter default privileges for role postgres in schema public revoke execute on functions from ${ROLES.join(', ')};
  update storage.buckets set public = false where id = '${BUCKET}';
`

const client = new pg.Client({ connectionString: url, ssl: local ? false : { rejectUnauthorized: false } })
await client.connect()
try {
  if (rollback) {
    await client.query(readFileSync(rollback, 'utf8'))
    console.log('رجعت الصلاحيات من', rollback, '←', (await client.query(OPEN)).rows[0])
    process.exit(0)
  }

  const before = (await client.query(OPEN)).rows[0]
  console.log('مفتوح توّا لـanon/authenticated:', before)
  const snap = await snapshot(client)
  mkdirSync(out, { recursive: true })
  writeFileSync(join(out, 'public-acl-before.json'), JSON.stringify(snap, null, 2))
  writeFileSync(join(out, 'public-acl-rollback.sql'), rollbackSql(snap))
  console.log(`تحفظت: ${snap.relations.length} صلاحية جدول/view/sequence، ${snap.columns.length} عمود، ${snap.functions.length} دالّة، ${snap.defaults.length} افتراضية ← ${out}`)
  if (dry) {
    console.log('--dry: ما تبدّل شي.')
    process.exit(0)
  }

  await client.query('begin')
  try {
    await client.query(CLOSE)
    const after = (await client.query(OPEN)).rows[0]
    const left = Object.values(after).some((n) => Number(n) > 0)
    if (left) throw new Error(`مازال شي مفتوح بعد السحب: ${JSON.stringify(after)}`)
    await client.query('commit')
    await client.query(`notify pgrst, 'reload schema'`)
    console.log('تسكّر. بعد:', after)
  } catch (error) {
    await client.query('rollback')
    throw error
  }
} finally {
  await client.end()
}
