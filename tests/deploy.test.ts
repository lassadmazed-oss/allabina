import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { EventEmitter } from 'node:events'
import { askHidden } from '../scripts/lib/ask-hidden.mjs'
import { retarget, strayPublic } from '../scripts/lib/retarget.mjs'

/**
 * النشر على مشروع Supabase الذي يحمل الموقع القديم — قرار صاحب المشروع يوم
 * 18/11/2026: «نحبّ السوبابيز هي بيدها، مش جديدة». الموقع القديم يسكن `public`
 * وله ثلاثة جداول بأسمائنا (governorates · housing_requests · financial_profiles)،
 * فمنصّتنا تسكن مخطّطاً خاصّاً بها. هذه الاختبارات تحرس الشيء الوحيد الذي
 * لا يُغتفر: أن يمسّ ترحيلٌ منّا جداول الموقع القديم أو صلاحياته.
 */

const read = (p: string) => readFileSync(p, 'utf8')
const DIR = join('supabase', 'migrations')
const MIGRATIONS = readdirSync(DIR)
  .filter((f) => f.endsWith('.sql'))
  .sort()

describe('الترحيلات تتحوّل إلى مخطّط خاصّ بلا أثر في public', () => {
  it('كلّ ترحيل يتحوّل، ولا تبقى فيه كلمة public إلّا اسم الدور', () => {
    expect(MIGRATIONS.length).toBeGreaterThanOrEqual(16)
    for (const file of MIGRATIONS) {
      const out = retarget(read(join(DIR, file)), 'v1', file)
      expect(strayPublic(out), file).toEqual([])
      expect(out, file).not.toMatch(/\bschema\s+public\b/i)
    }
  })

  it('سحب الصلاحيات «in schema public» يصير على مخطّطنا: الموقع القديم لا يُقطع عنه شيء', () => {
    const out = retarget('revoke all on all tables in schema public from anon, authenticated;', 'v1')
    expect(out).toBe('revoke all on all tables in schema v1 from anon, authenticated;')
    // الدور PUBLIC ليس المخطّط: يبقى كما هو
    expect(retarget('revoke execute on all functions in schema public from public, anon;', 'v1')).toBe(
      'revoke execute on all functions in schema v1 from public, anon;'
    )
  })

  it('ترحيلٌ يسمّي public صراحةً يُرفض قبل أن يُطبَّق', () => {
    expect(() => retarget('alter table public.governorates add column x int;', 'v1')).toThrow(/public/)
    expect(() => retarget('create function f() returns int language sql set search_path = public as $$ select 1 $$;', 'v1')).toThrow(/public/)
    // في تعليق أو نصّ: لا يُنفَّذ، فلا يُرفض
    expect(() => retarget("-- كان في public\nselect 'public';", 'v1')).not.toThrow()
  })

  it('اسم المخطّط: حروف صغيرة وأرقام، وليس public', () => {
    for (const bad of ['public', 'V1', 'v1; drop', '1v', '']) expect(() => retarget('select 1;', bad), bad).toThrow()
  })

  it('لا ترحيل يعلّق شيئاً على حسابات Auth المشتركة ولا على التخزين', () => {
    for (const file of MIGRATIONS) {
      const sql = read(join(DIR, file)).replace(/--[^\n]*/g, '')
      // مرجع (FK) إلى auth.users مسموح؛ trigger عليه يشتغل مع حسابات الموقع القديم أيضاً
      expect(sql, file).not.toMatch(/\bon\s+auth\./i)
      expect(sql, file).not.toMatch(/\bstorage\./i)
    }
  })

  it('السكربت يتراجع عن أيّ ملفّ بدّل شيئاً في public، ولا يمنح المخطّط إلّا لدور الخادم', () => {
    const script = read('scripts/migrate-schema.mjs')
    expect(script).toContain('if (after !== before) throw new Error')
    expect(script).toContain('set local search_path to ${schema}, extensions')
    expect(script).toContain('grant usage on schema ${schema} to service_role;')
    expect(script).toContain('revoke all on schema ${schema} from anon, authenticated;')
    expect(script).not.toMatch(/grant[^;]*\bto\s+(anon|authenticated)/i)
    expect(script).toContain("process.env.ALLOW_REMOTE_MIGRATE !== '1'")
  })
})

describe('المخطّط يُقرأ من البيئة في كلّ مكان', () => {
  it('عميل الخادم: SUPABASE_DB_SCHEMA، و public افتراضاً', () => {
    const src = read('lib/supabase.ts')
    expect(src).toContain("process.env.SUPABASE_DB_SCHEMA?.trim() || 'public'")
    expect(src).toContain("db: { schema: dbSchema() as 'public' }")
    // عميل التوثيق لا يقرأ جداول: لا مخطّط له
    expect(src.slice(src.indexOf('export async function authClient'))).not.toContain('schema')
  })

  it('السكربتات كلّها تمرّ بنفس الخيارات', () => {
    for (const file of ['seed-demo.mjs', 'seed-models.mjs', 'check-access.mjs', 'create-admin.mjs']) {
      const src = read(join('scripts', file))
      expect(src, file).toContain('clientOptions()')
      expect(src, file).not.toMatch(/createClient\([^)]*SECRET_KEY,\s*\{\s*auth:/)
    }
  })

  it('حساب مسجَّل من قبل (الموقع القديم) يُؤخذ كما هو: لا كلمة سرّ تُبدَّل ولا حساب يُمحى', () => {
    const admin = read('scripts/create-admin.mjs')
    expect(admin).toContain('const existing = await findAuthUser(sb, email)')
    expect(admin).toMatch(/if \(existing\) await sb\.from\('users'\)\.delete\(\)\.eq\('id', id\)\s+else await sb\.auth\.admin\.deleteUser\(id\)/)
    expect(admin).not.toMatch(/updateUserById/)
    expect(read('scripts/lib/auth-user.mjs')).not.toMatch(/updateUserById|deleteUser/)
  })
})

describe('كلمة سرّ جديدة لموظّف (scripts/set-password.mjs)', () => {
  const src = readFileSync('scripts/set-password.mjs', 'utf8')

  it('الكلمة تُكتب باليد في الطرفية: لا من سطر الأوامر ولا من متغيّر بيئة', () => {
    expect(src).toMatch(/process\.stdin\.isTTY/)
    expect(src).toMatch(/askHidden\(/)
    expect(readFileSync('scripts/lib/ask-hidden.mjs', 'utf8')).toMatch(/setRawMode\(true\)/)
    expect(src).not.toMatch(/process\.env\.[A-Z_]*PASSWORD/)
    // سطر الأوامر: البريد وملفّ البيئة وحدهما
    expect(src).toMatch(/const \[email, envFile = '\.env\.local'\] = process\.argv\.slice\(2\)/)
  })

  it('حساب موظّف في هذه المنصّة وحده، والفحص قبل التبديل', () => {
    expect(src).toMatch(/profile\.kind !== 'staff'/)
    expect(src.indexOf("profile.kind !== 'staff'")).toBeLessThan(src.indexOf('updateUserById'))
    expect(src).toMatch(/clientOptions\(\)/)
  })
})

describe('السطر المخفيّ (scripts/lib/ask-hidden.mjs)', () => {
  // طرفية مزيّفة: نبعث لها الضغطات ونقرأ ما كُتب على الشاشة
  const terminal = () => {
    const stdin = Object.assign(new EventEmitter(), { raw: false, setRawMode(v: boolean) { this.raw = v }, resume() {}, pause() {}, setEncoding() {} })
    const shown: string[] = []
    return { stdin, shown, stdout: { write: (s: string) => shown.push(s) } }
  }
  const type = async (keys: string[]) => {
    const t = terminal()
    const answer = askHidden('؟ ', t.stdin as never, t.stdout as never)
    for (const k of keys) t.stdin.emit('data', k)
    return { value: await answer, ...t }
  }
  const ENTER = String.fromCharCode(13)
  const BACKSPACE = String.fromCharCode(127)
  const CTRL_H = String.fromCharCode(8)
  const CTRL_C = String.fromCharCode(3)
  const ESC = String.fromCharCode(27)
  const NEWLINE = String.fromCharCode(10)

  it('الحروف لا تُطبع، و Enter ينهي السطر', async () => {
    const r = await type(['a', 'b', 'ç', 'ك', '9', ENTER])
    expect(r.value).toBe('abçك9')
    expect(r.shown.join('')).toBe('؟ ' + NEWLINE)
    expect(r.stdin.raw).toBe(false)
    expect(r.stdin.listenerCount('data')).toBe(0)
  })

  it('Backspace يمحو، واللصق دفعةً واحدة يُقبل، والأسهم تُهمَل', async () => {
    expect((await type(['a', 'b', 'x', BACKSPACE, CTRL_H, 'c', ENTER])).value).toBe('ac')
    expect((await type(['motdepasse-colle', ENTER])).value).toBe('motdepasse-colle')
    expect((await type(['a', ESC + '[A', ESC + '[D', 'b', ENTER])).value).toBe('ab')
    expect((await type(['abc' + ENTER + 'def'])).value).toBe('abc')
  })

  it('Ctrl+C يلغي: null، لا نصّ ناقص', async () => {
    expect((await type(['a', 'b', CTRL_C])).value).toBeNull()
  })
})
