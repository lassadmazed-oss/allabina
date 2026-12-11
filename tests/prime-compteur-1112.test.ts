import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { primeDict } from '@/lib/i18n/prime'
import {
  PRIME_COUNTERS,
  PRIME_DEFAULTS,
  addMonths,
  htFromTtc,
  isFirstYear,
  quarterBoard,
  quarterFromKey,
  quarterOf,
  quarterWindow,
  serviceDays,
  shiftQuarter,
  type PrimeRule,
  type QuarterPerson,
} from '@/lib/prime'

/**
 * «بريمي» والعدّاد — القطعة 1 (11/12/2026، Saif: «ابدا بالقطعة 1 بالاقتراحات هذي»): الثلاثيات جانفي–مارس…، من 1 جانفي
 * 2027؛ الدور من بطاقة المنصب؛ الصندوق بأيّام الخدمة؛ البطاقة والإشهار من بعد؛ الكشف والخلاص في القطعة 3.
 */

const read = (f: string) => readFileSync(f, 'utf8')
const SQL = read('supabase/migrations/20270426120000_prime_compteur.sql')
const QUERIES = read('lib/prime-queries.ts')

let n = 0
const rule = (over: Partial<PrimeRule>): PrimeRule => ({
  id: `r${++n}`,
  source: 'platform_new',
  to_jar: false,
  role_ar: 'الكوميرسيال',
  role_fr: null,
  unit_ar: null,
  unit_fr: null,
  note_ar: null,
  note_fr: null,
  rate_bp: 1200,
  tiers: [],
  amount_millimes: null,
  counter: over.source === 'activity' ? 'manual' : null,
  active: true,
  sort: n * 10,
  ...over,
})

const RULES: PrimeRule[] = [
  rule({ rate_bp: 1200, tiers: [{ from: 3_000_000, rate: 1500 }, { from: 9_000_000, rate: 1800 }] }),
  rule({ to_jar: true, role_ar: null, rate_bp: 500 }),
  rule({ source: 'construction', role_ar: 'رئيس المشروع', rate_bp: 50 }),
  rule({ source: 'construction', to_jar: true, role_ar: null, rate_bp: 30 }),
  rule({ source: 'activity', unit_ar: 'زيارة مؤهّلة', rate_bp: null, amount_millimes: 1000, counter: 'prospect_visit' }),
  rule({ source: 'activity', unit_ar: 'قصّة نجاح مقبولة', rate_bp: null, amount_millimes: 20000, counter: 'story_approved' }),
  rule({ source: 'activity', role_ar: 'رئيس المشروع', unit_ar: 'رابور أسبوعي كامل', rate_bp: null, amount_millimes: 5000, counter: 'weekly_report' }),
  rule({ source: 'activity', role_ar: 'المكتب الفنّي', unit_ar: 'دراسة', rate_bp: null, amount_millimes: 25000, counter: 'manual' }),
]

const person = (over: Partial<QuarterPerson>): QuarterPerson => ({ id: 'p', name: 'x', role: null, days: 0, money: {}, counts: {}, ...over })

describe('quarters: January–March, April–June, July–September, October–December', () => {
  it('the quarter of a day, its key, and the one before and after', () => {
    expect(quarterOf('2026-12-11')).toEqual({ key: '2026-Q4', year: 2026, q: 4, from: '2026-10-01', to: '2026-12-31' })
    expect(quarterOf('2027-02-28')).toMatchObject({ key: '2027-Q1', from: '2027-01-01', to: '2027-03-31' })
    expect(shiftQuarter(quarterOf('2026-12-11'), 1).key).toBe('2027-Q1')
    expect(shiftQuarter(quarterOf('2027-01-05'), -1).key).toBe('2026-Q4')
    expect(shiftQuarter(quarterOf('2027-05-05'), -6).key).toBe('2025-Q4')
  })

  it('a key from the link, or the quarter of today when it is wrong', () => {
    expect(quarterFromKey('2027-Q3', '2026-12-11')).toMatchObject({ from: '2027-07-01', to: '2027-09-30' })
    for (const bad of [undefined, '', '2027-Q5', '2027Q1', '1999-Q1', "2027-Q1' or 1=1"]) expect(quarterFromKey(bad, '2026-12-11').key).toBe('2026-Q4')
  })

  it('before the start day the quarter is a trial; a quarter that starts on its way counts from the start day; the running one stops today', () => {
    expect(quarterWindow(quarterOf('2026-12-11'), '2027-01-01', '2026-12-11')).toEqual({ from: '2026-10-01', to: '2026-12-11', trial: true, running: true })
    expect(quarterWindow(quarterOf('2027-02-01'), '2027-01-01', '2027-04-02')).toEqual({ from: '2027-01-01', to: '2027-03-31', trial: false, running: false })
    expect(quarterWindow(quarterOf('2027-02-01'), '2027-02-15', '2027-03-01')).toMatchObject({ from: '2027-02-15', to: '2027-03-01', trial: false })
    expect(quarterWindow(quarterOf('2027-02-01'), '2027-01-01', '2026-12-11')).toBeNull()
    expect(PRIME_DEFAULTS.starts_on).toBe('2027-01-01')
    expect(SQL).toContain("add column if not exists starts_on date not null default date '2027-01-01'")
  })
})

describe('what the counter reads', () => {
  it('a pack invoice is «first year» until 12 months after the company’s first paid invoice', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28')
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29')
    expect(addMonths('2026-12-11', 12)).toBe('2027-12-11')
    expect(isFirstYear('2027-12-10', '2026-12-11')).toBe(true)
    expect(isFirstYear('2027-12-11', '2026-12-11')).toBe(false)
  })

  it('a client payment is TTC: HT with the contract VAT', () => {
    expect(htFromTtc(20_000_000, 19)).toBe(16_806_723)
    expect(htFromTtc(1_000_000, 0)).toBe(1_000_000)
  })

  it('days in service: the assignments joined, never a day twice, cut to the window', () => {
    const p = [
      { starts_on: '2026-03-01', ends_on: '2026-11-30' },
      { starts_on: '2026-11-15', ends_on: null },
    ]
    expect(serviceDays(p, '2026-10-01', '2026-12-11')).toBe(72)
    expect(serviceDays([{ starts_on: '2026-03-01', ends_on: '2026-11-30' }], '2026-10-01', '2026-12-11')).toBe(61)
    expect(serviceDays([{ starts_on: '2027-01-01', ends_on: null }], '2026-10-01', '2026-12-11')).toBe(0)
  })

  it('reads only what really happened', () => {
    expect(QUERIES).toContain(".from('pack_invoices').select('id, ref, supplier_id, amount_ht, paid_on').eq('status', 'paid')")
    expect(QUERIES).toContain(".from('client_payments').select('id, project_id, amount, paid_on').is('cancelled_at', null)")
    expect(QUERIES).toContain(".eq('kind', 'visit')")
    expect(QUERIES).toContain(".eq('outcome', 'reached')")
    expect(QUERIES).toContain(".from('partner_prospect_stories').select('agent_id').eq('status', 'approved')")
    expect(QUERIES).toContain(".from('site_weekly_reports').select('sent_by').eq('status', 'validated')")
    expect(QUERIES).toContain(".is('deleted_at', null)")
    // a company counts once per agent and quarter
    expect(QUERIES).toContain('const key = `${v.created_by}|${v.prospect_id}`')
  })
})

describe('the real quarter', () => {
  const agent = person({ id: 'a', role: 'الكوميرسيال', days: 61, money: { platform_new: 1_249_500 }, counts: { prospect_visit: 1, weekly_report: 4 } })
  const sami = person({ id: 's', role: 'الكوميرسيال', days: 72 })
  const boss = person({ id: 'b', role: null, days: 72, counts: { weekly_report: 1 } })
  const totals = { platform_new: 1_249_500, platform_renewal: 0, construction: 16_806_723 }

  it('each one by the rules of his role; units only from the counter the rule names; nothing for a role with no rule', () => {
    const q = quarterBoard(RULES, PRIME_DEFAULTS, { people: [agent, sami, boss], totals })
    const a = q.rows.find((r) => r.person.id === 'a')!
    expect(a.total).toBe(149_940 + 1_000) // 12 % of 1 249,500 + one visit; his weekly reports are not his role’s
    expect(q.rows.find((r) => r.person.id === 's')!.total).toBe(0)
    expect(q.rows.find((r) => r.person.id === 'b')!.total).toBe(0)
  })

  it('the jar fills from all the money; below the goal it waits, and still counts in the cost', () => {
    const q = quarterBoard(RULES, PRIME_DEFAULTS, { people: [agent, sami, boss], totals })
    expect(q.jar).toMatchObject({ total: 62_475 + 50_420, released: false, collected: 18_056_223, heads: 3, days: 205 })
    expect(q.rows.every((r) => r.jarShare === 0)).toBe(true)
    expect(q.cost.bonus).toBe(150_940 + 112_895)
  })

  it('above the goal: split by days in service, or equally; someone with no role still gets his share', () => {
    const goal = { ...PRIME_DEFAULTS, jar_goal_millimes: 10_000_000 }
    const byDays = quarterBoard(RULES, goal, { people: [agent, sami, boss], totals })
    expect(byDays.jar.released).toBe(true)
    expect(byDays.rows.map((r) => r.jarShare)).toEqual([Math.round((112_895 * 61) / 205), Math.round((112_895 * 72) / 205), Math.round((112_895 * 72) / 205)])
    const equal = quarterBoard(RULES, { ...goal, jar_split: 'equal' }, { people: [agent, sami, boss], totals })
    expect(equal.rows.map((r) => r.jarShare)).toEqual([37_632, 37_632, 37_632])
    expect(equal.rows.find((r) => r.person.id === 'b')!.grand).toBe(37_632)
  })

  it('a manual rule never counts by itself (it comes with the manager’s lines)', () => {
    const tech = person({ id: 't', role: 'المكتب الفنّي', days: 10, counts: { manual: 9 } })
    expect(quarterBoard(RULES, PRIME_DEFAULTS, { people: [tech], totals }).rows[0].total).toBe(0)
  })
})

describe('in the admin', () => {
  it('the position card carries the bonus role; an activity rule says where it counts from', () => {
    expect(SQL).toContain('add column if not exists prime_role text')
    expect(SQL).toContain("counter in ('manual', 'prospect_visit', 'story_approved', 'weekly_report')")
    expect(SQL).toContain("check ((source = 'activity') = (counter is not null))")
    expect(SQL).toContain("when 'زيارة مؤهّلة' then 'prospect_visit'")
    expect(SQL).toContain("when 'رابور أسبوعي كامل' then 'weekly_report'")
    expect(read('lib/actions/fariq.ts')).toContain("prime_role: opt(form, 'prime_role')")
    const actions = read('lib/actions/prime.ts')
    expect(actions).toContain("if (isActivity && !isPrimeCounter(rawCounter)) return fail('generic')")
    expect(actions).toContain('starts_on: startsOn')
  })

  it('«بريمي» for every staff member, the quarter for whoever reads the team; each sees only his own line', () => {
    const pages = read('lib/admin-pages.ts')
    expect(pages).toContain("{ path: '/compte/prime', free: true")
    expect(pages).toContain("{ path: '/equipe/primes/trimestre', right: 'staff.read', under: '/equipe'")
    const mine = read('app/[locale]/admin/compte/prime/page.tsx')
    expect(mine).toContain('const mine = board.rows.find((r) => r.person.id === fileId)')
    expect(mine).not.toMatch(/board\.rows\.map|rows\.map\(/)
    expect(read('app/[locale]/admin/equipe/primes/trimestre/page.tsx')).toContain("await requireStaff(locale, 'staff.read')")
  })

  it('every counter has its words in Arabic and French', () => {
    for (const locale of ['ar', 'fr'] as const) {
      const d = primeDict(locale)
      for (const c of PRIME_COUNTERS) {
        expect(d.counters[c], `${locale} ${c}`).toBeTruthy()
        expect(d.counterShort[c], `${locale} ${c}`).toBeTruthy()
        expect(d.units[c], `${locale} ${c}`).toContain('{n}')
      }
      for (const q of [1, 2, 3, 4] as const) expect(d.quarterName[q]).toContain('{y}')
    }
  })
})
