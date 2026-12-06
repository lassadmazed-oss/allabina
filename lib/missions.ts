/**
 * مهام المعماريين (الـCRM، الدفعة الثالثة، 25/11/2026). خطّة الشركاء: «نوضّحوا كيفاش يستقبل مهمة، يحدّد نطاقها
 * وآجالها وأتعابها، ويرفع البلانات والتقارير في ملف المشروع. طريقة الإسناد والأتعاب تتّفق عليها قبل كل مهمة.»
 *
 * المسار: بُعثت (اللَّبنة) → عرض (المعماري) → مقبولة (اللَّبنة) → سُلّمت (المعماري) → مكمّلة (اللَّبنة).
 * النهايات: اعتذر (المعماري)، العرض مرفوض (اللَّبنة)، ملغاة (اللَّبنة). نفس قيد القاعدة (missions_architectes).
 * دوالّ صافية: لا قاعدة ولا شبكة.
 */

export const MISSION_STATUSES = ['sent', 'clarification', 'provisional', 'offered', 'accepted', 'delivered', 'done', 'declined', 'refused', 'cancelled'] as const
export type MissionStatus = (typeof MISSION_STATUSES)[number]
export const isMissionStatus = (v: string): v is MissionStatus => (MISSION_STATUSES as readonly string[]).includes(v)

/** نفس أنواع المهام اللي يختارها المعماري في فضاءو (lib/prospects.ts MISSION_TYPES) */
export const MISSION_KINDS = ['avant_projet', 'etude', 'design_interieur', 'coordination', 'suivi'] as const
export type MissionKind = (typeof MISSION_KINDS)[number]
export const isMissionKind = (v: string): v is MissionKind => (MISSION_KINDS as readonly string[]).includes(v)

export const MISSION_TONE: Record<MissionStatus, 'gold' | 'blue' | 'amber' | 'gray' | 'green' | 'red'> = {
  sent: 'amber',
  clarification: 'amber',
  provisional: 'blue',
  offered: 'gold',
  accepted: 'blue',
  delivered: 'gold',
  done: 'green',
  declined: 'gray',
  refused: 'red',
  cancelled: 'gray',
}

/** شكون يعمل شنوّة، في أنا حالة */
export type ArchitectStep = 'offer' | 'clarify' | 'provisional' | 'decline' | 'upload' | 'deliver'
export type TeamStep = 'accept' | 'refuse' | 'close' | 'return' | 'cancel' | 'share' | 'reply'

export function architectCan(status: string, step: ArchitectStep): boolean {
  switch (step) {
    // يطلب معطيات، يقبل مبدئياً، يبعث عرضو (ويبدّلو)، ولّا يعتذر ما دامت اللَّبنة ما قرّرتش
    case 'offer':
    case 'clarify':
    case 'provisional':
    case 'decline':
      return status === 'sent' || status === 'clarification' || status === 'provisional' || status === 'offered'
    // البلانات والتقارير: بعد ما يتقبل عرضو، وحتّى بعد ما يسلّم (اللَّبنة رجّعتهالو ولّا زاد وثيقة)
    case 'upload':
      return status === 'accepted' || status === 'delivered'
    case 'deliver':
      return status === 'accepted'
  }
}

export function teamCan(status: string, step: TeamStep): boolean {
  switch (step) {
    case 'accept':
    case 'refuse':
      return status === 'offered'
    // تستلم الخدمة، ولّا ترجّعها كي فيها نقص
    case 'close':
    case 'return':
      return status === 'delivered'
    case 'cancel':
      return status === 'sent' || status === 'clarification' || status === 'provisional' || status === 'offered' || status === 'accepted'
    case 'reply':
      return status === 'sent' || status === 'clarification' || status === 'provisional' || status === 'offered' || status === 'accepted'
    // الوثائق اللي يشوفها: ما دامت المهمة ما تسكّرتش
    case 'share':
      return status === 'sent' || status === 'clarification' || status === 'provisional' || status === 'offered' || status === 'accepted' || status === 'delivered'
  }
}

/** المهمة مازالت تستنّى حدّ (موش مسكّرة) */
export const isMissionOpen = (status: string): boolean =>
  status === 'sent' || status === 'clarification' || status === 'provisional' || status === 'offered' || status === 'accepted' || status === 'delivered'

/** «النشط تعامل مع مهمة فعلية»: عرضو تقبل (مقبولة، مسلّمة ولّا مكمّلة) */
export const isWorkedMission = (status: string): boolean => status === 'accepted' || status === 'delivered' || status === 'done'

/** عرض المعماري: الأجل نهار بعد اليوم ولّا اليوم، والأتعاب رقم موجب */
export function offerProblem(input: { due: string; fee: number | null; today: string }): 'offer_due' | 'offer_fee' | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.due) || input.due < input.today) return 'offer_due'
  if (input.fee === null || !Number.isFinite(input.fee) || input.fee <= 0 || input.fee > 99_999_999) return 'offer_fee'
  return null
}

/** «12 500,500» ولّا «12500.5» → 12500.5 */
export function parseAmount(raw: string): number | null {
  const clean = raw.replace(/[\s ]/g, '').replace(/,(?=\d{1,3}$)/, '.').replace(/,/g, '')
  if (!/^\d+(\.\d{1,3})?$/.test(clean)) return null
  return Number(clean)
}

// ─────────────────────────────────────── نشط موش مفعّل

/**
 * «نفرّقو بين شريك مفعّل وشريك نشط: النشط جاوب على طلب سعر أو تعامل مع مهمة فعلية.» المزوّد: بعث عرض على طلب
 * سعر (المشتريات). المعماري: عندو مهمة تقبل عرضها. البنك: ما عندوش طلبات أسعار ولا مهام.
 */
export type PartnerActivity = { quotes: number; missions: number }
export type ActiveReason = 'quote' | 'mission'

export function activeReason(trade: string | null, activity: PartnerActivity): ActiveReason | null {
  if (trade === 'banque') return null
  if (trade === 'architecte' || trade === 'architecteinterieur') return activity.missions > 0 ? 'mission' : null
  return activity.quotes > 0 ? 'quote' : null
}
