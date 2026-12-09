'use server'

import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { isUuid, str, withFlash } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { scopeFromRequest } from '@/lib/price-status'
import { planTitle, projectTypeOf } from '@/lib/request-project'
import { copyStored, removeStored } from '@/lib/storage'
import { sb } from '@/lib/supabase'
import { createWorkingDevis, estimativeLines, fillBaremePrices } from '@/lib/devis-taqdiri'

/**
 * «اعمل مشروع من المطلب» (26/11/2026، سيف: «فهمني وقل لي شنو نعمل… الزوز، ابدا بالجدول»):
 * ضغطة وحدة تعمل مشروع بمعطيات المطلب (النوع، الولاية، المساحة، الطوابق، الطريقة)، تربطو بالمطلب،
 * وتنقل بلانات الحريف لوثائق المشروع — باش الميتري يبدا توّا. المطلب المربوط من قبل يمشي للميتري متاعو.
 *
 * مراجعة الكرّاس (26/11/2026): «المعطيات تتكتب مرّة واحدة». المشروع ياخو زادة اسم الحريف وتليفونو،
 * المرحلة اللي اختارها (← الأشطر الداخلة في الديفي: «الأشغال الكبرى برك» تعطي الأشغال الكبرى برك)،
 * الطريقة، الميزانية، طول السياج، نوع المحلّ، والغرف والحمّامات — من المحاكاة ولّا من «مشروعي».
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
      .select(REQUEST_SELECT)
      .eq('id', requestId)
      .maybeSingle(),
    sb().from('finishing_levels').select('code').order('sort'),
  ])
  if (!request) redirect(withFlash(`/${locale}/admin/demandes`, 'err', 'not_found'))
  // مربوط من قبل: نمشيو لميتري مشروعه، ما نعملوش مشروع ثاني
  if (request.project_id) redirect(`/${locale}/admin/projets/${request.project_id}?tab=etude#metres`)

  const made = await makeProject(actor, request as unknown as RequestRow, (levelData ?? []) as { code: string }[], locale, page)
  redirect(withFlash(`/${locale}/admin/projets/${made.id}?tab=etude#metres`, 'ok', made.copied > 0 ? 'project_from_request' : 'project_from_request_no_plan'))
}

type RequestRow = {
  id: string
  ref: string
  work_kind: string | null
  housing_type: string | null
  governorate_code: string | null
  desired_area_m2: number | null
  floors: number | null
  finishing_level_code: string | null
  project_id: string | null
  architect_id: string | null
  linear_meters: number | null
  space_kind: string | null
  budget_amount: number | null
  citizens: unknown
  housing_simulations: unknown
}

const REQUEST_SELECT =
  'id, ref, work_kind, housing_type, governorate_code, desired_area_m2, floors, finishing_level_code, project_id, architect_id, linear_meters, space_kind, budget_amount, citizens(full_name, phone), housing_simulations(area_m2, floors, construction_method, completion_stage, options)'

/** المشروع من المطلب (نفس «اعمل مشروع من المطلب»): يرجّع معرّفو وقدّاش بلان تنسخ؛ غلطة ← redirect للصفحة */
async function makeProject(
  actor: Awaited<ReturnType<typeof requireStaff>>,
  request: RequestRow,
  levelData: readonly { code: string }[],
  locale: ReturnType<typeof toLocale>,
  page: string
): Promise<{ id: string; ref: string; copied: number }> {
  const t = getDict(locale)
  const client = request.citizens as unknown as { full_name: string; phone: string | null } | null
  const owner = client?.full_name ?? ''
  const sim = request.housing_simulations as unknown as {
    area_m2: number | null
    floors: number | null
    construction_method: string | null
    completion_stage: string | null
    options: Record<string, unknown> | null
  } | null
  // جاء من «مشروعي» (اللوحة): المرحلة والطريقة متاعو
  // the newest set sent with it (a request may have several since 09/12/2026, and an open cart besides)
  const { data: board } = await sb()
    .from('client_projects')
    .select('completion_stage, construction_method')
    .eq('request_id', request.id)
    .eq('status', 'sent')
    .order('sent_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  const stage = sim?.completion_stage ?? (board?.completion_stage as string | null | undefined) ?? null
  const method = sim?.construction_method ?? (board?.construction_method as string | null | undefined) ?? 'traditionnel'
  const count = (v: unknown): number | null => {
    const n = Number(v)
    return Number.isInteger(n) && n >= 0 && n <= 100 ? n : null
  }
  const amount = (v: unknown, max: number): number | null => {
    const n = Number(v)
    return v !== null && v !== undefined && Number.isFinite(n) && n > 0 && n <= max ? n : null
  }
  const levels = levelData.map((l) => l.code)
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
      construction_method: method,
      finishing_level_code: level,
      technical_lead_id: actor.userId,
      created_by: actor.userId,
      // «المعطيات تتكتب مرّة واحدة» (26/11/2026)
      client_name: owner.trim().length >= 2 ? owner.trim().slice(0, 120) : null,
      client_phone: client?.phone && /^[2-9][0-9]{7}$/.test(client.phone) ? client.phone : null,
      work_scope: scopeFromRequest(request.work_kind as string | null, stage),
      budget_amount: amount(request.budget_amount, 1_000_000_000),
      linear_meters: amount(request.linear_meters, 100_000),
      space_kind: (request.space_kind as string | null)?.slice(0, 60) ?? null,
      rooms: count(sim?.options?.chambres),
      bathrooms: count(sim?.options?.['salles-bain']),
      architect_id: request.architect_id ?? null,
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
    // نفس الفحص، والبلان الكبير (حتّى 50 ميغا) يتنسخ زادة
    const stored = await copyStored('citizen', doc.storage_path, 'project')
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
  return { id: project.id as string, ref: project.ref as string, copied }
}

/**
 * «اعمل ديفي تقديري» (29/11/2026، صاحب المشروع: «اي مطلب نجمو نرجعو دوفي استيماتيف … بالليزارتيكل نتاع البوردورو كاملة»؛
 * «بزرّ من المطلب»، «من دار مرجع 120 م²»): المشروع (كان ما فماش)، ديفي جديد وميتري خدمة «تقديري»: كمّية كلّ بند = نسبتو
 * × مساحة المشروع، والأسوام من البارام. يتحلّ الجدول معمّر — يتبدّل، يتبعث للمصادقة، والعرض للحريف وقت اللي نحبّو.
 */
export async function estimativeFromRequestAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'estimates.prepare')
  const requestId = str(form, 'request_id')
  if (!isUuid(requestId)) redirect(withFlash(`/${locale}/admin/demandes`, 'err', 'not_found'))
  const page = `/${locale}/admin/demandes/${requestId}`

  const [{ data: request }, { data: levelData }] = await Promise.all([
    sb().from('housing_requests').select(REQUEST_SELECT).eq('id', requestId).maybeSingle(),
    sb().from('finishing_levels').select('code').order('sort'),
  ])
  if (!request) redirect(withFlash(`/${locale}/admin/demandes`, 'err', 'not_found'))
  let projectId = request.project_id as string | null
  if (!projectId) {
    // المشروع يتعمل بنفس الضغطة — لمن عندو حقّ المشاريع والمطالب
    if (!actor.permissions.has('projects.file') || !actor.permissions.has('citizens.requests')) redirect(`/${locale}/interdit`)
    projectId = (await makeProject(actor, request as unknown as RequestRow, (levelData ?? []) as { code: string }[], locale, page)).id
  }
  const { data: project } = await sb().from('projects').select('id, ref, built_area_m2, client_name').eq('id', projectId).maybeSingle()
  if (!project) redirect(withFlash(page, 'err', 'not_found'))
  const area = Number(project.built_area_m2 ?? 0)
  if (!(area > 0)) redirect(`${withFlash(page, 'err', 'estimative_no_area')}#chemin`)

  const t = getDict(locale)
  const owner = (project.client_name as string | null) ?? ''
  const made = await createWorkingDevis({
    projectId: project.id as string,
    title: `${t.metres.estimative.titlePrefix} — ${owner || request.ref}`,
    kind: 'approximatif',
    actorId: actor.userId,
    locale,
    lines: await estimativeLines(area, locale),
  })
  if (!made) redirect(withFlash(page, 'err', 'generic'))
  await fillBaremePrices({ id: made.metreId, project_id: project.id as string }, locale)
  await audit(actor, 'estimate.estimative', 'estimate_version', made.versionId, { after: { request: request.ref, project: project.ref, area } })
  redirect(withFlash(`/${locale}/admin/metres/${made.metreId}`, 'ok', 'estimative_ready'))
}
