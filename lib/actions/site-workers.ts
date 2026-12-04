'use server'

import { revalidatePath } from '@/lib/revalidate'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff, type Session } from '@/lib/auth'
import { parseDecimal } from '@/lib/format'
import { isUuid, opt, str, withFlash } from '@/lib/form'
import { toLocale, type Locale } from '@/lib/i18n'
import { getWorker, getWorkerLedgers } from '@/lib/site-day-queries'
import { getLaborChoices, getSiteAccess } from '@/lib/site-queries'
import { cleanReference, cleanWorkerName, isOfficeMethod, isSaturday, needsReference, payableOf, tunisToday, weekEndOf, workerStatement, workerWeek, type SiteAccess } from '@/lib/sites'
import { sb } from '@/lib/supabase'

/**
 * خدّامة الحضيرة وخلاص السبت — العمليات (30/11/2026، صاحب المشروع: «الشيف هو اللي يزيد الخدامة»، «الشيف يشوف أجرة
 * الخدامة ويسجل الحضور»، «كلّ السبت … يخلّص الخدّام آخر الجمعة: الشيف من العهدة»، «الأجرة: الشيف يكتبها كي يزيد
 * الخدّام، والإدارة تنجّم تصلّحها»، «تنقصته من العهدة مش من شهريته»).
 *
 * - اللي يكتب الخدّامة (sites.pay) يزيد خدّام ويبدّل تليفونو؛ وكي يكون في فريق الحضيرة يخلّص ويعطي تسبقة من عهدتو.
 * - الإدارة (اللي تصادق على التقارير، موش في الفريق) تصلّح الأجرة: تتبدّل في القائمة وفي سطور الحضور اللي ما
 *   تصادقش عليها.
 * - خلاص تسجّل غالط يتلغى بسبب، كيما كلّ سطر مال (expenses.cancel).
 */

const MAX_AMOUNT = 1_000_000
const PHONE = /^[0-9 +]{8,20}$/

const site = (locale: Locale, projectId: string) => `/${locale}/admin/chantiers/${projectId}`
const payPage = (locale: Locale, projectId: string, saturday?: string) => `${site(locale, projectId)}/khlas${saturday ? `?samedi=${saturday}` : ''}`
const workerPage = (locale: Locale, projectId: string, workerId: string) => `${site(locale, projectId)}/khlas/${workerId}`

async function door(session: Session, locale: Locale, projectId: string): Promise<SiteAccess> {
  if (!isUuid(projectId)) redirect(withFlash(`/${locale}/admin/chantiers`, 'err', 'not_found'))
  const access = await getSiteAccess(session, projectId)
  if (!access) redirect(withFlash(`/${locale}/admin/chantiers`, 'err', 'not_found'))
  return access
}

const money = (raw: string): number | null => {
  const n = parseDecimal(raw)
  return n === null || n <= 0 || n > MAX_AMOUNT ? null : Math.round(n * 1000) / 1000
}

/** «زيد خدّام» من شاشة الخلاص: الاسم، الاختصاص، الأجرة، والتليفون كان فمّا */
export async function addSiteWorkerAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, 'sites.work')
  const projectId = str(form, 'project_id')
  const access = await door(session, locale, projectId)
  const page = payPage(locale, projectId)
  if (!access.pay) redirect(withFlash(site(locale, projectId), 'err', 'forbidden'))

  const name = cleanWorkerName(str(form, 'worker_name'))
  if (name.length < 2) redirect(withFlash(page, 'err', 'worker_name'))
  const trade = (await getLaborChoices()).find((c) => c.id === str(form, 'labor_category_id'))
  if (!trade) redirect(withFlash(page, 'err', 'worker_trade'))
  const rateRaw = str(form, 'rate')
  const rate = rateRaw === '' ? trade.amount : parseDecimal(rateRaw)
  if (rate === null || rate < 0 || rate > 100_000) redirect(withFlash(page, 'err', 'amount_invalid'))
  const phone = str(form, 'phone').replace(/\s+/g, ' ')
  if (phone && !PHONE.test(phone)) redirect(withFlash(page, 'err', 'phone_invalid'))

  const { data, error } = await sb()
    .from('site_workers')
    .insert({
      project_id: projectId,
      name,
      labor_category_id: trade.id,
      unit: trade.unit === 'm2' ? 'm2' : 'jour',
      day_rate: Math.round(rate * 1000) / 1000,
      phone: phone || null,
      created_by: session.userId,
    })
    .select('id')
    .single()
  if (error?.code === '23505') redirect(withFlash(page, 'err', 'worker_exists'))
  if (error || !data) redirect(withFlash(page, 'err', 'generic'))

  await audit(session, 'site.worker_add', 'project', projectId, {
    after: { name, rate },
  })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'worker_saved'))
}

/** الشيف يبدّل تليفون الخدّام، ولّا يوقّفو (ما عادش يخدم في الحضيرة) ولّا يرجّعو */
export async function editSiteWorkerAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, 'sites.work')
  const projectId = str(form, 'project_id')
  const workerId = str(form, 'worker_id')
  const access = await door(session, locale, projectId)
  if (!isUuid(workerId)) redirect(withFlash(payPage(locale, projectId), 'err', 'not_found'))
  const page = workerPage(locale, projectId, workerId)
  if (!access.pay) redirect(withFlash(page, 'err', 'forbidden'))
  const worker = await getWorker(projectId, workerId)
  if (!worker) redirect(withFlash(payPage(locale, projectId), 'err', 'not_found'))

  const phone = str(form, 'phone').replace(/\s+/g, ' ')
  if (phone && !PHONE.test(phone)) redirect(withFlash(page, 'err', 'phone_invalid'))
  const active = str(form, 'active') !== 'no'
  const { error } = await sb()
    .from('site_workers')
    .update({ phone: phone || null, active })
    .eq('id', workerId)
  if (error) redirect(withFlash(page, 'err', 'generic'))

  await audit(session, 'site.worker_edit', 'project', projectId, {
    before: { name: worker.name, phone: worker.phone, active: worker.active },
    after: { phone: phone || null, active },
  })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'worker_updated'))
}

/**
 * الإدارة تصلّح الأجرة: في القائمة، وفي سطور الحضور متاعو اللي مازالت ما تصادقش (المصادق عليها دخلت الدفتر وما
 * تتبدّلش). اللي يخلّصو الخدّامة في الحضيرة يوصلهم إشعار (القاعدة).
 */
export async function setWorkerRateAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, 'sites.validate')
  const projectId = str(form, 'project_id')
  const workerId = str(form, 'worker_id')
  const access = await door(session, locale, projectId)
  if (!isUuid(workerId)) redirect(withFlash(payPage(locale, projectId), 'err', 'not_found'))
  const page = workerPage(locale, projectId, workerId)
  if (!access.validator) redirect(withFlash(page, 'err', 'validate_member'))
  const worker = await getWorker(projectId, workerId)
  if (!worker) redirect(withFlash(payPage(locale, projectId), 'err', 'not_found'))

  const rate = parseDecimal(str(form, 'rate'))
  if (rate === null || rate < 0 || rate > 100_000) redirect(withFlash(page, 'err', 'amount_invalid'))
  const rounded = Math.round(rate * 1000) / 1000
  const { error } = await sb()
    .from('site_workers')
    .update({
      day_rate: rounded,
      rate_set_by: session.userId,
      rate_set_at: new Date().toISOString(),
    })
    .eq('id', workerId)
  if (error) redirect(withFlash(page, 'err', 'generic'))

  const { data: open } = await sb().from('site_reports').select('id').eq('project_id', projectId).in('status', ['draft', 'submitted']).limit(1000)
  const openIds = ((open ?? []) as { id: string }[]).map((r) => r.id)
  if (openIds.length > 0) {
    const { error: lineError } = await sb().from('site_report_costs').update({ unit_amount: rounded }).eq('worker_id', workerId).in('report_id', openIds)
    if (lineError) redirect(withFlash(page, 'err', 'generic'))
  }

  await audit(session, 'site.worker_rate', 'project', projectId, {
    before: { name: worker.name, rate: worker.day_rate },
    after: { rate: rounded },
  })
  revalidatePath(page)
  revalidatePath(payPage(locale, projectId))
  redirect(withFlash(page, 'ok', 'worker_rate_set'))
}

/** باب الخلاص والتسبقة: يكتب الخدّامة وفي فريق الحضيرة (الفلوس تخرج من عهدتو) */
async function payDoor(form: FormData, locale: Locale, session: Session): Promise<{ projectId: string; workerId: string; page: string }> {
  const projectId = str(form, 'project_id')
  const workerId = str(form, 'worker_id')
  const access = await door(session, locale, projectId)
  if (!isUuid(workerId)) redirect(withFlash(payPage(locale, projectId), 'err', 'not_found'))
  if (!access.pay || !access.member) redirect(withFlash(payPage(locale, projectId), 'err', 'forbidden'))
  const { data: project } = await sb().from('projects').select('status').eq('id', projectId).maybeSingle()
  if (!project || project.status === 'archived') redirect(withFlash(site(locale, projectId), 'err', 'site_closed'))
  return { projectId, workerId, page: workerPage(locale, projectId, workerId) }
}

/**
 * «خلّص» نهار السبت: الباقي للخدّام إلى غاية السبت (ولّا أقلّ)، من عهدة اللي خلّص. خلاص واحد لكلّ خدّام في كلّ
 * أسبوع (الفهرس الفريد في القاعدة). سبت جاي ما يتخلّصش قبل وقتو.
 */
export async function payWorkerAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, 'sites.work')
  const { projectId, workerId } = await payDoor(form, locale, session)
  const saturday = str(form, 'week_end')
  const back = (kind: 'ok' | 'err', code: string) => `${withFlash(payPage(locale, projectId, isSaturday(saturday) ? saturday : undefined), kind, code)}#w-${workerId}`
  const today = tunisToday()
  if (!isSaturday(saturday) || saturday > weekEndOf(today)) redirect(back('err', 'saturday_bad'))
  const amount = money(str(form, 'amount'))
  if (amount === null) redirect(back('err', 'amount_invalid'))

  const [worker, ledger] = await Promise.all([getWorker(projectId, workerId), getWorkerLedgers(projectId, workerId)])
  if (!worker) redirect(back('err', 'not_found'))
  const week = workerWeek(ledger.attendance, ledger.payments, saturday)
  if (week.paid > 0) redirect(back('err', 'worker_week_paid'))
  if (amount > payableOf(week)) redirect(back('err', 'worker_pay_over'))

  const { data, error } = await sb()
    .from('site_worker_payments')
    .insert({
      project_id: projectId,
      worker_id: workerId,
      kind: 'pay',
      amount,
      paid_on: today,
      week_end: saturday,
      note: opt(form, 'note')?.slice(0, 300) ?? null,
      paid_by: session.userId,
    })
    .select('ref')
    .single()
  if (error?.code === '23505') redirect(back('err', 'worker_week_paid'))
  if (error || !data) redirect(back('err', 'generic'))

  await audit(session, 'site.worker_pay', 'project', projectId, {
    after: { ref: data.ref, name: worker.name, amount, week_end: saturday },
  })
  revalidatePath(payPage(locale, projectId))
  revalidatePath(site(locale, projectId))
  redirect(back('ok', 'worker_paid'))
}

/** تسبقة للخدّام في وسط الجمعة: من العهدة، وتتنقص من خلاصو نهار السبت */
export async function advanceWorkerAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, 'sites.work')
  const { projectId, workerId, page } = await payDoor(form, locale, session)
  const amount = money(str(form, 'amount'))
  if (amount === null) redirect(withFlash(page, 'err', 'amount_invalid'))
  const worker = await getWorker(projectId, workerId)
  if (!worker) redirect(withFlash(payPage(locale, projectId), 'err', 'not_found'))
  const today = tunisToday()

  const { data, error } = await sb()
    .from('site_worker_payments')
    .insert({
      project_id: projectId,
      worker_id: workerId,
      kind: 'advance',
      amount,
      paid_on: today,
      week_end: weekEndOf(today),
      note: opt(form, 'note')?.slice(0, 300) ?? null,
      paid_by: session.userId,
    })
    .select('ref')
    .single()
  if (error || !data) redirect(withFlash(page, 'err', 'generic'))

  await audit(session, 'site.worker_advance', 'project', projectId, {
    after: { ref: data.ref, name: worker.name, amount },
  })
  revalidatePath(page)
  revalidatePath(site(locale, projectId))
  redirect(withFlash(page, 'ok', 'worker_advanced'))
}

/**
 * «سجّل عملية في الكشف» (04/12/2026، صاحب المشروع: «انا ندخل خلصت هذا عطيتو 20,000 كونت، عندي اخر الجمعة حساب نكملو»،
 * كيما الماكيتة V2): من شاشة الخلاص، تختار الخدّام والنوع (تسبقة مصروفة ولّا خلاص) والمبلغ.
 * - من العهدة (الشيف في فريق الحضيرة): التسبقة تخرج من عهدتو؛ الخلاص مرّة وحدة في الأسبوع وموش أكثر من الباقي للسبت.
 * - من المكتب (expenses.pay): بطريقة (نقداً، تحويل، شيك بالمرجع)؛ ما تخرجش من عهدة حدّ، والخلاص موش أكثر من الباقي
 *   اليوم. الشيف يوصلو إشعار.
 * النهار ما يدخلش في الباقي كان بعد المصادقة على التقرير.
 */
export async function recordWorkerMoveAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, 'sites.work')
  const projectId = str(form, 'project_id')
  const access = await door(session, locale, projectId)
  const saturdayRaw = str(form, 'week_end')
  const saturday = isSaturday(saturdayRaw) ? saturdayRaw : undefined
  const back = (kind: 'ok' | 'err', code: string) => `${withFlash(payPage(locale, projectId, saturday), kind, code)}#forqa`
  const workerId = str(form, 'worker_id')
  if (!isUuid(workerId)) redirect(back('err', 'worker_pick'))
  const kind = str(form, 'kind')
  if (kind !== 'advance' && kind !== 'pay') redirect(back('err', 'generic'))
  const source = str(form, 'source')
  const office = source === 'office'
  if (office ? !session.permissions.has('expenses.pay') : !(access.pay && access.member)) redirect(back('err', 'forbidden'))
  const { data: project } = await sb().from('projects').select('status').eq('id', projectId).maybeSingle()
  if (!project || project.status === 'archived') redirect(withFlash(site(locale, projectId), 'err', 'site_closed'))
  const amount = money(str(form, 'amount'))
  if (amount === null) redirect(back('err', 'amount_invalid'))
  const method = office ? str(form, 'method') || 'especes' : null
  if (method !== null && !isOfficeMethod(method)) redirect(back('err', 'method_required'))
  const reference = office ? cleanReference(str(form, 'reference')) : ''
  if (method !== null && needsReference(method) && reference.length < 2) redirect(back('err', 'reference_required'))

  const today = tunisToday()
  const [worker, ledger] = await Promise.all([getWorker(projectId, workerId), getWorkerLedgers(projectId, workerId)])
  if (!worker) redirect(back('err', 'not_found'))
  // خلاص الشيف: لسبت (اللي مختار، موش جاي)، مرّة وحدة، موش أكثر من الباقي. خلاص المكتب: موش أكثر من الباقي اليوم.
  let weekEnd = weekEndOf(today)
  if (kind === 'pay' && !office) {
    if (!saturday || saturday > weekEndOf(today)) redirect(back('err', 'saturday_bad'))
    const week = workerWeek(ledger.attendance, ledger.payments, saturday)
    if (week.paid > 0) redirect(back('err', 'worker_week_paid'))
    if (amount > payableOf(week)) redirect(back('err', 'worker_pay_over'))
    weekEnd = saturday
  }
  if (kind === 'pay' && office && amount > workerStatement(ledger.attendance, ledger.payments, today).balance) redirect(back('err', 'worker_pay_over'))

  const { data, error } = await sb()
    .from('site_worker_payments')
    .insert({
      project_id: projectId,
      worker_id: workerId,
      kind: office ? (kind === 'pay' ? 'settle' : 'advance') : kind,
      source: office ? 'office' : 'float',
      method,
      reference: reference || null,
      amount,
      paid_on: today,
      week_end: weekEnd,
      note: opt(form, 'note')?.slice(0, 300) ?? null,
      paid_by: session.userId,
    })
    .select('ref')
    .single()
  if (error?.code === '23505') redirect(back('err', office ? 'reference_used' : 'worker_week_paid'))
  if (error || !data) redirect(back('err', 'generic'))

  const action = office ? (kind === 'pay' ? 'site.worker_office_pay' : 'site.worker_office_advance') : kind === 'pay' ? 'site.worker_pay' : 'site.worker_advance'
  await audit(session, action, 'project', projectId, {
    after: { ref: data.ref, name: worker.name, amount, week_end: weekEnd, ...(office ? { method, reference: reference || null } : {}) },
  })
  revalidatePath(payPage(locale, projectId))
  revalidatePath(workerPage(locale, projectId, workerId))
  revalidatePath(site(locale, projectId))
  revalidatePath(`/${locale}/admin/kashf`)
  redirect(back('ok', office ? (kind === 'pay' ? 'office_paid' : 'office_advanced') : kind === 'pay' ? 'worker_paid' : 'worker_advanced'))
}

/** خلاص ولّا تسبقة تسجّلت غالط: يتلغى بسبب (ما يتمسحش)، والفلوس ترجع للعهدة */
export async function cancelWorkerPaymentAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'expenses.cancel')
  const projectId = str(form, 'project_id')
  const workerId = str(form, 'worker_id')
  const id = str(form, 'payment_id')
  if (!isUuid(projectId) || !isUuid(workerId) || !isUuid(id)) redirect(withFlash(`/${locale}/admin/chantiers`, 'err', 'not_found'))
  const page = workerPage(locale, projectId, workerId)
  const reason = str(form, 'reason').replace(/\s+/g, ' ')
  if (reason.length < 3) redirect(withFlash(page, 'err', 'reason_required'))

  const { data: done, error } = await sb()
    .from('site_worker_payments')
    .update({
      cancelled_at: new Date().toISOString(),
      cancelled_by: actor.userId,
      cancel_reason: reason.slice(0, 300),
    })
    .eq('id', id)
    .eq('project_id', projectId)
    .eq('worker_id', workerId)
    .is('cancelled_at', null)
    .select('ref')
    .maybeSingle()
  if (error) redirect(withFlash(page, 'err', 'generic'))
  if (!done) redirect(withFlash(page, 'err', 'not_found'))

  await audit(actor, 'site.worker_payment_cancel', 'project', projectId, {
    before: { ref: done.ref },
    note: reason,
  })
  revalidatePath(page)
  revalidatePath(payPage(locale, projectId))
  redirect(withFlash(page, 'ok', 'cancelled'))
}
