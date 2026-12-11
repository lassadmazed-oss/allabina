import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { primeDict } from '@/lib/i18n/prime'
import {
  PRIME_DEFAULTS,
  cleanTiers,
  parseDinarMillimes,
  parsePercentBp,
  pctLabel,
  personPrime,
  primeRoles,
  teamPrime,
  tierProgress,
  tieredAmount,
  type PrimeRule,
} from '@/lib/prime'

/**
 * «قواعد البريم» (Saif 11/12/2026: «عطينا حاجة بروبورسيون مزيانة للإيكيب كاملة … محفّزة»، ثمّ «ابنيها بالنسب هذي …
 * كل شيء نخليه بارامترابل من الادمين. نجموا نبدلوا القواعد ونجموا نزيدوا ونجموا ننقصوا»).
 */

const read = (f: string) => readFileSync(f, 'utf8')
const SQL = read('supabase/migrations/20270425120000_bareme_prime.sql')
const ACTIONS = read('lib/actions/prime.ts')

let n = 0
const rule = (over: Partial<PrimeRule>): PrimeRule => ({
  id: `r${++n}`,
  source: 'platform_new',
  to_jar: false,
  role_ar: 'الكوميرسيال',
  role_fr: 'Commercial',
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

// النسب اللي قبلها Saif، كيما في الترحيلة
const SEED: PrimeRule[] = [
  rule({ rate_bp: 1200, tiers: [{ from: 3_000_000, rate: 1500 }, { from: 9_000_000, rate: 1800 }] }),
  rule({ to_jar: true, role_ar: null, role_fr: null, rate_bp: 500 }),
  rule({ source: 'platform_renewal', rate_bp: 500 }),
  rule({ source: 'platform_renewal', to_jar: true, role_ar: null, role_fr: null, rate_bp: 500 }),
  rule({ source: 'construction', role_ar: 'رئيس المشروع', rate_bp: 50 }),
  rule({ source: 'construction', rate_bp: 40 }),
  rule({ source: 'construction', role_ar: 'المكتب الفنّي', rate_bp: 30 }),
  rule({ source: 'construction', to_jar: true, role_ar: null, role_fr: null, rate_bp: 30 }),
  rule({ id: 'visit', source: 'activity', unit_ar: 'زيارة مؤهّلة', rate_bp: null, amount_millimes: 1000 }),
  rule({ id: 'story', source: 'activity', unit_ar: 'قصّة نجاح مقبولة', rate_bp: null, amount_millimes: 20000 }),
  rule({ id: 'weekly', source: 'activity', role_ar: 'رئيس المشروع', unit_ar: 'رابور أسبوعي كامل', rate_bp: null, amount_millimes: 5000 }),
  rule({ id: 'study', source: 'activity', role_ar: 'المكتب الفنّي', unit_ar: 'دراسة ولّا مخطّطات مقبولة', rate_bp: null, amount_millimes: 25000 }),
  rule({ id: 'complex', source: 'activity', role_ar: 'المكتب الفنّي', unit_ar: 'دراسة معقّدة مقبولة', rate_bp: null, amount_millimes: 50000 }),
]

describe('the proportions he accepted are the first version', () => {
  it('the migration seeds them once, and only if the table is empty', () => {
    expect(SQL).toContain(`'[{"from": 3000000, "rate": 1500}, {"from": 9000000, "rate": 1800}]'`)
    for (const v of ['1200,', ' 500,', ' 50,', ' 40,', ' 30,', ' 1000,', ' 20000,', ' 5000,', ' 25000,', ' 50000,']) expect(SQL).toContain(v)
    expect(SQL).toContain('where not exists (select 1 from prime_rules)')
  })

  it('a rule is a percentage of money or an amount per activity unit, never both; the jar takes money only', () => {
    expect(SQL).toContain("check ((source = 'activity') = (amount_millimes is not null))")
    expect(SQL).toContain("check ((source = 'activity') = (rate_bp is null))")
    expect(SQL).toContain("check (not (to_jar and source = 'activity'))")
    expect(SQL).toContain('check (not to_jar or jsonb_array_length(tiers) = 0)')
    expect(SQL).toContain('alter table prime_rules enable row level security')
    expect(SQL).toContain('alter table prime_settings enable row level security')
  })

  it('settings default: 20 % red line, 16,57 % charges, 100 000 DT team goal, split by days', () => {
    expect(SQL).toContain('ceiling_bp integer not null default 2000')
    expect(SQL).toContain('charges_bp integer not null default 1657')
    expect(SQL).toContain('jar_goal_millimes bigint not null default 100000000')
    expect(PRIME_DEFAULTS).toMatchObject({ ceiling_bp: 2000, charges_bp: 1657, jar_goal_millimes: 100_000_000, jar_split: 'days' })
  })
})

describe('the numbers the admin types', () => {
  it('percent: 12 · 0,4 · 16.57 · ٢٫٥; more than two decimals, zero or over 100 refused', () => {
    expect(parsePercentBp('12')).toBe(1200)
    expect(parsePercentBp('0,4')).toBe(40)
    expect(parsePercentBp('16.57')).toBe(1657)
    expect(parsePercentBp('٢٫٥')).toBe(250)
    expect(parsePercentBp('0.005')).toBeNull()
    expect(parsePercentBp('0')).toBeNull()
    expect(parsePercentBp('0', { allowZero: true })).toBe(0)
    expect(parsePercentBp('101')).toBeNull()
    expect(parsePercentBp('abc')).toBeNull()
  })

  it('dinars: 1 · 2,5 · 4 350,250 → millimes; more than three decimals refused', () => {
    expect(parseDinarMillimes('1')).toBe(1000)
    expect(parseDinarMillimes('2,5')).toBe(2500)
    expect(parseDinarMillimes('4 350,250')).toBe(4_350_250)
    expect(parseDinarMillimes('1,2345')).toBeNull()
    expect(parseDinarMillimes('0')).toBeNull()
    expect(parseDinarMillimes('0', { allowZero: true })).toBe(0)
  })

  it('tiers: empty rows dropped, each above the last, the rate never goes down', () => {
    expect(cleanTiers([{ from: '3000', rate: '15' }, { from: '', rate: '' }, { from: '9000', rate: '18' }], 1200)).toEqual([
      { from: 3_000_000, rate: 1500 },
      { from: 9_000_000, rate: 1800 },
    ])
    expect(cleanTiers([{ from: '9000', rate: '18' }, { from: '3000', rate: '20' }], 1200)).toBe('tier_order')
    expect(cleanTiers([{ from: '3000', rate: '10' }], 1200)).toBe('tier_order')
    expect(cleanTiers([{ from: '3000', rate: '' }], 1200)).toBe('tier_invalid')
  })

  it('a percentage keeps its sign inside the isolate and drops trailing zeros', () => {
    expect(pctLabel(1200)).toBe('⁦12 %⁩')
    expect(pctLabel(150)).toBe('⁦1,5 %⁩')
    expect(pctLabel(40)).toBe('⁦0,4 %⁩')
    expect(pctLabel(1657)).toBe('⁦16,57 %⁩')
  })
})

describe('what one person earns', () => {
  it('the agent: 12 % then 15 % then 18 % on the part above each step', () => {
    expect(tieredAmount(2_870_400, 1200, SEED[0].tiers)).toBe(344_448) // one premium yearly pack
    expect(tieredAmount(6_000_000, 1200, SEED[0].tiers)).toBe(810_000)
    expect(tieredAmount(12_000_000, 1200, SEED[0].tiers)).toBe(1_800_000)
  })

  it('«باقيلك …»: how far to the next step and its rate, then the last step', () => {
    expect(tierProgress(6_000_000, 1200, SEED[0].tiers)).toEqual({ rate: 1500, prevFrom: 3_000_000, next: { remaining: 3_000_000, rate: 1800, from: 9_000_000 } })
    expect(tierProgress(12_000_000, 1200, SEED[0].tiers).next).toBeNull()
  })

  it('the agent with 6 000 DT, 60 visits and one story: 890 DT', () => {
    const p = personPrime(SEED, 'الكوميرسيال', { money: { platform_new: 6_000_000 }, counts: { visit: 60, story: 1 } })
    expect(p.total).toBe(890_000)
    expect(p.lines.some((l) => l.rule.to_jar)).toBe(false)
  })

  it('an average contract (131 100 DT HT): chief 655,500 · agent 524,400 · technical 393,300', () => {
    const c = { money: { construction: 131_100_000 }, counts: {} }
    expect(personPrime(SEED, 'رئيس المشروع', c).total).toBe(655_500)
    expect(personPrime(SEED, 'الكوميرسيال', c).total).toBe(524_400)
    expect(personPrime(SEED, 'المكتب الفنّي', c).total).toBe(393_300)
  })

  it('a removed rule counts for nobody', () => {
    const off = SEED.map((r) => (r.id === 'story' ? { ...r, active: false } : r))
    expect(personPrime(off, 'الكوميرسيال', { money: {}, counts: { story: 3 } }).total).toBe(0)
    expect(primeRoles(SEED).map((r) => r.ar)).toEqual(['الكوميرسيال', 'رئيس المشروع', 'المكتب الفنّي'])
  })
})

describe('the whole team in a quarter', () => {
  const example = {
    money: { platform_new: 12_000_000, platform_renewal: 3_000_000, construction: 131_100_000 },
    heads: { الكوميرسيال: 2, 'رئيس المشروع': 1, 'المكتب الفنّي': 2 },
    others: 2,
    counts: { visit: 120, story: 2, weekly: 12, study: 4, complex: 1 },
  }

  it('each role, the jar, and the cost against the gross margin', () => {
    const t = teamPrime(SEED, PRIME_DEFAULTS, example)
    expect(t.roles.map((r) => [r.role, r.total, r.perPerson])).toEqual([
      ['الكوميرسيال', 2_454_400, 1_227_200],
      ['رئيس المشروع', 715_500, 715_500],
      ['المكتب الفنّي', 543_300, 271_650],
    ])
    expect(t.jar).toMatchObject({ total: 1_143_300, released: true, heads: 7, perPerson: 163_329 })
    expect(t.cost).toMatchObject({ bonus: 4_856_500, margin: 33_165_000, ratioBp: 1464, level: 'ok' })
    expect(t.cost.withCharges).toBe(4_856_500 + Math.round((4_856_500 * 1657) / 10000))
  })

  it('below the goal the jar waits for the next quarter; nobody in a role, no bonus for it', () => {
    const t = teamPrime(SEED, { ...PRIME_DEFAULTS, jar_goal_millimes: 500_000_000 }, { ...example, heads: { ...example.heads, 'المكتب الفنّي': 0 } })
    expect(t.jar.released).toBe(false)
    expect(t.jar.perPerson).toBe(0)
    expect(t.roles.find((r) => r.role === 'المكتب الفنّي')).toMatchObject({ heads: 0, total: 0 })
  })

  it('packs alone at the top step go over the 20 % red line', () => {
    const t = teamPrime(SEED, PRIME_DEFAULTS, { money: { platform_new: 24_000_000 }, heads: { الكوميرسيال: 1 }, others: 0, counts: {} })
    expect(t.cost.level).toBe('over')
  })
})

describe('the admin changes the rules', () => {
  it('every action needs staff.manage and writes the log; «ننقصوا» archives, never deletes', () => {
    for (const name of ['savePrimeRuleAction', 'setPrimeRuleActiveAction', 'savePrimeSettingsAction']) {
      const at = ACTIONS.indexOf(`export async function ${name}(`)
      expect(at, name).toBeGreaterThan(-1)
      expect(ACTIONS.slice(at, at + 400)).toContain("await requireStaff(locale, 'staff.manage')")
    }
    for (const a of ["'prime.rule_add'", "'prime.rule_edit'", "'prime.rule_on'", "'prime.rule_off'", "'prime.settings'"]) expect(ACTIONS).toContain(a)
    expect(ACTIONS).not.toMatch(/\.delete\(/)
  })

  it('every code the actions send has its Arabic and French text', () => {
    const ar = primeDict('ar')
    const fr = primeDict('fr')
    const codes = [...ACTIONS.matchAll(/fail\('(\w+)'\)|return fail\(cleaned\)|'(rule_added|rule_saved|rule_on|rule_off|settings_saved)'/g)].map((m) => m[1] ?? m[2]).filter(Boolean)
    for (const c of [...codes, 'tier_invalid', 'tier_order', 'settings_invalid']) {
      const has = (d: typeof ar) => c in d.err || c in d.ok
      expect(has(ar), c).toBe(true)
      expect(has(fr), c).toBe(true)
    }
  })

  it('French puts a thin space before « : ? ; » and never a plain one', () => {
    const walk = (v: unknown): string[] => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(walk) : [])
    for (const s of walk(primeDict('fr'))) expect(s, s).not.toMatch(/ [:?;!]/)
  })

  it('the two pages are in the admin search, under the team', () => {
    const pages = read('lib/admin-pages.ts')
    expect(pages).toContain("{ path: '/equipe/primes', right: 'staff.read', under: '/equipe'")
    for (const a of ['prime.rule_add', 'prime.rule_edit', 'prime.rule_off', 'prime.rule_on', 'prime.settings']) {
      expect(read('lib/i18n/ar.ts')).toContain(`'${a}':`)
      expect(read('lib/i18n/fr.ts')).toContain(`'${a}':`)
    }
    expect(pages).toContain("{ path: '/equipe/primes/simulateur', right: 'staff.read', under: '/equipe'")
  })
})
