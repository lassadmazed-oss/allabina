import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { formatMoney } from '@/lib/format'
import { primeDict } from '@/lib/i18n/prime'
import { notificationLine, type NotificationRow } from '@/lib/notifications'
import { closeBlock, isPayMethod, PRIME_DEFAULTS, quarterBoard, quarterFromKey, statementTotal, type PrimeRule, type QuarterPerson } from '@/lib/prime'

/**
 * البريم، القطعة 3أ (11/12/2026، Saif: «ابنيها بالاقتراحات هذي»): «سكّر الثلاثي» يثبّت الأرقام في كشف «تحت المراجعة»،
 * «زيد ولّا نقّص» بالسبب، المدير العامّ برك يقبل، المالية (حقّ الخلاص) تخلّص، الموظّف يشوف كشفو في «بريمي»،
 * والصندوق اللي ما تقسمش يتزاد فعلاً للثلاثي الجاي. المبلغ النهائي ما يهبطش تحت الصفر.
 */

const read = (f: string) => readFileSync(f, 'utf8')
const MIGRATION = '20270429120000_prime_kashf.sql'
const SQL = read(`supabase/migrations/${MIGRATION}`)
const ACTIONS = read('lib/actions/prime.ts')
const QUERIES = read('lib/prime-queries.ts')
const KASHF = read('app/[locale]/admin/equipe/primes/kashf/page.tsx')
const QUARTER = read('app/[locale]/admin/equipe/primes/trimestre/page.tsx')
const MINE = read('app/[locale]/admin/compte/prime/page.tsx')
const kinds = (file: string) => {
  const sql = read(`supabase/migrations/${file}`)
  const i = sql.indexOf('add constraint notifications_kind_check')
  return [...sql.slice(i, sql.indexOf('));', i)).matchAll(/'([^']+)'/g)].map((m) => m[1])
}
const fn = (name: string, next?: string) => ACTIONS.slice(ACTIONS.indexOf(`export async function ${name}`), next ? ACTIONS.indexOf(`export async function ${next}`) : undefined)

const JAR_RULE: PrimeRule = {
  id: 'jar',
  source: 'platform_new',
  to_jar: true,
  role_ar: 'الفريق',
  role_fr: null,
  unit_ar: null,
  unit_fr: null,
  note_ar: null,
  note_fr: null,
  rate_bp: 1000,
  tiers: [],
  amount_millimes: null,
  counter: null,
  active: true,
  sort: 10,
}
const person = (over: Partial<QuarterPerson>): QuarterPerson => ({ id: 'p', name: 'x', role: 'الكوميرسيال', days: 90, money: {}, counts: {}, ...over })

describe('the migration', () => {
  it('one statement per quarter, «under review» or «approved», with who closed and who approved', () => {
    expect(SQL).toContain("quarter text not null unique check (quarter ~ '^[0-9]{4}-Q[1-4]$')")
    expect(SQL).toMatch(/status text not null default 'review' check \(status in \('review', 'approved'\)\)/)
    expect(SQL).toContain('check ((status = \'approved\') = (approved_at is not null))')
  })

  it('a row per employee, paid once (date, transfer/cheque/cash, reference), an adjustment is removed by marking it', () => {
    expect(SQL).toContain('unique (statement_id, staff_id)')
    expect(SQL).toContain("paid_method text check (paid_method in ('transfer', 'cheque', 'cash'))")
    expect(SQL).toContain('check ((removed_at is null) = (removed_by is null))')
    expect(SQL).toContain('check (amount_millimes <> 0')
    for (const t of ['prime_statements', 'prime_statement_rows', 'prime_adjustments']) expect(SQL).toContain(`alter table ${t} enable row level security;`)
    expect(SQL).not.toMatch(/create policy/i)
    expect(ACTIONS).not.toMatch(/\.delete\(/)
  })

  it('the statement and its rows are written together, by one database function', () => {
    expect(SQL).toContain('create or replace function prime_close_statement(p_statement jsonb, p_rows jsonb) returns uuid')
    // القطعة 3ب: نفس الدالّة تكتب زادة اللي تحسب (الفواتير والدفعات) والتصحيحات
    expect(ACTIONS).toContain("sb().rpc('prime_close_statement', { p_statement: statement, p_rows: rows, p_items: items, p_corrections: corrections })")
  })

  it('the order is kept by the database: adjust only under review, pay only once approved, reopen only if nobody is paid', () => {
    expect(SQL).toContain("if v_status is distinct from 'review' then raise exception 'prime statement locked'")
    expect(SQL).toContain("if v_status is distinct from 'approved' then raise exception 'prime statement not approved'")
    expect(SQL).toContain("raise exception 'prime statement already paid'")
    expect(SQL).toContain('create trigger prime_adjustments_guard before insert or update on prime_adjustments')
    expect(SQL).toContain('create trigger prime_statement_rows_guard before update of paid_on on prime_statement_rows')
    expect(SQL).toContain('create trigger prime_statements_guard before update of status on prime_statements')
  })

  it('the bell rule keeps every kind of the last one and adds the four bonus kinds', () => {
    expect(kinds(MIGRATION)).toEqual([...kinds('20270427130000_prime_jabou.sql'), 'staff.prime_closed', 'staff.prime_approved', 'prime_approved', 'prime_paid'])
  })

  it('only the server reads and runs it', () => {
    expect(SQL).toContain('revoke execute on all functions in schema public from public, anon, authenticated;')
    expect(SQL).toContain('grant execute on all functions in schema public to service_role;')
  })
})

describe('the final amount', () => {
  it('bonus + jar share + adjustments, never below zero', () => {
    expect(statementTotal(50_000, 0, [])).toBe(50_000)
    expect(statementTotal(50_000, 10_000, [20_000, -5_000])).toBe(75_000)
    expect(statementTotal(50_000, 0, [-70_000])).toBe(0)
    expect(statementTotal(0, 0, [25_000])).toBe(25_000)
  })

  it('three ways to pay', () => {
    for (const m of ['transfer', 'cheque', 'cash']) expect(isPayMethod(m)).toBe(true)
    for (const m of ['card', '', null, 3]) expect(isPayMethod(m)).toBe(false)
  })
})

describe('when a quarter can be closed', () => {
  const q = (key: string) => quarterFromKey(key, '2027-01-01')

  it('never the trial quarters (before «the bonus counts from»)', () => {
    expect(closeBlock(q('2026-Q4'), '2027-01-01', '2027-06-01', 'approved')).toBe('trial')
  })

  it('from the day after its last day', () => {
    expect(closeBlock(q('2027-Q1'), '2027-01-01', '2027-03-31', 'none')).toBe('running')
    expect(closeBlock(q('2027-Q1'), '2027-01-01', '2027-04-01', 'none')).toBeNull()
  })

  it('the quarter before must be closed first, unless it was a trial', () => {
    expect(closeBlock(q('2027-Q2'), '2027-01-01', '2027-07-01', 'none')).toBe('previous')
    expect(closeBlock(q('2027-Q2'), '2027-01-01', '2027-07-01', 'approved')).toBeNull()
    expect(closeBlock(q('2027-Q2'), '2027-04-01', '2027-07-01', 'none')).toBeNull()
    // القطعة 3ب: مسكّر أمّا مازال تحت المراجعة — الباقي متاعو يترحّل، لازم يتقبل قبل
    expect(closeBlock(q('2027-Q2'), '2027-01-01', '2027-07-01', 'review')).toBe('previous_review')
    expect(closeBlock(q('2027-Q2'), '2027-04-01', '2027-07-01', 'review')).toBeNull()
  })
})

describe('the jar carried to the next quarter', () => {
  const people = [person({ id: 'a', days: 90 }), person({ id: 'b', days: 90 })]
  const totals = { platform_new: 1_000_000 }

  it('goal missed: this quarter’s jar plus what came in goes on', () => {
    const b = quarterBoard([JAR_RULE], PRIME_DEFAULTS, { people, totals, jarCarryIn: 40_000 })
    expect(b.jar.own).toBe(100_000)
    expect(b.jar.carryIn).toBe(40_000)
    expect(b.jar.total).toBe(140_000)
    expect(b.jar.released).toBe(false)
    expect(b.jar.carryOut).toBe(140_000)
    expect(b.rows.every((r) => r.jarShare === 0)).toBe(true)
  })

  it('goal reached: everything is shared and nothing goes on', () => {
    const b = quarterBoard([JAR_RULE], { ...PRIME_DEFAULTS, jar_goal_millimes: 500_000 }, { people, totals, jarCarryIn: 40_000 })
    expect(b.jar.released).toBe(true)
    expect(b.jar.carryOut).toBe(0)
    expect(b.rows.map((r) => r.jarShare)).toEqual([70_000, 70_000])
  })

  it('the cost counts only this quarter’s own jar (the carried part was counted in its quarter)', () => {
    const without = quarterBoard([JAR_RULE], PRIME_DEFAULTS, { people, totals })
    const withCarry = quarterBoard([JAR_RULE], PRIME_DEFAULTS, { people, totals, jarCarryIn: 40_000 })
    expect(withCarry.cost).toEqual(without.cost)
  })

  it('the quarter page and the close read the carry from the statement of the quarter before', () => {
    expect(QUERIES).toContain('export async function getJarCarryIn(previousQuarter: string)')
    expect(QUARTER).toContain('jarCarryIn: prev.carry')
    expect(ACTIONS).toContain('jarCarryIn: prev.carry')
  })
})

describe('who may do what', () => {
  it('closing and adjusting need the right to change the bonus rules; a closed quarter takes no more manual lines', () => {
    expect(fn('closePrimeQuarterAction', 'addPrimeAdjustmentAction')).toContain("await requireStaff(locale, 'staff.manage')")
    expect(fn('addPrimeAdjustmentAction', 'removePrimeAdjustmentAction')).toContain("await requireStaff(locale, 'staff.manage')")
    expect(fn('addPrimeLineAction', 'removePrimeLineAction')).toContain("return fail('quarter_closed')")
    expect(fn('removePrimeLineAction')).toContain("'quarter_closed'")
  })

  it('only the general manager approves or sends back; sending back is refused once someone is paid', () => {
    expect(ACTIONS).toContain("const isGm = (roles: readonly string[]) => roles.includes('super_admin')")
    expect(fn('approvePrimeStatementAction', 'reopenPrimeStatementAction')).toContain("if (!isGm(actor.roles)) redirect(withFlash(back, 'err', 'only_gm'))")
    const reopen = fn('reopenPrimeStatementAction', 'payPrimeRowAction')
    expect(reopen).toContain("if (!isGm(actor.roles)) redirect(withFlash(back, 'err', 'only_gm'))")
    expect(reopen).toContain("if (st!.rows.some((r) => r.paid)) redirect(withFlash(back, 'err', 'reopen_paid'))")
  })

  it('paying needs the payment right, an approved statement, a date after the quarter, and a reference unless cash', () => {
    const pay = fn('payPrimeRowAction')
    expect(pay).toContain("await requireStaff(locale, 'expenses.pay')")
    expect(pay).toContain("if (st!.status !== 'approved') return fail('pay_not_approved')")
    expect(pay).toContain('paidOn > today || paidOn <= quarter.to')
    expect(pay).toContain("if (method !== 'cash' && !ref) return fail('pay_ref')")
    expect(pay).toContain(".is('paid_on', null)")
  })

  it('the statement page opens for the team readers and for finance', () => {
    expect(KASHF).toContain("session.permissions.has('expenses.pay')")
    expect(KASHF).toContain('if (!canTeam && !canPay) redirect(')
  })

  it('every step is logged', () => {
    for (const a of ['prime.close', 'prime.adjust_add', 'prime.adjust_remove', 'prime.approve', 'prime.reopen', 'prime.pay']) expect(ACTIONS).toContain(`'${a}'`)
  })
})

describe('the notifications', () => {
  const row = (kind: string, payload: NotificationRow['payload']): NotificationRow => ({
    id: 1,
    kind,
    request_id: null,
    payload,
    link: '/admin/compte/prime?q=2027-Q1',
    read_at: null,
    created_at: '2027-04-02T08:00:00Z',
  })

  it('the GM when a quarter is closed, finance when approved, the employee when approved and when paid', () => {
    expect(fn('closePrimeQuarterAction', 'addPrimeAdjustmentAction')).toContain("'staff.prime_closed'")
    const approve = fn('approvePrimeStatementAction', 'reopenPrimeStatementAction')
    expect(approve).toContain("notifyStaffExcept('expenses.pay', 'staff.prime_approved'")
    expect(approve).toContain("'prime_approved'")
    expect(fn('payPrimeRowAction')).toContain("'prime_paid'")
  })

  it('they say which quarter and how much, with French spacing', () => {
    const q1ar = primeDict('ar').quarterName[1].replace('{y}', '2027')
    expect(notificationLine(row('prime_paid', { quarter: '2027-Q1', amount: 75 }), ar, 'ar').text).toBe(`${ar.notify.kinds.prime_paid}: ${q1ar} (${formatMoney(75, 'ar')})`)
    const fLine = notificationLine(row('staff.prime_approved', { quarter: '2027-Q1', total: 150, people: 2 }), fr, 'fr').text
    expect(fLine.startsWith(`${fr.notify.kinds['staff.prime_approved']} : `)).toBe(true)
    expect(fLine).toContain(formatMoney(150, 'fr'))
  })
})

describe('the words', () => {
  it('every new text exists in Arabic and French, and French keeps its thin space before « : »', () => {
    const keys = ['kTitle', 'kSub', 'kNone', 'closeBtn', 'closeTitle', 'closeHint', 'closeSummary', 'closeConfirm', 'closedNote', 'carryInNote', 'floorNote', 'mineStatement', 'mineFinal', 'mineAdjust', 'mineNotInStatement'] as const
    const errs = ['quarter_closed', 'already_closed', 'close_trial', 'close_running', 'close_previous', 'adjust_amount', 'adjust_note', 'statement_locked', 'only_gm', 'reopen_paid', 'pay_date', 'pay_ref', 'pay_not_approved', 'already_paid', 'nothing_to_pay'] as const
    for (const locale of ['ar', 'fr'] as const) {
      const d = primeDict(locale)
      for (const k of keys) expect(d[k], `${locale} ${k}`).toBeTruthy()
      for (const k of errs) expect(d.err[k], `${locale} ${k}`).toBeTruthy()
      for (const k of ['closed', 'adjusted', 'adjust_removed', 'approved', 'reopened', 'paid'] as const) expect(d.ok[k], `${locale} ok ${k}`).toBeTruthy()
    }
    const f = primeDict('fr')
    for (const text of [f.kSub, f.closeHint, f.floorNote, f.carryInNote, ...Object.values(f.err)]) expect(text).not.toMatch(/ [:;?!]/)
  })

  it('a sign stays with its number, inside the same isolate', () => {
    expect(KASHF).toContain('const signed = (m: number) => primeSigned(m, locale)')
    expect(MINE).toContain('const signed = (m: number) => primeSigned(m, locale)')
    expect(read('components/admin/prime/PrimeCards.tsx')).toContain(".replace('\\u2066', `\\u2066${m > 0 ? '+' : '\\u2212'}`)")
  })
})
