/**
 * قواعد الديفي — كرّاس الشروط §5.6.
 *
 * ستّ حالات. الكمّيات والأسعار تُكتب في الإصدار المفتوح فقط (مسودّة، قيد
 * التحضير)؛ ما ينتظر المصادقة مقفول حتّى يُقرَّر فيه أو يُرجَع؛ وما اتُّخذ
 * فيه قرار مجمَّد نهائياً — التعديل إصدار جديد. نفس الانتقالات في القاعدة
 * (set_estimate_status)، ونفس التجميد (estimate_lines_guard).
 */

export const ESTIMATE_STATUSES = ['draft', 'in_preparation', 'pending_validation', 'validated', 'refused', 'archived'] as const
export type EstimateStatus = (typeof ESTIMATE_STATUSES)[number]

export const isEstimateStatus = (v: string): v is EstimateStatus => (ESTIMATE_STATUSES as readonly string[]).includes(v)

/** هل تُكتب فيه كمّيات وأسعار؟ */
export const isEditable = (status: string): boolean => status === 'draft' || status === 'in_preparation'

/** إصدار «مفتوح»: واحد فقط لكلّ ديفي */
export const isOpen = (status: string): boolean => isEditable(status) || status === 'pending_validation'

/** اتُّخذ فيه قرار: يُنسخ منه إصدار جديد */
export const isDecided = (status: string): boolean => status === 'validated' || status === 'refused' || status === 'archived'

const TRANSITIONS: Record<EstimateStatus, readonly EstimateStatus[]> = {
  draft: ['in_preparation', 'pending_validation', 'archived'],
  in_preparation: ['pending_validation', 'archived'],
  pending_validation: ['in_preparation', 'validated', 'refused'],
  validated: ['archived'],
  refused: ['archived'],
  archived: [],
}

export const canTransition = (from: string, to: string): boolean =>
  isEstimateStatus(from) && isEstimateStatus(to) && TRANSITIONS[from].includes(to)

/** انتقالات من يحضّر الديفي؛ المصادقة والرفض لمن يملك صلاحيتهما */
export const PREPARER_TARGETS: readonly EstimateStatus[] = ['in_preparation', 'pending_validation', 'archived']
export const VALIDATOR_TARGETS: readonly EstimateStatus[] = ['validated', 'refused']

// وحدات شغل اليد العاملة والمعدّات — نفس القوائم في قيود القاعدة
export const LABOR_UNITS = ['jour', 'heure', 'm2', 'm3', 'ml', 'u', 'forfait'] as const
export const EQUIPMENT_UNITS = ['jour', 'heure', 'mois', 'm2', 'm3', 'u', 'forfait'] as const

export const isLaborUnit = (v: string): boolean => (LABOR_UNITS as readonly string[]).includes(v)
export const isEquipmentUnit = (v: string): boolean => (EQUIPMENT_UNITS as readonly string[]).includes(v)

// «مقبول»: الحريف قبل العرض، والعقد والتسبقة مازالو؛ «جارٍ»: الأشغال بدات
export const PROJECT_STATUSES = ['study', 'accepted', 'active', 'done', 'archived'] as const
/** المشاريع المفتوحة: موش منتهية وموش مؤرشفة */
export const OPEN_PROJECT_STATUSES = ['study', 'accepted', 'active'] as const
export const isProjectStatus = (v: string): boolean => (PROJECT_STATUSES as readonly string[]).includes(v)

/** النسبة المئوية كما يكتبها إنسان: بين 0 و100، بمنزلتين */
export const isRate = (n: number | null): n is number => n !== null && n >= 0 && n <= 100

/**
 * الإصدار يتحضّر في الجدول؟ كلّ سطورو بسيطة (بلا موادّ، بلا معدّات، بلا نقل): بند مكتبة، ولّا سطر بسوم بيع (تشطيب
 * خرج من الجدول قبل) — ولّا فارغ. غير هكّا (ديفي قديم مفصّل) يقعد في الشاشة المفصّلة.
 */
export const fitsTable = (
  items: readonly { work_item_id: string | null; sale_rate?: number | null; materials: readonly unknown[]; equipment_quantity: number | null; transport_cost: number }[]
): boolean =>
  items.every((i) => (!!i.work_item_id || (i.sale_rate !== null && i.sale_rate !== undefined)) && i.materials.length === 0 && i.equipment_quantity === null && !(i.transport_cost > 0))
