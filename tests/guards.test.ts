import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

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
    const tracked = walk('.').filter((f) => !f.includes('/.env.local') && !f.startsWith('.env.local'))
    for (const f of tracked) {
      if (/\.(png|jpg|ico|woff2?)$/.test(f) || f.endsWith('package-lock.json')) continue
      expect(readFileSync(f, 'utf8'), f).not.toMatch(/sb_secret_[A-Za-z0-9]{8,}/)
    }
  })
})

describe('القائمة لا تعرض رابطاً ميّتاً', () => {
  it('كلّ رابط في قائمة الإدارة والمزوّد له صفحة', () => {
    const pages = walk('app').filter((f) => f.endsWith('/page.tsx'))
    const hasPage = (segment: string, area: string) =>
      pages.some((p) => p.replace(/\/\([^)]+\)/g, '').endsWith(`/${area}${segment}/page.tsx`))

    const admin = readFileSync('app/[locale]/admin/layout.tsx', 'utf8')
    const adminLinks = [...admin.matchAll(/`\$\{base\}(\/[a-z-]+)`/g)].map((m) => m[1])
    expect(adminLinks.length).toBeGreaterThan(4)
    for (const link of adminLinks) expect(hasPage(link, 'admin'), `admin${link}`).toBe(true)

    const supplier = readFileSync('app/[locale]/fournisseur/(portal)/layout.tsx', 'utf8')
    const supplierLinks = [...supplier.matchAll(/`\$\{base\}(\/[a-z-]+)`/g)].map((m) => m[1])
    expect(supplierLinks.length).toBeGreaterThan(1)
    for (const link of supplierLinks) expect(hasPage(link, 'fournisseur'), `fournisseur${link}`).toBe(true)
  })
})
