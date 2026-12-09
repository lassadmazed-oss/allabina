'use server'

import { revalidatePath } from '@/lib/revalidate'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { parseDecimal } from '@/lib/format'
import { isUuid, opt, str, withFlash } from '@/lib/form'
import { dbFlash } from '@/lib/db-flash'
import { toLocale, type Locale } from '@/lib/i18n'
import { getFloatLedger, getFloats, getWorker, getWorkerLedgers } from '@/lib/site-day-queries'
import { cleanReference, isOfficeMethod, needsReference, tunisToday, weekEndOf, workerStatement } from '@/lib/sites'
import { sb } from '@/lib/supabase'

/**
 * «كشف الحساب» — ما تسجّلو المالية (30/11/2026، صاحب المشروع: «تثبّت الخلاص الفعلي مع التاريخ والمرجع. نفس الدفعة ما
 * تتسجّلش مرّتين»، وجوابو: «الزوز»):
 * - خلاص خدّام من المكتب (expenses.pay): نقداً، تحويل ولّا شيك بالمرجع؛ ما يخرجش من عهدة حدّ، وينقص من اللي يتسال.
 * - الشيف رجّع فلوس من العهدة (expenses.advance، نفس اللي يعطي العهدة).
 * - نفس المرجع ما يتسجّلش مرّتين (الفهرس الفريد في القاعدة)؛ الغالط يتلغى بسبب (expenses.cancel).
 */

const MAX_AMOUNT = 10_000_000
const DATE = /^\d{4}-\d{2}-\d{2}$/

const statementPage = (locale: Locale, projectId: string, person: string, until?: string) =>
  `/${locale}/admin/kashf?chantier=${projectId}&personne=${person}${until ? `&jusqua=${until}` : ''}`

const money = (raw: string): number | null => {
  const n = parseDecimal(raw)
  return n === null || n <= 0 || n > MAX_AMOUNT ? null : Math.round(n * 1000) / 1000
}

/**
 * خلاص خدّام من المكتب: موش أكثر من اللي يتسالو اليوم. ولّا تسبقة من المكتب (05/12/2026، «إيه، زيد التسبقة في كشف
 * الحساب للمالية»): بلا سقف، كيما تسبقة الشيف، وتنقص من الباقي.
 */
export async function recordOfficePaymentAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'expenses.pay')
  const projectId = str(form, 'project_id')
  const workerId = str(form, 'worker_id')
  if (!isUuid(projectId) || !isUuid(workerId)) redirect(withFlash(`/${locale}/admin/kashf`, 'err', 'not_found'))
  const until = str(form, 'jusqua')
  const page = statementPage(locale, projectId, `w:${workerId}`, DATE.test(until) ? until : undefined)
  const back = (kind: 'ok' | 'err', code: string) => `${withFlash(page, kind, code)}#kashf-pay`
  const kind = str(form, 'kind') === 'advance' ? 'advance' : 'settle'

  const today = tunisToday()
  const amount = money(str(form, 'amount'))
  if (amount === null) redirect(back('err', 'amount_invalid'))
  const paidOn = str(form, 'paid_on') || today
  if (!DATE.test(paidOn) || paidOn > today) redirect(back('err', 'date_bad'))
  const method = str(form, 'method')
  if (!isOfficeMethod(method)) redirect(back('err', 'method_required'))
  const reference = cleanReference(str(form, 'reference'))
  if (needsReference(method) && reference.length < 2) redirect(back('err', 'reference_required'))

  const [worker, ledger] = await Promise.all([getWorker(projectId, workerId), getWorkerLedgers(projectId, workerId)])
  if (!worker) redirect(back('err', 'not_found'))
  const balance = workerStatement(ledger.attendance, ledger.payments, today).balance
  if (kind === 'settle' && amount > balance) redirect(back('err', 'worker_pay_over'))

  const { data, error } = await sb()
    .from('site_worker_payments')
    .insert({
      project_id: projectId,
      worker_id: workerId,
      kind,
      source: 'office',
      method,
      reference: reference || null,
      amount,
      paid_on: paidOn,
      week_end: weekEndOf(paidOn),
      note: opt(form, 'note')?.slice(0, 300) ?? null,
      paid_by: actor.userId,
    })
    .select('ref')
    .single()
  if (error?.code === '23505') redirect(back('err', 'reference_used'))
  if (error || !data) redirect(back('err', dbFlash('kashf', error)))

  await audit(actor, kind === 'advance' ? 'site.worker_office_advance' : 'site.worker_office_pay', 'project', projectId, { after: { ref: data.ref, name: worker.name, amount, method, reference: reference || null, paid_on: paidOn } })
  revalidatePath(`/${locale}/admin/kashf`)
  revalidatePath(`/${locale}/admin/chantiers/${projectId}/khlas`)
  redirect(back('ok', kind === 'advance' ? 'office_advanced' : 'office_paid'))
}

/** الشيف رجّع فلوس من عهدتو: موش أكثر من اللي عندو */
export async function recordFloatReturnAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'expenses.advance')
  const projectId = str(form, 'project_id')
  const userId = str(form, 'user_id')
  if (!isUuid(projectId) || !isUuid(userId)) redirect(withFlash(`/${locale}/admin/kashf`, 'err', 'not_found'))
  const until = str(form, 'jusqua')
  const page = statementPage(locale, projectId, `u:${userId}`, DATE.test(until) ? until : undefined)
  const back = (kind: 'ok' | 'err', code: string) => `${withFlash(page, kind, code)}#kashf-return`

  const today = tunisToday()
  const amount = money(str(form, 'amount'))
  if (amount === null) redirect(back('err', 'amount_invalid'))
  const returnedOn = str(form, 'returned_on') || today
  if (!DATE.test(returnedOn) || returnedOn > today) redirect(back('err', 'date_bad'))
  const method = str(form, 'method') || 'especes'
  if (!isOfficeMethod(method)) redirect(back('err', 'method_required'))
  const reference = cleanReference(str(form, 'reference'))
  if (needsReference(method) && reference.length < 2) redirect(back('err', 'reference_required'))

  const [floats, ledger] = await Promise.all([getFloats(projectId), getFloatLedger(projectId, userId)])
  if (ledger.advances.length === 0) redirect(back('err', 'not_found'))
  const left = floats.get(userId)?.left ?? 0
  if (amount > left) redirect(back('err', 'float_return_over'))

  const { data, error } = await sb()
    .from('site_float_returns')
    .insert({
      project_id: projectId,
      user_id: userId,
      amount,
      returned_on: returnedOn,
      method,
      reference: reference || null,
      note: opt(form, 'note')?.slice(0, 300) ?? null,
      created_by: actor.userId,
    })
    .select('ref')
    .single()
  if (error?.code === '23505') redirect(back('err', 'reference_used'))
  if (error || !data) redirect(back('err', dbFlash('kashf', error)))

  await audit(actor, 'site.float_return', 'project', projectId, { after: { ref: data.ref, user_id: userId, amount, method, reference: reference || null, returned_on: returnedOn } })
  revalidatePath(`/${locale}/admin/kashf`)
  revalidatePath(`/${locale}/admin/chantiers/${projectId}`)
  redirect(back('ok', 'float_returned'))
}

/** رجوع فلوس تسجّل غالط: يتلغى بسبب (ما يتمسحش)، والعهدة ترجع */
export async function cancelFloatReturnAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'expenses.cancel')
  const projectId = str(form, 'project_id')
  const userId = str(form, 'user_id')
  const id = str(form, 'return_id')
  if (!isUuid(projectId) || !isUuid(userId) || !isUuid(id)) redirect(withFlash(`/${locale}/admin/kashf`, 'err', 'not_found'))
  const page = statementPage(locale, projectId, `u:${userId}`)
  const reason = str(form, 'reason').replace(/\s+/g, ' ')
  if (reason.length < 3) redirect(withFlash(page, 'err', 'reason_required'))

  const { data: done, error } = await sb()
    .from('site_float_returns')
    .update({ cancelled_at: new Date().toISOString(), cancelled_by: actor.userId, cancel_reason: reason.slice(0, 300) })
    .eq('id', id)
    .eq('project_id', projectId)
    .eq('user_id', userId)
    .is('cancelled_at', null)
    .select('ref')
    .maybeSingle()
  if (error) redirect(withFlash(page, 'err', dbFlash('kashf', error)))
  if (!done) redirect(withFlash(page, 'err', 'not_found'))

  await audit(actor, 'site.float_return_cancel', 'project', projectId, { before: { ref: done.ref }, note: reason })
  revalidatePath(`/${locale}/admin/kashf`)
  redirect(withFlash(page, 'ok', 'cancelled'))
}
