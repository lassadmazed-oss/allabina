import 'server-only'
import { isUuid, opt, str } from '@/lib/form'
import { fileOf, removeStored } from '@/lib/storage'
import { storeFormFile } from '@/lib/large-files'
import { sb } from '@/lib/supabase'

/**
 * «عندك بلان؟ عندك معماري؟» — ما يُسأل عنه صاحب المطلب قبل ما يبعث (صاحب المشروع، 23/11/2026:
 * «من بعد أنا مش يطلبوني هما في بلان، في أرشيتكت … قولولو: عندك بلان؟ عندك أرشيتكت؟»).
 *
 * نفس الأسئلة ونفس الفحص من حيثما بعث: من التقدير مباشرة، من «مشروعي»، أو بمطلب على البلان (عمارة،
 * مصنع…). لا يُخمَّن شيء: الجواب مكتوب أو يُرفض، والمعماري من دليل الشركاء الظاهر وحده.
 */
export type PlanAnswers = {
  city: string | null
  hasPlan: boolean
  /** عنده معماريه (true) أو يحبّ معماري من اللَّبنة (false)؛ null: السؤال لم يُطرح (مطلب على البلان) */
  hasArchitect: boolean | null
  /** معماري اختاره من الدليل — لا يُربط إن قال إنّ عنده معماريه */
  architectId: string | null
  plan: { path: string; mime: string; size: number; title: string } | null
}

export async function readPlanAnswers(form: FormData, ask: { architect: boolean }): Promise<{ ok: true; answers: PlanAnswers } | { ok: false; error: string }> {
  const planAnswer = str(form, 'has_plan')
  if (planAnswer !== 'oui' && planAnswer !== 'non') return { ok: false, error: 'plan_required' }
  const architectAnswer = ask.architect ? str(form, 'has_architect') : ''
  if (ask.architect && architectAnswer !== 'oui' && architectAnswer !== 'non') return { ok: false, error: 'architect_required' }

  // من عنده معماريه: ما بقي مختاراً في القائمة لا يُحسب — لا يوصل طلب اتّصال لمعماري ما طلبوش
  const architectId = architectAnswer === 'oui' ? '' : str(form, 'architect_id')
  if (architectId) {
    if (!isUuid(architectId)) return { ok: false, error: 'not_found' }
    const { data: architect } = await sb().from('partner_directory').select('supplier_id').eq('supplier_id', architectId).eq('trade', 'architecte').maybeSingle()
    if (!architect) return { ok: false, error: 'architect_gone' }
  }

  // البلان: يُفحص ويُخزَّن قبل فتح المطلب، ويُربط به بعده (attachPlan)
  // صغير مع النموذج، ولّا كبير طلع قبل مباشرة للتخزين (large_path)
  const stored = fileOf(form, 'plan_file') || str(form, 'large_path') ? await storeFormFile('citizen', form, 'plan_file') : null
  if (stored && !stored.ok) return { ok: false, error: stored.error }

  return {
    ok: true,
    answers: {
      city: opt(form, 'city')?.slice(0, 120) ?? null,
      hasPlan: planAnswer === 'oui',
      hasArchitect: ask.architect ? architectAnswer === 'oui' : null,
      architectId: architectId || null,
      plan: stored?.ok ? { path: stored.file.path, mime: stored.file.mime, size: stored.file.size, title: stored.name || 'plan' } : null,
    },
  }
}

/** ما يُكتب في المطلب من أجوبته */
export const answerColumns = (answers: PlanAnswers) => ({
  city: answers.city,
  has_plan: answers.hasPlan,
  ...(answers.hasArchitect !== null ? { has_architect: answers.hasArchitect } : {}),
  architect_id: answers.architectId,
})

/** البلان المرفوع: وثيقة «بلان» في مطلبه، كما يرفعها من صفحة المطلب */
export async function attachPlan(requestId: string, plan: PlanAnswers['plan'], userId: string): Promise<void> {
  if (!plan) return
  // المطلب تبعث مرّتين (الضغطة الثانية ترجّع نفس المطلب، 20270204090000): البلان الأوّل يكفي، والنسخة الثانية تتفسخ
  const since = new Date(Date.now() - 2 * 60 * 1000).toISOString()
  const { data: same } = await sb()
    .from('application_documents')
    .select('id')
    .eq('request_id', requestId)
    .eq('kind', 'plan')
    .eq('title', plan.title)
    .eq('size_bytes', plan.size)
    .gte('created_at', since)
    .limit(1)
  if (same && same.length > 0) {
    await removeStored('citizen', plan.path)
    return
  }
  const { error } = await sb()
    .from('application_documents')
    .insert({ request_id: requestId, kind: 'plan', title: plan.title, storage_path: plan.path, mime: plan.mime, size_bytes: plan.size, uploaded_by: userId })
  if (error) await removeStored('citizen', plan.path)
  else await sb().from('application_history').insert({ request_id: requestId, kind: 'document', note: plan.title, created_by: userId })
}
