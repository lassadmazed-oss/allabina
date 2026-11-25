'use server'

import { revalidatePath } from '@/lib/revalidate'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { getBoardByRequest } from '@/lib/board-queries'
import type { QuantityMode } from '@/lib/choices'
import { isUuid, str, withFlash } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import type { HousingType } from '@/lib/simulator'
import { sb } from '@/lib/supabase'

/**
 * من اختيارات الحريف إلى الديفي — المرحلة 4 من وجهة صاحب المشروع (18/11/2026).
 *
 * «البوردرو حسب اختياراتو … اللَّبنة هي اللي تعمل الإكزيكيسيون»: التقني يفتح، بضغطة،
 * مشروعاً بمعطيات الدار وديفياً فيه سطر لكلّ قطعة اختارها الحريف — باسمها، كمّيتها،
 * وثمنها يوم بعث مشروعه. ثمّ يكمّله (الأشغال الكبرى والثانوية) ويصادق عليه كأيّ ديفي.
 *
 * الأرقام من اللقطة المحفوظة يوم البعث (sent_snapshot)، لا من نموذج ولا من الكاتالوج اليوم.
 */

/** نوع السكن ← نوع المشروع (القائمتان مختلفتان: لا «شقّة» في أنواع المشاريع) */
const PROJECT_TYPE: Record<HousingType, string> = { maison: 'maison', villa: 'villa', duplex: 'duplex', appartement: 'autre', autre: 'autre' }
/** وحدة القطعة في الديفي حسب صنفها */
const UNIT: Record<QuantityMode, string> = { area: 'M2', count: 'U', fixed: 'FORFAIT' }

export async function boardToEstimateAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'estimates.prepare')
  const requestId = str(form, 'request_id')
  if (!isUuid(requestId)) redirect(withFlash(`/${locale}/admin/demandes`, 'err', 'not_found'))
  const page = `/${locale}/admin/demandes/${requestId}`
  // فتح مشروع يلزمه «يفتح مشروعاً» أيضاً
  if (!actor.permissions.has('projects.file')) redirect(`/${locale}/interdit`)

  const [board, { data: request }] = await Promise.all([
    getBoardByRequest(requestId),
    sb().from('housing_requests').select('id, ref, governorate_code, project_id, citizens(full_name)').eq('id', requestId).maybeSingle(),
  ])
  if (!board || !request || board.project.status !== 'sent') redirect(withFlash(page, 'err', 'not_found'))
  if (board.project.estimate_id) redirect(withFlash(page, 'err', 'generic'))
  const lines = board.lines.filter((l) => l.available)
  if (lines.length === 0) redirect(withFlash(page, 'err', 'project_empty'))

  // اللوط الذي يُحسب فيه كلّ صنف اختيارات؛ صنفٌ بلا لوط صالح يذهب إلى أوّل لوط مفعَّل
  const [{ data: lotData }, { data: categoryData }, { data: levelData }] = await Promise.all([
    sb().from('work_categories').select('id, code, sort').eq('is_active', true).order('sort'),
    sb().from('choice_categories').select('code, lot_code'),
    sb().from('finishing_levels').select('code, sort').order('sort'),
  ])
  const lots = (lotData ?? []) as { id: string; code: string }[]
  if (lots.length === 0) redirect(withFlash(page, 'err', 'lot_missing'))
  const lotCode = new Map(((categoryData ?? []) as { code: string; lot_code: string | null }[]).map((c) => [c.code, c.lot_code]))
  const lotOf = (category: string): string => lots.find((l) => l.code === lotCode.get(category))?.id ?? lots[0].id
  const levels = (levelData ?? []) as { code: string }[]
  const level = levels.find((l) => l.code === 'standard')?.code ?? levels[0]?.code
  if (!level) redirect(withFlash(page, 'err', 'generic'))

  const owner = (request.citizens as unknown as { full_name: string } | null)?.full_name ?? ''

  // المشروع: الذي رُبط به المطلب من قبل، أو مشروع جديد بمعطيات الدار
  let projectId = (request.project_id as string | null) ?? null
  if (!projectId) {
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

  const { data: versionId, error: estimateError } = await sb().rpc('create_estimate', { p_project: projectId, p_title: `${request.ref} — ${owner}`.slice(0, 160), p_actor: actor.userId })
  if (estimateError || !versionId) redirect(withFlash(page, 'err', 'generic'))

  // سطر لكلّ قطعة: بندٌ في لوطه، وفيه القطعة «مادّةً» باسمها وكمّيتها وثمنها يوم البعث
  for (const [index, line] of lines.entries()) {
    const label = `${line.name} — ${line.company_name} (${line.ref})`.slice(0, 200)
    const { data: item, error: itemError } = await sb()
      .from('estimate_items')
      .insert({ version_id: versionId, work_category_id: lotOf(line.category_code), sort: (index + 1) * 10, designation: line.name.slice(0, 160) })
      .select('id')
      .single()
    if (itemError || !item) redirect(withFlash(page, 'err', 'generic'))
    const { error: lineError } = await sb().from('estimate_item_materials').insert({
      item_id: item.id,
      material_id: null,
      label,
      article_id: line.article_id,
      unit_code: UNIT[line.quantity_mode],
      quantity: line.quantity,
      waste_rate: 0,
      unit_price: line.price,
      price_origin: 'choice',
      sort: 0,
    })
    if (lineError) redirect(withFlash(page, 'err', 'generic'))
  }

  const { data: version } = await sb().from('estimate_versions').select('estimate_id').eq('id', versionId).maybeSingle()
  if (version?.estimate_id) await sb().from('client_projects').update({ estimate_id: version.estimate_id }).eq('id', board.project.id)

  await audit(actor, 'board.estimate', 'client_project', board.project.id, { after: { request: request.ref, project: projectId, version: String(versionId), lines: lines.length } })
  revalidatePath(page)
  redirect(withFlash(`/${locale}/admin/devis/${String(versionId)}`, 'ok', 'estimate_from_choices'))
}
