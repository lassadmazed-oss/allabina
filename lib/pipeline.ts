/**
 * متابعة الحرفاء (المرحلة 3، 21/11/2026: «ندخل للمطالب ونلقى الديفي واللي جاوبوا على الديفيات … مهمّة
 * جدّاً»): أين وصل كلّ حريف، مرحلة بمرحلة، من المطلب للتسليم.
 *
 * المرحلة لا تُكتب في القاعدة: تُقرأ ممّا هو موجود — حالة المطلب، مشروعه وديفيه، وآخر عرض بُعث له.
 * فلا شيء يتبدّل لمن يعمل كيما كان، ولا مرحلة تكذب على ما في الصفحات.
 */

export const PIPELINE_STAGES = ['new', 'study', 'devis', 'offer_sent', 'accepted', 'remarks', 'site', 'done'] as const
export type PipelineStage = (typeof PIPELINE_STAGES)[number] | 'closed'

export type PipelineInput = {
  status: string
  /** للمشروع المرتبط ديفي (أيّ إصدار) */
  hasEstimate: boolean
  /** حالة آخر عرض بُعث (sent · accepted · declined · replaced · withdrawn)، أو لا عرض */
  lastOffer: string | null
}

/** الأسبقية: ما تقرّر في الورشة، ثمّ جواب الحريف، ثمّ العرض، ثمّ الديفي، ثمّ الدراسة */
export function pipelineStage({ status, hasEstimate, lastOffer }: PipelineInput): PipelineStage {
  if (status === 'completed') return 'done'
  if (status === 'in_progress') return 'site'
  if (status === 'refused') return 'closed'
  if (lastOffer === 'accepted') return 'accepted'
  if (lastOffer === 'declined') return 'remarks'
  if (lastOffer === 'sent') return 'offer_sent'
  if (hasEstimate) return 'devis'
  if (status === 'new') return 'new'
  return 'study'
}

/** المراحل اللي تستنّى فيها خطوة من الفريق (لا من الحريف) — للوحة القيادة وللأرقام على القائمة */
export const TEAM_ACTION_STAGES: readonly PipelineStage[] = ['new', 'accepted', 'remarks']
