import { toAsciiDigits } from '@/lib/format'

/**
 * المواطنون ومطالب السكن — كرّاس الشروط §9.
 *
 * ثماني حالات، والقرار (قبول مشروط أو رفض) بيد إنسان له صلاحيته وبملاحظة
 * مكتوبة: «Les décisions d'acceptation et de financement doivent rester
 * soumises à validation humaine». نفس الانتقالات في القاعدة
 * (set_housing_request_status).
 */

export const REQUEST_STATUSES = [
  'new',
  'under_study',
  'missing_documents',
  'pending_decision',
  'accepted_conditional',
  'refused',
  'in_progress',
  'completed',
] as const
export type HousingStatus = (typeof REQUEST_STATUSES)[number]

export const isHousingStatus = (v: string): v is HousingStatus => (REQUEST_STATUSES as readonly string[]).includes(v)

const TRANSITIONS: Record<HousingStatus, readonly HousingStatus[]> = {
  new: ['under_study'],
  under_study: ['missing_documents', 'pending_decision'],
  missing_documents: ['under_study'],
  pending_decision: ['under_study', 'accepted_conditional', 'refused'],
  accepted_conditional: ['in_progress'],
  refused: [],
  in_progress: ['completed'],
  completed: [],
}

export const nextStatuses = (from: string): readonly HousingStatus[] => (isHousingStatus(from) ? TRANSITIONS[from] : [])
export const canMove = (from: string, to: string): boolean => (nextStatuses(from) as readonly string[]).includes(to)

/** القرار: لصاحب صلاحيته وحده */
export const DECISIONS: readonly HousingStatus[] = ['accepted_conditional', 'refused']
export const isDecision = (to: string): boolean => (DECISIONS as readonly string[]).includes(to)

/** حالات لا تُكتب بلا ملاحظة: المواطن يُبلَّغ بها */
export const needsNote = (to: string): boolean => isDecision(to) || to === 'missing_documents'

/** مطلب ما زال مفتوحاً (لم يُرفض ولم ينتهِ) */
export const isOpenRequest = (status: string): boolean => status !== 'refused' && status !== 'completed'

/** نفس قائمة المحاكي (lib/simulator.ts) وقيد القاعدة: منزل، فيلا، دوبلكس، شقّة، آخر */
export const HOUSING_TYPES = ['maison', 'villa', 'duplex', 'appartement', 'autre'] as const
export const isHousingType = (v: string): boolean => (HOUSING_TYPES as readonly string[]).includes(v)

export const FAMILY_STATUSES = ['single', 'married', 'divorced', 'widowed'] as const
export const isFamilyStatus = (v: string): boolean => (FAMILY_STATUSES as readonly string[]).includes(v)

export const APPLICATION_DOCUMENT_KINDS = ['identite', 'revenus', 'propriete', 'plan', 'autre'] as const
export const isApplicationDocumentKind = (v: string): boolean => (APPLICATION_DOCUMENT_KINDS as readonly string[]).includes(v)
/** وثائق مالية: تُقرأ بصلاحية المعطيات المالية وحدها */
export const isFinancialDocument = (kind: string): boolean => kind === 'revenus'

export const HISTORY_KINDS = ['note', 'contact'] as const

/**
 * رقم هاتف تونسي كما يكتبه إنسان ← ثمانية أرقام.
 * «+216 20 111 222» · «00216 20111222» · «٢٠ ١١١ ٢٢٢» ← «20111222». غيره null.
 */
export function normalizePhone(input: string): string | null {
  let digits = toAsciiDigits(input).replace(/[^\d+]/g, '')
  if (digits.startsWith('+216')) digits = digits.slice(4)
  else if (digits.startsWith('00216')) digits = digits.slice(5)
  else if (digits.startsWith('216') && digits.length === 11) digits = digits.slice(3)
  return /^[2-9]\d{7}$/.test(digits) ? digits : null
}

/** «20 111 222» — يُعرض معزولاً (ltr) */
export const displayPhone = (phone: string): string => (/^\d{8}$/.test(phone) ? `${phone.slice(0, 2)} ${phone.slice(2, 5)} ${phone.slice(5)}` : phone)

export type FinancialInput = { income: number | null; spouse_income: number | null; charges: number | null }

/**
 * ملخّص الوضعية المالية: جمعٌ وطرحٌ ونسبة، بلا قاعدة تمويل مفترَضة.
 * قدرة الاقتراض وشروطه تقرّرها البنوك والقواعد الجاري بها العمل، لا المنصّة.
 */
export function financialSummary(p: FinancialInput): { household: number; available: number; chargeRatio: number | null } {
  const m = (n: number | null) => Math.round((n ?? 0) * 1000)
  const household = m(p.income) + m(p.spouse_income)
  const charges = m(p.charges)
  return {
    household: household / 1000,
    available: (household - charges) / 1000,
    chargeRatio: household > 0 ? Math.round((charges / household) * 1000) / 10 : null,
  }
}

// ───────────────────────────────────────────────── بوّابة المواطن (المرحلة 4)

/** أقلّ طول لكلمة السرّ */
export const PASSWORD_MIN = 8

/**
 * المواطن يدخل برقم هاتفه. خادم التوثيق يريد بريداً: نعطيه عنواناً داخلياً
 * مشتقّاً من الرقم، على نطاق `.invalid` الذي لا يُرسَل إليه بريد أبداً
 * (RFC 2606). لا يُعرض للمواطن ولا يُكتب في ملفّه.
 */
export const phoneAlias = (phone: string): string => `tn${phone}@citoyen.labina.invalid`

export const isPhoneAlias = (email: string | null | undefined): boolean => !!email && email.endsWith('@citoyen.labina.invalid')

/** الرقم اللي يدخل بيه حساب بالرقم (الحساب الواحد، 26/11/2026)؛ null لحساب يدخل بإيميل */
export const phoneOfAlias = (email: string | null | undefined): string | null => /^tn([0-9]{8})@citoyen\.labina\.invalid$/.exec(email ?? '')?.[1] ?? null

export type HistoryRow = {
  id: number
  kind: string
  from_status: string | null
  to_status: string | null
  note: string | null
  created_at: string
}

/**
 * ما يراه المواطن من تاريخ مطلبه: تبديلات الحالة ووثائقه. الملاحظات
 * الداخلية وسجلّ الاتّصالات للإدارة وحدها. وملاحظة تبديل الحالة لا تُعرض
 * له إلّا حين كُتبت لتُبلَّغ إليه: وثائق ناقصة، أو قرار.
 */
/**
 * ملفّ المعطيات العائلية والمالية (الكرّاس القديم، ملفّ السكن): بكلمة صاحب المشروع (21/11/2026) يُطلب في
 * طلب التمويل وحده. مخبّى من مسار المطلب — البطاقة، الطلب، الصفحة — والمعطيات المكتوبة قبلُ باقية.
 */
export const FAMILY_FINANCE_FILE = false

export function citizenVisibleHistory<T extends HistoryRow>(rows: readonly T[]): T[] {
  return rows
    .filter((r) => CITIZEN_HISTORY_KINDS.includes(r.kind))
    .map((r) => (r.kind === 'status' && !(r.to_status && needsNote(r.to_status)) ? { ...r, note: null } : r))
}

/**
 * سطور التاريخ التي تخصّ المواطن: حالة مطلبه، وثائقه، وطلب تكملة معطياته
 * وجوابه عنه. ملاحظة طلب التكملة كُتبت له، فتصله.
 */
export const CITIZEN_HISTORY_KINDS: readonly string[] = [
  'status',
  'document',
  'details_request',
  'details_submitted',
  // عرض الأشغال (21/11/2026): بُعث له، قبله، بعث ملاحظاته، أو سُحب
  'offer_sent',
  'offer_accepted',
  'offer_declined',
  'offer_withdrawn',
]

/** هل ينتظر الفريق تكملة المعطيات من المواطن؟ */
export const awaitsDetails = (r: { details_requested_at: string | null; details_submitted_at: string | null; status: string }): boolean =>
  !!r.details_requested_at && !r.details_submitted_at && isOpenRequest(r.status)

/** وثيقة يرفعها المواطن على مطلبه: ما دام المطلب مفتوحاً */
export const citizenCanUpload = (status: string): boolean => isOpenRequest(status)
