'use server'

import { revalidatePath } from '@/lib/revalidate'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { getBoardByRequest } from '@/lib/board-queries'
import { applyChoices, sentChoices } from '@/lib/choice-devis-apply'
import { isEditable } from '@/lib/estimate-rules'
import { isUuid, str, withFlash } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import type { HousingType } from '@/lib/simulator'
import { sb } from '@/lib/supabase'

/**
 * من اختيارات الحريف إلى الديفي — المرحلة 4 من وجهة صاحب المشروع (18/11/2026).
 *
 * «البوردرو حسب اختياراتو … اللَّبنة هي اللي تعمل الإكزيكيسيون»: التقني يفتح، بضغطة،
 * مشروعاً بمعطيات الدار وديفياً فيه قطع الحريف — باسمها، كمّيتها، وثمنها يوم بعث مشروعه.
 * ثمّ يكمّله (الأشغال الكبرى والثانوية) ويصادق عليه كأيّ ديفي.
 *
 * الاختيارات في نفس الديفي (26/11/2026، «باهي كمّل الاختيارات في نفس الديفي»): المشروع عندو ديفي مفتوح
 * (من الميتري) ← القطع تدخل فيه، كلّ قطعة في سطر بندها والتركيب من المكتبة، والموجودة ما تتعاودش.
 * ما عندوش ← ديفي جديد بنفس القاعدة. ديفي مصادق عليه ← إصدار جديد قبل.
 *
 * الأرقام من اللقطة المحفوظة يوم البعث (sent_snapshot)، لا من نموذج ولا من الكاتالوج اليوم.
 */

/** نوع السكن ← نوع المشروع (القائمتان مختلفتان: لا «شقّة» في أنواع المشاريع) */
const PROJECT_TYPE: Record<HousingType, string> = { maison: 'maison', villa: 'villa', duplex: 'duplex', appartement: 'autre', autre: 'autre' }

/** آخر إصدار لآخر ديفي في المشروع (ديفي «مشروعي» قبل) */
async function latestVersionOf(projectId: string, preferred: string | null): Promise<{ id: string; status: string; estimate_id: string } | null> {
  let estimateId = preferred
  if (!estimateId) {
    const { data } = await sb().from('cost_estimates').select('id').eq('project_id', projectId).order('created_at', { ascending: false }).limit(1).maybeSingle()
    estimateId = (data?.id as string | undefined) ?? null
  }
  if (!estimateId) return null
  const { data: version } = await sb().from('estimate_versions').select('id, status, estimate_id').eq('estimate_id', estimateId).order('version_no', { ascending: false }).limit(1).maybeSingle()
  return (version as { id: string; status: string; estimate_id: string } | null) ?? null
}

export async function boardToEstimateAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'estimates.prepare')
  const requestId = str(form, 'request_id')
  if (!isUuid(requestId)) redirect(withFlash(`/${locale}/admin/demandes`, 'err', 'not_found'))
  const page = `/${locale}/admin/demandes/${requestId}`
  // فتح مشروع يلزمه «يفتح مشروعاً» أيضاً
  if (!actor.permissions.has('projects.file')) redirect(`/${locale}/interdit`)

  const [board, sent, { data: request }] = await Promise.all([
    getBoardByRequest(requestId),
    sentChoices(requestId),
    sb().from('housing_requests').select('id, ref, governorate_code, project_id, citizens(full_name)').eq('id', requestId).maybeSingle(),
  ])
  if (!board || !sent || !request || board.project.status !== 'sent') redirect(withFlash(page, 'err', 'not_found'))
  if (sent.choices.length === 0) redirect(withFlash(page, 'err', 'project_empty'))

  const owner = (request.citizens as unknown as { full_name: string } | null)?.full_name ?? ''

  // المشروع: الذي رُبط به المطلب من قبل، أو مشروع جديد بمعطيات الدار
  let projectId = (request.project_id as string | null) ?? null
  if (!projectId) {
    const { data: levelData } = await sb().from('finishing_levels').select('code, sort').order('sort')
    const levels = (levelData ?? []) as { code: string }[]
    const level = levels.find((l) => l.code === 'standard')?.code ?? levels[0]?.code
    if (!level) redirect(withFlash(page, 'err', 'generic'))
    const { data: project, error } = await sb()
      .from('projects')
      .insert({
        name: `${owner} — ${request.ref}`.slice(0, 160),
        project_type_code: PROJECT_TYPE[board.project.housing_type],
        governorate_code: request.governorate_code,
        built_area_m2: board.project.area_m2,
        floors: board.project.floors,
        // الطريقة التي اختارها الحريف في لوحته تتبع مشروعه
        construction_method: board.method?.code ?? 'traditionnel',
        dwellings: 1,
        finishing_level_code: level,
        technical_lead_id: actor.userId,
        created_by: actor.userId,
      })
      .select('id')
      .single()
    if (error || !project) redirect(withFlash(page, 'err', 'generic'))
    projectId = project.id as string
    await sb().from('housing_requests').update({ project_id: projectId }).eq('id', requestId)
  }

  // ديفي واحد: الإصدار المفتوح للمشروع، ولّا ديفي جديد
  const latest = await latestVersionOf(projectId, board.project.estimate_id)
  if (latest && !isEditable(latest.status)) redirect(`${withFlash(page, 'err', 'choices_frozen')}#choix`)
  let versionId = latest?.id ?? null
  let estimateId = latest?.estimate_id ?? null
  if (!versionId) {
    const { data: created, error: estimateError } = await sb().rpc('create_estimate', { p_project: projectId, p_title: `${request.ref} — ${owner}`.slice(0, 160), p_actor: actor.userId })
    if (estimateError || !created) redirect(withFlash(page, 'err', 'generic'))
    versionId = String(created)
    const { data: version } = await sb().from('estimate_versions').select('estimate_id').eq('id', versionId).maybeSingle()
    estimateId = (version?.estimate_id as string | undefined) ?? null
  }

  let result = { added: 0, already: 0 }
  try {
    result = await applyChoices(versionId, sent.choices, locale)
  } catch {
    redirect(withFlash(`/${locale}/admin/devis/${versionId}`, 'err', 'choices_failed'))
  }
  // أوّل سطر: المسودّة تصير «قيد التحضير»
  if (result.added > 0 && (!latest || latest.status === 'draft')) {
    await sb().rpc('set_estimate_status', { p_version: versionId, p_to: 'in_preparation', p_actor: actor.userId, p_note: null })
  }
  if (estimateId) await sb().from('client_projects').update({ estimate_id: estimateId }).eq('id', board.project.id)

  await audit(actor, 'board.estimate', 'client_project', board.project.id, {
    after: { request: request.ref, project: projectId, version: versionId, added: result.added, already: result.already },
  })
  revalidatePath(page)
  redirect(`${withFlash(`/${locale}/admin/devis/${versionId}`, 'ok', result.added > 0 ? 'estimate_from_choices' : 'choices_none_new')}&choix=${result.added}`)
}
