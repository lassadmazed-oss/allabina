/**
 * «الإحصائيات» (سيف، 23/12/2026) — الفترات، الجمع والمقارنة. دوال صافية؛ القراءة من القاعدة في lib/stats-data.ts.
 */

/** تفاصيل الزيارات تتمسح بعدها (الـcron كلّ ليلة، وسياسة الخصوصية تقولها)؛ مجموع كلّ نهار يقعد */
export const KEEP_DAYS = 90
/** أطول فترة تتطلب */
export const MAX_DAYS = 366

export const PERIODS = ['today', '7', '30', '90', 'custom'] as const
export type PeriodKey = (typeof PERIODS)[number]
export type StatsPeriod = { key: PeriodKey; from: string; to: string; prevFrom: string; prevTo: string; days: number }

const DAY = /^\d{4}-\d{2}-\d{2}$/
const isDay = (v: string | undefined): v is string => !!v && DAY.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
export const daysIn = (from: string, to: string): number => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1

/** الفترة من الرابط: 7 أيّام كي ما يختار شيء. تاريخ غالط ولّا مقلوب يتصلّح، وما تفوتش اليوم. */
export function statsPeriod(sp: { p?: string; from?: string; to?: string }, today: string): StatsPeriod {
  const key: PeriodKey = (PERIODS as readonly string[]).includes(sp.p ?? '') ? (sp.p as PeriodKey) : '7'
  let from = today
  let to = today
  if (key === 'custom') {
    const a = isDay(sp.from) ? sp.from : addDays(today, -6)
    const b = isDay(sp.to) ? sp.to : today
    from = a < b ? a : b
    to = a < b ? b : a
    if (to > today) to = today
    if (from > to) from = to
    if (daysIn(from, to) > MAX_DAYS) from = addDays(to, 1 - MAX_DAYS)
  } else if (key !== 'today') from = addDays(today, 1 - Number(key))
  const days = daysIn(from, to)
  return { key, from, to, prevFrom: addDays(from, -days), prevTo: addDays(from, -1), days }
}

export type Sums = { visitors: number; visits: number; views: number; seconds: number }
export type StatRow = Sums & { dim: string; key: string }
export type StatDay = Sums & { day: string }
export type BizKind = 'account' | 'request' | 'consultation' | 'call_me' | 'lead' | 'card'
export type StatsAnswer = { since: string | null; days: StatDay[]; rows: StatRow[]; biz: { day: string; what: BizKind; n: number }[] }
export const NO_STATS: StatsAnswer = { since: null, days: [], rows: [], biz: [] }

export const totals = (a: StatsAnswer): Sums =>
  a.days.reduce((s, d) => ({ visitors: s.visitors + d.visitors, visits: s.visits + d.visits, views: s.views + d.views, seconds: s.seconds + d.seconds }), { visitors: 0, visits: 0, views: 0, seconds: 0 })

export const bizCount = (a: StatsAnswer, what: BizKind): number => a.biz.reduce((n, b) => n + (b.what === what ? b.n : 0), 0)

/** سطور تصنيف واحد، الأكثر زوّار قبل */
export const rowsOf = (a: StatsAnswer, dim: string): StatRow[] => a.rows.filter((r) => r.dim === dim)
export const rowOf = (a: StatsAnswer, dim: string, key: string): StatRow | undefined => a.rows.find((r) => r.dim === dim && r.key === key)

/** الفرق بالمئة على الفترة اللي قبلها؛ null كي ما فمّا بشنوّة نقارنو */
export function change(now: number, before: number): number | null {
  return before > 0 ? Math.round(((now - before) / before) * 100) : null
}

/** المقارنة صحيحة كان الفترة اللي قبلها كلّها بعد ما بدا التسجيل */
export const comparable = (since: string | null, prevFrom: string): boolean => since !== null && since <= prevFrom

/**
 * نهار مازال ما كملش (سيف 28/12/2026: «صلّح المقارنة»): 62 زائر حتّى نصف النهار كانو يتقارنو بـ94 متاع البارح كامل ويطلع
 * «▼ 34 %»، والحقيقة في نفس الساعة كانو 33. كي الفترة تكمل اليوم، آخر نهار في الفترة اللي قبلها يتقصّ في نفس الساعة.
 */
export const sameHourBefore = (period: Pick<StatsPeriod, 'to' | 'days'>, today: string, now: number): Date | null =>
  period.to === today ? new Date(now - period.days * 86_400_000) : null

/** نهار حتّى ساعة معيّنة (site_day_until)؛ known: false كي تفاصيلو تمسحت */
export type DayUntil = Sums & { day: string; known: boolean; account: number; request: number }

/** الفترة اللي قبلها، وآخر نهارها حتّى نفس الساعة. تفاصيلو تمسحت: تقعد كيما هي */
export function cutLastDay(a: StatsAnswer, until: DayUntil | null): StatsAnswer {
  if (!until || !until.known) return a
  const { day, visitors, visits, views, seconds } = until
  return {
    ...a,
    days: [...a.days.filter((d) => d.day !== day), { day, visitors, visits, views, seconds }],
    biz: [
      ...a.biz.filter((b) => b.day !== day || (b.what !== 'account' && b.what !== 'request')),
      { day, what: 'account', n: until.account },
      { day, what: 'request', n: until.request },
    ],
  }
}

export type Bar = { from: string; to: string; visitors: number; views: number }

/** أعمدة الرسم: كلّ نهار حتّى 31، بعدها كلّ 7 أيّام، وبعد 26 عمود كلّ 30 يوم. نهار بلا زوّار = 0، موش ناقص. */
export function barsOf(days: readonly StatDay[], from: string, to: string): { size: 1 | 7 | 30; bars: Bar[] } {
  const n = daysIn(from, to)
  const size = n <= 31 ? 1 : n <= 182 ? 7 : 30
  const bars: Bar[] = []
  // آخر عمود يكمل بآخر نهار: العمود الناقص يكون الأوّل، موش اليوم
  for (let end = to; end >= from; end = addDays(end, -size)) {
    const start = addDays(end, 1 - size)
    bars.unshift({ from: start < from ? from : start, to: end, visitors: 0, views: 0 })
  }
  for (const d of days) {
    const b = bars.find((x) => d.day >= x.from && d.day <= x.to)
    if (b) {
      b.visitors += d.visitors
      b.views += d.views
    }
  }
  return { size, bars }
}

export type FunnelStep = { key: 'visitors' | 'simulator' | 'finished' | 'call_me' | 'account' | 'request'; n: number; share: number | null }

/** من الزيارة للمطلب. الحسابات والمطالب من جداولها (نفس الأرقام اللي في الفوق)، فتنجّم وحدة تفوت اللي قبلها. */
export function funnelOf(a: StatsAnswer): FunnelStep[] {
  const visitors = totals(a).visitors
  const n = (v: number): number | null => (visitors > 0 ? (v / visitors) * 100 : null)
  const steps: [FunnelStep['key'], number][] = [
    ['visitors', visitors],
    ['simulator', rowOf(a, 'page', '/simulateur')?.visitors ?? 0],
    ['finished', rowOf(a, 'event', 'sim_done')?.visitors ?? 0],
    ['call_me', bizCount(a, 'call_me')],
    ['account', bizCount(a, 'account')],
    ['request', bizCount(a, 'request')],
  ]
  return steps.map(([key, v]) => ({ key, n: v, share: n(v) }))
}

export type SimStep = { step: string; at: number; id: string; reached: number; stopped: number }

/** أسئلة المحاكي بالترتيب: قدّاش وصلّو، وقدّاش وقفو فيه (وما كمّلوش) */
export function simSteps(a: StatsAnswer): SimStep[] {
  const stops = new Map(rowsOf(a, 'simstop').map((r) => [r.key, r.visits]))
  return rowsOf(a, 'simstep')
    .map((r) => {
      const [at, id] = r.key.split(':')
      return { step: r.key, at: Number(at) || 0, id: id ?? '', reached: r.visits, stopped: stops.get(r.key) ?? 0 }
    })
    .sort((x, y) => x.at - y.at || x.id.localeCompare(y.id))
}

/** أنواع الناس في القائمة */
export const PEOPLE_TYPES = ['all', 'client', 'company', 'team', 'noaccount'] as const
export type PeopleType = (typeof PEOPLE_TYPES)[number]
export const PEOPLE_SORTS = ['active', 'new', 'name'] as const
export type PeopleSort = (typeof PEOPLE_SORTS)[number]
export const PEOPLE_PER_PAGE = 50

export type Person = {
  key: string
  user_id: string | null
  citizen_id: string | null
  supplier_id: string | null
  name: string
  phone: string | null
  email: string | null
  company: string | null
  governorate: string | null
  is_staff: boolean
  is_client: boolean
  is_company: boolean
  has_account: boolean
  status: string
  created_at: string
  last_login: string | null
  last_seen: string | null
  visits: number
  views: number
  last_action: string | null
  last_action_at: string | null
  active_at: string | null
  last_page: string | null
  last_item: string | null
}

/** «u<uuid>» حساب، «c<uuid>» حريف بلا حساب، «s<uuid>» شركة بلا حساب */
export function personKey(v: string): { kind: 'u' | 'c' | 's'; id: string } | null {
  const m = /^([ucs])([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/.exec(v)
  return m ? { kind: m[1] as 'u' | 'c' | 's', id: m[2] } : null
}

/** كلمة البحث بلا رموز متاع القاعدة («%» و«_») */
export const cleanSearch = (v: string | undefined): string => (v ?? '').replace(/[%_\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60)
