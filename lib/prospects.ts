/**
 * «من نتّصل بهم» (البروسبكسيون) — بدأت باختيار صاحب المشروع (20/11/2026) للشركات المصنّعة التي في
 * ملفّه «Repertoire et Prix Bâtiment Tunisie v2»، ثمّ زاد المعماريين والمهندسين والطوبوغرافيين، كلٌّ
 * في بابه. قائمةٌ في الإدارة نتّصل بها؛ من يسجّل يصير شريكاً ظاهراً بحقّ، وقبل ذلك لا يظهر منها شيء
 * للعموم، ولا يُسمّى أحدٌ «شريكاً».
 */

import { isSupplierCategory, isTrade, signupKindOf, tradeHasBranches } from '@/lib/partners'

/**
 * مراحل الـCRM (خطّة الشركاء، 25/11/2026): «جديد → مؤهّل → تم الاتصال → موعد → موافقة مبدئية → دعوة → بيانات
 * قيد المراجعة → مفعّل. وزوز نهايات واضحات: مؤجّل بتاريخ رجوع، أو مرفوض بسبب.» نفس قيد القاعدة (ترحيل
 * crm_partenaires). «مفعّل» ما يتحطّش باليد: يلزم حساب شريك مربوط يعدّي شروط التفعيل (activationOf).
 */
export const PIPELINE = ['new', 'qualified', 'contacted', 'meeting', 'agreed', 'invited', 'review', 'active'] as const
export const ENDINGS = ['postponed', 'refused'] as const
export const PROSPECT_STATUSES = [...PIPELINE, ...ENDINGS] as const
export type ProspectStatus = (typeof PROSPECT_STATUSES)[number]
export const isProspectStatus = (v: string): v is ProspectStatus => (PROSPECT_STATUSES as readonly string[]).includes(v)

/** لون كلّ مرحلة في الصفحة */
export const STAGE_TONE: Record<ProspectStatus, 'gold' | 'blue' | 'amber' | 'gray' | 'green' | 'red'> = {
  new: 'gray',
  qualified: 'gold',
  contacted: 'blue',
  meeting: 'blue',
  agreed: 'amber',
  invited: 'amber',
  review: 'gold',
  active: 'green',
  postponed: 'gray',
  refused: 'red',
}

/** أنواع الاتصال في السجلّ، ونتيجته (جاوب / ما جاوبش). `stage` يتكتب وحدو كي تتبدّل المرحلة */
export const CONTACT_KINDS = ['call', 'visit', 'message', 'email'] as const
export type ContactKind = (typeof CONTACT_KINDS)[number]
export const isContactKind = (v: string): v is ContactKind => (CONTACT_KINDS as readonly string[]).includes(v)
export const CONTACT_OUTCOMES = ['reached', 'no_answer'] as const
export type ContactOutcome = (typeof CONTACT_OUTCOMES)[number]
export const isContactOutcome = (v: string): v is ContactOutcome => (CONTACT_OUTCOMES as readonly string[]).includes(v)

/**
 * «إذا ما جاوبش، نبرمجوا محاولتين إضافيتين في أيام مختلفة»: بعد مكالمة بلا جواب، الخطوة الجاية تتقترح بعد
 * يومين (موش نفس النهار)، وبعد ثلاث محاولات بلا جواب الصفحة تقول إلّي وفات المحاولات.
 */
export const RETRY_AFTER_DAYS = 2
export const MAX_ATTEMPTS = 3

/**
 * وقتاش المرحلة تتبدّل وحدها بعد اتصال: «جديد» و«مؤهّل» يولّيو «تمّ الاتصال» كي يجاوب. غير هكّا المرحلة
 * يبدّلها الفريق بيدّو.
 */
export function stageAfterContact(stage: string, outcome: ContactOutcome): ProspectStatus | null {
  return outcome === 'reached' && (stage === 'new' || stage === 'qualified') ? 'contacted' : null
}

/** ما يلزم مع كلّ مرحلة باش تتحفظ: المؤجّل بتاريخ رجوع، المرفوض بسبب، المفعّل بحساب شريك مفعّل */
export function stageProblem(
  stage: ProspectStatus,
  input: { postponed_until: string | null; refusal_reason: string | null; supplier_id: string | null; activated: boolean },
  today: string
): 'postponed_date' | 'refusal_reason' | 'no_partner' | 'not_activated' | null {
  if (stage === 'postponed' && (!input.postponed_until || input.postponed_until <= today)) return 'postponed_date'
  if (stage === 'refused' && !input.refusal_reason) return 'refusal_reason'
  if (stage === 'active' && !input.supplier_id) return 'no_partner'
  if (stage === 'active' && !input.activated) return 'not_activated'
  return null
}

// ─────────────────────────────────────── شروط التفعيل

/**
 * «حساب مخلوق ما يتحسبش شريك مفعّل. المزوّد يتحسب كي اللبنة تثبّت بياناته، وهو يدخل لفضائه ويكمّل بطاقة
 * الشركة وينشر 3 منتجات على الأقل بعد المراجعة. المعماري يتحسب كي يتثبّت ملفّه المهني، يدخل لفضائه ويكمّل
 * اختصاصاته، مناطق تدخّله، وطريقة استقبال مهام اللبنة.»
 * - «اللبنة تثبّت بياناته»: `coordinates_verified_at` («موثّق»؛ يرجع فارغ كي يبدّل الشريك معطياته).
 * - «يدخل لفضائه»: الحساب مقبول وإيميله مأكَّد (رابط التأكيد يدخّلو لفضائه).
 * - «بطاقة الشركة»: التقديم، الولاية، والتليفون.
 * - «طريقة استقبال المهام»: المهام اللي ياخذها (دراسة، تنسيق، متابعة) وتوفّره.
 */
export const MIN_PRODUCTS = 3
export const MISSION_TYPES = ['avant_projet', 'etude', 'design_interieur', 'coordination', 'suivi'] as const
export type MissionType = (typeof MISSION_TYPES)[number]
export const AVAILABILITY = ['available', 'limited', 'busy'] as const
export type Availability = (typeof AVAILABILITY)[number]

export type ActivationInput = {
  trade: string
  status: string
  email_confirmed_at: string | null
  coordinates_verified_at: string | null
  presentation: string | null
  governorate_code: string | null
  phone: string | null
  published_products: number
  specialties: readonly string[]
  zones: readonly string[]
  mission_types: readonly string[]
  availability: string | null
}
export type ActivationKey = 'verified' | 'space' | 'card' | 'products' | 'specialties' | 'zones' | 'missions'
export type ActivationItem = { key: ActivationKey; ok: boolean }

export function activationOf(p: ActivationInput): ActivationItem[] {
  const base: ActivationItem[] = [
    { key: 'verified', ok: !!p.coordinates_verified_at },
    { key: 'space', ok: p.status === 'active' && !!p.email_confirmed_at },
  ]
  const architect: ActivationItem[] = [
    { key: 'zones', ok: p.zones.length > 0 },
    { key: 'missions', ok: p.mission_types.length > 0 && !!p.availability },
  ]
  // الاختصاصات (فيلا، عمارة، مصحّة…) في فضاء المعماري وحدو؛ المعماري الداخلي ما عندوش قائمة اختصاصات
  if (p.trade === 'architecte') return [...base, { key: 'specialties', ok: p.specialties.length > 0 }, ...architect]
  if (p.trade === 'architecteinterieur') return [...base, ...architect]
  const card = { key: 'card' as const, ok: !!p.presentation?.trim() && !!p.governorate_code && !!p.phone }
  // البنك ما يبيعش منتجات في الكاتالوج
  if (p.trade === 'banque') return [...base, card]
  return [...base, card, { key: 'products', ok: p.published_products >= MIN_PRODUCTS }]
}
export const isActivated = (items: readonly ActivationItem[]): boolean => items.length > 0 && items.every((i) => i.ok)

// ─────────────────────────────────────── الدعوة

/**
 * «اتصال أول → رسالة تعريف بعد موافقته → موعد قصير → دعوة للفضاء → متابعة التفعيل». الدعوة رابط تسجيل خاصّ بالجهة:
 * اللي يسجّل منّو يتربط حسابو بالبطاقة وحدو. يخدم ما دامت البطاقة موش مربوطة وموش مرفوضة.
 */
export const canInvite = (p: { status: string; supplier_id: string | null }): boolean => !p.supplier_id && p.status !== 'refused' && p.status !== 'active'

/** تحضير الدعوة يحطّ البطاقة في «دعوة» كي تكون قبلها في المسار (جديد… موافقة مبدئية) */
export function stageAfterInvite(stage: string): ProspectStatus | null {
  const i = (PIPELINE as readonly string[]).indexOf(stage)
  return i >= 0 && i < PIPELINE.indexOf('invited') ? 'invited' : null
}

/** التسجيل من الدعوة: البطاقة تولّي «بيانات قيد المراجعة» كي ما وصلتلهاش؛ المؤجّل يرجع للمسار زادة */
export function stageAfterSignup(stage: string): ProspectStatus | null {
  if (stage === 'postponed') return 'review'
  const i = (PIPELINE as readonly string[]).indexOf(stage)
  return i >= 0 && i < PIPELINE.indexOf('review') ? 'review' : null
}

/** نوع الحساب والصنف المقترحين في التسجيل من صنف البطاقة (المهندس المدني والطوبوغراف: ما عندهمش فضاء) */
export function signupDefaultsOf(trade: string | null): { kind?: string; category?: string } {
  if (!trade || !isTrade(trade)) return {}
  const kind = signupKindOf(trade)
  return kind === 'fournisseur' && isSupplierCategory(trade) ? { kind, category: trade } : { kind }
}

/** واتساب يحبّ الرقم كامل بلا «+»: 216 والثمانية أرقام */
export const whatsappNumber = (phone: string | null): string | null => (phone && /^[2-9]\d{7}$/.test(phone) ? `216${phone}` : null)

// ─────────────────────────────────────── التكرار

/**
 * «الـERP ينبّه للتكرار قبل خلق بطاقة ثانية.» الاسم يتقارن بعد ما ننحّيو الشكل القانوني (SARL، Ste، شركة…)،
 * الحروف المشكولة والرموز؛ والتليفون والإيميل كيما هوما.
 */
const LEGAL_WORDS = /\b(s\.?a\.?r\.?l|s\.?u\.?a\.?r\.?l|s\.?a|ste|societe|ets|etablissements?|sprl|group|groupe|tunisie|tunisia)\b|شركة|مؤسسة|مؤسّسة|الشركة/g
export function normalizeCompany(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ًͯ-ْ]/g, '')
    .toLowerCase()
    .replace(LEGAL_WORDS, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, '')
}

export type DuplicateCandidate = { id: string; ref: string; name: string; phone: string | null; email: string | null; kind: 'prospect' | 'partner' }
export function findDuplicates(
  input: { name: string; phone: string | null; email: string | null },
  rows: readonly DuplicateCandidate[],
  exceptId?: string
): DuplicateCandidate[] {
  const key = normalizeCompany(input.name)
  const email = input.email?.trim().toLowerCase() || null
  return rows.filter((r) => {
    if (r.id === exceptId) return false
    const other = normalizeCompany(r.name)
    const sameName = key.length >= 3 && other.length >= 3 && (key === other || (Math.min(key.length, other.length) >= 5 && (key.includes(other) || other.includes(key))))
    const samePhone = !!input.phone && input.phone === r.phone
    const sameEmail = !!email && email === r.email?.trim().toLowerCase()
    return sameName || samePhone || sameEmail
  })
}

// ─────────────────────────────────────── الأسبوع

/** الاثنين اللي يبدا بيه الأسبوع (تاريخ بلا ساعة، YYYY-MM-DD) */
export function weekStart(today: string): string {
  const d = new Date(`${today}T00:00:00Z`)
  const back = (d.getUTCDay() + 6) % 7
  d.setUTCDate(d.getUTCDate() - back)
  return d.toISOString().slice(0, 10)
}
/** خطوة جاية فاتت: تاريخها قبل اليوم، والجهة ما زالت في المسار */
export const isOverdue = (p: { status: string; next_step_on: string | null }, today: string): boolean =>
  !!p.next_step_on && p.next_step_on < today && p.status !== 'active' && p.status !== 'refused'

/**
 * مهنتان في هذه القائمة وحدها (صاحب المشروع، 20/11/2026: «الانجينير جيني سيفيل وحده … ولي
 * توبوغراف وحدهم»): لا في دليل الشركاء ولا في التسجيل ولا في الباكات.
 */
export const PROSPECT_EXTRA_TRADES = ['genie_civil', 'topographe'] as const
export type ProspectExtraTrade = (typeof PROSPECT_EXTRA_TRADES)[number]
export const isProspectExtraTrade = (v: string): v is ProspectExtraTrade => (PROSPECT_EXTRA_TRADES as readonly string[]).includes(v)

/**
 * «عندك شي مقرّ آخر؟» في الاستكشاف (04/12/2026): الشركات والبنوك (ولّا جهة ما تعرفش صنفها مازال).
 * المعماري لا («يخدم بالسافوار فير نتاعو»)، ومكاتب الدراسات والطوبوغراف لا («اللي ليكيب تخرج تخدم… خليها هكاكا»).
 */
export const prospectHasBranches = (trade: string | null | undefined): boolean => !trade || (!isProspectExtraTrade(trade) && tradeHasBranches(trade))
/** مهنة مقبولة في هذه القائمة: مهن دليل الشركاء والمهنتان */
export const isProspectTrade = (v: string): boolean => isTrade(v) || isProspectExtraTrade(v)

/** الأبواب الخمسة، بهذا الترتيب في الصفحة: كلٌّ وحده كما طلب */
export const PROSPECT_GROUPS = ['societes', 'architectes', 'interieur', 'genie_civil', 'topographes'] as const
export type ProspectGroup = (typeof PROSPECT_GROUPS)[number]
export const isProspectGroup = (v: string): v is ProspectGroup => (PROSPECT_GROUPS as readonly string[]).includes(v)

/** الباب من المهنة: المعماري، الداخلي، الهندسة المدنية، الطوبوغرافيا؛ وكلّ ما بقي شركات */
export function prospectGroup(trade: string | null): ProspectGroup {
  switch (trade) {
    case 'architecte':
      return 'architectes'
    case 'architecteinterieur':
      return 'interieur'
    case 'genie_civil':
      return 'genie_civil'
    case 'topographe':
      return 'topographes'
    default:
      return 'societes'
  }
}

/**
 * ترتيب القائمة في الصفحة (25/11/2026، قوله «خلّي الجدد يطلعو الأوّلين»): الأحدث إضافةً في الأوّل. الجهات اللي
 * تزادو مع بعضهم (نفس ملفّ الإكسيل، نفس الوقت) تقعد بترتيب الملفّ، أي برقمها PRS من الصغير للكبير.
 */
export function newestFirst<T extends { created_at: string; ref: string }>(list: readonly T[]): T[] {
  return [...list].sort((a, b) => {
    const at = Date.parse(b.created_at) - Date.parse(a.created_at)
    return at !== 0 ? at : a.ref.localeCompare(b.ref, 'en', { numeric: true })
  })
}

/** المهنة المقترحة في استمارة الإضافة لكلّ باب (الشركات: يختارها الفريق) */
export const GROUP_TRADE: Record<ProspectGroup, string> = {
  societes: '',
  architectes: 'architecte',
  interieur: 'architecteinterieur',
  genie_civil: 'genie_civil',
  topographes: 'topographe',
}

/**
 * نصّ التواصل كما في المصدر («Tél : 74 468 900 · SAV : 97 700 000») مقطّعاً: كلّ رقم تونسي من ثمانية
 * أرقام يصير رابط اتّصال، وما بينها يبقى نصّاً كما هو.
 */
export function contactSegments(text: string): { text: string; tel?: string }[] {
  const out: { text: string; tel?: string }[] = []
  let last = 0
  for (const m of text.matchAll(/(?<!\d)([2-9]\d) ?(\d{3}) ?(\d{3})(?!\d)/g)) {
    if (m.index > last) out.push({ text: text.slice(last, m.index) })
    out.push({ text: m[0], tel: `+216${m[1]}${m[2]}${m[3]}` })
    last = m.index + m[0].length
  }
  if (last < text.length) out.push({ text: text.slice(last) })
  return out
}

/** أطوال الخانات — نفس قيود الجدول */
export const PROSPECT_LIMITS = { name: 160, speciality: 600, address: 300, website: 200, note: 500 } as const
