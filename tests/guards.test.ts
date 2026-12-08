import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DOOR_HOME } from '@/lib/admin-doors'

vi.mock('server-only', () => ({}))

/**
 * حُرّاس على الملفّات نفسها — كرّاس الشروط §10.3.
 * يفحصون ما لا تُظهره شاشة: جدولٌ بلا RLS، مفتاحٌ سرّي في المتصفّح،
 * مزوّدٌ يكتب باسم غيره.
 */

const walk = (dir: string, out: string[] = []): string[] => {
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry === '.next' || entry === '.git') continue
    const p = join(dir, entry)
    if (statSync(p).isDirectory()) walk(p, out)
    else out.push(p.replace(/\\/g, '/'))
  }
  return out
}

const MIGRATIONS = readdirSync('supabase/migrations')
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .map((f) => ({ name: f, sql: readFileSync(join('supabase/migrations', f), 'utf8') }))
const ALL_SQL = MIGRATIONS.map((m) => m.sql).join('\n')

describe('القاعدة مغلقة افتراضياً', () => {
  it('كلّ جدول عليه RLS — جدولٌ بلاه يُقرأ بالمفتاح العمومي', () => {
    const tables = [...ALL_SQL.matchAll(/create table (?:if not exists )?([a-z_]+)/g)].map((m) => m[1])
    expect(tables.length).toBeGreaterThan(15)
    for (const table of tables) {
      expect(ALL_SQL.includes(`alter table ${table} enable row level security`), `جدول بلا RLS: ${table}`).toBe(true)
    }
  })

  it('لا سياسة RLS مفتوحة للعموم: الوصول من الخادم وحده', () => {
    expect(ALL_SQL).not.toMatch(/create policy/i)
  })

  it('كلّ ترحيل فيه دالّة يسحب تنفيذها من المفتاح العمومي', () => {
    for (const { name, sql } of MIGRATIONS) {
      if (!/create (or replace )?function/i.test(sql)) continue
      expect(
        /revoke execute on all functions in schema public from public, anon, authenticated/.test(sql),
        `${name}: دالّة بلا revoke`
      ).toBe(true)
    }
  })

  it('صلاحيات الجداول مسحوبة من المفتاح العمومي — قفلٌ ثانٍ لو أُطفئ RLS خطأً', () => {
    expect(ALL_SQL).toMatch(/revoke all on all tables in schema public from anon, authenticated/)
    expect(ALL_SQL).toMatch(/alter default privileges in schema public revoke all on tables from anon, authenticated/)
  })

  it('النظرات تُقرأ بصلاحيات القارئ (security_invoker)', () => {
    const views = [...ALL_SQL.matchAll(/create view ([a-z_]+)\s+(with \(security_invoker = true\))?/g)]
    expect(views.length).toBeGreaterThan(0)
    for (const v of views) expect(v[2], `نظرة بلا security_invoker: ${v[1]}`).toBeTruthy()
  })
})

describe('تاريخ الأسعار محروس في القاعدة (§3.5)', () => {
  it('لا حذف لسعر، ولا تبديل لأرقام سعرٍ اتُّخذ فيه قرار', () => {
    expect(ALL_SQL).toMatch(/material_prices: no delete/)
    expect(ALL_SQL).toMatch(/a decided price is immutable/)
    expect(ALL_SQL).toMatch(/before update or delete on material_prices/)
  })

  it('مرجعي واحد لكلّ (مادّة، منطقة)، وهو دائماً سعر متثبَّت منه', () => {
    expect(ALL_SQL).toMatch(/create unique index material_prices_one_reference[\s\S]*?where is_reference/)
    expect(ALL_SQL).toMatch(/not is_reference or \(price_type = 'verifie' and status = 'validated'\)/)
  })

  it('سجلّ التدقيق يُكتب ولا يُعدَّل', () => {
    expect(ALL_SQL).toMatch(/before update or delete on audit_logs/)
  })

  it('لا شفرة تحذف من جدول الأسعار', () => {
    for (const f of walk('lib').concat(walk('app'))) {
      const src = readFileSync(f, 'utf8')
      expect(/from\('material_prices'\)[\s\S]{0,80}\.delete\(/.test(src), `${f} يحذف سعراً`).toBe(false)
    }
  })
})

describe('المفاتيح والفضاءات', () => {
  const sources = [...walk('app'), ...walk('lib'), ...walk('components')].filter((f) => /\.tsx?$/.test(f))

  it('لا مفتاح قاعدة في متغيّر NEXT_PUBLIC', () => {
    for (const f of [...sources, 'middleware.ts', '.env.example']) {
      expect(readFileSync(f, 'utf8'), f).not.toMatch(/NEXT_PUBLIC_SUPABASE/)
    }
  })

  it('لا مكوّن متصفّح يستورد عميل القاعدة أو الجلسة', () => {
    for (const f of sources) {
      const src = readFileSync(f, 'utf8')
      if (!/^['"]use client['"]/m.test(src)) continue
      expect(src, f).not.toMatch(/from '@\/lib\/(supabase|auth|audit|queries)'/)
    }
  })

  it('عميل القاعدة وقراءة الجلسة server-only', () => {
    for (const f of ['lib/supabase.ts', 'lib/auth.ts', 'lib/audit.ts', 'lib/queries.ts']) {
      expect(readFileSync(f, 'utf8'), f).toMatch(/^import 'server-only'/m)
    }
  })

  it('فضاء المزوّد: معرّف الشركة من الجلسة، لا من النموذج', () => {
    // الشفرة وحدها: التعليق الذي يشرح القاعدة يذكر is_reference بطبعه
    const portal = readFileSync('lib/actions/portal.ts', 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '')
    expect(portal).not.toMatch(/str\(form, 'supplier_id'\)|form\.get\('supplier_id'\)/)
    expect(portal).not.toMatch(/is_reference/)
    expect(portal).not.toMatch(/set_reference_price|decide_supplier_price|set_indicative_price/)
  })

  it('صفحات المزوّد لا تقرأ السعر المرجعي ولا عروض غيره', () => {
    for (const f of sources.filter((p) => p.includes('/fournisseur/'))) {
      const src = readFileSync(f, 'utf8')
      expect(src, f).not.toMatch(/is_reference|material_overview|reference_amount/)
      // كلّ قراءة أسعار في فضاء المزوّد مقيَّدة بشركته
      for (const m of src.matchAll(/from\('material_prices'\)([\s\S]{0,400}?)(?:order|limit|\n\s*\n)/g)) {
        expect(m[1], f).toMatch(/\.eq\('supplier_id', session\.supplierId\)/)
      }
    }
  })

  it('لا مفتاح سرّي مكتوب في ملفّ يُرفع', () => {
    // ملفّات البيئة (.env · .env.local · .env.production.local …) لا تُرفع: لا إلى المستودع ولا إلى Vercel.
    // .env.example وحده يُرفع، فيُفحص مع الباقي.
    const isEnvFile = (f: string) => /(^|\/)\.env(\.(?!example$)[^/]+)?$/.test(f)
    for (const ignore of ['.gitignore', '.vercelignore']) {
      const rules = readFileSync(ignore, 'utf8').split(/\r?\n/)
      for (const rule of ['.env', '.env.*', '!.env.example']) expect(rules, `${ignore}: ${rule}`).toContain(rule)
    }
    const tracked = walk('.').filter((f) => !isEnvFile(f))
    for (const f of tracked) {
      if (/\.(png|jpg|jpeg|webp|gif|ico|woff2?|mp4|webm|mov|pdf|zip|xlsx|docx)$/i.test(f) || f.endsWith('package-lock.json')) continue
      // نتيجة الفحص وحدها تُعرض عند الفشل، لا محتوى الملفّ: الحارس لا يطبع المفتاح الذي وجده
      expect(/sb_secret_[A-Za-z0-9]{8,}/.test(readFileSync(f, 'utf8')), f).toBe(false)
    }
  }, 60_000) // يقرا كلّ ملفّات المستودع: 5 ثواني ما تكفيش كي يخدمو أربعة وكلاء على نفس الجهاز (V4، 07/12/2026)
})

describe('القائمة لا تعرض رابطاً ميّتاً', () => {
  it('كلّ رابط في قائمة الإدارة والمزوّد له صفحة', () => {
    const pages = walk('app').filter((f) => f.endsWith('/page.tsx'))
    const hasPage = (segment: string, area: string) =>
      pages.some((p) => p.replace(/\/\([^)]+\)/g, '').endsWith(`/${area}${segment}/page.tsx`))

    // القائمة في lib/admin-nav.ts، والأبواب الخمسة وصفحاتها في lib/admin-doors.ts (V3، 02/12/2026)
    const admin = readFileSync('app/[locale]/admin/layout.tsx', 'utf8') + readFileSync('lib/admin-nav.ts', 'utf8')
    for (const home of Object.values(DOOR_HOME)) if (home) expect(hasPage(home, 'admin'), `admin${home}`).toBe(true)
    const adminLinks = [...admin.matchAll(/`\$\{base\}(\/[a-z-]+)`/g)].map((m) => m[1])
    expect(adminLinks.length).toBeGreaterThan(4)
    for (const link of adminLinks) expect(hasPage(link, 'admin'), `admin${link}`).toBe(true)

    // الأبواب الخمسة وصفحاتها التابعة في lib/esp-partenaire.ts (P1–P5، 07/12/2026)
    const supplier = readFileSync('app/[locale]/fournisseur/(portal)/layout.tsx', 'utf8') + readFileSync('lib/esp-partenaire.ts', 'utf8')
    const supplierLinks = [...supplier.matchAll(/`\$\{base\}(\/[a-z-]+)`/g)].map((m) => m[1])
    expect(supplierLinks.length).toBeGreaterThan(1)
    for (const link of supplierLinks) expect(hasPage(link, 'fournisseur'), `fournisseur${link}`).toBe(true)
  })
})

describe('الدخول السريع بحسابات التجربة لا يخرج من جهاز التطوير', () => {
  afterEach(() => vi.unstubAllEnvs())

  const local = () => {
    vi.stubEnv('NODE_ENV', 'development')
    vi.stubEnv('DEMO_PASSWORD', 'x'.repeat(12))
    vi.stubEnv('SUPABASE_URL', 'http://127.0.0.1:56331')
  }

  it('يشتغل على حاسوب التطوير: وضع التطوير + قاعدة محلّية + طلب على localhost', async () => {
    const { devLoginEnabled } = await import('@/lib/dev-login')
    local()
    expect(devLoginEnabled('localhost:3300')).toBe(true)
    expect(devLoginEnabled('127.0.0.1:3300')).toBe(true)
  })

  it('كلّ قفل وحده يكفي ليُطفئه', async () => {
    const { devLoginEnabled } = await import('@/lib/dev-login')
    // الموقع المنشور: Vercel و next build يضعان NODE_ENV = production
    local()
    vi.stubEnv('NODE_ENV', 'production')
    expect(devLoginEnabled('localhost:3300')).toBe(false)
    // قاعدة مستضافة، ولو في وضع التطوير
    local()
    vi.stubEnv('SUPABASE_URL', 'https://abcdefghijklmnop.supabase.co')
    expect(devLoginEnabled('localhost:3300')).toBe(false)
    // جهاز آخر على الشبكة، أو اسم نطاق
    local()
    expect(devLoginEnabled('192.168.1.20:3300')).toBe(false)
    expect(devLoginEnabled('localhost.evil.example')).toBe(false)
    expect(devLoginEnabled(null)).toBe(false)
    // بلا كلمة سرّ التجربة
    local()
    vi.stubEnv('DEMO_PASSWORD', '')
    expect(devLoginEnabled('localhost:3300')).toBe(false)
  })

  it('العملية تفحص الأقفال قبل أيّ دخول، وكلمة السرّ لا تُكتب في مكوّن', () => {
    const actions = readFileSync('lib/actions/auth.ts', 'utf8')
    const body = actions.slice(actions.indexOf('export async function devLoginAction'))
    expect(body.indexOf('devLoginEnabled(')).toBeGreaterThan(-1)
    expect(body.indexOf('devLoginEnabled(')).toBeLessThan(body.indexOf('signInWithPassword'))
    for (const f of [...walk('app'), ...walk('components')]) {
      expect(/DEMO_PASSWORD/.test(readFileSync(f, 'utf8')), f).toBe(false)
    }
    // الصفحة لا تعرض الأزرار إلّا بنفس الفحص
    expect(readFileSync('app/[locale]/connexion/page.tsx', 'utf8')).toMatch(/devLoginEnabled\(\(await headers\(\)\)\.get\('host'\)\) \? <DevLogin/)
  })
})

describe('من هو داخلٌ لا يُرمى إلى فضائه بلا كلمة', () => {
  it('صفحات الدخول والتسجيل تعرض الحساب الحالي والخروج', () => {
    // «سجّل شركتك» ما عادش يطلب الخروج (الحساب الواحد، 26/11/2026): الشركة تتربط بنفس الحساب — tests/compte-unique.test.ts
    for (const f of ['app/[locale]/connexion/page.tsx', 'app/[locale]/citoyen/inscription/page.tsx']) {
      const src = readFileSync(f, 'utf8')
      // الدخول في شكل التصميم (07/12/2026): AlreadyInDs، بنفس الكلام ونفس الخروج
      expect(src, f).toMatch(/<AlreadyIn(Ds)? /)
      expect(src, f).not.toMatch(/redirect\(homeOf\(/)
    }
    const ds = readFileSync('components/ds/auth/AlreadyInDs.tsx', 'utf8')
    expect(ds).toContain('<form action={logoutAction}')
    expect(ds).toContain('{t.auth.switchAccount}')
  })

  it('الخروج لا يرسل إلّا إلى صفحة من صفحاتنا الثلاث', () => {
    const actions = readFileSync('lib/actions/auth.ts', 'utf8')
    expect(actions).toMatch(/AFTER_LOGOUT\.includes\(back\) \? back : 'connexion'/)
  })
})
