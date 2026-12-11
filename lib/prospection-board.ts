import { prospectGroup } from '@/lib/prospects'

/**
 * «Prospection» كيما مزاد (10/12/2026، Saif: «البروسبكسيون عندنا هونية مش ندخلوا شركات … مش يمشيولهم لي كوميرسيال
 * … ويديموهم شنو يربحوا في الباك هذا»، ثمّ «نبدا»). الشركات في أربعة أعمدة: نزوروها ← زرناها ← قالت إيه ← حلّت حسابها.
 * العون التجاري يشوف شركاتو برك، و5 برك في «نزوروها»؛ المدير يشوف الكلّ وحصيلة كلّ عون.
 *
 * ما فمّا حتّى حالة جديدة في القاعدة: العمود يتقرا من مرحلة البطاقة (partner_prospects.status) كيما هي.
 * دوال صافية بلا قاعدة: الصفحة والاختبارات ينادو عليها.
 */

export const BOARD_COLUMNS = ['visit', 'visited', 'yes', 'account'] as const
export type BoardColumn = (typeof BOARD_COLUMNS)[number]

/** هدف الزيارات في النهار، وقدّاش شركة يشوف العون التجاري في «نزوروها» */
export const DAILY_VISITS = 5

/** في كلّ عمود، للمدير (العمود الطويل يتقصّ ويقول قدّاش بقى) */
export const PER_COLUMN = 60

const COLUMN_OF: Record<string, BoardColumn> = {
  new: 'visit',
  qualified: 'visit',
  contacted: 'visited',
  meeting: 'visited',
  agreed: 'yes',
  invited: 'yes',
  review: 'account',
  active: 'account',
}

/** عمود البطاقة؛ «مأجّل» و«رافض» (ولّا مرحلة ما نعرفوهاش) ← مطويين تحت الأعمدة */
export const columnOf = (status: string): BoardColumn | 'closed' => COLUMN_OF[status] ?? 'closed'

export const BOARD_GROUPS = ['all', 'suppliers', 'architects'] as const
export type BoardGroup = (typeof BOARD_GROUPS)[number]
export const isBoardGroup = (v: string | null | undefined): v is BoardGroup => (BOARD_GROUPS as readonly string[]).includes(v ?? '')

/** «مزوّدين» = الشركات (كلّ صنف موش معماري)، «معماريين» = المعماري ومهندس الديكور */
export function inGroup(trade: string | null, group: BoardGroup): boolean {
  if (group === 'all') return true
  const g = prospectGroup(trade)
  const architect = g === 'architectes' || g === 'interieur'
  return group === 'architects' ? architect : !architect
}

export type BoardRow = {
  id: string
  ref: string
  company_name: string
  trade: string | null
  phone: string | null
  governorate_code: string | null
  status: string
  owner_id: string | null
  next_step_on: string | null
  postponed_until: string | null
  stage_changed_at: string | null
  created_at: string
}

const CLOSED_FOR_GOOD: readonly string[] = ['review', 'active', 'refused']

/**
 * «عاود ارجعلها»: الخطوة الجاية نهارها جا ولّا فات (موش بعد الحساب ولا الرفض)، ولّا التأجيل وفى.
 * أوسع من «فات وقتها» (isOverdue: قبل اليوم برك): اللي نهارها اليوم تبان من الصباح.
 */
export function isDue(r: Pick<BoardRow, 'status' | 'next_step_on' | 'postponed_until'>, today: string): boolean {
  if (r.status === 'postponed') return !!r.postponed_until && r.postponed_until <= today
  return !CLOSED_FOR_GOOD.includes(r.status) && !!r.next_step_on && r.next_step_on <= today
}

/** «نزوروها»: اللي نهارها جا الأوّلين (الأقدم نهار)، من بعد الأقدم دخولاً — كيما مزاد، الخدمة اللي تستنّى الأقدم أوّلاً */
export function visitOrder(rows: readonly BoardRow[], today: string): BoardRow[] {
  return [...rows].sort((a, b) => {
    const da = isDue(a, today)
    const db = isDue(b, today)
    if (da !== db) return da ? -1 : 1
    if (da && db && a.next_step_on !== b.next_step_on) return (a.next_step_on ?? '').localeCompare(b.next_step_on ?? '')
    return a.created_at.localeCompare(b.created_at) || a.ref.localeCompare(b.ref, 'en', { numeric: true })
  })
}

/** «قالت إيه» و«حلّت حسابها» والمطويّة: آخر تبديل مرحلة الأوّل (اللي تحرّكت توّا فوق) — كيما مزاد، اللي تعمل الأحدث أوّلاً */
const movedAt = (r: BoardRow): string => r.stage_changed_at ?? r.created_at
const newestFirst = (rows: readonly BoardRow[]): BoardRow[] =>
  [...rows].sort((a, b) => movedAt(b).localeCompare(movedAt(a)) || b.ref.localeCompare(a.ref, 'en', { numeric: true }))

export type Board = {
  columns: Record<BoardColumn, BoardRow[]>
  /** قدّاش في كلّ عمود قبل القصّ */
  totals: Record<BoardColumn, number>
  closed: BoardRow[]
  due: number
}

/**
 * اللوحة من البطاقات اللي يشوفها (متاعو ولّا الكلّ): `visitLimit` للعون التجاري = 5 في «نزوروها»، والمدير = PER_COLUMN.
 */
export function buildBoard(rows: readonly BoardRow[], today: string, visitLimit: number): Board {
  const by: Record<BoardColumn, BoardRow[]> = { visit: [], visited: [], yes: [], account: [] }
  const closed: BoardRow[] = []
  for (const r of rows) {
    const c = columnOf(r.status)
    if (c === 'closed') closed.push(r)
    else by[c].push(r)
  }
  const totals = { visit: by.visit.length, visited: by.visited.length, yes: by.yes.length, account: by.account.length }
  return {
    columns: {
      visit: visitOrder(by.visit, today).slice(0, visitLimit),
      visited: visitOrder(by.visited, today).slice(0, PER_COLUMN),
      yes: newestFirst(by.yes).slice(0, PER_COLUMN),
      account: newestFirst(by.account).slice(0, PER_COLUMN),
    },
    totals,
    closed: newestFirst(closed).slice(0, PER_COLUMN),
    due: rows.filter((r) => isDue(r, today)).length,
  }
}

// ── الأرقام: من سجلّ البطاقات (partner_prospect_contacts) ──────────────────────────

/** سطر من السجلّ: زيارة (kind visit) ولّا تبديل مرحلة (kind stage) */
export type BoardEvent = {
  prospect_id: string
  kind: string
  stage_from: string | null
  stage_to: string | null
  created_by: string | null
  created_at: string
}

const BEFORE_YES: readonly string[] = ['new', 'qualified', 'contacted', 'meeting', 'postponed']

/** «قالت إيه»: دخلت «موافق» ولّا قفزت للحساب من قبل الموافقة (زيارة «تمّ التسجيل») */
export const isYes = (e: Pick<BoardEvent, 'kind' | 'stage_from' | 'stage_to'>): boolean =>
  e.kind === 'stage' && (e.stage_to === 'agreed' || (e.stage_to === 'review' && BEFORE_YES.includes(e.stage_from ?? '')))

/** «حلّت حسابها»: البطاقة ولّات «قيد المراجعة» (التسجيل من رابط الدعوة، ولّا العون كتب «تمّ التسجيل») */
export const isAccount = (e: Pick<BoardEvent, 'kind' | 'stage_to'>): boolean => e.kind === 'stage' && e.stage_to === 'review'

export const isRefusal = (e: Pick<BoardEvent, 'kind' | 'stage_to'>): boolean => e.kind === 'stage' && e.stage_to === 'refused'

export type Figures = { visits: number; yes: number; accounts: number; refused: number }

/**
 * الأرقام متاع مجموعة بطاقات: الزيارات بالشركة (زيارتين لنفس الشركة = وحدة)، والباقي بالبطاقة.
 * `cards`: البطاقات اللي نحسبو عليها (متاع عون، ولّا الكلّ). الزيارة تتحسب للّي كتبها (`visitor`) كان معطى.
 */
export function figuresOf(events: readonly BoardEvent[], cards: ReadonlySet<string> | null, visitor?: string): Figures {
  const visited = new Set<string>()
  const yes = new Set<string>()
  const accounts = new Set<string>()
  const refused = new Set<string>()
  for (const e of events) {
    if (e.kind === 'visit') {
      if (visitor ? e.created_by === visitor : !cards || cards.has(e.prospect_id)) visited.add(e.prospect_id)
      continue
    }
    if (cards && !cards.has(e.prospect_id)) continue
    if (isYes(e)) yes.add(e.prospect_id)
    if (isAccount(e)) accounts.add(e.prospect_id)
    if (isRefusal(e)) refused.add(e.prospect_id)
  }
  return { visits: visited.size, yes: yes.size, accounts: accounts.size, refused: refused.size }
}

export type TeamLine = Figures & { userId: string }

/**
 * حصيلة كلّ عون في المدّة. كلّ رقم يتحسب لواحد برك، باش مجموع الأسطر = المجموع الفوق:
 * - الزيارة: للّي كتبها؛
 * - «قالت إيه» و«رفضت»: للّي كتب التبديل، وإلّا (التسجيل من رابط الدعوة ما يكتبوش حدّ) لصاحب البطاقة؛
 * - «حلّت حسابها»: لصاحب البطاقة (هي اللي حلّتو من الرابط اللي بعثهولها)، وإلّا للّي كتب.
 * اللي ما عملش حتّى شيء ما يبانش. الترتيب: الأكثر زيارات، من بعد الأكثر «إيه».
 */
export function teamLines(events: readonly BoardEvent[], owners: ReadonlyMap<string, string | null>): TeamLine[] {
  const people = new Map<string, { visits: Set<string>; yes: Set<string>; accounts: Set<string>; refused: Set<string> }>()
  const add = (who: string | null | undefined, key: 'visits' | 'yes' | 'accounts' | 'refused', prospect: string) => {
    if (!who) return
    let line = people.get(who)
    if (!line) people.set(who, (line = { visits: new Set(), yes: new Set(), accounts: new Set(), refused: new Set() }))
    line[key].add(prospect)
  }
  for (const e of events) {
    const owner = owners.get(e.prospect_id) ?? null
    if (e.kind === 'visit') add(e.created_by, 'visits', e.prospect_id)
    if (isYes(e)) add(e.created_by ?? owner, 'yes', e.prospect_id)
    if (isRefusal(e)) add(e.created_by ?? owner, 'refused', e.prospect_id)
    if (isAccount(e)) add(owner ?? e.created_by, 'accounts', e.prospect_id)
  }
  return [...people]
    .map(([userId, l]) => ({ userId, visits: l.visits.size, yes: l.yes.size, accounts: l.accounts.size, refused: l.refused.size }))
    .sort((a, b) => b.visits - a.visits || b.yes - a.yes || a.userId.localeCompare(b.userId))
}

// ── المدّة ───────────────────────────────────────────────────────────────────

export const RANGES = ['day', 'week', 'month'] as const
export type Range = (typeof RANGES)[number]
export const isRange = (v: string | null | undefined): v is Range => (RANGES as readonly string[]).includes(v ?? '')

/** أوّل نهار في المدّة (تاريخ تونس YYYY-MM-DD): اليوم، الاثنين متاع الجمعة هذي، ولّا أوّل الشهر */
export function rangeStart(range: Range, today: string): string {
  if (range === 'day') return today
  if (range === 'month') return `${today.slice(0, 8)}01`
  const d = new Date(`${today}T00:00:00Z`)
  const back = (d.getUTCDay() + 6) % 7 // الاثنين = 0
  return new Date(d.getTime() - back * 86400000).toISOString().slice(0, 10)
}

// ── شكون يشوف شنوّة ──────────────────────────────────────────────────────────

/** حساب فريق كلّ أدوارو «عون تجاري»: بعد الدخول يوصل للوحة ديراكت */
export const isCommercialOnly = (staffRoles: readonly string[]): boolean => staffRoles.length > 0 && staffRoles.every((r) => r === 'agent_commercial')

// ── صفحة العون (Saif 11/12/2026: «كل ادمينستراتور كوميرسيال … نكتب يخرج لنا اسمه شنو عمل وشنو ما عملش») ─────────

const TUNIS_MS = 3600000 // تونس UTC+1، بلا ساعة صيفية

/** نهار تونس (YYYY-MM-DD) متاع وقت مخزّن */
export const tunisDayOf = (ts: string): string => new Date(Date.parse(ts) + TUNIS_MS).toISOString().slice(0, 10)

/** ساعة تونس (HH:MM) متاع وقت مخزّن */
export const tunisTimeOf = (ts: string): string => new Date(Date.parse(ts) + TUNIS_MS).toISOString().slice(11, 16)

/** سطر من سجلّ البطاقات كيما يتقرا في صفحة العون: مكالمة، زيارة، رسالة، إيميل، ولّا تبديل مرحلة */
export type AgentEntry = {
  prospect_id: string
  kind: string
  outcome: string | null
  stage_from: string | null
  stage_to: string | null
  note: string | null
  created_by: string | null
  created_at: string
}

export type Missed = BoardRow & { since: string; late: boolean }

/**
 * «شنو ما عملش اليوم»: شركاتو اللي جا نهارها (موعد، «ارجع نهار…»، متابعة) وما كتب عليها حتّى حاجة اليوم — لا زيارة،
 * لا مكالمة، لا تبديل. `late` = نهارها فات قبل اليوم (موعد فات بلا زيارة). الأقدم نهار الأوّل.
 */
export function missedToday(rows: readonly BoardRow[], entries: readonly Pick<AgentEntry, 'prospect_id' | 'created_at'>[], today: string): Missed[] {
  const touched = new Set(entries.filter((e) => tunisDayOf(e.created_at) === today).map((e) => e.prospect_id))
  return rows
    .filter((r) => isDue(r, today) && !touched.has(r.id))
    .map((r) => {
      const since = (r.status === 'postponed' ? r.postponed_until : r.next_step_on) ?? today
      return { ...r, since, late: since < today }
    })
    .sort((a, b) => a.since.localeCompare(b.since) || a.ref.localeCompare(b.ref, 'en', { numeric: true }))
}

/**
 * «شنو عمل»: اللي كتبو هو، والحسابات اللي تحلّو من الرابط متاعو على شركاتو (التسجيل من رابط الدعوة ما يكتبوش حدّ) —
 * نفس القسمة متاع `teamLines`. الأحدث الأوّل.
 */
export function agentLog(userId: string, own: readonly AgentEntry[], team: readonly BoardEvent[], cards: ReadonlySet<string>): (AgentEntry & { byLink: boolean })[] {
  const mine = own.filter((e) => e.created_by === userId).map((e) => ({ ...e, byLink: false }))
  const viaLink = team
    .filter((e) => !e.created_by && cards.has(e.prospect_id) && isAccount(e))
    .map((e) => ({ ...e, outcome: null, note: null, byLink: true }))
  return [...mine, ...viaLink].sort((a, b) => b.created_at.localeCompare(a.created_at))
}
