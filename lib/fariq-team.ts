import { fillText, formatNumber } from '@/lib/format'

/**
 * «الفريق»: النشاط، النقاط، والإنجازات (Saif، 12/12/2026: «add another box for the company team … what they worked,
 * updates, the points system … what they did in the platform»؛ اختار «نقاط + البريم»).
 *
 * كلّ شيء يتحسب من سجلّ التدقيق (audit_logs): شكون عمل شنوّة ووقتاش. النقاط = مجموع نقاط القواعد
 * (team_point_rules: فعل ← نقاط، تتبدّل من الإدارة)؛ فعل بلا قاعدة = 0. البريم (الفلوس) يقعد كيما هو، في صفحاتو.
 *
 * دوال صافية: لا قاعدة ولا شبكة.
 */

/** أنواع الخدمة: كلّ فعل يتبع نوع بأوّل كلمة فيه (request.status ← request ← «الحرفاء والمطالب») */
export const WORK_KINDS = ['clients', 'estimates', 'sites', 'purchases', 'partners', 'packs', 'content', 'catalog', 'team', 'other'] as const
export type WorkKind = (typeof WORK_KINDS)[number]

const FAMILY_KIND: Record<string, WorkKind> = {
  request: 'clients',
  citizen: 'clients',
  client_offer: 'clients',
  offer: 'clients',
  consultation: 'clients',
  conversion: 'clients',
  document: 'clients',
  person: 'clients',
  project: 'clients',
  estimate: 'estimates',
  metre: 'estimates',
  budget: 'estimates',
  lot: 'estimates',
  workitem: 'estimates',
  rate: 'estimates',
  ratios: 'estimates',
  site: 'sites',
  tache: 'sites',
  report: 'sites',
  mission: 'sites',
  labor: 'sites',
  purchase: 'purchases',
  expense: 'purchases',
  provider: 'purchases',
  supplier: 'partners',
  partner: 'partners',
  prospect: 'partners',
  pro: 'partners',
  opening: 'partners',
  pack: 'packs',
  card: 'packs',
  card_request: 'packs',
  ad: 'packs',
  social: 'content',
  story: 'content',
  media: 'content',
  meta: 'content',
  portfolio: 'content',
  model: 'content',
  article: 'catalog',
  material: 'catalog',
  price: 'catalog',
  price_watch: 'catalog',
  unit: 'catalog',
  category: 'catalog',
  hasiba: 'catalog',
  simulator: 'catalog',
  lbina: 'catalog',
  user: 'team',
  role: 'team',
  staff: 'team',
  prime: 'team',
  emails: 'team',
  sms: 'team',
}

export const kindOf = (action: string): WorkKind => FAMILY_KIND[action.split('.')[0]] ?? 'other'

/** فعل كيما يتكتب في القاعدة: «family.verb» بحروف صغار */
export const isActionCode = (s: string): boolean => /^[a-z_]+\.[a-z_.]+$/.test(s) && s.length <= 80

export const POINTS_MIN = -100
export const POINTS_MAX = 1000
export const NEWS_MAX = 2000

/** الإنجازات اللي تطلع وحدها في «أخبار الفريق» */
export const WIN_ACTIONS = [
  'supplier.activate',
  'prospect.signup',
  'pack.subscribe',
  'card.activate',
  'client_offer.send',
  'project.create',
  'story.publish',
  'site.handover',
] as const

export type ActivityRow = { actor_id: string | null; action: string; created_at: string }
export type PointRule = { action: string; points: number }

export type Summary = {
  total: number
  points: number
  last: string | null
  byKind: Partial<Record<WorkKind, number>>
}

/** ملخّص كلّ واحد: كم فعل، بأنهي نوع، كم نقطة، وآخر مرّة خدم */
export function summarize(rows: readonly ActivityRow[], rules: readonly PointRule[]): Map<string, Summary> {
  const pointsOf = new Map(rules.map((r) => [r.action, r.points]))
  const out = new Map<string, Summary>()
  for (const r of rows) {
    if (!r.actor_id) continue
    const s = out.get(r.actor_id) ?? { total: 0, points: 0, last: null, byKind: {} }
    s.total += 1
    s.points += pointsOf.get(r.action) ?? 0
    const k = kindOf(r.action)
    s.byKind[k] = (s.byKind[k] ?? 0) + 1
    if (!s.last || r.created_at > s.last) s.last = r.created_at
    out.set(r.actor_id, s)
  }
  return out
}

/** الترتيب: النقاط، ومن بعد كم خدم، ومن بعد الاسم — اللي ما عمل شيء في الآخر */
export function ranking<M extends { id: string; name: string }>(members: readonly M[], sums: Map<string, Summary>): (M & { summary: Summary; rank: number })[] {
  const empty: Summary = { total: 0, points: 0, last: null, byKind: {} }
  const list = members.map((m) => ({ ...m, summary: sums.get(m.id) ?? empty, rank: 0 }))
  list.sort((a, b) => b.summary.points - a.summary.points || b.summary.total - a.summary.total || a.name.localeCompare(b.name, 'ar'))
  let rank = 0
  let prev: string | null = null
  list.forEach((m, i) => {
    const key = `${m.summary.points}|${m.summary.total}`
    if (key !== prev) rank = i + 1
    prev = key
    m.rank = rank
  })
  return list
}

export const PERIODS = ['today', 'week', 'month', 'quarter'] as const
export type Period = (typeof PERIODS)[number]
export const isPeriod = (s: unknown): s is Period => typeof s === 'string' && (PERIODS as readonly string[]).includes(s)

/** تونس على UTC+1 طول العام (ما فمّاش توقيت صيفي من 2009) */
const TUNIS_OFFSET_MS = 3_600_000

/** يوم تونس متاع وقت (YYYY-MM-DD) */
export const tunisDay = (now: Date): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tunis', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)

/**
 * بداية الفترة بتوقيت تونس، كوقت UTC (ISO): اليوم من نصّ الليل، الأسبوع من الاثنين، الشهر من نهار 1، الثلاثي من أوّل شهر فيه.
 * قبل نصّ الليل وبعدو بساعة (UTC) ما يتلخبطش: النهار نهار تونس.
 */
export function periodStart(p: Period, now: Date = new Date()): string {
  const [y, m, d] = tunisDay(now).split('-').map(Number)
  let start = Date.UTC(y, m - 1, d)
  if (p === 'week') {
    const dow = new Date(start).getUTCDay() // 0 = الأحد
    start -= ((dow + 6) % 7) * 86_400_000
  } else if (p === 'month') {
    start = Date.UTC(y, m - 1, 1)
  } else if (p === 'quarter') {
    start = Date.UTC(y, Math.floor((m - 1) / 3) * 3, 1)
  }
  return new Date(start - TUNIS_OFFSET_MS).toISOString()
}

/** «12/12 · 14:05» بتوقيت تونس — الوقت اللي شافو صاحبو */
export function tunisWhen(iso: string): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Tunis',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date(iso))
  const get = (t: string) => parts.find((x) => x.type === t)?.value ?? ''
  return `${get('day')}/${get('month')} · ${get('hour')}:${get('minute')}`
}

/** نصّ خبر: بلا فراغات في الأطراف، والأسطر الفارغة المتكرّرة سطر واحد */
export function cleanNews(raw: unknown): string | null {
  const s = String(raw ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return s.length >= 1 && s.length <= NEWS_MAX ? s : null
}

/** بداية الخبر في الإشعار: سطر واحد، 90 حرف على الأكثر */
export function newsExcerpt(body: string, max = 90): string {
  const one = body.replace(/\s+/g, ' ').trim()
  return one.length <= max ? one : `${one.slice(0, max - 1).trimEnd()}…`
}

/** نقاط قاعدة من الفورم: عدد صحيح بين الحدّين، وإلّا null */
export function parsePoints(raw: unknown): number | null {
  const s = String(raw ?? '').trim()
  if (!/^-?\d{1,4}$/.test(s)) return null
  const n = Number(s)
  return n >= POINTS_MIN && n <= POINTS_MAX ? n : null
}

// ── «نجم الشهر» وتسكير الشهر (Saif، 19/12/2026: «ابدا بـ«نجم الشهر» وتسكير الشهر» ثمّ «ابنيها بالنصيحتين»:
//    المدير يسكّر بيدّو، والجائزة كلام برك ما تدخلش في البريم ولا الخلاص) ──────────────────────────────

/** شهر كيما يتسجّل: «YYYY-MM» */
export const isMonthKey = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(s)

/** الشهر متاع وقت، بتوقيت تونس */
export const monthKeyOf = (now: Date = new Date()): string => tunisDay(now).slice(0, 7)

/** الشهر بعد n شهر (n سالب = قبل) */
export function shiftMonth(ym: string, n: number): string {
  const [y, m] = ym.split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 1 + n, 1))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

/** بداية الشهر (نهار 1، نصّ الليل في تونس) كوقت UTC (ISO) — نهايتو = بداية اللي بعدو */
export function monthStart(ym: string): string {
  const [y, m] = ym.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, 1) - TUNIS_OFFSET_MS).toISOString()
}

/** شهر وفى: قبل الشهر اللي إحنا فيه (بتوقيت تونس) */
export const isFinishedMonth = (ym: unknown, now: Date = new Date()): ym is string => isMonthKey(ym) && ym < monthKeyOf(now)

/** الأشهر اللي ينجم المدير يسكّرهم: اللي وفاو في آخر `back` شهر وما تسكّروش، الأحدث قبل */
export function closableMonths(closed: readonly string[], now: Date = new Date(), back = 6): string[] {
  const done = new Set(closed)
  const cur = monthKeyOf(now)
  const out: string[] = []
  for (let i = 1; i <= back; i++) {
    const ym = shiftMonth(cur, -i)
    if (!done.has(ym)) out.push(ym)
  }
  return out
}

/** سطر من الترتيب المسكّر: الاسم يتسجّل كيما كان، باش يقعد حتّى كان الحساب تبدّل ولّا تنحّى */
export type BoardRow = { id: string; name: string; points: number; total: number; rank: number }

/** الترتيب كيما يتسجّل نهار التسكير: اللي خدمو في الشهر برك، بنفس المراتب */
export function freezeBoard(ranked: readonly { id: string; name: string; rank: number; summary: Summary }[]): BoardRow[] {
  return ranked
    .filter((m) => m.summary.total > 0)
    .map((m) => ({ id: m.id, name: m.name, points: m.summary.points, total: m.summary.total, rank: m.rank }))
}

/** نجم الشهر: الأوّل في الترتيب (كيف يتعادلو في النقاط وفي عدد الأفعال، الزوز نجوم) — كان عندو نقاط */
export const starsOf = (board: readonly BoardRow[]): BoardRow[] => board.filter((r) => r.rank === 1 && r.points > 0)

/**
 * النجوم اللي تبان شارتهم توّا: نجوم الشهر اللي فات، كان تسكّر. شهر ما تسكّرش = حتّى شارة (نجم قديم ما يقعدش
 * يبان شهرين).
 */
export function currentStars(closed: readonly { ym: string; stars: readonly string[] }[], now: Date = new Date()): Set<string> {
  const prev = shiftMonth(monthKeyOf(now), -1)
  return new Set(closed.find((c) => c.ym === prev)?.stars ?? [])
}

export const PRIZE_MAX = 200

/** الجائزة من الفورم: كلام في سطر واحد، فارغة = بلا جائزة (null)، أطول من الحدّ = false */
export function cleanPrize(raw: unknown): string | null | false {
  const s = String(raw ?? '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!s) return null
  return s.length <= PRIZE_MAX ? s : false
}

const MONTHS_AR = ['جانفي', 'فيفري', 'مارس', 'أفريل', 'ماي', 'جوان', 'جويلية', 'أوت', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر']
const MONTHS_FR = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']

/** «نوفمبر 2026» / «novembre 2026» */
export function monthName(ym: string, locale: 'ar' | 'fr'): string {
  const [y, m] = ym.split('-').map(Number)
  return `${(locale === 'fr' ? MONTHS_FR : MONTHS_AR)[m - 1]} ${y}`
}

/** كلام الخبر متاع النجم (من القاموس: newsOne / newsMany / newsPrize / newsMore). بلا نجم = بلا خبر (null). */
export function starNewsText(
  tx: { newsOne: string; newsMany: string; newsPrize: string; newsMore: string },
  locale: 'ar' | 'fr',
  ym: string,
  stars: readonly BoardRow[],
  prize: string | null
): string | null {
  if (stars.length === 0) return null
  const names = new Intl.ListFormat(locale, { type: 'conjunction' }).format(stars.map((s) => s.name))
  const pts = stars[0].points
  const head = fillText(stars.length > 1 ? tx.newsMany : tx.newsOne, { month: monthName(ym, locale), names, pts: formatNumber(pts), n: pts })
  return [head, prize ? fillText(tx.newsPrize, { prize }) : null, tx.newsMore].filter(Boolean).join('\n\n')
}
