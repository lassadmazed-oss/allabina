'use server'

import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { isUuid, str, withFlash } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { planTitle, projectTypeOf } from '@/lib/request-project'
import { readStored, removeStored, storeUpload } from '@/lib/storage'
import { sb } from '@/lib/supabase'

/**
 * «اعمل مشروع من المطلب» (26/11/2026، سيف: «فهمني وقل لي شنو نعمل… الزوز، ابدا بالجدول»):
 * ضغطة وحدة تعمل مشروع بمعطيات المطلب (النوع، الولاية، المساحة، الطوابق، الطريقة)، تربطو بالمطلب،
 * وتنقل بلانات الحريف لوثائق المشروع — باش الميتري يبدا توّا. المطلب المربوط من قبل يمشي للميتري متاعو.
 */
export async function projectFromRequestAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'projects.file')
  const requestId = str(form, 'request_id')
  if (!isUuid(requestId)) redirect(withFlash(`/${locale}/admin/demandes`, 'err', 'not_found'))
  const page = `/${locale}/admin/demandes/${requestId}`
  // ربط المطلب بمشروع شغل من يعالج المطالب
  if (!actor.permissions.has('citizens.requests')) redirect(`/${locale}/interdit`)

  const [{ data: request }, { data: levelData }] = await Promise.all([
    sb()
      .from('housing_requests')
      .select('id, ref, work_kind, housing_type, governorate_code, desired_area_m2, floors, finishing_level_code, project_id, citizens(full_name), housing_simulations(area_m2, floors, construction_method)')
      .eq('id', requestId)
      .maybeSingle(),
    sb().from('finishing_levels').select('code').order('sort'),
  ])
  if (!request) redirect(withFlash(`/${locale}/admin/demandes`, 'err', 'not_found'))
  // مربوط من قبل: نمشيو لميتري مشروعه، ما نعملوش مشروع ثاني
  if (request.project_id) redirect(`/${locale}/admin/projets/${request.project_id}#metres`)

  const t = getDict(locale)
  const owner = (request.citizens as unknown as { full_name: string } | null)?.full_name ?? ''
  const sim = request.housing_simulations as unknown as { area_m2: number | null; floors: number | null; construction_method: string | null } | null
  const levels = ((levelData ?? []) as { code: string }[]).map((l) => l.code)
  const level = levels.includes(request.finishing_level_code ?? '') ? (request.finishing_level_code as string) : levels.includes('standard') ? 'standard' : levels[0]
  if (!level) redirect(withFlash(page, 'err', 'generic'))
  const type = projectTypeOf(request.work_kind as string | null, request.housing_type as string | null)
  const area = Number(request.desired_area_m2 ?? sim?.area_m2 ?? 0)
  const floors = Math.round(Number(request.floors ?? sim?.floors ?? 0))

  const { data: project, error } = await sb()
    .from('projects')
    .insert({
      name: `${owner} — ${request.ref}`.slice(0, 160),
      project_type_code: type,
      governorate_code: request.governorate_code,
      // ما كتبوش الحريف يقعد فارغ (موش صفر): التقني يكمّلو في بطاقة المشروع
      built_area_m2: area > 0 && area <= 1_000_000 ? area : null,
      floors: floors >= 1 && floors <= 60 ? floors : null,
      dwellings: ['maison', 'villa', 'duplex'].includes(type) ? 1 : null,
      construction_method: sim?.construction_method ?? 'traditionnel',
      finishing_level_code: level,
      technical_lead_id: actor.userId,
      created_by: actor.userId,
    })
    .select('id, ref')
    .single()
  if (error || !project) redirect(withFlash(page, 'err', 'generic'))

  // ضغطتين في نفس الوقت: الثانية تلقى المطلب مربوط، وتنحّي مشروعها الفارغ
  const { data: linked } = await sb().from('housing_requests').update({ project_id: project.id }).eq('id', request.id).is('project_id', null).select('id')
  if (!linked || linked.length === 0) {
    await sb().from('projects').delete().eq('id', project.id)
    redirect(page)
  }

  // بلانات الحريف ← وثائق المشروع (نسخة؛ الأصل يقعد في المطلب)
  const { data: plans } = await sb().from('application_documents').select('id, title, storage_path, mime').eq('request_id', request.id).eq('kind', 'plan').order('created_at')
  let copied = 0
  for (const doc of (plans ?? []) as { id: string; title: string; storage_path: string; mime: string }[]) {
    const blob = await readStored('citizen', doc.storage_path)
    if (!blob) continue
    const stored = await storeUpload('project', new File([blob], doc.title, { type: doc.mime }))
    if (!stored.ok) continue
    const { error: docError } = await sb()
      .from('project_documents')
      .insert({
        project_id: project.id,
        kind: 'plan',
        title: planTitle(doc.title, `${t.requestPath.planTitle} — ${request.ref}`),
        storage_path: stored.file.path,
        mime: stored.file.mime,
        size_bytes: stored.file.size,
        uploaded_by: actor.userId,
      })
    if (docError) {
      await removeStored('project', stored.file.path)
      continue
    }
    copied++
  }

  await audit(actor, 'project.create', 'project', project.id, { after: { ref: project.ref, from_request: request.ref, plans: copied } })
  redirect(withFlash(`/${locale}/admin/projets/${project.id}`, 'ok', copied > 0 ? 'project_from_request' : 'project_from_request_no_plan') + '#metres')
}
