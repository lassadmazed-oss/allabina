'use server'

import { revalidatePath } from '@/lib/revalidate'
import { after } from 'next/server'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { isDocumentKind, isExpenseKind, isPaymentMethod } from '@/lib/budget'
import { convertTax } from '@/lib/calc'
import { parseDecimal } from '@/lib/format'
import { isUuid, opt, str, todayIso, withFlash } from '@/lib/form'
import { dbFlash } from '@/lib/db-flash'
import { toLocale } from '@/lib/i18n'
import { removeStored } from '@/lib/storage'
import { storeFormFile } from '@/lib/large-files'
import { notifyPartnerPayment } from '@/lib/payment-notices'
import { sb } from '@/lib/supabase'

/**
 * الميزانية، الفواتير، الدفوعات والمصاريف الحقيقية — كرّاس الشروط §7.3 و§8.2–8.3.
 *
 * المال لا يُمحى: دفعة أو مصروف يُلغى بسببٍ مكتوب، ولا يُحذف ولا يُعدَّل مبلغه
 * (القاعدة ترفض). وكلّ دفعة فاتورة تُدرج آلياً في دفتر المصاريف الحقيقية:
 * «المدفوع» رقم واحد من مصدر واحد.
 */

const MAX = 1_000_000_000
const DATE = /^\d{4}-\d{2}-\d{2}$/

/** الصفحة التي جاء منها النموذج — مسار داخلي في فضاء الإدارة وحده */
function backPath(form: FormData, locale: string, fallback: string): string {
  const back = str(form, 'back')
  // خانة ملفّ المشروع (?tab=finance) وعلامتها (#documents) مقبولة؛ غيرها من الـquery لا — إلّا ?cancel=<id> متاع
  // دفتر المصاريف: الإلغاء اللي فشل يرجع ورقتو محلولة (09/12/2026)
  return back.startsWith(`/${locale}/admin/`) && !back.includes('//') && /^[^?#]*(\?(tab=[a-z]+|cancel=[0-9a-f-]{36}))?(#[\w-]+)?$/.test(back) ? back : fallback
}

/** the expense form's «بلا مشروع (مصاريف عامّة)» choice: recorded with no project (and no lot) */
const GENERAL = 'general'

/** `?…&new=<id>` before the anchor: the ledger puts that line first, highlighted */
function withNew(url: string, id: string): string {
  const at = url.indexOf('#')
  return at < 0 ? `${url}&new=${id}` : `${url.slice(0, at)}&new=${id}${url.slice(at)}`
}

/** تاريخ عملية مالية: صالح، وليس في المستقبل */
const pastDate = (form: FormData, key: string): string | null => {
  const v = str(form, key)
  return DATE.test(v) && v <= todayIso() ? v : null
}

// ───────────────────────────────────────────────── الميزانية (§7.3)

export async function adoptBudgetAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'budgets.adopt')
  const projectId = str(form, 'project_id')
  const versionId = str(form, 'version_id')
  if (!isUuid(projectId)) redirect(withFlash(`/${locale}/admin/projets`, 'err', 'not_found'))
  const page = `/${locale}/admin/projets/${projectId}/budget`
  if (!isUuid(versionId)) redirect(withFlash(page, 'err', 'version_required'))

  const { data, error } = await sb().rpc('adopt_project_budget', { p_project: projectId, p_version: versionId, p_actor: actor.userId })
  if (error) {
    const m = error.message
    redirect(withFlash(page, 'err', m.includes('already adopted') ? 'budget_exists' : m.includes('validated estimate') ? 'version_required' : dbFlash('expenses', error)))
  }

  await audit(actor, 'budget.adopt', 'project', projectId, { after: { version_id: versionId, lines: data } })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'budget_adopted'))
}

export async function reviseBudgetAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'budgets.revise')
  const projectId = str(form, 'project_id')
  if (!isUuid(projectId)) redirect(withFlash(`/${locale}/admin/projets`, 'err', 'not_found'))
  const page = `/${locale}/admin/projets/${projectId}/budget`

  const lotId = str(form, 'work_category_id')
  const amount = parseDecimal(str(form, 'amount'))
  const reason = str(form, 'reason')
  if (lotId && !isUuid(lotId)) redirect(withFlash(page, 'err', 'not_found'))
  if (amount === null || amount < 0 || amount > MAX) redirect(withFlash(page, 'err', 'amount_invalid'))
  if (reason.length < 3) redirect(withFlash(page, 'err', 'reason_required'))

  const { data, error } = await sb().rpc('revise_project_budget', {
    p_project: projectId,
    p_lot: lotId || null,
    p_amount: amount,
    p_reason: reason.slice(0, 300),
    p_actor: actor.userId,
  })
  if (error) redirect(withFlash(page, 'err', dbFlash('expenses', error)))

  await audit(actor, 'budget.revise', 'project', projectId, { after: { budget_id: String(data), work_category_id: lotId || null, amount }, note: reason })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'budget_revised'))
}

// ───────────────────────────────────────────────── الفاتورة والدفع (§8.2 — 7 و8)

export async function recordInvoiceAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'expenses.invoice')
  const orderId = str(form, 'order_id')
  if (!isUuid(orderId)) redirect(withFlash(`/${locale}/admin/achats`, 'err', 'not_found'))
  const page = `/${locale}/admin/commandes/${orderId}`

  const number = str(form, 'supplier_invoice_no')
  const invoiceDate = pastDate(form, 'invoice_date')
  const dueRaw = str(form, 'due_date')
  const amountTtc = parseDecimal(str(form, 'amount_ttc'))
  const htRaw = str(form, 'amount_ht')
  const amountHt = htRaw ? parseDecimal(htRaw) : null
  if (!number) redirect(withFlash(page, 'err', 'invoice_number'))
  if (!invoiceDate) redirect(withFlash(page, 'err', 'date_bad'))
  if (dueRaw && !DATE.test(dueRaw)) redirect(withFlash(page, 'err', 'date_bad'))
  if (amountTtc === null || amountTtc <= 0 || amountTtc > MAX) redirect(withFlash(page, 'err', 'amount_invalid'))
  if (htRaw && (amountHt === null || amountHt < 0 || amountHt > amountTtc)) redirect(withFlash(page, 'err', 'amount_invalid'))

  const lines: { item: string; quantity: number }[] = []
  for (const [key, value] of form.entries()) {
    if (!key.startsWith('inv:') || typeof value !== 'string' || !value.trim()) continue
    const item = key.slice(4)
    const quantity = parseDecimal(value)
    if (!isUuid(item) || quantity === null || quantity < 0) redirect(withFlash(page, 'err', 'quantity_invalid'))
    if (quantity > 0) lines.push({ item, quantity })
  }

  const { data, error } = await sb().rpc('record_invoice', {
    p_order: orderId,
    p_no: number.slice(0, 60),
    p_date: invoiceDate,
    p_due: dueRaw || null,
    p_amount_ht: amountHt,
    p_amount_ttc: amountTtc,
    p_note: opt(form, 'note'),
    p_lines: lines,
    p_actor: actor.userId,
  })
  if (error) {
    const m = error.message
    const code = m.includes('exceeds') ? 'invoice_exceeds' : error.code === '23505' ? 'invoice_exists' : m.includes('not invoiceable') ? 'order_locked' : dbFlash('expenses', error)
    redirect(withFlash(page, 'err', code))
  }

  await audit(actor, 'expense.invoice', 'purchase_order', orderId, { after: { invoice: String(data), number, amount_ttc: amountTtc } })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'invoice_recorded'))
}

export async function recordPaymentAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'expenses.pay')
  const page = backPath(form, locale, `/${locale}/admin/depenses`)

  const invoiceId = str(form, 'invoice_id')
  const paidOn = pastDate(form, 'paid_on')
  const amount = parseDecimal(str(form, 'amount'))
  const method = str(form, 'method')
  if (!isUuid(invoiceId)) redirect(withFlash(page, 'err', 'not_found'))
  if (!paidOn) redirect(withFlash(page, 'err', 'date_bad'))
  if (amount === null || amount <= 0 || amount > MAX) redirect(withFlash(page, 'err', 'amount_invalid'))
  if (!isPaymentMethod(method)) redirect(withFlash(page, 'err', 'method_required'))
  // one payment per form (manager 10/12/2026): the form's one-time key (20270417120000_payment_once.sql); a double click
  // or a re-sent form finds its payment already there, records nothing and tells nothing
  const requestKey = isUuid(str(form, 'request_key')) ? str(form, 'request_key') : null

  const { data, error } = await sb().rpc('record_payment', {
    p_invoice: invoiceId,
    p_paid_on: paidOn,
    p_amount: amount,
    p_method: method,
    p_reference: opt(form, 'reference'),
    p_note: opt(form, 'note'),
    p_actor: actor.userId,
    p_request: requestKey,
  })
  if (error && requestKey && (error.message.includes('already recorded') || error.code === '23505')) redirect(withFlash(page, 'ok', 'payment_recorded'))
  if (error) redirect(withFlash(page, 'err', error.message.includes('exceeds') ? 'payment_exceeds' : dbFlash('expenses', error)))

  await audit(actor, 'expense.payment', 'payment', String(data), { after: { invoice_id: invoiceId, amount, method } })
  // «دفعنالك» to the partner, SMS + e-mail (owner 10/12/2026): once the payment is saved, after the page answers
  const paymentId = String(data)
  after(() => notifyPartnerPayment(paymentId, actor.userId))
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'payment_recorded'))
}

export async function cancelPaymentAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'expenses.cancel')
  const page = backPath(form, locale, `/${locale}/admin/depenses`)
  const paymentId = str(form, 'payment_id')
  const reason = str(form, 'reason')
  if (!isUuid(paymentId)) redirect(withFlash(page, 'err', 'not_found'))
  if (reason.length < 3) redirect(withFlash(page, 'err', 'reason_required'))

  const { error } = await sb().rpc('cancel_payment', { p_payment: paymentId, p_reason: reason.slice(0, 300), p_actor: actor.userId })
  if (error) redirect(withFlash(page, 'err', dbFlash('expenses', error)))

  await audit(actor, 'expense.payment_cancel', 'payment', paymentId, { note: reason })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'cancelled'))
}

// ───────────────────────────────────────────────── المصروف الحقيقي (السيناريو 11)

/** مصروف مباشر: أجور، رخص، كراء معدّة… — ما لا يمرّ بطلبية */
export async function recordExpenseAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'expenses.direct')
  const page = backPath(form, locale, `/${locale}/admin/depenses`)

  // «بلا مشروع (مصاريف عامّة)» (owner 09/12/2026): an office expense with no worksite, so no lot either
  const general = str(form, 'project_id') === GENERAL
  const projectId = general ? '' : str(form, 'project_id')
  const lotId = general ? '' : str(form, 'work_category_id')
  const kind = str(form, 'kind')
  const label = str(form, 'label')
  const typed = parseDecimal(str(form, 'amount'))
  // صيغة المبلغ المكتوب ونسبة أدائه: المحفوظ دائماً ما خرج من الصندوق (بالأداء)
  const basis = str(form, 'amount_basis') === 'TTC' ? 'TTC' : 'HT'
  const vatRate = parseDecimal(str(form, 'vat_rate') || '19')
  if (vatRate === null || vatRate < 0 || vatRate > 100) redirect(withFlash(page, 'err', 'rate_invalid'))
  const amount = typed === null ? null : convertTax(typed, basis, 'TTC', vatRate)
  const date = pastDate(form, 'expense_date')
  if (!general && !isUuid(projectId)) redirect(withFlash(page, 'err', 'project_required'))
  if (lotId && !isUuid(lotId)) redirect(withFlash(page, 'err', 'not_found'))
  if (!isExpenseKind(kind)) redirect(withFlash(page, 'err', 'kind_required'))
  if (label.length < 2) redirect(withFlash(page, 'err', 'label_required'))
  if (amount === null || amount <= 0 || amount > MAX) redirect(withFlash(page, 'err', 'amount_invalid'))
  if (!date) redirect(withFlash(page, 'err', 'date_bad'))

  if (!general) {
    const { data: project } = await sb().from('projects').select('id').eq('id', projectId).maybeSingle()
    if (!project) redirect(withFlash(page, 'err', 'project_required'))
  }

  const payload = {
    project_id: general ? null : projectId,
    work_category_id: lotId || null,
    kind,
    label: label.slice(0, 200),
    amount,
    vat_rate: vatRate,
    expense_date: date,
    payee: opt(form, 'payee'),
    source: opt(form, 'source'),
    note: opt(form, 'note'),
  }
  const { data, error } = await sb().from('actual_expenses').insert({ ...payload, created_by: actor.userId }).select('id, ref').single()
  // a database not yet migrated (20270413150000_v4_general_expenses.sql) refuses a general expense: say so
  if (error || !data) redirect(withFlash(page, 'err', general && error?.code === '23502' ? 'expense_general_unavailable' : dbFlash('expenses', error)))

  await audit(actor, 'expense.record', 'actual_expense', data.id, { after: { ref: data.ref, ...payload } })
  revalidatePath(page)
  revalidatePath(`/${locale}/admin/depenses`)
  // the ledger shows the new line first, highlighted (owner 09/12/2026)
  redirect(withNew(withFlash(page, 'ok', 'expense_recorded'), data.id))
}

/** إلغاء مصروف مباشر بسبب. مصروف دفعة فاتورة يُلغى بإلغاء الدفعة نفسها. */
export async function cancelExpenseAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'expenses.cancel')
  const page = backPath(form, locale, `/${locale}/admin/depenses`)
  const expenseId = str(form, 'expense_id')
  const reason = str(form, 'reason')
  if (!isUuid(expenseId)) redirect(withFlash(page, 'err', 'not_found'))
  if (reason.length < 3) redirect(withFlash(page, 'err', 'reason_required'))

  const { data: expense } = await sb().from('actual_expenses').select('id, payment_id, cancelled_at').eq('id', expenseId).maybeSingle()
  if (!expense || expense.cancelled_at) redirect(withFlash(page, 'err', 'not_found'))
  if (expense.payment_id) redirect(withFlash(page, 'err', 'expense_is_payment'))

  const { error } = await sb()
    .from('actual_expenses')
    .update({ cancelled_at: new Date().toISOString(), cancelled_by: actor.userId, cancel_reason: reason.slice(0, 300) })
    .eq('id', expenseId)
  if (error) redirect(withFlash(page, 'err', dbFlash('expenses', error)))

  await audit(actor, 'expense.cancel', 'actual_expense', expenseId, { note: reason })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'cancelled'))
}

// ───────────────────────────────────────────────── الوثائق (§8.3)

/**
 * وثيقة على مشروع أو مطلب أو طلبية أو مصروف: عرض مزوّد، وصل تسليم، فاتورة،
 * إثبات دفع، مخطّط. تُحفظ ولا تُحذف: «Le système doit conserver les documents associés».
 */
export async function uploadProjectDocumentAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'purchases.read')
  const page = backPath(form, locale, `/${locale}/admin/projets`)

  const projectId = str(form, 'project_id')
  const kind = str(form, 'kind')
  const requestId = str(form, 'request_id')
  const orderId = str(form, 'order_id')
  const expenseId = str(form, 'expense_id')
  if (!isUuid(projectId)) redirect(withFlash(page, 'err', 'not_found'))
  if (!isDocumentKind(kind)) redirect(withFlash(page, 'err', 'kind_required'))
  if ([requestId, orderId, expenseId].some((v) => v && !isUuid(v))) redirect(withFlash(page, 'err', 'not_found'))

  // ما تُعلَّق عليه الوثيقة من هذا المشروع، لا من غيره
  const checks: [string, string][] = [
    ['purchase_requests', requestId],
    ['purchase_orders', orderId],
    ['actual_expenses', expenseId],
  ]
  for (const [table, id] of checks) {
    if (!id) continue
    const { data } = await sb().from(table).select('id').eq('id', id).eq('project_id', projectId).maybeSingle()
    if (!data) redirect(withFlash(page, 'err', 'not_found'))
  }
  const { data: project } = await sb().from('projects').select('id').eq('id', projectId).maybeSingle()
  if (!project) redirect(withFlash(page, 'err', 'not_found'))

  // صغير: مع النموذج؛ كبير: طلع قبل مباشرة للتخزين (large_path)
  const stored = await storeFormFile('project', form, 'file')
  if (!stored.ok) redirect(withFlash(page, 'err', stored.error))

  const title = str(form, 'title').slice(0, 120) || stored.name || kind
  const { data, error } = await sb()
    .from('project_documents')
    .insert({
      project_id: projectId,
      kind,
      request_id: requestId || null,
      order_id: orderId || null,
      expense_id: expenseId || null,
      title,
      storage_path: stored.file.path,
      mime: stored.file.mime,
      size_bytes: stored.file.size,
      uploaded_by: actor.userId,
    })
    .select('id')
    .single()
  if (error || !data) {
    await removeStored('project', stored.file.path)
    redirect(withFlash(page, 'err', dbFlash('expenses', error)))
  }

  await audit(actor, 'document.add', 'project', projectId, { after: { document: data.id, kind, title } })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'document_added'))
}
