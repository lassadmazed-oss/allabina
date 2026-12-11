'use server'

import { revalidatePath } from '@/lib/revalidate'
import { after } from 'next/server'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { normalizePhone } from '@/lib/citizens'
import { isProjectStatus } from '@/lib/estimate-rules'
import { parseDecimal } from '@/lib/format'
import { CODE_PATTERN, isUuid, opt, slugify, str, withFlash } from '@/lib/form'
import { nameOf, toLocale } from '@/lib/i18n'
import { cleanScope, isScopePart } from '@/lib/price-status'
import { getVatRate } from '@/lib/vat-settings'
import { MAX_CONTRACT, contractAmounts, defaultProjectName, fitsContract, installmentAmount, isContractMode, isInstallmentUnit } from '@/lib/project-card'
import { isPaymentMethod } from '@/lib/client-space-calc'
import { notifyClientPayment } from '@/lib/payment-notices'
import { sb } from '@/lib/supabase'
import { notifyPrimeCancellation } from '@/lib/prime-notify'

/**
 * المشاريع ولوطات الأشغال — كرّاس الشروط §5.2 و§5.3.
 * كلّ عملية: صلاحية ← فحص ← كتابة ← سجلّ تدقيق ← رجوع برسالة.
 */

// ───────────────────────────────────────────────── المشاريع

const isDate = (v: string | null) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v)

/**
 * بطاقة المشروع (24/11/2026): نوع الخدمة، الحريف، المكان، العقد، الرزنامة والمسؤول. تفاصيل البناء
 * (المساحة، الطوابق، المساكن، مستوى التشطيب) اختيارية: سورٌ أو تهيئة محلّ لا طوابق له.
 * الخطأ يرجّع للنموذج؛ النجاح يفتح البطاقة.
 */
export async function saveProjectAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'projects.file')
  const base = `/${locale}/admin/projets`

  const id = str(form, 'id')
  if (id && !isUuid(id)) redirect(withFlash(base, 'err', 'not_found'))
  const page = id ? `${base}/${id}/modifier` : `${base}/nouveau`
  const typeCode = str(form, 'project_type_code')
  const governorate = str(form, 'governorate_code')
  const leadId = str(form, 'technical_lead_id')

  if (!typeCode) redirect(withFlash(page, 'err', 'type_required'))
  if (!governorate) redirect(withFlash(page, 'err', 'zone_required'))
  if (!isUuid(leadId)) redirect(withFlash(page, 'err', 'lead_required'))

  // الحريف: مشروع جديد يُكتب بحريفه. مشروعٌ قديم جاء من مطلب، حريفُه في مطلبه: لا نفرضه عند التعديل.
  const clientName = str(form, 'client_name')
  const phoneRaw = str(form, 'client_phone')
  const clientPhone = phoneRaw ? normalizePhone(phoneRaw) : null
  if ((!id && !clientName) || (clientName && (clientName.length < 2 || clientName.length > 120))) redirect(withFlash(page, 'err', 'client_required'))
  if (phoneRaw && !clientPhone) redirect(withFlash(page, 'err', 'phone_invalid'))

  // العقد: المبلغ اختياري (مشروع قيد الدراسة لم يُمضَ عقده)، وإن كُتب فرقمٌ موجب واضح
  // العقد علامة وحدها (25/11/2026): من لا يحملها لا تُقرأ خاناته ولا تُكتب — مشروعٌ قائم يبقى عقده كما هو
  const canContract = actor.permissions.has('projects.contract')
  const amountRaw = canContract ? str(form, 'contract_amount') : ''
  const contractAmount = amountRaw ? parseDecimal(amountRaw) : null
  if (amountRaw && (contractAmount === null || contractAmount <= 0 || contractAmount > MAX_CONTRACT)) redirect(withFlash(page, 'err', 'contract_amount'))
  const taxMode = (canContract && str(form, 'contract_tax_mode')) || 'HT'
  if (!isContractMode(taxMode)) redirect(withFlash(page, 'err', 'tax_required'))
  const rateRaw = canContract ? str(form, 'contract_vat_rate') : ''
  // خانة فارغة: نسبة الإدارة («إعدادات الديفي»)، موش 19 مكتوبة
  const vatRate = rateRaw ? parseDecimal(rateRaw) : await getVatRate()
  if (vatRate === null || vatRate < 0 || vatRate > 100) redirect(withFlash(page, 'err', 'rate_invalid'))
  const signedOn = (canContract && str(form, 'contract_signed_on')) || null
  // «جابو» (البريم، القطعة 2، 11/12/2026): شكون من الفريق جاب الحريف — ملفّ موظّف، ولّا فارغة (جا وحدو من الموقع).
  // مع العقد: اللي ما عندوش حقّ العقد ما يقراهاش ما يكتبهاش، ونموذج بلا الخانة ما يبدّلهاش.
  const broughtTouched = canContract && form.has('brought_by_staff')
  const broughtBy = broughtTouched ? str(form, 'brought_by_staff') || null : null
  if (broughtBy) {
    if (!isUuid(broughtBy)) redirect(withFlash(page, 'err', 'brought_by_invalid'))
    const { data: file } = await sb().from('staff_files').select('id').eq('id', broughtBy).maybeSingle()
    if (!file) redirect(withFlash(page, 'err', 'brought_by_invalid'))
  }

  // الرزنامة (§7.1) اختيارية، لكن نهايتها لا تسبق بدايتها
  const plannedStart = str(form, 'planned_start') || null
  const plannedEnd = str(form, 'planned_end') || null
  if (!isDate(plannedStart) || !isDate(plannedEnd) || !isDate(signedOn) || (plannedStart && plannedEnd && plannedEnd < plannedStart)) {
    redirect(withFlash(page, 'err', 'date_bad'))
  }

  // تفاصيل البناء: كلّ خانة فارغة تبقى فارغة (لا صفر ولا «طابق واحد» مفترَض)
  const areaRaw = str(form, 'built_area_m2')
  const area = areaRaw ? parseDecimal(areaRaw) : null
  if (areaRaw && (area === null || area <= 0 || area > 1_000_000)) redirect(withFlash(page, 'err', 'area_invalid'))
  const floorsRaw = str(form, 'floors')
  const floors = floorsRaw ? Number.parseInt(floorsRaw, 10) : null
  if (floors !== null && (!Number.isFinite(floors) || floors < 1 || floors > 60)) redirect(withFlash(page, 'err', 'floors_invalid'))
  const dwellingsRaw = str(form, 'dwellings')
  const dwellings = dwellingsRaw ? Number.parseInt(dwellingsRaw, 10) : null
  if (dwellings !== null && (!Number.isFinite(dwellings) || dwellings < 1 || dwellings > 5000)) redirect(withFlash(page, 'err', 'dwellings_invalid'))
  const level = str(form, 'finishing_level_code')

  const [{ data: type }, { data: gov }, { data: lvl }, { data: lead }] = await Promise.all([
    sb().from('project_types').select('code, name_ar, name_fr').eq('code', typeCode).eq('is_active', true).maybeSingle(),
    sb().from('governorates').select('code').eq('code', governorate).maybeSingle(),
    level ? sb().from('finishing_levels').select('code').eq('code', level).maybeSingle() : Promise.resolve({ data: null }),
    sb().from('users').select('id').eq('id', leadId).eq('kind', 'staff').eq('status', 'active').maybeSingle(),
  ])
  if (!type) redirect(withFlash(page, 'err', 'type_required'))
  if (!gov) redirect(withFlash(page, 'err', 'zone_required'))
  if (level && !lvl) redirect(withFlash(page, 'err', 'level_required'))
  if (!lead) redirect(withFlash(page, 'err', 'lead_required'))

  // طريقة البناء: رمز طريقة موجودة؛ نموذج بلا هذه الخانة لا يبدّلها
  const methodCode = str(form, 'construction_method')
  if (methodCode) {
    const { data: method } = await sb().from('construction_methods').select('code').eq('code', methodCode).maybeSingle()
    if (!method) redirect(withFlash(page, 'err', 'not_found'))
  }

  // الاسم إن تُرك فارغاً: «اسم الحريف — نوع الخدمة»
  const name = (str(form, 'name') || defaultProjectName(clientName, nameOf(locale, type as { name_ar: string; name_fr: string }))).slice(0, 160)
  if (name.length < 2) redirect(withFlash(page, 'err', 'project_name'))

  // الأشغال المطلوبة (26/11/2026): نموذج بلا هذه الخانة ما يبدّلهاش؛ ما تعلّم حتّى شطر ← «ما تحدّدتش»
  const scopeTouched = form.has('work_scope_present')
  const workScope = cleanScope(form.getAll('work_scope').map(String))

  const payload = {
    name,
    ...(methodCode ? { construction_method: methodCode } : {}),
    ...(scopeTouched ? { work_scope: workScope } : {}),
    project_type_code: typeCode,
    governorate_code: governorate,
    address: opt(form, 'address'),
    built_area_m2: area,
    floors,
    dwellings,
    finishing_level_code: level || null,
    technical_lead_id: leadId,
    notes: opt(form, 'notes'),
    land_reference: opt(form, 'land_reference'),
    planned_start: plannedStart,
    planned_end: plannedEnd,
    client_name: clientName || null,
    client_phone: clientPhone,
    ...(canContract
      ? {
          contract_amount: contractAmount === null ? null : Math.round(contractAmount * 1000) / 1000,
          contract_tax_mode: taxMode,
          contract_vat_rate: vatRate,
          contract_signed_on: signedOn,
          contract_ref: opt(form, 'contract_ref')?.slice(0, 60) ?? null,
        }
      : {}),
    ...(broughtTouched ? { brought_by_staff: broughtBy } : {}),
  }

  if (id) {
    const { data: before } = await sb().from('projects').select('*').eq('id', id).maybeSingle()
    if (!before) redirect(withFlash(base, 'err', 'not_found'))
    const { error } = await sb().from('projects').update(payload).eq('id', id)
    if (error) redirect(withFlash(page, 'err', 'generic'))
    await audit(actor, 'project.update', 'project', id, { before, after: payload })
    revalidatePath(base)
    redirect(withFlash(`${base}/${id}`, 'ok', 'saved'))
  }

  const { data, error } = await sb()
    .from('projects')
    .insert({ ...payload, created_by: actor.userId })
    .select('id, ref')
    .single()
  if (error || !data) redirect(withFlash(page, 'err', 'generic'))

  await audit(actor, 'project.create', 'project', data.id, { after: { ref: data.ref, ...payload } })
  revalidatePath(base)
  redirect(withFlash(`${base}/${data.id}`, 'ok', 'project_created'))
}

export async function setProjectStatusAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'projects.status')
  const base = `/${locale}/admin/projets`
  const id = str(form, 'id')
  const to = str(form, 'to')
  if (!isUuid(id) || !isProjectStatus(to)) redirect(withFlash(base, 'err', 'not_found'))

  const { data: before } = await sb().from('projects').select('id, status').eq('id', id).maybeSingle()
  if (!before) redirect(withFlash(base, 'err', 'not_found'))

  const { error } = await sb().from('projects').update({ status: to }).eq('id', id)
  if (error) redirect(withFlash(`${base}/${id}`, 'err', 'generic'))

  await audit(actor, 'project.status', 'project', id, { before: { status: before.status }, after: { status: to } })
  revalidatePath(base)
  redirect(withFlash(`${base}/${id}`, 'ok', 'saved'))
}

// ───────────────────────────────────────────────── الأقساط (بطاقة المشروع)

/**
 * قسطٌ من أقساط العقد: كم يدفع الحريف ومتى. رزنامة متّفق عليها، لا مال دخل (ما قُبض يُسجَّل في القطعة
 * التالية). يكتبها من يكتب العقد أو من يكتب أقساط الحريف. القسط يُكتب مبلغاً أو نسبةً من العقد بالأداء، ولا يدخل
 * إن تجاوز به المجموعُ مبلغَ العقد.
 */
export async function addInstallmentAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'projects.read')
  if (!actor.permissions.has('projects.contract') && !actor.permissions.has('budgets.instalments')) redirect(`/${locale}/interdit`)
  const base = `/${locale}/admin/projets`
  const projectId = str(form, 'project_id')
  if (!isUuid(projectId)) redirect(withFlash(base, 'err', 'not_found'))
  const page = `${base}/${projectId}?tab=finance`
  const back = (kind: 'ok' | 'err', code: string) => `${withFlash(page, kind, code)}#echeancier`

  const label = str(form, 'label')
  const unit = str(form, 'unit') || 'amount'
  const value = parseDecimal(str(form, 'value'))
  const dueDate = str(form, 'due_date') || null
  const phase = str(form, 'phase_code')
  if (label.length < 2 || label.length > 120) redirect(back('err', 'installment_label'))
  if (!isInstallmentUnit(unit)) redirect(back('err', 'installment_amount'))
  if (!isDate(dueDate)) redirect(back('err', 'date_bad'))

  const [{ data: project }, { data: rows }, { data: phaseRow }] = await Promise.all([
    sb().from('projects').select('id, status, contract_amount, contract_tax_mode, contract_vat_rate').eq('id', projectId).maybeSingle(),
    sb().from('project_installments').select('amount, sort').eq('project_id', projectId),
    phase ? sb().from('project_phases').select('code').eq('code', phase).maybeSingle() : Promise.resolve({ data: null }),
  ])
  if (!project || project.status === 'archived') redirect(withFlash(base, 'err', 'not_found'))
  if (phase && !phaseRow) redirect(back('err', 'not_found'))

  const contract = contractAmounts({
    amount: project.contract_amount === null ? null : Number(project.contract_amount),
    mode: project.contract_tax_mode as string,
    vatRate: Number(project.contract_vat_rate),
  })
  if (!contract) redirect(back('err', 'contract_first'))
  const amount = installmentAmount(value, unit, contract.ttc)
  if (amount === null) redirect(back('err', 'installment_amount'))
  const existing = (rows ?? []) as { amount: number; sort: number }[]
  if (!fitsContract(contract.ttc, existing.map((r) => Number(r.amount)), amount)) redirect(back('err', 'installment_over'))

  const row = {
    project_id: projectId,
    sort: existing.reduce((max, r) => Math.max(max, r.sort), 0) + 10,
    label,
    amount,
    percent: unit === 'percent' ? value : null,
    due_date: dueDate,
    phase_code: phase || null,
    created_by: actor.userId,
  }
  const { data, error } = await sb().from('project_installments').insert(row).select('id').single()
  if (error || !data) redirect(back('err', 'generic'))

  await audit(actor, 'project.installment_add', 'project', projectId, { after: { installment: data.id, label, amount, percent: row.percent, due_date: dueDate, phase_code: row.phase_code } })
  revalidatePath(page)
  redirect(back('ok', 'installment_added'))
}

/** قسطٌ كُتب خطأً يُنزع (وما كان فيه يبقى في سجلّ التدقيق). */
export async function removeInstallmentAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'projects.read')
  if (!actor.permissions.has('projects.contract') && !actor.permissions.has('budgets.instalments')) redirect(`/${locale}/interdit`)
  const base = `/${locale}/admin/projets`
  const projectId = str(form, 'project_id')
  const id = str(form, 'id')
  if (!isUuid(projectId) || !isUuid(id)) redirect(withFlash(base, 'err', 'not_found'))
  const page = `${base}/${projectId}?tab=finance`
  const back = (kind: 'ok' | 'err', code: string) => `${withFlash(page, kind, code)}#echeancier`

  const { data: before } = await sb().from('project_installments').select('id, label, amount, percent, due_date, phase_code').eq('id', id).eq('project_id', projectId).maybeSingle()
  if (!before) redirect(back('err', 'not_found'))

  const { error } = await sb().from('project_installments').delete().eq('id', id).eq('project_id', projectId)
  if (error) redirect(back('err', 'generic'))

  await audit(actor, 'project.installment_remove', 'project', projectId, { before })
  revalidatePath(page)
  redirect(back('ok', 'installment_removed'))
}

// ───────────────────────────────────────────────── المقبوض من الحريف

/**
 * دفعة وصلت من الحريف (07/12/2026، «استوديو التصميم» C1 · C3): تتسجّل مرّة، ومربوطة بقسط ولّا لا. الحريف يشوفها
 * في «كشف الدفعات»، و«المدفوع إلى اليوم» يتحسب منها. نفس صلاحيات الأقساط.
 */
export async function addClientPaymentAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'projects.read')
  if (!actor.permissions.has('projects.contract') && !actor.permissions.has('budgets.instalments')) redirect(`/${locale}/interdit`)
  const base = `/${locale}/admin/projets`
  const projectId = str(form, 'project_id')
  if (!isUuid(projectId)) redirect(withFlash(base, 'err', 'not_found'))
  const page = `${base}/${projectId}?tab=finance`
  const back = (kind: 'ok' | 'err', code: string) => `${withFlash(page, kind, code)}#mqboudh`

  const amount = parseDecimal(str(form, 'amount'))
  const paidOn = str(form, 'paid_on') || null
  const method = str(form, 'method')
  const installmentId = str(form, 'installment_id') || null
  const reference = opt(form, 'reference')?.slice(0, 80) ?? null
  if (amount === null || !(amount > 0) || amount > MAX_CONTRACT) redirect(back('err', 'payment_amount'))
  if (!paidOn || !isDate(paidOn)) redirect(back('err', 'date_bad'))
  if (!isPaymentMethod(method)) redirect(back('err', 'payment_method'))
  if (installmentId && !isUuid(installmentId)) redirect(back('err', 'not_found'))

  const [{ data: project }, { data: installment }] = await Promise.all([
    sb().from('projects').select('id, status').eq('id', projectId).maybeSingle(),
    installmentId ? sb().from('project_installments').select('id').eq('id', installmentId).eq('project_id', projectId).maybeSingle() : Promise.resolve({ data: null }),
  ])
  if (!project || project.status === 'archived') redirect(withFlash(base, 'err', 'not_found'))
  if (installmentId && !installment) redirect(back('err', 'not_found'))

  // one payment per form (manager 10/12/2026): the form's one-time key rides along; a second send of the same key hits
  // the unique index and records nothing — we tell the staff «added» once, without a second audit or notice
  const requestKey = str(form, 'request_key')
  const row = { project_id: projectId, installment_id: installmentId, amount: Math.round(amount * 1000) / 1000, paid_on: paidOn, method, reference, created_by: actor.userId, request_key: isUuid(requestKey) ? requestKey : null }
  const { data, error } = await sb().from('client_payments').insert(row).select('id').single()
  if (error) {
    if (row.request_key && error.code === '23505') redirect(back('ok', 'payment_added'))
    redirect(back('err', 'generic'))
  }
  if (!data) redirect(back('err', 'generic'))

  await audit(actor, 'project.payment_add', 'project', projectId, { after: { payment: data.id, installment: installmentId, amount: row.amount, paid_on: paidOn, method, reference } })
  // «وصلنا خلاصك» to the client, SMS + e-mail (owner 10/12/2026): once the payment is saved, after the page answers
  const paymentId = data.id as string
  after(() => notifyClientPayment(paymentId, actor.userId))
  revalidatePath(page)
  redirect(back('ok', 'payment_added'))
}

/** دفعة تسجّلت خطأً تتلغى (ما تتفسخش): تقعد في الجدول والسجلّ، وما تتحسبش في الكشف. */
export async function cancelClientPaymentAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'projects.read')
  if (!actor.permissions.has('projects.contract') && !actor.permissions.has('budgets.instalments')) redirect(`/${locale}/interdit`)
  const base = `/${locale}/admin/projets`
  const projectId = str(form, 'project_id')
  const id = str(form, 'id')
  if (!isUuid(projectId) || !isUuid(id)) redirect(withFlash(base, 'err', 'not_found'))
  const page = `${base}/${projectId}?tab=finance`
  const back = (kind: 'ok' | 'err', code: string) => `${withFlash(page, kind, code)}#mqboudh`

  const { data: before } = await sb().from('client_payments').select('id, installment_id, amount, paid_on, method, reference').eq('id', id).eq('project_id', projectId).is('cancelled_at', null).maybeSingle()
  if (!before) redirect(back('err', 'not_found'))

  const { error } = await sb().from('client_payments').update({ cancelled_at: new Date().toISOString(), cancelled_by: actor.userId }).eq('id', id).eq('project_id', projectId).is('cancelled_at', null)
  if (error) redirect(back('err', 'generic'))
  // البريم (القطعة 3ب): كان الدفعة تحسبت في ثلاثي مسكّر، اللي خذا عليها بريم يعرف وقتها
  await notifyPrimeCancellation('client_payment', id)

  await audit(actor, 'project.payment_cancel', 'project', projectId, { before })
  revalidatePath(page)
  redirect(back('ok', 'payment_cancelled'))
}

// ───────────────────────────────────────────────── اللوطات

export async function saveLotAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'projects.lots')
  const base = `/${locale}/admin/lots`

  const id = str(form, 'id')
  const page = id ? `${base}?edit=${id}` : base
  const nameAr = str(form, 'name_ar')
  const nameFr = str(form, 'name_fr')
  const code = str(form, 'code') || slugify(nameFr)
  if (nameAr.length < 2 || nameFr.length < 2) redirect(withFlash(page, 'err', 'name_required'))
  if (!CODE_PATTERN.test(code)) redirect(withFlash(page, 'err', str(form, 'code') ? 'code_invalid' : 'name_fr_latin'))

  // بلا ترتيب مكتوب، اللوط الجديد يأتي آخراً
  let sort = Number.parseInt(str(form, 'sort'), 10)
  if (!Number.isFinite(sort)) {
    const { data: tail } = await sb().from('work_categories').select('sort').order('sort', { ascending: false }).limit(1).maybeSingle()
    sort = ((tail?.sort as number | undefined) ?? 0) + 10
  }
  // شطر اللوط (26/11/2026): يقرّر إذا بنودو تدخل لديفي مشروع حسب أشغالو المطلوبة
  const part = str(form, 'stage_part')
  const payload = { name_ar: nameAr, name_fr: nameFr, code, sort, ...(isScopePart(part) ? { stage_part: part } : {}) }

  if (id) {
    if (!isUuid(id)) redirect(withFlash(base, 'err', 'not_found'))
    const { data: before } = await sb().from('work_categories').select('*').eq('id', id).maybeSingle()
    if (!before) redirect(withFlash(base, 'err', 'not_found'))
    const { error } = await sb().from('work_categories').update(payload).eq('id', id)
    if (error) redirect(withFlash(page, 'err', error.code === '23505' ? 'code_taken' : 'generic'))
    await audit(actor, 'lot.update', 'work_category', id, { before, after: payload })
  } else {
    const { data, error } = await sb().from('work_categories').insert(payload).select('id').single()
    if (error || !data) redirect(withFlash(base, 'err', error?.code === '23505' ? 'code_taken' : 'generic'))
    await audit(actor, 'lot.create', 'work_category', data.id, { after: payload })
  }

  revalidatePath(base)
  redirect(withFlash(base, 'ok', id ? 'saved' : 'created'))
}

export async function toggleLotAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'projects.lots')
  const base = `/${locale}/admin/lots`
  const id = str(form, 'id')
  if (!isUuid(id)) redirect(withFlash(base, 'err', 'not_found'))

  const { data: row } = await sb().from('work_categories').select('id, is_active').eq('id', id).maybeSingle()
  if (!row) redirect(withFlash(base, 'err', 'not_found'))

  const next = !row.is_active
  const { error } = await sb().from('work_categories').update({ is_active: next }).eq('id', id)
  if (error) redirect(withFlash(base, 'err', 'generic'))

  await audit(actor, next ? 'lot.enable' : 'lot.disable', 'work_category', id)
  revalidatePath(base)
  redirect(withFlash(base, 'ok', next ? 'enabled' : 'disabled'))
}

/** لوطٌ لم يُستعمل في أيّ ديفي يُحذف؛ المستعمل تحميه القاعدة، فيُعطَّل */
export async function deleteLotAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'projects.lots')
  const base = `/${locale}/admin/lots`
  const id = str(form, 'id')
  if (!isUuid(id)) redirect(withFlash(base, 'err', 'not_found'))

  const { data: before } = await sb().from('work_categories').select('*').eq('id', id).maybeSingle()
  if (!before) redirect(withFlash(base, 'err', 'not_found'))

  const { error } = await sb().from('work_categories').delete().eq('id', id)
  if (error) redirect(withFlash(base, 'err', error.code === '23503' ? 'lot_in_use' : 'generic'))

  await audit(actor, 'lot.delete', 'work_category', id, { before })
  revalidatePath(base)
  redirect(withFlash(base, 'ok', 'removed'))
}

// ───────────────────────────────────────────────── مراحل المتابعة (§7.2)

/** مرحلة من مراحل المشروع: تاريخها المتوقَّع والفعلي، مسؤولها، ونسبة تقدّمها */
export async function savePhaseAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'projects.phases')
  const base = `/${locale}/admin/projets`
  const projectId = str(form, 'project_id')
  if (!isUuid(projectId)) redirect(withFlash(base, 'err', 'not_found'))
  const page = `${base}/${projectId}?tab=chantier`

  const phase = str(form, 'phase_code')
  const planned = str(form, 'planned_date') || null
  const actual = str(form, 'actual_date') || null
  const responsible = str(form, 'responsible_id')
  const progress = Number.parseInt(str(form, 'progress') || '0', 10)
  if (!isDate(planned) || !isDate(actual)) redirect(withFlash(page, 'err', 'date_bad'))
  if (!Number.isFinite(progress) || progress < 0 || progress > 100) redirect(withFlash(page, 'err', 'rate_invalid'))
  if (responsible && !isUuid(responsible)) redirect(withFlash(page, 'err', 'not_found'))

  const [{ data: project }, { data: phaseRow }] = await Promise.all([
    sb().from('projects').select('id').eq('id', projectId).maybeSingle(),
    sb().from('project_phases').select('code').eq('code', phase).maybeSingle(),
  ])
  if (!project || !phaseRow) redirect(withFlash(base, 'err', 'not_found'))

  const row = {
    project_id: projectId,
    phase_code: phase,
    planned_date: planned,
    actual_date: actual,
    responsible_id: responsible || null,
    progress,
    note: opt(form, 'note'),
    updated_by: actor.userId,
    updated_at: new Date().toISOString(),
  }
  const { error } = await sb().from('project_phase_progress').upsert(row, { onConflict: 'project_id,phase_code' })
  if (error) redirect(withFlash(page, 'err', 'generic'))

  await audit(actor, 'project.phase', 'project', projectId, { after: { phase_code: phase, progress, planned_date: planned, actual_date: actual } })
  revalidatePath(page)
  redirect(`${withFlash(page, 'ok', 'saved')}#phases`)
}
