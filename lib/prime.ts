import { THIN_NBSP, ltr, parseDecimal } from '@/lib/format'

/**
 * «قواعد البريم» — الحساب وحدو، بلا قاعدة ولا خادم (يخدم في الصفحة وفي المحاكي وفي الاختبارات). 11/12/2026، Saif:
 * «عطينا حاجة بروبورسيون مزيانة للإيكيب كاملة … محفّزة»، ثمّ «كل شيء نخليه بارامترابل من الادمين».
 *
 * المبالغ بالمليم (أعداد صحيحة)، والنسب بجزء من عشرة آلاف (1200 = 12 %). كلّ سطر يتقرّب للمليم، والمجموع يجمع السطور.
 */

export const PRIME_SOURCES = ['platform_new', 'platform_renewal', 'construction', 'activity'] as const
export type PrimeSource = (typeof PRIME_SOURCES)[number]
/** الفلوس اللي تتحسب بالنسبة (موش النشاط) */
export const MONEY_SOURCES = ['platform_new', 'platform_renewal', 'construction'] as const
export type MoneySource = (typeof MONEY_SOURCES)[number]

export type PrimeTier = { from: number; rate: number }

/** منين تتحسب وحدات قاعدة النشاط (القطعة 1): الزيارات، القصص المقبولة، الرابور المأكّد، ولّا يدوي */
export const PRIME_COUNTERS = ['prospect_visit', 'story_approved', 'weekly_report', 'manual'] as const
export type PrimeCounter = (typeof PRIME_COUNTERS)[number]
export const isPrimeCounter = (v: unknown): v is PrimeCounter => typeof v === 'string' && (PRIME_COUNTERS as readonly string[]).includes(v)

export type PrimeRule = {
  id: string
  source: PrimeSource
  to_jar: boolean
  role_ar: string | null
  role_fr: string | null
  unit_ar: string | null
  unit_fr: string | null
  note_ar: string | null
  note_fr: string | null
  rate_bp: number | null
  tiers: PrimeTier[]
  amount_millimes: number | null
  /** للنشاط برك */
  counter: PrimeCounter | null
  active: boolean
  sort: number
}

export type PrimeSettings = {
  margin_platform_bp: number
  margin_construction_bp: number
  ceiling_bp: number
  charges_bp: number
  jar_goal_millimes: number
  jar_split: 'days' | 'equal'
  /** البريم يتحسب من النهار هذا؛ قبلو الثلاثي «تجربة» */
  starts_on: string
}

export const PRIME_DEFAULTS: PrimeSettings = {
  margin_platform_bp: 9000,
  margin_construction_bp: 1500,
  ceiling_bp: 2000,
  charges_bp: 1657,
  jar_goal_millimes: 100_000_000,
  jar_split: 'days',
  starts_on: '2027-01-01',
}

export const PRIME_LIMITS = { role: 80, unit: 120, note: 300, tiers: 6, amount: 100_000_000, goal: 100_000_000_000 } as const

// ── الأعداد اللي تكتبها الإدارة ─────────────────────────────────

/** «12» · «0,4» · «16.57» ← 1200 · 40 · 1657. أكثر من منزلتين بعد الفاصلة، ولّا فوق 100 %، ولّا موش رقم ← null */
export function parsePercentBp(raw: unknown, { allowZero = false } = {}): number | null {
  const n = parseDecimal(typeof raw === 'string' ? raw.trim() : raw)
  if (n == null) return null
  const frac = (String(raw).replace(/[٫,]/g, '.').split('.')[1] ?? '').trim()
  if (frac.length > 2) return null
  const bp = Math.round(n * 100)
  if (bp > 10000 || (!allowZero && bp < 1)) return null
  return bp
}

/** «1» · «2,5» · «4 350,250» دينار ← مليمات. أكثر من ثلاث منازل ← null */
export function parseDinarMillimes(raw: unknown, { allowZero = false, max = PRIME_LIMITS.amount as number } = {}): number | null {
  const n = parseDecimal(typeof raw === 'string' ? raw.trim() : raw)
  if (n == null) return null
  const frac = (String(raw).replace(/[٫,]/g, '.').split('.')[1] ?? '').trim()
  if (frac.length > 3) return null
  const m = Math.round(n * 1000)
  if (m > max || (!allowZero && m < 1)) return null
  return m
}

/**
 * الشرائح كيما كتبتهم الإدارة (الفارغ يتنحّى): كلّ شريحة تبدا فوق اللي قبلها، والنسبة ما تنقصش (الكرّاس: «المعامل ما
 * ينقصش بين شريحة وأخرى»). يرجع الشرائح مرتّبة، ولّا رمز الغلطة.
 */
export function cleanTiers(rows: { from: string; rate: string }[], baseBp: number): PrimeTier[] | 'tier_invalid' | 'tier_order' {
  const out: PrimeTier[] = []
  for (const r of rows) {
    if (!r.from.trim() && !r.rate.trim()) continue
    const from = parseDinarMillimes(r.from)
    const rate = parsePercentBp(r.rate)
    if (from == null || rate == null) return 'tier_invalid'
    out.push({ from, rate })
  }
  if (out.length > PRIME_LIMITS.tiers) return 'tier_invalid'
  let prevFrom = 0
  let prevRate = baseBp
  for (const t of out) {
    if (t.from <= prevFrom || t.rate < prevRate) return 'tier_order'
    prevFrom = t.from
    prevRate = t.rate
  }
  return out
}

/** الشرائح من القاعدة (jsonb): يقرا اللي صالح برك، مرتّب */
export function tiersOf(raw: unknown): PrimeTier[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((t) => ({ from: Number((t as PrimeTier)?.from), rate: Number((t as PrimeTier)?.rate) }))
    .filter((t) => Number.isInteger(t.from) && t.from > 0 && Number.isInteger(t.rate) && t.rate > 0 && t.rate <= 10000)
    .sort((a, b) => a.from - b.from)
}

// ── الحساب ──────────────────────────────────────────────────────

/** نسبة من مبلغ، مقرّبة للمليم */
export const percentOf = (millimes: number, bp: number): number => Math.round((Math.max(0, millimes) * bp) / 10000)

/** المبلغ بالشرائح: كلّ جزء بنسبة شريحتو (أوّل جزء بالنسبة الأولى) */
export function tieredAmount(millimes: number, baseBp: number, tiers: readonly PrimeTier[]): number {
  const total = Math.max(0, millimes)
  const steps = [{ from: 0, rate: baseBp }, ...tiers]
  let sum = 0
  for (let i = 0; i < steps.length; i++) {
    const lo = steps[i].from
    const hi = i + 1 < steps.length ? steps[i + 1].from : Infinity
    if (total <= lo) break
    sum += ((Math.min(total, hi) - lo) * steps[i].rate) / 10000
  }
  return Math.round(sum)
}

/** النسبة على الدينار الجاي، والشريحة الجاية (قدّاش باقي ونسبتها) — للخطّ «باقيلك …» */
export function tierProgress(
  millimes: number,
  baseBp: number,
  tiers: readonly PrimeTier[]
): { rate: number; next: { remaining: number; rate: number; from: number } | null; prevFrom: number } {
  const total = Math.max(0, millimes)
  let rate = baseBp
  let prevFrom = 0
  for (const t of tiers) {
    if (total >= t.from) {
      rate = t.rate
      prevFrom = t.from
    } else return { rate, prevFrom, next: { remaining: t.from - total, rate: t.rate, from: t.from } }
  }
  return { rate, prevFrom, next: null }
}

/** مبلغ قاعدة بالنسبة على قبض واحد (بشرائحها إذا عندها) */
export const ruleOnMoney = (rule: Pick<PrimeRule, 'rate_bp' | 'tiers'>, millimes: number): number =>
  rule.tiers.length ? tieredAmount(millimes, rule.rate_bp ?? 0, rule.tiers) : percentOf(millimes, rule.rate_bp ?? 0)

const roleOf = (r: Pick<PrimeRule, 'to_jar' | 'role_ar'>): string | null => (r.to_jar ? null : (r.role_ar ?? '').trim() || null)

/** الأدوار اللي عندهم قواعد ماشية، بترتيب أوّل قاعدة لكلّ دور */
export function primeRoles(rules: readonly PrimeRule[]): { ar: string; fr: string | null }[] {
  const seen = new Map<string, { ar: string; fr: string | null }>()
  for (const r of [...rules].sort((a, b) => a.sort - b.sort)) {
    const role = r.active ? roleOf(r) : null
    if (role && !seen.has(role)) seen.set(role, { ar: role, fr: r.role_fr })
  }
  return [...seen.values()]
}

export type PersonInput = { money: Partial<Record<MoneySource, number>>; counts: Record<string, number> }
export type PrimeLine = { rule: PrimeRule; base: number; amount: number }

/** «شنو يربح واحد؟» — قواعد دورو الماشية على الفلوس متاعو ووحدات النشاط متاعو */
export function personPrime(rules: readonly PrimeRule[], role: string, input: PersonInput): { lines: PrimeLine[]; total: number } {
  const lines: PrimeLine[] = []
  for (const rule of [...rules].sort((a, b) => a.sort - b.sort)) {
    if (!rule.active || roleOf(rule) !== role) continue
    if (rule.source === 'activity') {
      const n = Math.max(0, Math.floor(input.counts[rule.id] ?? 0))
      lines.push({ rule, base: n, amount: n * (rule.amount_millimes ?? 0) })
    } else {
      const base = Math.max(0, input.money[rule.source] ?? 0)
      lines.push({ rule, base, amount: ruleOnMoney(rule, base) })
    }
  }
  return { lines, total: lines.reduce((s, l) => s + l.amount, 0) }
}

export type TeamInput = {
  /** قبض الثلاثي HT لكلّ نوع فلوس، للشركة الكلّ */
  money: Partial<Record<MoneySource, number>>
  /** عدد الناس في كلّ دور */
  heads: Record<string, number>
  /** بقيّة الفريق (المالية، الإدارة، المصوّر…): ياخذو من الصندوق برك */
  others: number
  /** وحدات النشاط في الثلاثي، للدور الكلّ */
  counts: Record<string, number>
}

export type TeamResult = {
  roles: { role: string; heads: number; total: number; perPerson: number; lines: PrimeLine[] }[]
  jar: { total: number; released: boolean; goal: number; collected: number; heads: number; perPerson: number }
  cost: { bonus: number; withCharges: number; margin: number; ratioBp: number; level: 'ok' | 'near' | 'over' }
}

/**
 * «الفريق كامل في ثلاثي» — بالمعدّل: فلوس كلّ نوع تتقسم بالتساوي على ناس الدور اللي ياخذ منها (الشرائح تتحسب على نصيب
 * الواحد)، والنشاط على الدور كامل. الصندوق يتعمّر من قواعدو؛ يتقسم كي مجموع القبض يوصل للهدف، وإلّا يتأجّل. الكلفة =
 * البريم الكلّ (والصندوق معاه، خاطر يتخلّص ولو تأجّل) على الربح الخام التقديري.
 */
export function teamPrime(rules: readonly PrimeRule[], settings: PrimeSettings, input: TeamInput): TeamResult {
  const active = [...rules].filter((r) => r.active).sort((a, b) => a.sort - b.sort)
  const money = (s: MoneySource) => Math.max(0, input.money[s] ?? 0)

  const roles = primeRoles(active).map(({ ar: role }) => {
    const heads = Math.max(0, Math.floor(input.heads[role] ?? 0))
    const lines: PrimeLine[] = []
    for (const rule of active) {
      if (roleOf(rule) !== role) continue
      if (rule.source === 'activity') {
        const n = heads > 0 ? Math.max(0, Math.floor(input.counts[rule.id] ?? 0)) : 0
        lines.push({ rule, base: n, amount: n * (rule.amount_millimes ?? 0) })
      } else {
        const base = heads > 0 ? money(rule.source) : 0
        const amount = heads > 0 ? (rule.tiers.length ? ruleOnMoney(rule, Math.round(base / heads)) * heads : percentOf(base, rule.rate_bp ?? 0)) : 0
        lines.push({ rule, base, amount })
      }
    }
    const total = lines.reduce((s, l) => s + l.amount, 0)
    return { role, heads, total, perPerson: heads > 0 ? Math.round(total / heads) : 0, lines }
  })

  const jarTotal = active.filter((r) => r.to_jar && r.source !== 'activity').reduce((s, r) => s + percentOf(money(r.source as MoneySource), r.rate_bp ?? 0), 0)
  const collected = MONEY_SOURCES.reduce((s, k) => s + money(k), 0)
  const jarHeads = roles.reduce((s, r) => s + r.heads, 0) + Math.max(0, Math.floor(input.others))
  const released = collected >= settings.jar_goal_millimes && jarHeads > 0
  const jar = { total: jarTotal, released, goal: settings.jar_goal_millimes, collected, heads: jarHeads, perPerson: released ? Math.round(jarTotal / jarHeads) : 0 }

  const bonus = roles.reduce((s, r) => s + r.total, 0) + jarTotal
  return { roles, jar, cost: costOf(bonus, input.money, settings) }
}

export type PrimeCost = TeamResult['cost']

/** قدّاش يكلّف البريم (والصندوق معاه) من الربح الخام التقديري، وبالأعباء */
export function costOf(bonus: number, money: Partial<Record<MoneySource, number>>, settings: PrimeSettings): PrimeCost {
  const m = (s: MoneySource) => Math.max(0, money[s] ?? 0)
  const margin = percentOf(m('platform_new') + m('platform_renewal'), settings.margin_platform_bp) + percentOf(m('construction'), settings.margin_construction_bp)
  const ratioBp = margin > 0 ? Math.round((bonus * 10000) / margin) : bonus > 0 ? 10000 : 0
  const level = ratioBp > settings.ceiling_bp ? 'over' : ratioBp > Math.round(settings.ceiling_bp * 0.8) ? 'near' : 'ok'
  return { bonus, withCharges: bonus + percentOf(bonus, settings.charges_bp), margin, ratioBp, level }
}

/** «12 %» · «0,4 %» من نسبة بجزء من عشرة آلاف (للعرض) */
export const bpToPercent = (bp: number): number => bp / 100
/** دينار من مليمات (للعرض) */
export const millimesToDinar = (m: number): number => m / 1000

/** «12 %» · «1,5 %» · «0,4 %» — بلا أصفار زايدة، والعلامة داخل العزل (وإلّا تنقلب في جملة عربية) */
export const pctLabel = (bp: number): string => {
  const dec = bp % 100 === 0 ? 0 : bp % 10 === 0 ? 1 : 2
  return ltr(`${(bp / 100).toFixed(dec).replace('.', ',')}${THIN_NBSP}%`)
}

// ── الثلاثي الحقيقي (القطعة 1: «بريمي» والعدّاد) ─────────────────────

export type Quarter = { key: string; year: number; q: 1 | 2 | 3 | 4; from: string; to: string }

const pad = (n: number) => String(n).padStart(2, '0')
const LAST_DAY = ['03-31', '06-30', '09-30', '12-31'] as const

const quarterAt = (year: number, q: number): Quarter => {
  const qq = (((q - 1) % 4) + 4) % 4
  const y = year + Math.floor((q - 1) / 4)
  return { key: `${y}-Q${qq + 1}`, year: y, q: (qq + 1) as Quarter['q'], from: `${y}-${pad(qq * 3 + 1)}-01`, to: `${y}-${LAST_DAY[qq]}` }
}

/** الثلاثي اللي فيه النهار (YYYY-MM-DD): جانفي–مارس، أفريل–جوان، جويلية–سبتمبر، أكتوبر–ديسمبر */
export function quarterOf(day: string): Quarter {
  const [y, m] = day.split('-').map(Number)
  return quarterAt(y, Math.floor((m - 1) / 3) + 1)
}

/** «2027-Q1» من الرابط، وإلّا ثلاثي النهار */
export function quarterFromKey(key: unknown, today: string): Quarter {
  const m = typeof key === 'string' ? /^(\d{4})-Q([1-4])$/.exec(key) : null
  const y = m ? Number(m[1]) : 0
  return m && y >= 2020 && y <= 2100 ? quarterAt(y, Number(m[2])) : quarterOf(today)
}

export const shiftQuarter = (q: Quarter, n: number): Quarter => quarterAt(q.year, q.q + n)

const dayNumber = (day: string): number => Math.floor(Date.parse(`${day}T00:00:00Z`) / 86_400_000)

/** نفس النهار بعد n شهر (31 جانفي + 1 = 28/29 فيفري) */
export function addMonths(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number)
  const t = y * 12 + (m - 1) + n
  const yy = Math.floor(t / 12)
  const mm = (t % 12) + 1
  const last = new Date(Date.UTC(yy, mm, 0)).getUTCDate()
  return `${yy}-${pad(mm)}-${pad(Math.min(d, last))}`
}

/** فاتورة باك «العام الأوّل» كي تتخلّص قبل ما تكمل 12 شهر من أوّل فاتورة خالصة متاع نفس الشركة */
export const isFirstYear = (paidOn: string, firstPaidOn: string): boolean => paidOn < addMonths(firstPaidOn, 12)

/** HT من TTC بالـTVA متاع العقد (مليمات) */
export const htFromTtc = (ttc: number, vatPercent: number): number => Math.round((ttc * 100) / (100 + Math.max(0, vatPercent)))

/**
 * شبّاك الحساب: الثلاثي من نهار البداية (ولّا الثلاثي كامل كي يكون «تجربة»)، وحتّى اليوم كي يكون الثلاثي هذا.
 * null كي الثلاثي مازال ما بداش.
 */
export function quarterWindow(q: Quarter, startsOn: string, today: string): { from: string; to: string; trial: boolean; running: boolean } | null {
  const trial = q.to < startsOn
  const from = trial || q.from >= startsOn ? q.from : startsOn
  const to = q.to < today ? q.to : today
  if (from > to) return null
  return { from, to, trial, running: q.to >= today }
}

/** أيّام الخدمة في الشبّاك: اتّحاد فترات التعيين (بلا ما نعدّو نهار مرّتين) */
export function serviceDays(periods: readonly { starts_on: string; ends_on: string | null }[], from: string, to: string): number {
  const a = dayNumber(from)
  const b = dayNumber(to)
  const spans = periods
    .map((p) => [Math.max(a, dayNumber(p.starts_on)), Math.min(b, p.ends_on ? dayNumber(p.ends_on) : b)] as const)
    .filter(([s, e]) => s <= e)
    .sort((x, y) => x[0] - y[0])
  let days = 0
  let end = a - 1
  for (const [s, e] of spans) {
    const start = Math.max(s, end + 1)
    if (e >= start) days += e - start + 1
    end = Math.max(end, e)
  }
  return days
}

export type QuarterPerson = {
  id: string
  name: string
  role: string | null
  days: number
  money: Partial<Record<MoneySource, number>>
  counts: Partial<Record<PrimeCounter, number>>
  /** السطور اليدوية (القطعة 2): وحدات كلّ قاعدة «يدوي»، بمعرّف القاعدة — الدراسة العادية والمعقّدة ما يتخلّطوش */
  manual?: Partial<Record<string, number>>
}

export type QuarterRow = { person: QuarterPerson; lines: PrimeLine[]; total: number; jarShare: number; grand: number }

export type QuarterResult = {
  rows: QuarterRow[]
  /** total = own (من الثلاثي هذا) + carryIn (مرحّل من اللي قبلو)؛ carryOut = اللي يترحّل للجاي كي ما يتقسمش */
  jar: { total: number; own: number; carryIn: number; carryOut: number; released: boolean; goal: number; collected: number; heads: number; days: number }
  cost: PrimeCost
}

/**
 * الثلاثي الحقيقي: كلّ واحد بقواعد دورو على فلوسو ونشاطو (العدّاد يعطي الوحدات بنوعها، والقاعدة تقول أيّ نوع)، والصندوق
 * من القبض الكلّ — يتقسم بأيّام الخدمة (ولّا بالتساوي) كي القبض يوصل للهدف. القاعدة «يدوي» تاخذ وحداتها من السطور
 * اليدوية متاع المدير (القطعة 2)، كلّ قاعدة وحدها.
 */
export function quarterBoard(
  rules: readonly PrimeRule[],
  settings: PrimeSettings,
  input: { people: readonly QuarterPerson[]; totals: Partial<Record<MoneySource, number>>; jarCarryIn?: number }
): QuarterResult {
  const active = [...rules].filter((r) => r.active).sort((a, b) => a.sort - b.sort)
  const money = (s: MoneySource) => Math.max(0, input.totals[s] ?? 0)

  const base = input.people.map((person) => {
    const counts: Record<string, number> = {}
    for (const r of active) {
      if (r.source !== 'activity' || !r.counter) continue
      counts[r.id] = Math.max(0, r.counter === 'manual' ? (person.manual?.[r.id] ?? 0) : (person.counts[r.counter] ?? 0))
    }
    const { lines, total } = person.role ? personPrime(active, person.role, { money: person.money, counts }) : { lines: [] as PrimeLine[], total: 0 }
    return { person, lines, total }
  })

  const jarOwn = active.filter((r) => r.to_jar && r.source !== 'activity').reduce((s, r) => s + percentOf(money(r.source as MoneySource), r.rate_bp ?? 0), 0)
  // القطعة 3أ: الصندوق اللي ما تقسمش في الثلاثي اللي قبل (الكشف متاعو) يتزاد هنا
  const carryIn = Math.max(0, Math.round(input.jarCarryIn ?? 0))
  const jarTotal = jarOwn + carryIn
  const collected = MONEY_SOURCES.reduce((s, k) => s + money(k), 0)
  const inTeam = input.people.filter((p) => p.days > 0)
  const days = inTeam.reduce((s, p) => s + p.days, 0)
  const released = collected >= settings.jar_goal_millimes && inTeam.length > 0
  const shareOf = (p: QuarterPerson): number => {
    if (!released || p.days <= 0) return 0
    return settings.jar_split === 'days' ? Math.round((jarTotal * p.days) / days) : Math.round(jarTotal / inTeam.length)
  }

  const rows = base.map((r) => {
    const jarShare = shareOf(r.person)
    return { ...r, jarShare, grand: r.total + jarShare }
  })
  // الكلفة: الصندوق متاع الثلاثي هذا برك (المرحّل تحسب في ثلاثيه)
  const bonus = rows.reduce((s, r) => s + r.total, 0) + jarOwn
  return {
    rows,
    jar: { total: jarTotal, own: jarOwn, carryIn, carryOut: released ? 0 : jarTotal, released, goal: settings.jar_goal_millimes, collected, heads: inTeam.length, days },
    cost: costOf(bonus, input.totals, settings),
  }
}

// ── القطعة 3أ: الكشف ───────────────────────────────────────────

export const STATEMENT_STATUSES = ['review', 'approved'] as const
export type StatementStatus = (typeof STATEMENT_STATUSES)[number]
export const PAY_METHODS = ['transfer', 'cheque', 'cash'] as const
export type PayMethod = (typeof PAY_METHODS)[number]
export const isPayMethod = (v: unknown): v is PayMethod => typeof v === 'string' && (PAY_METHODS as readonly string[]).includes(v)

/** المبلغ النهائي متاع موظّف في الكشف: البريم + نصيبو من الصندوق + الزيادات والخصومات — وما يهبطش تحت الصفر */
export function statementTotal(prime: number, jar: number, adjustments: readonly number[]): number {
  return Math.max(0, prime + jar + adjustments.reduce((s, a) => s + a, 0))
}

/**
 * «سكّر الثلاثي» يولّي ممكن نهار بعد آخر نهار فيه، وكان الثلاثي موش «تجربة» (يكمل قبل نهار بداية البريم).
 * الثلاثي اللي قبلو، كان موش تجربة، لازم يكون تسكّر قبل (الصندوق المرحّل منّو).
 */
export function closeBlock(q: Quarter, startsOn: string, today: string, previousClosed: boolean): 'trial' | 'running' | 'previous' | null {
  if (q.to < startsOn) return 'trial'
  if (q.to >= today) return 'running'
  const prev = shiftQuarter(q, -1)
  if (prev.to >= startsOn && !previousClosed) return 'previous'
  return null
}
