'use server'

import { revalidatePath } from '@/lib/revalidate'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { ownCompany, requireStaff, requireSupplier } from '@/lib/auth'
import { isUuid, opt, str, withFlash } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { getArchitects, getMissionByRef, getPartnerMission, notifyPartner, notifyTeam } from '@/lib/mission-queries'
import { architectCan, isMissionKind, offerProblem, parseAmount, teamCan, type ArchitectStep, type TeamStep } from '@/lib/missions'
import { isIsoDate, tunisToday } from '@/lib/sites'
import { removeStored } from '@/lib/storage'
import { storeFormFile } from '@/lib/large-files'
import { sb } from '@/lib/supabase'

/**
 * مهام المعماريين (الـCRM، الدفعة الثالثة، 25/11/2026). الفريق يكلّف ويقرّر (`projects.missions`)، والمعماري يجاوب من
 * فضاءو على مهامو هو برك. كلّ خطوة تتفحص بحالة المهمة (lib/missions.ts) وتكتب في السجلّ. الإشعارات داخل المنصّة
 * برك: لا إيميل ولا SMS.
 */

const TEAM = (locale: string, ref?: string) => `/${locale}/admin/missions${ref ? `/${ref}` : ''}`
const PARTNER = (locale: string, ref?: string) => `/${locale}/fournisseur/missions${ref ? `/${ref}` : ''}`

// ─────────────────────────────────────── الفريق

/** «كلّف معماري»: المشروع، المعماري (حسابو مقبول)، نوع المهمة، العنوان والنطاق، والتاريخ المطلوب */
export async function createMissionAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'projects.missions')
  const back = TEAM(locale)
  const projectId = str(form, 'project_id')
  const supplierId = str(form, 'supplier_id')
  const kind = str(form, 'kind')
  const title = str(form, 'title').slice(0, 160)
  const scope = str(form, 'scope').slice(0, 2000)
  const wanted = str(form, 'wanted_by')
  if (!isUuid(projectId) || !isUuid(supplierId) || !isMissionKind(kind)) redirect(withFlash(back, 'err', 'mission_fields'))
  if (title.length < 3 || scope.length < 3) redirect(withFlash(back, 'err', 'mission_fields'))
  if (wanted && (!isIsoDate(wanted) || wanted < tunisToday())) redirect(withFlash(back, 'err', 'mission_date'))
  // معماري ولّا معماري داخلي، حسابو مقبول: موش أيّ شريك
  if (!(await getArchitects()).some((a) => a.id === supplierId)) redirect(withFlash(back, 'err', 'mission_architect'))
  // شركتو هو (الحساب الواحد، 26/11/2026): واحد آخر من الفريق يقرّر فيها
  if (ownCompany(actor, supplierId)) redirect(withFlash(back, 'err', 'own_company'))
  const { data: project } = await sb().from('projects').select('id').eq('id', projectId).maybeSingle()
  if (!project) redirect(withFlash(back, 'err', 'not_found'))

  const { data: row, error } = await sb()
    .from('architect_missions')
    .insert({ project_id: projectId, supplier_id: supplierId, kind, title, scope, wanted_by: wanted || null, created_by: actor.userId })
    .select('id, ref')
    .single()
  if (error || !row) redirect(withFlash(back, 'err', 'generic'))

  await notifyPartner(supplierId, row.ref as string, 'sent')
  await audit(actor, 'mission.create', 'architect_mission', row.id as string, { after: { ref: row.ref, project_id: projectId, supplier_id: supplierId, kind, title } })
  revalidatePath(back)
  redirect(withFlash(TEAM(locale, row.ref as string), 'ok', 'mission_created'))
}

/** الوثائق اللي يشوفها المعماري: من وثائق نفس المشروع برك (الخدمة اللي رفعها هو تقعد) */
export async function shareMissionDocumentsAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'projects.missions')
  const mission = await teamMission(locale, str(form, 'ref'), 'share')
  const page = TEAM(locale, mission.ref)
  const wanted = [...new Set(form.getAll('documents').map(String).filter(isUuid))].slice(0, 100)
  const { data: docs } = wanted.length
    ? await sb().from('project_documents').select('id').eq('project_id', mission.project_id).is('mission_id', null).in('id', wanted)
    : { data: [] as { id: string }[] }
  const ids = ((docs ?? []) as { id: string }[]).map((d) => d.id)

  await sb().from('architect_mission_documents').delete().eq('mission_id', mission.id)
  if (ids.length) {
    const { error } = await sb().from('architect_mission_documents').insert(ids.map((document_id) => ({ mission_id: mission.id, document_id })))
    if (error) redirect(withFlash(page, 'err', 'generic'))
  }
  await audit(actor, 'mission.share', 'architect_mission', mission.id, { after: { ref: mission.ref, documents: ids } })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'mission_shared'))
}

/** قرار اللَّبنة: تقبل العرض ولّا ترفضو، تستلم الخدمة ولّا ترجّعها، ولّا تلغي المهمة */
export async function decideMissionAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'projects.missions')
  const step = str(form, 'step') as TeamStep
  if (!['accept', 'refuse', 'close', 'return', 'cancel'].includes(step)) redirect(withFlash(TEAM(locale), 'err', 'generic'))
  const mission = await teamMission(locale, str(form, 'ref'), step)
  const page = TEAM(locale, mission.ref)
  // شركتو هو (الحساب الواحد، 26/11/2026): واحد آخر من الفريق يقرّر فيها
  if (ownCompany(actor, mission.supplier_id)) redirect(withFlash(page, 'err', 'own_company'))
  const note = opt(form, 'note')?.slice(0, 1000) ?? null
  // الرفض والترجيع والإلغاء بسبب يقراه المعماري
  if ((step === 'refuse' || step === 'return' || step === 'cancel') && !note) redirect(withFlash(page, 'err', 'mission_note'))

  const now = new Date().toISOString()
  const status = { accept: 'accepted', refuse: 'refused', close: 'done', return: 'accepted', cancel: 'cancelled' }[step as 'accept' | 'refuse' | 'close' | 'return' | 'cancel']
  const update =
    step === 'accept' || step === 'refuse'
      ? { status, decided_at: now, decided_by: actor.userId, decision_note: note }
      : step === 'close'
        ? { status, closed_at: now, decision_note: note ?? mission.decision_note }
        : step === 'return'
          ? { status, delivered_at: null, decision_note: note }
          : { status, closed_at: now, decision_note: note }
  const { data: done, error } = await sb()
    .from('architect_missions')
    .update({ ...update, updated_at: now })
    .eq('id', mission.id)
    .eq('status', mission.status)
    .select('id')
    .maybeSingle()
  if (error || !done) redirect(withFlash(page, 'err', 'mission_changed'))

  await notifyPartner(mission.supplier_id, mission.ref, { accept: 'accepted', refuse: 'refused', close: 'done', return: 'returned', cancel: 'cancelled' }[step as 'accept'])
  await audit(actor, `mission.${step}`, 'architect_mission', mission.id, { before: { status: mission.status }, after: { ref: mission.ref, status }, note })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', `mission_${step}`))
}

async function teamMission(locale: string, ref: string, step: TeamStep) {
  const mission = ref ? await getMissionByRef(ref) : null
  if (!mission) redirect(withFlash(TEAM(locale), 'err', 'not_found'))
  if (!teamCan(mission.status, step)) redirect(withFlash(TEAM(locale, mission.ref), 'err', 'mission_changed'))
  return mission
}

// ─────────────────────────────────────── المعماري

async function partnerMission(locale: ReturnType<typeof toLocale>, session: Awaited<ReturnType<typeof requireSupplier>>, ref: string, step: ArchitectStep) {
  // مهامو هو برك: مرجع مهمة معماري آخر = «موش موجودة»
  const mission = ref ? await getPartnerMission(session.supplierId, ref) : null
  if (!mission) redirect(withFlash(PARTNER(locale), 'err', 'not_found'))
  if (!architectCan(mission.status, step)) redirect(withFlash(PARTNER(locale, mission.ref), 'err', 'mission_changed'))
  return mission
}

/** «يحدّد نطاقها وآجالها وأتعابها»: العرض، ويبدّلو ما دامت اللَّبنة ما قرّرتش */
export async function offerMissionAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const mission = await partnerMission(locale, session, str(form, 'ref'), 'offer')
  const page = PARTNER(locale, mission.ref)
  const due = str(form, 'offer_due')
  const fee = parseAmount(str(form, 'offer_fee_ht'))
  const problem = offerProblem({ due, fee, today: tunisToday() })
  if (problem) redirect(withFlash(page, 'err', `mission_${problem}`))
  const now = new Date().toISOString()
  const { data: done, error } = await sb()
    .from('architect_missions')
    .update({
      status: 'offered',
      offer_scope: opt(form, 'offer_scope')?.slice(0, 2000) ?? null,
      offer_due: due,
      offer_fee_ht: fee,
      offer_note: opt(form, 'offer_note')?.slice(0, 1000) ?? null,
      offered_at: now,
      updated_at: now,
    })
    .eq('id', mission.id)
    .in('status', ['sent', 'clarification', 'provisional', 'offered'])
    .select('id')
    .maybeSingle()
  if (error || !done) redirect(withFlash(page, 'err', 'mission_changed'))
  await notifyTeam(mission.ref, 'offer')
  await audit({ userId: session.userId, fullName: session.fullName }, 'mission.offer', 'architect_mission', mission.id, { after: { ref: mission.ref, offer_due: due, offer_fee_ht: fee } })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'mission_offered'))
}

/** المعماري يطلب معطيات قبل ما يلتزم ولا يعطي أتعاب */
export async function clarifyMissionAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const mission = await partnerMission(locale, session, str(form, 'ref'), 'clarify')
  const page = PARTNER(locale, mission.ref)
  const body = str(form, 'body').slice(0, 1000)
  if (body.length < 2) redirect(withFlash(page, 'err', 'message_required'))

  const { error } = await sb().from('mission_messages').insert({
    mission_id: mission.id,
    sender_kind: 'architect',
    sender_id: session.userId,
    body,
  })
  if (error) redirect(withFlash(page, 'err', 'generic'))

  const now = new Date().toISOString()
  await sb()
    .from('architect_missions')
    .update({ status: 'clarification', updated_at: now })
    .eq('id', mission.id)
    .in('status', ['sent', 'clarification', 'provisional', 'offered'])

  await notifyTeam(mission.ref, 'clarification')
  await audit({ userId: session.userId, fullName: session.fullName }, 'mission.clarify', 'architect_mission', mission.id, { after: { ref: mission.ref, body } })
  revalidatePath(page)
  redirect(withFlash(`${page}#clarify`, 'ok', 'mission_clarification_sent'))
}

/** المعماري يقبل مبدئياً قبل تثبيت الأتعاب والآجال */
export async function provisionalMissionAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const mission = await partnerMission(locale, session, str(form, 'ref'), 'provisional')
  const page = PARTNER(locale, mission.ref)
  const note = opt(form, 'note')?.slice(0, 1000) ?? null
  const now = new Date().toISOString()
  const { data: done } = await sb()
    .from('architect_missions')
    .update({ status: 'provisional', offer_note: note ?? mission.offer_note, updated_at: now })
    .eq('id', mission.id)
    .in('status', ['sent', 'clarification', 'provisional', 'offered'])
    .select('id')
    .maybeSingle()
  if (!done) redirect(withFlash(page, 'err', 'mission_changed'))

  await notifyTeam(mission.ref, 'provisional')
  await audit({ userId: session.userId, fullName: session.fullName }, 'mission.provisional', 'architect_mission', mission.id, { after: { ref: mission.ref, note } })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'mission_provisional_sent'))
}

/** الفريق يجاوب المعماري على طلب المعطيات */
export async function replyMissionMessageAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'projects.missions')
  const mission = await teamMission(locale, str(form, 'ref'), 'reply')
  const page = TEAM(locale, mission.ref)
  const body = str(form, 'body').slice(0, 1000)
  if (body.length < 2) redirect(withFlash(page, 'err', 'message_required'))

  const { error } = await sb().from('mission_messages').insert({
    mission_id: mission.id,
    sender_kind: 'team',
    sender_id: actor.userId,
    body,
  })
  if (error) redirect(withFlash(page, 'err', 'generic'))

  await notifyPartner(mission.supplier_id, mission.ref, 'reply')
  await audit(actor, 'mission.reply', 'architect_mission', mission.id, { after: { ref: mission.ref, body } })
  revalidatePath(page)
  redirect(withFlash(`${page}#messages`, 'ok', 'mission_reply_sent'))
}

/** يعتذر، بسبب يقراه الفريق */
export async function declineMissionAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const mission = await partnerMission(locale, session, str(form, 'ref'), 'decline')
  const page = PARTNER(locale, mission.ref)
  const note = opt(form, 'note')?.slice(0, 1000) ?? null
  if (!note) redirect(withFlash(page, 'err', 'mission_note'))
  const now = new Date().toISOString()
  const { data: done } = await sb()
    .from('architect_missions')
    .update({ status: 'declined', decision_note: note, decided_at: now, updated_at: now })
    .eq('id', mission.id)
    .in('status', ['sent', 'clarification', 'provisional', 'offered'])
    .select('id')
    .maybeSingle()
  if (!done) redirect(withFlash(page, 'err', 'mission_changed'))
  await notifyTeam(mission.ref, 'declined')
  await audit({ userId: session.userId, fullName: session.fullName }, 'mission.decline', 'architect_mission', mission.id, { after: { ref: mission.ref }, note })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'mission_declined'))
}

/** «يرفع البلانات والتقارير في ملف المشروع»: الوثيقة تتحطّ في وثائق المشروع، مربوطة بالمهمة */
export async function uploadMissionDocumentAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const mission = await partnerMission(locale, session, str(form, 'ref'), 'upload')
  const page = PARTNER(locale, mission.ref)
  const kind = str(form, 'kind') === 'plan' ? 'plan' : 'autre'
  // صغير: مع النموذج؛ كبير: طلع قبل مباشرة للتخزين (large_path)
  const stored = await storeFormFile('project', form, 'file')
  if (!stored.ok) redirect(withFlash(page, 'err', stored.error))
  const title = str(form, 'title').slice(0, 120) || stored.name || mission.ref
  const { data, error } = await sb()
    .from('project_documents')
    .insert({
      project_id: mission.project_id,
      kind,
      mission_id: mission.id,
      title,
      storage_path: stored.file.path,
      mime: stored.file.mime,
      size_bytes: stored.file.size,
      uploaded_by: session.userId,
    })
    .select('id')
    .single()
  if (error || !data) {
    await removeStored('project', stored.file.path)
    redirect(withFlash(page, 'err', 'generic'))
  }
  await audit({ userId: session.userId, fullName: session.fullName }, 'mission.upload', 'architect_mission', mission.id, { after: { ref: mission.ref, document: data.id, title } })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'mission_uploaded'))
}

/** يسلّم خدمتو: لازم وثيقة وحدة على الأقل في المهمة */
export async function deliverMissionAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const mission = await partnerMission(locale, session, str(form, 'ref'), 'deliver')
  const page = PARTNER(locale, mission.ref)
  const { count } = await sb().from('project_documents').select('id', { count: 'exact', head: true }).eq('mission_id', mission.id)
  if (!count) redirect(withFlash(page, 'err', 'mission_no_document'))
  const now = new Date().toISOString()
  const { data: done } = await sb()
    .from('architect_missions')
    .update({ status: 'delivered', delivered_at: now, delivery_note: opt(form, 'note')?.slice(0, 1000) ?? null, updated_at: now })
    .eq('id', mission.id)
    .eq('status', 'accepted')
    .select('id')
    .maybeSingle()
  if (!done) redirect(withFlash(page, 'err', 'mission_changed'))
  await notifyTeam(mission.ref, 'delivered')
  await audit({ userId: session.userId, fullName: session.fullName }, 'mission.deliver', 'architect_mission', mission.id, { after: { ref: mission.ref, documents: count } })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'mission_delivered'))
}
