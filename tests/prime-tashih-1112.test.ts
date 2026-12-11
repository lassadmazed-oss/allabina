import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { formatSignedMoney } from '@/lib/format'
import { primeDict } from '@/lib/i18n/prime'
import { notificationLine, type NotificationRow } from '@/lib/notifications'
import {
  PRIME_DEFAULTS,
  itemShares,
  paymentLabel,
  pendingCorrections,
  quarterBoard,
  statementLeftover,
  statementParts,
  statementTotal,
  type FrozenStatement,
  type PrimeItem,
  type PrimeRule,
} from '@/lib/prime'

/**
 * البريم، القطعة 3ب (11/12/2026، Saif: «ابنيها بالاقتراحات هذي»): تصحيحات بعد التسكير — فاتورة ولّا دفعة تلغات تنقص،
 * ودفعة تسجّلت متأخّرة تزيد، لنفس الموظّف وبنفس النسبة؛ نصيب الصندوق يمشي لصندوق الثلاثي الجاي؛ خصم أكبر من البريم
 * يترحّل حتّى يتنقص؛ إشعار «تصحيح في بريمك»؛ و«اطبع الكشف» + «ورقة البريم» بالإمضاءات.
 */

const read = (f: string) => readFileSync(f, 'utf8')
const MIGRATION = '20270430120000_prime_tashih.sql'
const SQL = read(`supabase/migrations/${MIGRATION}`)
const ACTIONS = read('lib/actions/prime.ts')
const NOTIFY = read('lib/prime-notify.ts')
const PARTNERS = read('lib/actions/partners.ts')
const PROJECTS = read('lib/actions/projects.ts')
const QUARTER = read('app/[locale]/admin/equipe/primes/trimestre/page.tsx')
const KASHF = read('app/[locale]/admin/equipe/primes/kashf/page.tsx')
const PRINT = read('app/[locale]/admin/equipe/primes/kashf/imprimer/page.tsx')
const SLIP = read('app/[locale]/admin/equipe/primes/kashf/waraqa/page.tsx')
const MINE = read('app/[locale]/admin/compte/prime/page.tsx')
const kinds = (file: string) => {
  const sql = read(`supabase/migrations/${file}`)
  const i = sql.indexOf('add constraint notifications_kind_check')
  return [...sql.slice(i, sql.indexOf('));', i)).matchAll(/'([^']+)'/g)].map((m) => m[1])
}
const fn = (name: string) => {
  const i = ACTIONS.indexOf(`export async function ${name}`)
  const j = ACTIONS.indexOf('export async function', i + 10)
  return ACTIONS.slice(i, j < 0 ? undefined : j)
}

const rule = (over: Partial<PrimeRule>): PrimeRule => ({
  id: 'r',
  source: 'platform_new',
  to_jar: false,
  role_ar: 'الكوميرسيال',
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
  ...over,
})
// العون ياخذ 10 % على المنصّة، والصندوق 2 %
const RULES = [rule({ id: 'agent', rate_bp: 1000 }), rule({ id: 'jar', to_jar: true, role_ar: 'الفريق', rate_bp: 200 })]
const invoice = (id: string, ht: number, takers: PrimeItem['takers'] = [{ staffId: 'ali', role: 'الكوميرسيال', ht }]): PrimeItem => ({
  kind: 'pack_invoice',
  id,
  label: `PK-${id}`,
  source: 'platform_new',
  ht,
  takers,
})
// علي خذا 10 % على 1000 د.ت (قاعدتو) = 100 د.ت
const ROWS = [{ staffId: 'ali', role: 'الكوميرسيال', lines: [{ source: 'platform_new', base: 1_000_000, amount: 100_000 }] }]
const frozen = (over: Partial<FrozenStatement> = {}): FrozenStatement => {
  const items = [invoice('1', 600_000), invoice('2', 400_000)]
  return { id: 'st1', quarter: '2027-Q1', rows: ROWS, items: itemShares(items, ROWS, RULES), applied: [], ...over }
}

describe('what was counted is written at close', () => {
  it('each invoice: the taker at his rate in the statement, and the jar (always, even at 0)', () => {
    const shares = itemShares([invoice('1', 600_000)], ROWS, RULES)
    expect(shares).toEqual([
      { kind: 'pack_invoice', itemId: '1', label: 'PK-1', source: 'platform_new', staffId: 'ali', ht: 600_000, amount: 60_000 },
      { kind: 'pack_invoice', itemId: '1', label: 'PK-1', source: 'platform_new', staffId: null, ht: 600_000, amount: 12_000 },
    ])
    expect(itemShares([invoice('1', 600_000)], ROWS, [RULES[0]]).find((s) => !s.staffId)?.amount).toBe(0)
  })

  it('a payment label carries its date, without isolates (it is stored)', () => {
    expect(paymentLabel('PRJ-0001', '2027-03-12')).toBe('PRJ-0001 · 12/03/2027')
  })
})

describe('corrections after close', () => {
  it('nothing changed → nothing to correct', () => {
    expect(pendingCorrections(frozen(), new Set(), [], RULES)).toEqual([])
  })

  it('a cancelled invoice takes back what the person and the jar got, at the same rate', () => {
    const out = pendingCorrections(frozen(), new Set(['pack_invoice:2']), [], RULES)
    expect(out.map((c) => [c.staffId, c.amount, c.reason, c.originQuarter])).toEqual([
      ['ali', -40_000, 'cancelled', '2027-Q1'],
      [null, -8_000, 'cancelled', '2027-Q1'],
    ])
  })

  it('a payment recorded late with a date inside the closed quarter adds, once', () => {
    const late = [invoice('3', 500_000)]
    const out = pendingCorrections(frozen(), new Set(), late, RULES)
    expect(out.map((c) => [c.staffId, c.amount, c.reason])).toEqual([
      ['ali', 50_000, 'late'],
      [null, 10_000, 'late'],
    ])
    // دخل في كشف: ما يتعاودش
    const applied = out.map(({ kind, itemId, label, source, staffId, ht, amount }) => ({ kind, itemId, label, source, staffId, ht, amount }))
    expect(pendingCorrections(frozen({ applied }), new Set(), late, RULES)).toEqual([])
  })

  it('late then cancelled: what the correction gave is taken back', () => {
    const applied = [{ kind: 'pack_invoice' as const, itemId: '3', label: 'PK-3', source: 'platform_new' as const, staffId: 'ali', ht: 500_000, amount: 50_000 }]
    const out = pendingCorrections(frozen({ applied }), new Set(['pack_invoice:3']), [], RULES)
    expect(out.map((c) => [c.staffId, c.amount])).toEqual([['ali', -50_000]])
  })

  it('a late payment for someone with no line on that money: the rules of his role', () => {
    const late = [invoice('4', 200_000, [{ staffId: 'sami', role: 'الكوميرسيال', ht: 200_000 }])]
    const out = pendingCorrections(frozen(), new Set(), late, RULES)
    expect(out.find((c) => c.staffId === 'sami')?.amount).toBe(20_000)
  })
})

describe('the remainder and the jar', () => {
  it('a deduction bigger than the bonus: the final stays at 0, the rest carries', () => {
    const row = { adjustments: [{ amount: -10_000 }], corrections: [{ amount: -60_000 }], debtIn: -5_000 }
    expect(statementParts(row)).toEqual([-10_000, -60_000, -5_000])
    expect(statementTotal(50_000, 0, statementParts(row))).toBe(0)
    expect(statementLeftover(50_000, 0, statementParts(row))).toBe(-25_000)
    expect(statementLeftover(100_000, 0, statementParts(row))).toBe(0)
  })

  it('the jar correction goes into the next jar, never below 0', () => {
    const settings = { ...PRIME_DEFAULTS, jar_goal_millimes: 0 }
    const base = { people: [], totals: { platform_new: 0, platform_renew: 0, construction: 0, activity: 0 } as never, jarCarryIn: 20_000 }
    expect(quarterBoard(RULES, settings, { ...base, jarCorrection: -8_000 }).jar.total).toBe(12_000)
    expect(quarterBoard(RULES, settings, { ...base, jarCorrection: -50_000 }).jar.total).toBe(0)
  })

  it('the carried rest comes from the previous statement, not from people who did not work', () => {
    expect(read('lib/prime-queries.ts')).toContain('if (left < 0 && !r.away) out.set(r.staffId, left)')
  })
})

describe('the migration', () => {
  it('what was counted, and the corrections, written with the statement in one function', () => {
    expect(SQL).toContain('create table if not exists prime_statement_items')
    expect(SQL).toContain('create table if not exists prime_corrections')
    expect(SQL).toContain("reason text not null check (reason in ('cancelled', 'late'))")
    expect(SQL).toContain('check ((staff_id is null) = (row_id is null))')
    expect(SQL).toContain('debt_in_millimes bigint not null default 0 check (debt_in_millimes <= 0)')
    expect(SQL).toContain('jar_correction_millimes')
    expect(SQL).toMatch(/function prime_close_statement\(p_statement jsonb, p_rows jsonb, p_items jsonb, p_corrections jsonb\)/)
    expect(SQL).toContain('drop function if exists prime_close_statement(jsonb, jsonb)')
    expect(ACTIONS).toContain("sb().rpc('prime_close_statement', { p_statement: statement, p_rows: rows, p_items: items, p_corrections: corrections })")
  })

  it('sorts after the live migrations, and adds only «prime_correction» to the notification kinds', () => {
    // بعد آخر ترحيلة على v1 (الشراءات، 20270430090000_achats_ahda)
    expect(MIGRATION > '20270430090000_achats_ahda.sql').toBe(true)
    expect(kinds(MIGRATION)).toEqual([...kinds('20270429120000_prime_kashf.sql'), 'prime_correction'])
  })

  it('the new tables are closed to the browser (service role only)', () => {
    expect(SQL).toContain('alter table prime_statement_items enable row level security')
    expect(SQL).toContain('alter table prime_corrections enable row level security')
  })
})

describe('closing and reopening', () => {
  it('the previous statement must be approved, its rest carries here', () => {
    expect(fn('closePrimeQuarterAction')).toContain('closeBlock(quarter, settings.starts_on, today, prev.state)')
    expect(fn('closePrimeQuarterAction')).toContain('getPendingCorrections(quarter.key, rules)')
    expect(fn('closePrimeQuarterAction')).toContain('debts.get(r.person.id) ?? 0')
    expect(QUARTER).toContain("block === 'previous_review'")
  })

  it('someone with a correction who did not work this quarter gets a row, «away»', () => {
    expect(fn('closePrimeQuarterAction')).toContain('away: true')
  })

  it('approve and pay use the same final as the page (adjustments + corrections + rest)', () => {
    expect(fn('approvePrimeStatementAction')).toContain('statementTotal(r.prime, r.jar, statementParts(r))')
    expect(fn('payPrimeRowAction')).toContain('statementTotal(row!.prime, row!.jar, statementParts(row!))')
    expect(ACTIONS).not.toContain('r.adjustments.map((a) => a.amount))')
  })

  it('no reopening once the next quarter is closed', () => {
    expect(fn('reopenPrimeStatementAction')).toContain("'reopen_next_closed'")
  })
})

describe('«تصحيح في بريمك»', () => {
  it('sent when a counted invoice or payment is cancelled, and at close for late ones', () => {
    expect(NOTIFY.startsWith("import 'server-only'")).toBe(true)
    expect(PARTNERS).toContain("if (invoice.status === 'paid') await notifyPrimeCancellation('pack_invoice', id)")
    expect(PROJECTS).toContain("await notifyPrimeCancellation('client_payment', id)")
    expect(fn('closePrimeQuarterAction')).toContain('await notifyLateCorrections(pending)')
    expect(NOTIFY).toContain("'/admin/compte/prime#corrections'")
  })

  it('says what, from which quarter, and the signed amount with the sign inside the number', () => {
    const row = (payload: NotificationRow['payload']): NotificationRow => ({ id: 1, kind: 'prime_correction', request_id: null, payload, link: null, read_at: null, created_at: '2027-04-02T09:00:00Z' })
    const q1 = primeDict('ar').quarterName[1].replace('{y}', '2027')
    const line = notificationLine(row({ amount: -36, label: 'PK-0012', origin: '2027-Q1' }), ar, 'ar').text
    expect(line.startsWith(`${ar.notify.kinds.prime_correction}: `)).toBe(true)
    expect(line).toContain(q1)
    expect(line).toContain(formatSignedMoney(-36, 'ar'))
    expect(formatSignedMoney(-36, 'ar')).toMatch(/^⁦−/)
    expect(formatSignedMoney(5, 'fr')).toMatch(/^⁦\+/)
    const fLine = notificationLine(row({ amount: 12, label: 'PK-0013', origin: '2027-Q1' }), fr, 'fr').text
    expect(fLine.startsWith(`${fr.notify.kinds.prime_correction} : `)).toBe(true)
  })
})

describe('printing', () => {
  it('the whole statement for finance, with the GM and finance signature boxes', () => {
    expect(PRINT).toContain("session.permissions.has('staff.read') && !session.permissions.has('expenses.pay')")
    expect(PRINT).toContain('<SignBox label={d.signGm}')
    expect(PRINT).toContain('<SignBox label={d.signFinance}')
    expect(PRINT).toContain('<AmountWords amount={grand / 1000}')
    expect(KASHF).toContain('/imprimer?q=')
  })

  it('one slip per employee, «استلمت»; the employee prints only his own', () => {
    expect(SLIP).toContain('if (!staffSide && !own) redirect(')
    expect(SLIP).toContain('<SignBox label={d.signEmployee}')
    expect(KASHF).toContain('/waraqa?q=')
    expect(MINE).toContain('/kashf/waraqa?q=')
  })
})

describe('the words', () => {
  const KEYS = ['corrTitle', 'corrHint', 'corrMineHint', 'corrJar', 'corrOrigin', 'corrAway', 'debtLine', 'debtHint', 'leftoverNote', 'jarCorrectionNote', 'closeCorrections', 'printBtn', 'slipBtn', 'slipTitle', 'printTitle', 'printedOn', 'signGm', 'signFinance', 'signEmployee', 'signHint'] as const

  it('every new text exists in Arabic and French, and French keeps its thin space', () => {
    const a = primeDict('ar') as unknown as Record<string, unknown>
    const f = primeDict('fr') as unknown as Record<string, unknown>
    for (const k of KEYS) {
      expect(typeof a[k], k).toBe('string')
      expect(typeof f[k], k).toBe('string')
      expect(String(f[k]), k).not.toMatch(/ [:;?!]/)
    }
    expect(primeDict('ar').err.reopen_next_closed).toBeTruthy()
    expect(primeDict('fr').closeBlocked.previous_review).toContain(' :')
    expect(ar.notify.kinds.prime_correction).toBe('تصحيح في بريمك')
    expect(fr.notify.kinds.prime_correction).toBeTruthy()
  })
})
