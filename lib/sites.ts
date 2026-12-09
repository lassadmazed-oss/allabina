import { convertTax } from '@/lib/calc'
import { slugify } from '@/lib/form'

/**
 * متابعة الحضيرة وقصّة النجاح — القواعد الخالصة (بلا قاعدة ولا جلسة).
 *
 * طلب صاحب المشروع (18/11/2026): «كلّ واحد يكون عندو انترفاس يعمل فيها شنوّا عمل …
 * رابور كلّ نهار … مصروف الخدّامة … ويتكوّن دوسي بالإيتاب نتاعو بتصاورو … نسمّيوها
 * السكسس ستوري».
 *
 * من يرى ماذا:
 *   · sites.work    — يدخل الحضائر التي هو في فريقها، ولا يرى غيرها.
 *   · sites.all     — يدخل الحضائر كلّها.
 *   · sites.team · sites.tasks · sites.pay · sites.costs · sites.story — ما يفعله في حضائره: يكوّن
 *     الفريق، يوزّع المهامّ، يكتب الخدّامة، يسجّل المصاريف، يحضّر القصّة. كلّ واحدة تُعطى للشخص وحدها.
 *   · sites.supply · sites.receive — يطلب سلعة لحضيرته، ويسجّل استلامها يوم تصل.
 *   · sites.transport — يطلب نقلة لحضيرته؛ المكتب يقرّر فيها، وتُسجَّل في مصاريف يومها بضغطة.
 *   · sites.validate — يصادق على تقرير اليوم (مصاريفه تدخل دفتر المال) وينشر القصّة.
 */

export const SITE_ROLES = ['chef_projet', 'chef_chantier', 'architecte', 'architecte_interieur', 'ingenieur', 'autre'] as const
export type SiteRole = (typeof SITE_ROLES)[number]
export const isSiteRole = (v: string): v is SiteRole => (SITE_ROLES as readonly string[]).includes(v)

/** الصفة المقترحة لعضوٍ جديد: من دوره في المنصّة */
export function defaultSiteRole(roles: readonly string[]): SiteRole {
  for (const r of ['chef_projet', 'chef_chantier', 'architecte_interieur', 'architecte', 'ingenieur'] as const) {
    if (roles.includes(r)) return r
  }
  return 'autre'
}

export type SiteAccess = {
  /** في فريق هذه الحضيرة */
  member: boolean
  role: SiteRole | null
  /** يدخل الحضائر كلّها، لا حضائر فريقه وحدها (ويكتب تقرير يوم قديم) */
  all: boolean
  /** يكوّن فريق الحضيرة */
  team: boolean
  /** يوزّع المهامّ ويحدّث تقدّم المراحل */
  tasks: boolean
  /** يكتب خدّامة اليوم وأجورهم */
  pay: boolean
  /** يسجّل مصاريف اليوم الأخرى: موادّ، معدّات، نقل */
  expenses: boolean
  /** يسيّر تقرير اليوم (مرحلته، طقسه، إرساله): من يكتب الخدّامة أو المصاريف */
  costs: boolean
  /** يطلب سلعة لحضيرته */
  supply: boolean
  /** يسجّل استلام السلعة التي وصلت حضيرته */
  receive: boolean
  /** يطلب نقلة لحضيرته (25/11/2026) */
  transport: boolean
  /** يحضّر قصّة النجاح */
  story: boolean
  /** يصادق على التقارير وينشر القصّة */
  validator: boolean
}

/**
 * باب الحضيرة (24/11/2026): الصلاحية للشخص، والحضيرة لفريقها. من له «الحضائر كلّها» يدخل أيّ حضيرة؛
 * غيره يدخل الحضائر التي وُضع في فريقها وحدها («يظهروا له كان المشاريع اللي عطيناهم له») — وما يفعله
 * فيها هو ما أُعطي له هو: يوزّع المهامّ أو لا، يكتب الخدّامة أو لا، يسجّل المصاريف أو لا.
 * صفته في الفريق (رئيس حضيرة، معماري…) تُعرض ولا تفتح باباً.
 */
export function accessOf(permissions: ReadonlySet<string>, memberRole: string | null): SiteAccess | null {
  if (!permissions.has('sites.work')) return null
  const all = permissions.has('sites.all')
  const role = memberRole && isSiteRole(memberRole) ? memberRole : null
  if (!all && !role) return null
  const pay = permissions.has('sites.pay')
  const expenses = permissions.has('sites.costs')
  return {
    member: role !== null,
    role,
    all,
    team: permissions.has('sites.team'),
    tasks: permissions.has('sites.tasks'),
    pay,
    expenses,
    costs: pay || expenses,
    supply: permissions.has('sites.supply'),
    receive: permissions.has('sites.receive'),
    transport: permissions.has('sites.transport'),
    story: permissions.has('sites.story'),
    // «كان الإدارة تصادق … هو عون إداري صحيح في الإدارة، أما ما يصدقش» (صاحب المشروع، 28/11/2026): اللي في فريق
    // الحضيرة ما يصادقش على تقاريرها ولا يرجّعها، حتّى كان دورو فيه «يصادق»؛ يصادق على الحضائر اللي موش في فريقها
    validator: permissions.has('sites.validate') && role === null,
  }
}

// ───────────────────────────────────────────────── تقرير اليوم

export const WEATHERS = ['beau', 'nuageux', 'pluie', 'vent', 'chaleur'] as const
export const isWeather = (v: string): boolean => (WEATHERS as readonly string[]).includes(v)

export const REPORT_STATUSES = ['draft', 'submitted', 'validated'] as const
export type ReportStatus = (typeof REPORT_STATUSES)[number]

/** مصاريف غير اليد العاملة — رموزها رموز دفتر المصاريف */
export const COST_KINDS = ['materials', 'equipment', 'transport', 'other'] as const
export type CostKind = (typeof COST_KINDS)[number]
export const isCostKind = (v: string): v is CostKind => (COST_KINDS as readonly string[]).includes(v)

/** نسب الأداء التي يختار منها المصادِق */
export const VAT_CHOICES = [0, 7, 13, 19] as const
export const isVatChoice = (v: number): boolean => (VAT_CHOICES as readonly number[]).includes(v)

/**
 * النسبة المقترحة يوم الكتابة: الأجور والنقل بلا أداء، وما يُشرى بفاتورة بتسعة عشر.
 * المصادِق يصحّحها سطراً سطراً قبل أن تدخل الدفتر.
 */
export const defaultVat = (kind: string): number => (kind === 'labor' || kind === 'transport' ? 0 : 19)

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
export const isIsoDate = (v: string): boolean => ISO_DATE.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`))

/**
 * «اليوم» في الحضيرة هو يوم تونس، لا يوم الخادم (UTC): تقريرٌ يُكتب بعد منتصف الليل
 * لا يُحسب على البارحة.
 */
export const tunisToday = (now: Date = new Date()): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tunis', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)

/** كم يوماً يرجع من يكتب تقريراً فاته؛ من يدير الحضائر لا حدّ له */
export const BACKFILL_DAYS = 7

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)
}

/** تاريخ تقرير مقبول: ليس في المستقبل، وليس أقدم من المسموح */
export function reportDateOk(date: string, today: string, manager: boolean): boolean {
  if (!isIsoDate(date) || !isIsoDate(today)) return false
  const age = daysBetween(date, today)
  if (age < 0) return false
  return manager || age <= BACKFILL_DAYS
}

/** الخطوات: «هذه تعدّيني لهذه». من لا يكتب الخدّامة لا يرى خطوتها، ومن لا يسجّل المصاريف لا يرى خطوتها. */
export const REPORT_STEPS = ['jour', 'equipe', 'frais', 'photos', 'envoi'] as const
export type ReportStep = (typeof REPORT_STEPS)[number]

export type CostRights = Pick<SiteAccess, 'pay' | 'expenses'>

export const stepsFor = (who: CostRights): readonly ReportStep[] =>
  REPORT_STEPS.filter((s) => (s !== 'equipe' || who.pay) && (s !== 'frais' || who.expenses))

export function stepOf(raw: string | undefined, who: CostRights): ReportStep {
  const steps = stepsFor(who)
  return steps.find((s) => s === raw) ?? steps[0]
}

export function nextStep(step: ReportStep, who: CostRights): ReportStep {
  const steps = stepsFor(who)
  const i = steps.indexOf(step)
  return steps[Math.min(i + 1, steps.length - 1)]
}

// ───────────────────────────────────────────────── المال

const millimes = (v: number): number => Math.round(v * 1000)
const dinars = (m: number): number => m / 1000

export type CostLine = { kind: string; quantity: number; unit_amount: number; vat_rate: number }

// ───────────────────────────────────────────────── الخدّامة بأسمائهم (24/11/2026)

/** الاسم كما يُحفظ: بلا فراغات زائدة. و`workerKey` للمقارنة: «محمّد  علي» و«محمّد علي» خدّامٌ واحد. */
export const cleanWorkerName = (raw: string): string => raw.replace(/\s+/g, ' ').trim().slice(0, 80)
export const workerKey = (name: string): string => cleanWorkerName(name).toLocaleLowerCase()

export type WorkerLine = { payee: string | null; labor_category_id: string | null; unit: string; quantity: number; unit_amount: number }
export type KnownWorker = { id?: string; name: string; labor_category_id: string | null; unit: string; unit_amount: number }

// ───────────────────────────────────────────────── خلاص السبت (30/11/2026)

/**
 * «كلّ السبت … يخلّص الخدّام آخر الجمعة: الشيف من العهدة» (صاحب المشروع، 30/11/2026). الأسبوع يتسكّر نهار السبت:
 * من الأحد للسبت. نفس الحساب في القاعدة (site_week_end).
 */
const isoDay = (iso: string): Date => new Date(`${iso}T12:00:00Z`)
const isoOf = (d: Date): string => d.toISOString().slice(0, 10)

/** السبت اللي يسكّر أسبوع النهار هذا (السبت يرجّع روحو) */
export function weekEndOf(iso: string): string {
  const d = isoDay(iso)
  const add = (6 - d.getUTCDay() + 7) % 7
  d.setUTCDate(d.getUTCDate() + add)
  return isoOf(d)
}

export const isSaturday = (iso: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(iso) && isoDay(iso).getUTCDay() === 6

export function addDays(iso: string, days: number): string {
  const d = isoDay(iso)
  d.setUTCDate(d.getUTCDate() + days)
  return isoOf(d)
}

/** أوّل نهار في الأسبوع (الأحد) */
export const weekStartOf = (saturday: string): string => addDays(saturday, -6)

/** السبوت اللي يتختارو في شاشة الخلاص: السبت الجاي (ولّا اليوم) واللي قبلو */
export function recentSaturdays(today: string, count = 6): string[] {
  const first = weekEndOf(today)
  return Array.from({ length: count }, (_, i) => addDays(first, -7 * i))
}

/** تسبقة ولّا خلاص من العهدة (الشيف)؛ «settle» خلاص من المكتب (المالية، بتحويل ولّا شيك، 30/11/2026) */
export const WORKER_PAYMENT_KINDS = ['advance', 'pay', 'settle'] as const
export type WorkerPaymentKind = (typeof WORKER_PAYMENT_KINDS)[number]

/** «حضور اليوم» (الماكيتة V2، 04/12/2026): نهار كامل، نصّ نهار، غايب — وموش أكثر من ثلاثة أيّام في نهار */
export const ATTENDANCE_CHOICES = [1, 0.5, 0] as const
export const ATTENDANCE_MAX = 3

/** سطر حضور: `status` حالة التقرير (مسودّة، مبعوث، مصادق عليه) */
export type AttendanceLine = { report_date: string; quantity: number; amount: number; status?: string }

/**
 * «بالمصادقة … يدخل كيف يكتبو الشيف» (صاحب المشروع، 04/12/2026): نهار الحضور يبان في الحين كيف يكتبو الشيف، أما ما
 * يدخلش في الفلوس (المستحقّ، الباقي، الخلاص) كان بعد ما الإدارة تصادق على التقرير. سطر بلا حالة (حساب قديم) يتحسب.
 */
export const isCounted = (line: AttendanceLine): boolean => line.status === undefined || line.status === 'validated'
export type WorkerPaymentLine = { kind: WorkerPaymentKind; amount: number; week_end: string; cancelled: boolean }

export type WorkerWeek = {
  /** أيّام (ولّا أمتار) الأسبوع */
  quantity: number
  /** قدّاش استحقّ في الأسبوع */
  earned: number
  /** تسبقات الأسبوع */
  advances: number
  /** خلاص الأسبوع (كان تخلّص) */
  paid: number
  /** خلاص من المكتب في الأسبوع (المالية) */
  settled: number
  /** الباقي من الأسابيع اللي قبل (موجب: يتسال؛ سالب: خذا أكثر) */
  before: number
  /** قدّاش يتسال توّا إلى غاية السبت: الباقي من قبل + الأسبوع − التسبقات − الخلاص */
  due: number
  /** أيّام (ولّا أمتار) مكتوبة إلى غاية السبت وتستنّى المصادقة: تبان، وما تدخلش في الفلوس */
  pendingQuantity: number
  /** قدّاش تجيب الأيّام هاذي كي يتصادق عليها */
  pending: number
}

const quantityOf = (lines: readonly AttendanceLine[]): number => Math.round(lines.reduce((s, l) => s + l.quantity * 100, 0)) / 100

/**
 * حساب خدّام لأسبوع ينتهي نهار `saturday`: كلّ ما خدم إلى غاية السبت، ناقص كلّ ما خذا (تسبقة ولّا خلاص) إلى غاية
 * نفس السبت. تصحيح بعد الخلاص (نهار تبدّل، أجرة تصلّحت) يتعدّى وحدو للأسبوع الجاي. بالمليم.
 */
export function workerWeek(lines: readonly AttendanceLine[], payments: readonly WorkerPaymentLine[], saturday: string): WorkerWeek {
  const start = weekStartOf(saturday)
  const live = payments.filter((p) => !p.cancelled && p.week_end <= saturday)
  const sum = (xs: readonly number[]) => xs.reduce((s, x) => s + millimes(x), 0)
  const counted = lines.filter(isCounted)
  const waiting = lines.filter((l) => !isCounted(l) && l.report_date <= saturday)
  const inWeek = counted.filter((l) => l.report_date >= start && l.report_date <= saturday)
  const earned = sum(inWeek.map((l) => l.amount))
  const earnedBefore = sum(counted.filter((l) => l.report_date < start).map((l) => l.amount))
  const takenBefore = sum(live.filter((p) => p.week_end < saturday).map((p) => p.amount))
  const advances = sum(live.filter((p) => p.week_end === saturday && p.kind === 'advance').map((p) => p.amount))
  const paid = sum(live.filter((p) => p.week_end === saturday && p.kind === 'pay').map((p) => p.amount))
  const settled = sum(live.filter((p) => p.week_end === saturday && p.kind === 'settle').map((p) => p.amount))
  const before = earnedBefore - takenBefore
  return {
    quantity: quantityOf(inWeek),
    earned: dinars(earned),
    advances: dinars(advances),
    paid: dinars(paid),
    settled: dinars(settled),
    before: dinars(before),
    due: dinars(before + earned - advances - paid - settled),
    pendingQuantity: quantityOf(waiting),
    pending: dinars(sum(waiting.map((l) => l.amount))),
  }
}

// ───────────────────────────────────────────────── كشف الحساب (30/11/2026)

export const OFFICE_METHODS = ['especes', 'virement', 'cheque'] as const
export type OfficeMethod = (typeof OFFICE_METHODS)[number]
export const isOfficeMethod = (v: string): v is OfficeMethod => (OFFICE_METHODS as readonly string[]).includes(v)
/** التحويل والشيك بمرجع (نفس المرجع ما يتسجّلش مرّتين: القاعدة) */
export const needsReference = (method: string): boolean => method === 'virement' || method === 'cheque'
export const cleanReference = (raw: string): string => raw.replace(/\s+/g, ' ').trim().slice(0, 60)

export type WorkerStatement = { quantity: number; earned: number; advances: number; paid: number; settled: number; balance: number; pendingQuantity: number; pending: number }

/** حساب الخدّام إلى غاية نهار: كلّ ما خدم (مصادق عليه)، ناقص كلّ ما خذا (تسبقة، خلاص الشيف، خلاص المكتب) — بتاريخ الفلوس */
export function workerStatement(lines: readonly AttendanceLine[], payments: readonly (WorkerPaymentLine & { paid_on: string })[], until: string): WorkerStatement {
  const sum = (xs: readonly number[]) => xs.reduce((s, x) => s + millimes(x), 0)
  const upTo = lines.filter((l) => l.report_date <= until && isCounted(l))
  const waiting = lines.filter((l) => l.report_date <= until && !isCounted(l))
  const live = payments.filter((p) => !p.cancelled && p.paid_on <= until)
  const earned = sum(upTo.map((l) => l.amount))
  const advances = sum(live.filter((p) => p.kind === 'advance').map((p) => p.amount))
  const paid = sum(live.filter((p) => p.kind === 'pay').map((p) => p.amount))
  const settled = sum(live.filter((p) => p.kind === 'settle').map((p) => p.amount))
  return {
    quantity: quantityOf(upTo),
    earned: dinars(earned),
    advances: dinars(advances),
    paid: dinars(paid),
    settled: dinars(settled),
    balance: dinars(earned - advances - paid - settled),
    pendingQuantity: quantityOf(waiting),
    pending: dinars(sum(waiting.map((l) => l.amount))),
  }
}

export type FloatStatement = { given: number; returned: number; spent: number; paidWorkers: number; inHand: number }

/** عهدة الشيف إلى غاية نهار: تسلّم، رجّع، صرف في تقاريرو، وخلّص الخدّامة — والباقي عندو */
export function floatStatement(parts: { given: readonly number[]; returned: readonly number[]; spent: readonly number[]; paidWorkers: readonly number[] }): FloatStatement {
  const sum = (xs: readonly number[]) => xs.reduce((s, x) => s + millimes(x), 0)
  const g = sum(parts.given)
  const r = sum(parts.returned)
  const s = sum(parts.spent)
  const w = sum(parts.paidWorkers)
  return { given: dinars(g), returned: dinars(r), spent: dinars(s), paidWorkers: dinars(w), inHand: dinars(g - r - s - w) }
}

/** اللي يتعطى للخدّام كي «خلّص»: الباقي، موش أقلّ من صفر */
export const payableOf = (week: WorkerWeek): number => Math.max(0, week.due)

/**
 * خدّامة الحضيرة كما عُرفوا في تقاريرها: لكلّ اسم آخر اختصاص وآخر أجر. السطور تأتي الأحدث أوّلاً.
 * «حاجة معمّرة … ما ياخذش برشا وقت»: من خدم مرّة يُزاد بعدها بضغطة، بلا كتابة.
 */
export function knownWorkers(lines: readonly WorkerLine[]): KnownWorker[] {
  const seen = new Set<string>()
  const out: KnownWorker[] = []
  for (const line of lines) {
    const name = cleanWorkerName(line.payee ?? '')
    if (name.length < 2) continue
    const key = workerKey(name)
    if (seen.has(key)) continue
    seen.add(key)
    out.push({ name, labor_category_id: line.labor_category_id, unit: line.unit, unit_amount: line.unit_amount })
  }
  return out
}

// ───────────────────────────────────────────────── طلب السلعة والعهدة

export const NEED_STATUSES = ['sent', 'approved', 'refused'] as const
export type NeedStatus = (typeof NEED_STATUSES)[number]

/**
 * طلب النقلة (25/11/2026): يُبعث، يقرّر فيه المكتب، ثمّ يُسجَّل في مصاريف يومٍ فيصير «تمّت». سطره نُحّي من
 * مسودّة التقرير ← يرجع «موافَق عليه» (القاعدة: site_transport_cost_gone).
 */
export const TRANSPORT_STATUSES = ['sent', 'approved', 'refused', 'done'] as const
export type TransportStatus = (typeof TRANSPORT_STATUSES)[number]

/** من يرى طلبات النقلة في صفحة الحضيرة: من يطلبها، من يسجّل مصاريفها، ومن يسيّر الحضائر أو يصادق */
export const seesTransports = (access: Pick<SiteAccess, 'transport' | 'expenses' | 'all' | 'validator'>): boolean =>
  access.transport || access.expenses || access.all || access.validator

export const ADVANCE_METHODS = ['especes', 'virement', 'cheque'] as const
export const isAdvanceMethod = (v: string): boolean => (ADVANCE_METHODS as readonly string[]).includes(v)

export type FloatState = { given: number; returned: number; spent: number; pending: number; left: number }

/**
 * العهدة: ما سُلّم له، ما صرفه (سطوره في تقارير مبعوثة أو مصادَق عليها)، ما كتبه في مسودّة ولم يُبعث
 * بعد، وما بقي عنده. السالب يُعرض كما هو: صرف من جيبه أكثر ممّا سُلّم له.
 *
 * الباقي ينقص من أوّل ما يكتب المصروف، حتّى قبل ما يبعث التقرير (30/11/2026، صاحب المشروع: «كيف يصرف حاجة منها
 * تنقص … عنده 500 دينار خرج منها 20 دينار يولي عنده 480 دينار في الكاس نتاعو»). المكتوب في مسودّة يقعد يتعرض وحدو
 * («منها مازال ما تبعثش»)، وكي تنحّيه الإدارة ولّا يتنحّى من المسودّة، يرجع للباقي.
 *
 * اللي رجّعو من عهدتو يتعدّ وحدو (09/12/2026، جولة الفلوس): «تسلّم» يقعد اللي تسلّمو كامل، كيما كشف الحساب
 * (floatStatement)، والرجوع ينقص من الباقي — موش من «تسلّم» (كان يبان 350 تحت عهدة بـ600).
 */
export function floatState(given: readonly number[], spent: readonly number[], pending: readonly number[], returned: readonly number[] = []): FloatState {
  const sum = (xs: readonly number[]) => xs.reduce((s, x) => s + millimes(x), 0)
  const g = sum(given)
  const r = sum(returned)
  const s = sum(spent)
  const p = sum(pending)
  return { given: dinars(g), returned: dinars(r), spent: dinars(s), pending: dinars(p), left: dinars(g - r - s - p) }
}

export const ADVANCE_REQUEST_STATUSES = ['pending', 'given', 'refused', 'cancelled'] as const
export type AdvanceRequestStatus = (typeof ADVANCE_REQUEST_STATUSES)[number]
/** طلب تسبقة: من دينار لعشرة ملايين، بالمليم */
export const ADVANCE_REQUEST_MAX = 10_000_000
export const ADVANCE_REQUEST_REASON_MAX = 300

// ───────────────────────────────────────────────── استلام السلعة من الحضيرة (25/11/2026)

/** من يرى «السلعة الجاية»: من يستلمها، من يطلبها، ومن يسيّر الحضائر أو يصادق. الاستلام نفسه لمن أُعطيه. */
export const seesGoods = (access: Pick<SiteAccess, 'receive' | 'supply' | 'all' | 'validator'>): boolean =>
  access.receive || access.supply || access.all || access.validator

export const ORDER_AWAITING = ['sent', 'partially_received'] as const
export const isAwaiting = (status: string): boolean => (ORDER_AWAITING as readonly string[]).includes(status)

/** الباقي من سطر طلبية: ما طُلب ناقص ما وصل، بجزء الألف من الوحدة — ولا ينزل تحت الصفر */
export const remainingQuantity = (ordered: number, received: number): number => Math.max(0, Math.round(ordered * 1000) - Math.round(received * 1000)) / 1000

export type ReceptionLine = { id: string; remaining: number }
export type ReceptionError = 'quantity_invalid' | 'delivery_exceeds' | 'delivery_empty'

/**
 * ما كُتب في شاشة الاستلام ← سطور الاستلام. السطور سطور الطلبية نفسها (لا معرّف من النموذج يُصدَّق)،
 * خانة فارغة أو صفر = لم يصل، وما يفوق الباقي يُرفض هنا قبل القاعدة.
 */
export function receptionLines(
  lines: readonly ReceptionLine[],
  quantityOf: (lineId: string) => number | null | undefined
): { item: string; quantity: number }[] | ReceptionError {
  const out: { item: string; quantity: number }[] = []
  for (const line of lines) {
    const quantity = quantityOf(line.id)
    if (quantity === undefined) continue
    if (quantity === null || !Number.isFinite(quantity) || quantity < 0) return 'quantity_invalid'
    if (Math.round(quantity * 1000) > Math.round(line.remaining * 1000)) return 'delivery_exceeds'
    if (quantity > 0) out.push({ item: line.id, quantity: Math.round(quantity * 1000) / 1000 })
  }
  return out.length === 0 ? 'delivery_empty' : out
}

/** كم صورة لوصل التسليم على الطلبية الواحدة، وكم في الرفعة */
export const DELIVERY_NOTES_PER_ORDER = 12
export const DELIVERY_NOTES_PER_UPLOAD = 4

/** مبلغ السطر كما دُفع: الكمّية × ثمن الوحدة، بالملّيم */
export const lineAmount = (line: Pick<CostLine, 'quantity' | 'unit_amount'>): number =>
  dinars(Math.round(line.quantity * millimes(line.unit_amount)))

export type CostTotals = { labor: number; other: number; total: number; ht: number; vat: number }

/** مجموع اليوم: الخدّامة، الباقي، الكلّ — ثمّ دون أداء · الأداء (المبلغ المكتوب هو ما دُفع) */
export function costTotals(lines: readonly CostLine[]): CostTotals {
  let labor = 0
  let other = 0
  let ht = 0
  for (const line of lines) {
    const amount = millimes(lineAmount(line))
    if (line.kind === 'labor') labor += amount
    else other += amount
    ht += millimes(convertTax(dinars(amount), 'TTC', 'HT', line.vat_rate))
  }
  const total = labor + other
  return { labor: dinars(labor), other: dinars(other), total: dinars(total), ht: dinars(ht), vat: dinars(total - ht) }
}

// ───────────────────────────────────────────────── المهامّ

export const TASK_STATUSES = ['todo', 'doing', 'done'] as const
export type TaskStatus = (typeof TASK_STATUSES)[number]
export const isTaskStatus = (v: string): v is TaskStatus => (TASK_STATUSES as readonly string[]).includes(v)

/** متأخّرة: فات أجلها ولم تكتمل */
export const isLate = (task: { status: string; due_date: string | null }, today: string): boolean =>
  task.status !== 'done' && !!task.due_date && task.due_date < today

// ───────────────────────────────────────────────── المراحل

export type PhaseRef = { code: string }
export type PhaseState = { phase_code: string; progress: number }

export const overallProgress = (phases: readonly PhaseRef[], rows: readonly PhaseState[]): number =>
  phases.length === 0 ? 0 : Math.round(phases.reduce((sum, p) => sum + (rows.find((r) => r.phase_code === p.code)?.progress ?? 0), 0) / phases.length)

/** المرحلة الجارية: أوّل مرحلة لم تكتمل — وتقرير اليوم يُفتح عليها */
export function currentPhase<P extends PhaseRef>(phases: readonly P[], rows: readonly PhaseState[]): P | null {
  return phases.find((p) => (rows.find((r) => r.phase_code === p.code)?.progress ?? 0) < 100) ?? phases[phases.length - 1] ?? null
}

/** يجمع عناصر (تقارير، صور، مهامّ) تحت مراحلها؛ ما لا مرحلة له تحت المفتاح الفارغ */
export function byPhase<T extends { phase_code: string | null }>(items: readonly T[]): Map<string, T[]> {
  const out = new Map<string, T[]>()
  for (const item of items) {
    const key = item.phase_code ?? ''
    const list = out.get(key)
    if (list) list.push(item)
    else out.set(key, [item])
  }
  return out
}

// ───────────────────────────────────────────────── الصور والفيديو

/** كم صورة في الرفعة الواحدة: الطلب كلّه تحت سقف الاستضافة (4,5 ميغا) */
export const PHOTOS_PER_UPLOAD = 6
/** وكم صورة في تقرير اليوم الواحد — «خليه يهز تصاور الكل» (سيف، 28/11/2026): 60، والصورة تتصغّر قبل ما تطلع */
export const PHOTOS_PER_REPORT = 60
/** وكم فيديو مرفوع في تقرير اليوم (كلّ واحد 50 ميغا على الأكثر، بعد التصغير) */
export const VIDEOS_PER_REPORT = 10

const VIDEO_HOSTS: Record<string, 'youtube' | 'facebook' | 'instagram' | 'tiktok'> = {
  'youtube.com': 'youtube',
  'youtu.be': 'youtube',
  'facebook.com': 'facebook',
  'fb.watch': 'facebook',
  'instagram.com': 'instagram',
  'tiktok.com': 'tiktok',
}

/**
 * الفيديو رابطٌ إلى حيث نُشر. نقبل https وحده، ومن المنصّات المعروفة وحدها:
 * الرابط يُعرض للعموم في قصّة النجاح، فلا يُكتب فيه أيّ عنوان.
 */
export function videoHost(raw: string): 'youtube' | 'facebook' | 'instagram' | 'tiktok' | null {
  let url: URL
  try {
    url = new URL(raw.trim())
  } catch {
    return null
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return null
  const host = url.hostname.toLowerCase().replace(/^(www|m|web|vm)\./, '')
  return VIDEO_HOSTS[host] ?? null
}

// ───────────────────────────────────────────────── قصّة النجاح

/**
 * عنوان الصفحة العمومية: من العنوان الفرنسي، ثمّ ستّة محارف من معرّف المشروع تمنع التكرار —
 * «villa-a-sfax-be4e82». لا مرجع المشروع الداخلي (PRJ-…): عدد مشاريعنا ليس للعموم.
 */
export function storySlug(titleFr: string, projectId: string): string {
  const head = slugify(titleFr).slice(0, 60).replace(/-+$/, '')
  const tail = projectId.replace(/[^0-9a-f]/gi, '').slice(0, 6).toLowerCase()
  return head ? `${head}-${tail}` : `realisation-${tail}`
}

/**
 * ما يلزم قبل النشر: عنوان باللغتين، وصورة واحدة على الأقلّ مختارة للقصّة.
 * اسم المشروع الداخلي لا يُعرض للعموم أبداً (قد يحمل اسم الحريف) — العنوان يُكتب هنا.
 */
export function storyReady(story: { title_ar: string; title_fr: string } | null, storyPhotos: number): boolean {
  return !!story && story.title_ar.trim().length >= 2 && story.title_fr.trim().length >= 2 && storyPhotos >= 1
}

// ───────────────────────────────────────────────── فريق القصّة

/**
 * قصّة النجاح مهمّة وحدها (25/11/2026): «نعطيها لزوز ولا ثلاثة من الناس، اللي يمشي الصباح واللي يمشي
 * العشية … للاركتيكت اللي ماشي يصور وللانجينير اللي ماشي يصور … مش مربوطة بحاجتين».
 * التكليف هو الباب: من كُلّف بقصّة حضيرة يحضّرها ولو لم يكن في فريق أشغالها — ولا يرى منها غير قصّتها.
 */
export const STORY_SHIFTS = ['morning', 'evening', 'any'] as const
export type StoryShift = (typeof STORY_SHIFTS)[number]
export const isStoryShift = (v: string): v is StoryShift => (STORY_SHIFTS as readonly string[]).includes(v)

export type StoryAccess = {
  /** دخل من باب الحضيرة: في فريق أشغالها، أو له «الحضائر كلّها» */
  site: SiteAccess | null
  /** مكلَّف بقصّة هذه الحضيرة، ووقته */
  mission: StoryShift | null
  /** يحضّر القصّة: مكلَّف بها، أو يحمل «يحضّر قصّة النجاح» في حضيرة يدخلها */
  prepare: boolean
  /**
   * مسؤول النشر والمونتاج (25/11/2026، media.publish): هو وحدو يختار للقصّة، ينحّي، يكتب العنوان، وينشر — في
   * الحضائر الكلّ، بلا ما يكون في فريقها. «ما فما حتى واحد ينشر … إلا اللي مش نعطيوه البوبليكاسيون».
   */
  publisher: boolean
  /** يكلّف الناس بالقصّة: من يكوّن الفريق، في حضيرة يدخلها */
  manage: boolean
}

/**
 * باب القصّة. لا يفتح شيئاً من الحضيرة نفسها: تقاريرها ومهامّها ومصاريفها تبقى وراء باب الحضيرة
 * (accessOf). من لا يصوّر ولا ينشر ولا يكلّف لا يدخل.
 */
export function storyAccessOf(permissions: ReadonlySet<string>, site: SiteAccess | null, mission: string | null): StoryAccess | null {
  if (!permissions.has('sites.work')) return null
  const shift = mission && isStoryShift(mission) ? mission : null
  const publisher = permissions.has('media.publish')
  // المسؤول يصوّر زادة كان يحبّ؛ اللي يصوّرو الكلّ يمشي للخام
  const prepare = shift !== null || (site !== null && site.story) || publisher
  const manage = site !== null && site.team
  if (!prepare && !manage) return null
  return { site, mission: shift, prepare, publisher, manage }
}
