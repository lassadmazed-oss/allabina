import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { TRADES } from '@/lib/partners'
import { PROSPECT_STATUSES, isProspectStatus } from '@/lib/prospects'

/**
 * «شركات نتّصل بها» — صاحب المشروع (20/11/2026) اختار للشركات التي في ملفّه «Repertoire et Prix
 * Bâtiment Tunisie v2»: قائمة في الإدارة نتّصل بها ونعرض عليها باكاً، لا «شركاء ظاهرين» قبل أن تسجّل.
 */

const read = (file: string) => readFileSync(file, 'utf8')
const SQL = read('supabase/migrations/20261203090000_prospection.sql')
const PAGE = read('app/[locale]/admin/prospection/page.tsx')
const ACTIONS = read('lib/actions/prospects.ts')
const bodyOf = (source: string, name: string) => {
  const start = source.indexOf(`export async function ${name}(`)
  const next = source.indexOf('\nexport async function ', start + 10)
  return source.slice(start, next < 0 ? undefined : next)
}

describe('شركات نتّصل بها', () => {
  it('الشركات الثماني عشرة من الملفّ، بلا تلفون (الملفّ يعطي المفتاح وحده)', () => {
    const rows = [...SQL.matchAll(/^ {2}\('((?:[^']|'')+)', '([a-z]+)', /gm)]
    expect(rows.length).toBe(18)
    for (const r of rows) expect(TRADES as readonly string[], r[1]).toContain(r[2])
    expect(SQL).toContain('insert into partner_prospects (company_name, trade, speciality, address, website, market_note) values')
    expect(SQL).not.toMatch(/\(\+216\)|Tél/)
  })

  it('الدفعة الثانية: تسع عشرة شركة جديدة، لا تكرار لما في القائمة، ولا مقاولات ولا مكاتب مراقبة', () => {
    const MORE = read('supabase/migrations/20261204090000_prospection_suite.sql')
    const rows = [...MORE.matchAll(/^ {2}\((\d+), '([^']+)',\s+'([a-z]+)',/gm)].map((m) => [m[1], m[2], m[3]])
    expect(rows.map((r) => Number(r[0]))).toEqual(Array.from({ length: 19 }, (_, i) => i + 1))
    expect(MORE).toContain('order by v.n;')
    for (const r of rows) expect(TRADES as readonly string[], r[1]).toContain(r[2])
    expect(MORE).toContain('where not exists (select 1 from partner_prospects p where lower(p.company_name) = lower(v.company_name))\norder by v.n;')
    for (const absent of ['Veritas', 'APAVE', 'Bouzguenda', 'Soroubat', 'Hydrosol', 'LABINA']) expect(MORE.split('\n').filter((l) => l.startsWith('  (')).join('\n'), absent).not.toContain(absent)
    expect(MORE).not.toMatch(/\(\+216\)|phone/)
  })

  it('لا شيء منها للعموم: لا نظرة ولا صفحة عمومية تقرأ الجدول، ولا تصير مزوّداً ولا شريكاً', () => {
    expect(SQL).not.toMatch(/create view|insert into suppliers|partner_directory/)
    expect(SQL).toContain('alter table partner_prospects enable row level security;')
    expect(PAGE).toContain("await requireStaff(locale, 'suppliers.read')")
    expect(read('scripts/check-access.mjs')).toContain("['/ar/admin/prospection', { ...ALL_STAFF, fournisseur: 'forbidden', citoyen: 'forbidden', anonyme: 'login' }]")
  })

  it('الفريق وحده يكتب: من الجلسة، والحالة من القائمة، وكلّ تغيير في سجلّ التدقيق', () => {
    for (const name of ['setProspectStatusAction', 'addProspectAction']) {
      const body = bodyOf(ACTIONS, name)
      expect(body, name).toContain("await requireStaff(locale, 'suppliers.manage')")
      expect(body, name).toContain('await audit(actor, ')
      expect(body, name).not.toContain("from('suppliers')")
    }
    expect(bodyOf(ACTIONS, 'setProspectStatusAction')).toContain('!isProspectStatus(status)')
    expect(isProspectStatus('signed')).toBe(true)
    expect(isProspectStatus('partner')).toBe(false)
  })

  it('كلّ حالة لها اسمها بالعربية والفرنسية، ونفس القائمة في القاعدة', () => {
    expect(SQL).toContain(`check (status in (${PROSPECT_STATUSES.map((s) => `'${s}'`).join(', ')}))`)
    for (const s of PROSPECT_STATUSES) {
      expect(ar.prospects.statuses[s]).toBeTruthy()
      expect(fr.prospects.statuses[s]).toBeTruthy()
    }
  })

  it('النصوص الفرنسية والمواقع تُعرض باتّجاهها: لا رقم ينقلب في السطر العربي', () => {
    expect(PAGE).toContain('<dd dir="auto" className="text-ink-soft">{x.market_note}</dd>')
    expect(PAGE).toContain('<dd dir="ltr" className="text-ink" title={p.websiteHint}>')
  })
})
