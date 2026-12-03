'use server'

import { revalidatePath } from '@/lib/revalidate'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { parseDecimal } from '@/lib/format'
import { isUuid, opt, str, todayIso, withFlash } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { ADVANCE_REQUEST_MAX, ADVANCE_REQUEST_REASON_MAX, isAdvanceMethod } from '@/lib/sites'
import { getSiteAccess } from '@/lib/site-queries'
import { sb } from '@/lib/supabase'

/**
 * مال الحضيرة الذي يقرّره المكتب، لا الميدان (24/11/2026):
 * - القرار في طلب سلعة: «يبعث البزوان والادريس … ويصادق عليها المدير» — صلاحية وحدها (purchases.needs).
 * - العهدة: «نعطيوه رئيس المشروع فلوس يدفعهم يوميا» — تسجيلها صلاحية (expenses.advance)، وإلغاؤها
 *   مع إلغاء كلّ سطر مال (expenses.cancel).
 * هذه العمليات لا تمرّ بباب الحضيرة: صاحبها قد لا يكون في فريقها. صلاحيته هي الباب.
 */

const DATE = /^\d{4}-\d{2}-\d{2}$/

/** موافقة أو رفض (بسبب) لطلب سلعة ما زال ينتظر. القرار لا يُعاد: طلبٌ رُفض يُبعث من جديد. */
export async function decideSiteNeedAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'purchases.needs')
  const page = `/${locale}/admin/achats`
  // من شاشة الطلب (03/12/2026): القرار يرجع لنفس الشاشة، النتيجة فوق. رابطها يتبنى من القاعدة، موش من النموذج
  const fromDetail = str(form, 'from') === 'detail'
  let detail: string | null = null
  const back = (kind: 'ok' | 'err', code: string) => (detail ? withFlash(detail, kind, code) : `${withFlash(page, kind, code)}#besoins`)
  const id = str(form, 'need_id')
  const to = str(form, 'to')
  if (!isUuid(id) || (to !== 'approved' && to !== 'refused')) redirect(back('err', 'not_found'))
  const note = str(form, 'note')
  if (to === 'refused' && note.length < 3) redirect(back('err', 'reason_required'))

  const { data: need } = await sb().from('site_needs').select('id, ref, project_id, status').eq('id', id).maybeSingle()
  if (!need) redirect(back('err', 'not_found'))
  if (fromDetail) detail = `/${locale}/admin/chantiers/${need.project_id}/besoin/${need.id}`
  if (need.status !== 'sent') redirect(back('err', 'need_decided'))

  // الشرط في التحيين نفسه: قراران في نفس اللحظة لا يكتبان فوق بعضهما
  const { data: done, error } = await sb()
    .from('site_needs')
    .update({ status: to, decided_by: actor.userId, decided_at: new Date().toISOString(), decision_note: note ? note.slice(0, 400) : null })
    .eq('id', id)
    .eq('status', 'sent')
    .select('id')
    .maybeSingle()
  if (error) redirect(back('err', 'generic'))
  if (!done) redirect(back('err', 'need_decided'))

  await audit(actor, to === 'approved' ? 'site.need_approve' : 'site.need_refuse', 'project', need.project_id as string, { after: { ref: need.ref }, note: note || undefined })
  revalidatePath(page)
  revalidatePath(`/${locale}/admin/chantiers/${need.project_id}`)
  redirect(back('ok', to === 'approved' ? 'need_approved' : 'need_refused'))
}

/**
 * موافقة أو رفض (بسبب) لطلب نقلة ما زال ينتظر (25/11/2026) — صلاحية وحدها (purchases.transport). القرار لا يُعاد:
 * نقلةٌ رُفضت تُطلب من جديد. الموافَق عليها تُسجَّل في مصاريف يومها من تقرير الحضيرة.
 */
export async function decideSiteTransportAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'purchases.transport')
  const page = `/${locale}/admin/achats`
  const fromDetail = str(form, 'from') === 'detail'
  let detail: string | null = null
  const back = (kind: 'ok' | 'err', code: string) => (detail ? withFlash(detail, kind, code) : `${withFlash(page, kind, code)}#transports`)
  const id = str(form, 'transport_id')
  const to = str(form, 'to')
  if (!isUuid(id) || (to !== 'approved' && to !== 'refused')) redirect(back('err', 'not_found'))
  const note = str(form, 'note')
  if (to === 'refused' && note.length < 3) redirect(back('err', 'reason_required'))

  const { data: transport } = await sb().from('site_transports').select('id, ref, project_id, status').eq('id', id).maybeSingle()
  if (!transport) redirect(back('err', 'not_found'))
  if (fromDetail) detail = `/${locale}/admin/chantiers/${transport.project_id}/transport/${transport.id}`
  if (transport.status !== 'sent') redirect(back('err', 'transport_decided'))

  // الشرط في التحيين نفسه: قراران في نفس اللحظة لا يكتبان فوق بعضهما
  const { data: done, error } = await sb()
    .from('site_transports')
    .update({ status: to, decided_by: actor.userId, decided_at: new Date().toISOString(), decision_note: note ? note.slice(0, 400) : null })
    .eq('id', id)
    .eq('status', 'sent')
    .select('id')
    .maybeSingle()
  if (error) redirect(back('err', 'generic'))
  if (!done) redirect(back('err', 'transport_decided'))

  await audit(actor, to === 'approved' ? 'site.transport_approve' : 'site.transport_refuse', 'project', transport.project_id as string, { after: { ref: transport.ref }, note: note || undefined })
  revalidatePath(page)
  revalidatePath(`/${locale}/admin/chantiers/${transport.project_id}`)
  redirect(back('ok', to === 'approved' ? 'transport_approved' : 'transport_refused'))
}

/** مالٌ سُلّم لعضوٍ في فريق الحضيرة: المبلغ، اليوم (لا في المستقبل)، والطريقة */
export async function addSiteAdvanceAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'expenses.advance')
  const projectId = str(form, 'project_id')
  if (!isUuid(projectId)) redirect(withFlash(`/${locale}/admin/projets`, 'err', 'not_found'))
  // «اعطي عهدة» (30/11/2026): من شاشتها وحدها (from=ahda) ترجع ليها؛ وإلّا لصفحة الميزانية كيما ديما
  const fromGive = str(form, 'from') === 'ahda'
  const page = fromGive ? `/${locale}/admin/projets/${projectId}/ahda` : `/${locale}/admin/projets/${projectId}/budget`
  const back = (kind: 'ok' | 'err', code: string) => (fromGive ? withFlash(page, kind, code) : `${withFlash(page, kind, code)}#avances`)

  const userId = str(form, 'user_id')
  const amount = parseDecimal(str(form, 'amount'))
  const givenOn = str(form, 'given_on') || todayIso()
  const method = str(form, 'method') || 'especes'
  if (!isUuid(userId)) redirect(back('err', 'member_invalid'))
  if (amount === null || amount <= 0 || amount > 10_000_000) redirect(back('err', 'amount_invalid'))
  if (!DATE.test(givenOn) || givenOn > todayIso()) redirect(back('err', 'date_bad'))
  if (!isAdvanceMethod(method)) redirect(back('err', 'method_required'))

  // لعضوٍ في فريق هذه الحضيرة، لا لأيّ حساب
  const [{ data: project }, { data: member }] = await Promise.all([
    sb().from('projects').select('id, status').eq('id', projectId).maybeSingle(),
    sb().from('project_members').select('user_id').eq('project_id', projectId).eq('user_id', userId).maybeSingle(),
  ])
  if (!project || project.status === 'archived') redirect(withFlash(`/${locale}/admin/projets`, 'err', 'not_found'))
  if (!member) redirect(back('err', 'member_invalid'))

  const row = { project_id: projectId, user_id: userId, amount: Math.round(amount * 1000) / 1000, given_on: givenOn, method, note: opt(form, 'note')?.slice(0, 300) ?? null }
  const { data, error } = await sb().from('site_advances').insert({ ...row, created_by: actor.userId }).select('id, ref').single()
  if (error || !data) redirect(back('err', 'generic'))

  await audit(actor, 'site.advance_give', 'project', projectId, { after: { ref: data.ref, user_id: userId, amount: row.amount, given_on: givenOn, method } })
  revalidatePath(page)
  revalidatePath(`/${locale}/admin/projets/${projectId}/budget`)
  revalidatePath(`/${locale}/admin/chantiers/${projectId}`)
  redirect(back('ok', 'advance_given'))
}

/** عهدةٌ سُجّلت خطأً تُلغى بسبب (لا تُمحى: كأيّ سطر مال) */
export async function cancelSiteAdvanceAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'expenses.cancel')
  const projectId = str(form, 'project_id')
  if (!isUuid(projectId)) redirect(withFlash(`/${locale}/admin/projets`, 'err', 'not_found'))
  const page = `/${locale}/admin/projets/${projectId}/budget`
  const back = (kind: 'ok' | 'err', code: string) => `${withFlash(page, kind, code)}#avances`
  const id = str(form, 'advance_id')
  const reason = str(form, 'reason')
  if (!isUuid(id)) redirect(back('err', 'not_found'))
  if (reason.length < 3) redirect(back('err', 'reason_required'))

  const { data: advance } = await sb().from('site_advances').select('id, ref, cancelled_at').eq('id', id).eq('project_id', projectId).maybeSingle()
  if (!advance || advance.cancelled_at) redirect(back('err', 'not_found'))

  const { error } = await sb().from('site_advances').update({ cancelled_at: new Date().toISOString(), cancelled_by: actor.userId, cancel_reason: reason.slice(0, 300) }).eq('id', id)
  if (error) redirect(back('err', 'generic'))

  await audit(actor, 'site.advance_cancel', 'project', projectId, { before: { ref: advance.ref }, note: reason })
  revalidatePath(page)
  redirect(back('ok', 'cancelled'))
}

// ───────────────────────────────────────────────── طلب عهدة (30/11/2026)

/**
 * «أي عهدة عند الشيف» (صاحب المشروع، 30/11/2026): اللي يسيّر الحضيرة (يكتب خدّامتها ولّا مصاريفها) وهو في فريقها
 * يطلب فلوس للعهدة من شاشتو. طلب واحد يستنّى في نفس الوقت (الفهرس الفريد في القاعدة يحرس الضغطتين).
 */
export async function requestSiteAdvanceAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, 'sites.work')
  const projectId = str(form, 'project_id')
  if (!isUuid(projectId)) redirect(withFlash(`/${locale}/admin/chantiers`, 'err', 'not_found'))
  const site = `/${locale}/admin/chantiers/${projectId}`
  const page = `${site}/ahda`
  const access = await getSiteAccess(session, projectId)
  if (!access) redirect(withFlash(`/${locale}/admin/chantiers`, 'err', 'not_found'))
  if (!access.costs || !access.member) redirect(withFlash(site, 'err', 'forbidden'))

  const amount = parseDecimal(str(form, 'amount'))
  if (amount === null || amount <= 0 || amount > ADVANCE_REQUEST_MAX) redirect(withFlash(page, 'err', 'amount_invalid'))
  const reason = opt(form, 'reason')?.replace(/\s+/g, ' ').slice(0, ADVANCE_REQUEST_REASON_MAX) ?? null
  const { data: project } = await sb().from('projects').select('status').eq('id', projectId).maybeSingle()
  if (!project || project.status === 'archived') redirect(withFlash(site, 'err', 'site_closed'))

  const rounded = Math.round(amount * 1000) / 1000
  const { data, error } = await sb().from('site_advance_requests').insert({ project_id: projectId, user_id: session.userId, amount: rounded, reason }).select('id, ref').single()
  // 23505: فمّا طلب يستنّى (ضغطتين، ولّا طلب قديم)
  if (error?.code === '23505') redirect(withFlash(page, 'err', 'advance_request_pending'))
  if (error || !data) redirect(withFlash(page, 'err', 'generic'))

  await audit(session, 'site.advance_request', 'project', projectId, { after: { ref: data.ref, amount: rounded } })
  revalidatePath(site)
  revalidatePath(`/${locale}/admin/projets/${projectId}/budget`)
  redirect(`${withFlash(site, 'ok', 'advance_requested')}#ma-caisse`)
}

/** صاحب الطلب يلغيه ما دام يستنّى */
export async function cancelSiteAdvanceRequestAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, 'sites.work')
  const projectId = str(form, 'project_id')
  const id = str(form, 'request_id')
  if (!isUuid(projectId) || !isUuid(id)) redirect(withFlash(`/${locale}/admin/chantiers`, 'err', 'not_found'))
  const page = `/${locale}/admin/chantiers/${projectId}/ahda`

  const { data: done, error } = await sb()
    .from('site_advance_requests')
    .update({ status: 'cancelled', decided_by: session.userId, decided_at: new Date().toISOString() })
    .eq('id', id)
    .eq('project_id', projectId)
    .eq('user_id', session.userId)
    .eq('status', 'pending')
    .select('ref')
    .maybeSingle()
  if (error) redirect(withFlash(page, 'err', 'generic'))
  if (!done) redirect(withFlash(page, 'err', 'advance_request_decided'))

  await audit(session, 'site.advance_request_cancel', 'project', projectId, { before: { ref: done.ref } })
  revalidatePath(`/${locale}/admin/chantiers/${projectId}`)
  revalidatePath(`/${locale}/admin/projets/${projectId}/budget`)
  redirect(withFlash(page, 'ok', 'advance_request_cancelled'))
}

/**
 * القرار في طلب عهدة (expenses.advance، نفس اللي يسجّل العهدة باليد): «اعطي» يكتب العهدة والطلب في معاملة وحدة
 * (give_site_advance_request: المبلغ ≤ المطلوب، صاحب الطلب مازال في الفريق، الطلب مازال يستنّى)؛ «ارفض» بسبب.
 */
export async function decideSiteAdvanceRequestAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'expenses.advance')
  const projectId = str(form, 'project_id')
  const id = str(form, 'request_id')
  if (!isUuid(projectId) || !isUuid(id)) redirect(withFlash(`/${locale}/admin/projets`, 'err', 'not_found'))
  const budget = `/${locale}/admin/projets/${projectId}/budget`
  const page = `${budget}/ahda/${id}`
  const to = str(form, 'to')
  if (to !== 'given' && to !== 'refused') redirect(withFlash(page, 'err', 'generic'))

  const { data: request } = await sb().from('site_advance_requests').select('id, ref, status, amount').eq('id', id).eq('project_id', projectId).maybeSingle()
  if (!request) redirect(withFlash(budget, 'err', 'not_found'))
  if (request.status !== 'pending') redirect(withFlash(page, 'err', 'advance_request_decided'))

  if (to === 'refused') {
    const note = str(form, 'note').replace(/\s+/g, ' ')
    if (note.length < 3) redirect(withFlash(page, 'err', 'reason_required'))
    const { data: done, error } = await sb()
      .from('site_advance_requests')
      .update({ status: 'refused', decided_by: actor.userId, decided_at: new Date().toISOString(), decision_note: note.slice(0, ADVANCE_REQUEST_REASON_MAX) })
      .eq('id', id)
      .eq('status', 'pending')
      .select('id')
      .maybeSingle()
    if (error) redirect(withFlash(page, 'err', 'generic'))
    if (!done) redirect(withFlash(page, 'err', 'advance_request_decided'))
    await audit(actor, 'site.advance_request_refuse', 'project', projectId, { after: { ref: request.ref }, note })
    revalidatePath(budget)
    revalidatePath(`/${locale}/admin/chantiers/${projectId}`)
    redirect(withFlash(page, 'ok', 'advance_request_refused'))
  }

  const amount = parseDecimal(str(form, 'amount'))
  if (amount === null || amount <= 0 || amount > Number(request.amount)) redirect(withFlash(page, 'err', 'advance_request_amount'))
  const givenOn = str(form, 'given_on') || todayIso()
  const method = str(form, 'method') || 'especes'
  if (!DATE.test(givenOn) || givenOn > todayIso()) redirect(withFlash(page, 'err', 'date_bad'))
  if (!isAdvanceMethod(method)) redirect(withFlash(page, 'err', 'method_required'))

  const rounded = Math.round(amount * 1000) / 1000
  const { data: advanceRef, error } = await sb().rpc('give_site_advance_request', {
    p_request: id,
    p_amount: rounded,
    p_given_on: givenOn,
    p_method: method,
    p_note: opt(form, 'note')?.slice(0, ADVANCE_REQUEST_REASON_MAX) ?? null,
    p_actor: actor.userId,
  })
  if (error) {
    const m = error.message
    redirect(withFlash(page, 'err', m.includes('already decided') ? 'advance_request_decided' : m.includes('amount') ? 'advance_request_amount' : m.includes('member') ? 'member_invalid' : 'generic'))
  }

  await audit(actor, 'site.advance_request_give', 'project', projectId, { after: { ref: request.ref, advance: advanceRef, amount: rounded, given_on: givenOn, method } })
  revalidatePath(budget)
  revalidatePath(`/${locale}/admin/chantiers/${projectId}`)
  redirect(withFlash(page, 'ok', 'advance_request_given'))
}
