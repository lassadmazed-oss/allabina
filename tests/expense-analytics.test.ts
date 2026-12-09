import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parentOf } from '@/lib/back'
import { sumTax } from '@/lib/budget'
import {
  byMonth,
  changeOf,
  expensesCsv,
  keyOf,
  matches,
  monthsEnding,
  parseDrill,
  payeeKey,
  periodOf,
  sliceBy,
  sumOf,
  within,
  type ExpenseFact,
} from '@/lib/expense-analytics'
import { EXPENSE_ANALYTICS } from '@/lib/i18n/v4/expense-analytics'
import { ROLES, ROLE_MATRIX, normalizeGrant } from '@/lib/rbac'

/**
 * «تحليل المصاريف» (owner 09/12/2026: «Faten's account should have an analytics page that tracks all the expenses, and
 * anyone with her role too»; manager: its own permission, granted to super_admin, admin, resp_financier and chef_projet).
 */

const read = (p: string) => readFileSync(p, 'utf8')
const MIGRATION = read('supabase/migrations/20270414090000_v4_expenses_analytics.sql')
const PAGE = read('app/[locale]/admin/depenses/analyse/page.tsx')
const ROUTE = read('app/[locale]/admin/depenses/analyse/export/route.ts')
const DATA = read('lib/expense-analytics-data.ts')
const NAV = read('lib/admin-nav.ts')

const fact = (over: Partial<ExpenseFact>): ExpenseFact => ({
  id: over.id ?? Math.random().toString(36).slice(2),
  ref: 'DEP-00001',
  date: '2026-12-02',
  kind: 'materials',
  label: 'إسمنت',
  projectId: 'p1',
  projectRef: 'PRJ-0001',
  projectName: 'فيلا',
  lotId: null,
  payee: null,
  direct: true,
  ttc: 119,
  ht: 100,
  ...over,
})

describe('the permission: its own, in its own migration, for the four roles', () => {
  const body = MIGRATION.replace(/^--.*$/gm, '')

  it('the migration holds the permission and its grants, nothing else (the manager applies it alone on the live DB)', () => {
    expect(body).toContain("insert into permissions (code, module, label_ar, label_fr) values\n  ('expenses.analytics', 'budgets',")
    const statements = body.split(';').map((s) => s.trim()).filter(Boolean)
    expect(statements).toHaveLength(2)
    expect(statements[0]).toMatch(/^insert into permissions /)
    expect(statements[1]).toMatch(/^insert into role_permissions /)
    for (const word of ['alter ', 'create ', 'update ', 'delete ', 'drop ', 'grant ']) expect(body.toLowerCase(), word).not.toContain(word)
  })

  it('it grants exactly super_admin, admin, resp_financier and chef_projet (Faten is chef_projet on the live site)', () => {
    const roles = [...body.matchAll(/\('([a-z_]+)', 'expenses\.analytics'\)/g)].map((m) => m[1]).sort()
    expect(roles).toEqual(['admin', 'chef_projet', 'resp_financier', 'super_admin'])
    expect(ROLES.filter((r) => ROLE_MATRIX[r].includes('expenses.analytics')).sort()).toEqual(roles)
  })

  it('it opens the analysis only: a project leader gains no budget, project or ledger right with it', () => {
    expect(normalizeGrant('chef_projet', ['expenses.analytics'])).toEqual(['expenses.analytics'])
    expect(ROLE_MATRIX.chef_projet.filter((p) => !p.startsWith('sites.'))).toEqual(['expenses.analytics'])
  })

  it('the page and its export are gated by it: without it, «forbidden» (lib/auth.ts requireStaff → /interdit)', () => {
    expect(PAGE).toContain("await requireStaff(locale, 'expenses.analytics')")
    expect(ROUTE).toContain("await requireStaff(locale, 'expenses.analytics')")
    expect(read('lib/auth.ts')).toContain('if (permission && !session.permissions.has(permission)) redirect(`/${locale}/interdit`)')
  })

  it('the money door lists it for those who hold it, and only them', () => {
    expect(NAV).toContain("if (has('expenses.analytics')) items.push({ href: `${base}/depenses/analyse`")
  })

  it('opened directly, its back arrow goes to Today, not to the ledger a project leader may not open', () => {
    expect(parentOf('/ar/admin/depenses/analyse')).toBe('/ar/admin')
    expect(parentOf('/fr/admin/depenses/analyse')).toBe('/fr/admin')
  })

  it('read only: nothing is written from the page', () => {
    expect(PAGE).not.toContain("from '@/lib/actions")
    expect(PAGE).not.toContain("'use server'")
  })
})

describe('every expense standing in the ledger, never a cancelled one', () => {
  it('the query leaves the cancelled ones out, reads the ledger itself, and goes past the 1000-row page', () => {
    expect(DATA).toContain(".from('actual_expenses')")
    expect(DATA).toContain(".is('cancelled_at', null)")
    expect(DATA).toContain('.range(start, start + PAGE - 1)')
    // before tax as the ledger shows it (an invoice payment takes its order's rate)
    expect(DATA).toContain(".from('expense_amounts').select('expense_id, amount_ht')")
    // direct ones and invoice payments alike: no filter on payment_id
    expect(DATA).not.toMatch(/\.(is|eq|not)\('payment_id'/)
  })

  it('the sums are the ledger\'s sums (lib/budget.ts sumTax), to the millime', () => {
    const rows = [fact({ ttc: 0.1, ht: 0.084 }), fact({ ttc: 0.2, ht: 0.168 }), fact({ ttc: 1234.567, ht: 1037.451 }), fact({ ttc: 18500, ht: 18500, direct: false })]
    const s = sumOf(rows)
    expect({ ht: s.ht, vat: s.vat, ttc: s.ttc }).toEqual(sumTax(rows.map((r) => ({ ttc: r.ttc, ht: r.ht }))))
    expect(s.ttc).toBe(19734.867)
    expect(s.count).toBe(4)
  })

  it('every breakdown adds up to the period\'s total', () => {
    const rows = [
      fact({ ttc: 100, ht: 84, kind: 'labor', payee: 'Sotuver' }),
      fact({ ttc: 250.5, ht: 210.5, kind: 'materials', payee: 'SOTUVER ', projectId: null, projectRef: null, projectName: null }),
      fact({ ttc: 49.5, ht: 49.5, kind: 'materials', direct: false, lotId: 'l1' }),
    ]
    const total = sumOf(rows).ttc
    for (const dim of ['project', 'kind', 'lot', 'payee', 'src'] as const) {
      const slices = sliceBy(rows, dim)
      expect(slices.reduce((n, s) => n + Math.round(s.ttc * 1000), 0) / 1000, dim).toBe(total)
      expect(slices.reduce((n, s) => n + s.share, 0), dim).toBeCloseTo(1, 10)
      // the biggest first
      expect(slices.map((s) => s.ttc), dim).toEqual([...slices.map((s) => s.ttc)].sort((a, b) => b - a))
    }
    // spaces and case do not split one payee in two
    expect(sliceBy(rows, 'payee').find((s) => s.key === 'sotuver')?.ttc).toBe(350.5)
    expect(payeeKey(null)).toBe('none')
    expect(keyOf('project', rows[1])).toBe('general')
    expect(keyOf('src', rows[2])).toBe('invoice')
  })

  it('the months: every month of the window, with or without expenses', () => {
    const months = monthsEnding('2026-02-15', 3)
    expect(months).toEqual(['2025-12', '2026-01', '2026-02'])
    const bars = byMonth([fact({ date: '2025-12-31', ttc: 5, ht: 5 }), fact({ date: '2026-02-01', ttc: 7, ht: 7 })], months)
    expect(bars.map((b) => [b.month, b.ttc])).toEqual([
      ['2025-12', 5],
      ['2026-01', 0],
      ['2026-02', 7],
    ])
  })
})

describe('the periods and the one each is compared with', () => {
  it('this month: the 1st → today, against last month over the same days', () => {
    expect(periodOf({}, '2026-12-09')).toEqual({ key: 'month', from: '2026-12-01', to: '2026-12-09', prevFrom: '2026-11-01', prevTo: '2026-11-09' })
    // 31 March against February: up to its last day
    expect(periodOf({ p: 'month' }, '2026-03-31')).toMatchObject({ prevFrom: '2026-02-01', prevTo: '2026-02-28' })
  })

  it('last month against the month before; January reaches back into last year', () => {
    expect(periodOf({ p: 'last' }, '2026-01-15')).toEqual({ key: 'last', from: '2025-12-01', to: '2025-12-31', prevFrom: '2025-11-01', prevTo: '2025-11-30' })
  })

  it('this year against last year over the same days (29 February → 28)', () => {
    expect(periodOf({ p: 'year' }, '2028-02-29')).toEqual({ key: 'year', from: '2028-01-01', to: '2028-02-29', prevFrom: '2027-01-01', prevTo: '2027-02-28' })
  })

  it('from … to …: against as many days just before; a period that does not read falls back to this month', () => {
    expect(periodOf({ p: 'custom', from: '2026-11-10', to: '2026-11-19' }, '2026-12-09')).toEqual({
      key: 'custom',
      from: '2026-11-10',
      to: '2026-11-19',
      prevFrom: '2026-10-31',
      prevTo: '2026-11-09',
    })
    for (const bad of [{ from: '2026-11-20', to: '2026-11-19' }, { from: '2026-02-30', to: '2026-03-01' }, { from: 'x', to: '2026-03-01' }]) {
      expect(periodOf({ p: 'custom', ...bad }, '2026-12-09').key).toBe('month')
    }
    expect(within([fact({ date: '2026-11-09' }), fact({ date: '2026-11-10' })], '2026-11-10', '2026-11-19')).toHaveLength(1)
  })

  it('the change: a fraction, and nothing to compare with when the period before had no expense', () => {
    expect(changeOf(150, 100)).toBe(0.5)
    expect(changeOf(50, 100)).toBe(-0.5)
    expect(changeOf(10, 0)).toBeNull()
  })
})

describe('a bar or a row opens its expenses in the page\'s sheet', () => {
  it('only the six breakdowns, and a month as YYYY-MM', () => {
    expect(parseDrill('kind:labor')).toEqual({ dim: 'kind', value: 'labor' })
    expect(parseDrill('payee:شركة النقل بن علي')).toEqual({ dim: 'payee', value: 'شركة النقل بن علي' })
    for (const bad of ['', 'labor', 'nope:x', 'month:2026-1', 'kind:']) expect(parseDrill(bad), bad).toBeNull()
    expect([fact({ kind: 'labor' }), fact({ kind: 'fees' })].filter(matches({ dim: 'kind', value: 'labor' }))).toHaveLength(1)
  })

  it('the sheet is the kit\'s, opened by the URL; every bar links to it without leaving the page', () => {
    expect(PAGE).toContain("const LIST_SHEET = 'analyse-list'")
    expect(PAGE).toContain('const open = (dim: Dim, key: string) => `${href({ list: drillOf(dim, key) })}#${LIST_SHEET}`')
    expect(PAGE).toMatch(/<Sheet id=\{LIST_SHEET\}[^>]*defaultOpen closeHref=\{href\(\)\}/)
    expect(PAGE.match(/href=\{open\(/g)?.length).toBe(3)
  })
})

describe('one screen, the kit\'s look, AR and FR', () => {
  it('the breakdowns in one Fit box; the totals in the money strip, each against the period before', () => {
    expect(PAGE).toContain('<Fit className="xa-box" label={x.title}>')
    expect(PAGE).toContain('<dl id="analyse-totals" className="aa-strip aa-strip--sums xa-totals">')
    for (const id of ['analyse-month', 'analyse-payee', 'analyse-project', 'analyse-kind', 'analyse-lot', 'analyse-src']) expect(PAGE, id).toContain(`id="${id}"`)
  })

  it('a project past its budget says so in words, not only in red', () => {
    expect(PAGE).toContain('fillIn(used > 100 ? x.over : x.budget')
    expect(EXPENSE_ANALYTICS.ar.over).toContain('فاتت الميزانية')
    expect(EXPENSE_ANALYTICS.fr.over).toContain('dépassé')
  })

  it('the same texts in Arabic and in French', () => {
    const keys = (o: object, at = ''): string[] => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? keys(v, `${at}${k}.`) : [`${at}${k}`]))
    expect(keys(EXPENSE_ANALYTICS.fr).sort()).toEqual(keys(EXPENSE_ANALYTICS.ar).sort())
    expect(EXPENSE_ANALYTICS.ar.months).toHaveLength(12)
    expect(EXPENSE_ANALYTICS.fr.months).toHaveLength(12)
  })
})

describe('the export', () => {
  it('the filtered list as Excel reads it: BOM, «;», amounts with a comma, no formula slips in', () => {
    const csv = expensesCsv(
      [fact({ label: '=HYPERLINK("x")', ttc: 1234.5, ht: 1037.395, payee: 'Sotuver; SA' })],
      { head: EXPENSE_ANALYTICS.fr.csvHead, kinds: { materials: 'Matériaux' }, direct: 'Directe', invoice: 'Facture', general: 'Frais généraux' },
      () => 'Hors lot',
    )
    expect(csv.startsWith('﻿Référence;Date;')).toBe(true)
    const line = csv.split('\r\n')[1]
    expect(line).toContain(`;"'=HYPERLINK(""x"")";`)
    expect(line).toContain(';"Sotuver; SA";Directe;1037,395;197,105;1234,500')
    expect(line).toContain(';02/12/2026;')
  })
})
