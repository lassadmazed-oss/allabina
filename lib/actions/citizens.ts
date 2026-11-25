'use server'

import { after } from 'next/server'
import { revalidatePath } from '@/lib/revalidate'
import { redirect } from 'next/navigation'
import { issueCode } from '@/lib/account-codes'
import { isEmail } from '@/lib/email-core'
import { maskEmail, normalizeEmail, sameEmail } from '@/lib/password-reset'
import { emailResetCode } from '@/lib/reset-flow'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import {
  canMove,
  isApplicationDocumentKind,
  isDecision,
  isFamilyStatus,
  isFinancialDocument,
  isHousingType,
  needsNote,
  normalizePhone,
  phoneAlias,
} from '@/lib/citizens'
import { titleFromFilename } from '@/lib/files'
import { parseDecimal } from '@/lib/format'
import { isEmailAddress, isUuid, opt, str, withFlash } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { fileOf, removeStored, storeUpload } from '@/lib/storage'
import { sb } from '@/lib/supabase'
import { flushNotificationEmails } from '@/lib/notify-emails'

/**
 * المواطنون ومطالب السكن، من جهة الإدارة — كرّاس الشروط §9.
 *
 * المعطيات المالية بصلاحيتها وحدها، وسجلّ التدقيق لا يحمل أرقامها: يشهد
 * أنّها عُدِّلت، لا بماذا. والقرار في مطلب بيد صاحب صلاحية القرار وحده.
 */

const MAX = 1_000_000_000

/** مبلغ اختياري: فارغ ← null، غير صالح ← 'bad' */
function money(form: FormData, key: string): number | null | 'bad' {
  const raw = str(form, key)
  if (!raw) return null
  const n = parseDecimal(raw)
  return n === null || n < 0 || n > MAX ? 'bad' : n
}

// ───────────────────────────────────────────────── المواطن

export async function saveCitizenAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'citizens.register')
  const base = `/${locale}/admin/citoyens`

  const id = str(form, 'id')
  const page = id ? `${base}/${id}` : base
  const fullName = str(form, 'full_name')
  const phone = normalizePhone(str(form, 'phone'))
  const email = str(form, 'email').toLowerCase()
  const governorate = str(form, 'governorate_code')
  if (fullName.length < 2) redirect(withFlash(page, 'err', 'citizen_name'))
  if (!phone) redirect(withFlash(page, 'err', 'phone_invalid'))
  if (email && !isEmailAddress(email)) redirect(withFlash(page, 'err', 'email_invalid'))
  if (!governorate) redirect(withFlash(page, 'err', 'zone_required'))

  const { data: gov } = await sb().from('governorates').select('code').eq('code', governorate).maybeSingle()
  if (!gov) redirect(withFlash(page, 'err', 'zone_required'))

  const payload = {
    full_name: fullName.slice(0, 120),
    phone,
    email: email || null,
    governorate_code: governorate,
    address: opt(form, 'address'),
    notes: opt(form, 'notes'),
  }

  if (id) {
    if (!isUuid(id)) redirect(withFlash(base, 'err', 'not_found'))
    const { data: before } = await sb().from('citizens').select('id, phone, user_id').eq('id', id).maybeSingle()
    if (!before) redirect(withFlash(base, 'err', 'not_found'))
    const { error } = await sb().from('citizens').update(payload).eq('id', id)
    if (error) redirect(withFlash(page, 'err', error.code === '23505' ? 'phone_taken' : 'generic'))
    // الرقم مفتاح دخول المواطن: إن تبدّل وله حساب، يتبدّل معه — أو لا يتبدّل شيء
    if (before.user_id && before.phone !== phone) {
      const { error: aliasError } = await sb().auth.admin.updateUserById(before.user_id as string, { email: phoneAlias(phone), email_confirm: true })
      if (aliasError) {
        await sb().from('citizens').update({ phone: before.phone }).eq('id', id)
        redirect(withFlash(page, 'err', 'generic'))
      }
      await sb().from('users').update({ phone }).eq('id', before.user_id)
    }
    await audit(actor, 'citizen.update', 'citizen', id)
    revalidatePath(base)
    redirect(withFlash(page, 'ok', 'saved'))
  }

  const { data, error } = await sb()
    .from('citizens')
    .insert({ ...payload, created_by: actor.userId })
    .select('id, ref')
    .single()
  if (error || !data) redirect(withFlash(base, 'err', error?.code === '23505' ? 'phone_taken' : 'generic'))

  await audit(actor, 'citizen.create', 'citizen', data.id, { after: { ref: data.ref } })
  revalidatePath(base)
  redirect(withFlash(`${base}/${data.id}`, 'ok', 'citizen_created'))
}

/** الوضعية العائلية والمالية — بصلاحيتها الخاصّة */
export async function saveFinancialProfileAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'citizens.finance')
  const base = `/${locale}/admin/citoyens`
  const citizenId = str(form, 'citizen_id')
  if (!isUuid(citizenId)) redirect(withFlash(base, 'err', 'not_found'))
  const page = `${base}/${citizenId}`

  const family = str(form, 'family_status')
  const dependentsRaw = str(form, 'dependents')
  const dependents = dependentsRaw ? Number.parseInt(dependentsRaw, 10) : null
  const income = money(form, 'income')
  const spouse = money(form, 'spouse_income')
  const charges = money(form, 'charges')
  const contribution = money(form, 'personal_contribution')
  if (family && !isFamilyStatus(family)) redirect(withFlash(page, 'err', 'generic'))
  if (dependents !== null && (!Number.isFinite(dependents) || dependents < 0 || dependents > 30)) redirect(withFlash(page, 'err', 'quantity_invalid'))
  if ([income, spouse, charges, contribution].includes('bad')) redirect(withFlash(page, 'err', 'amount_invalid'))

  const { data: citizen } = await sb().from('citizens').select('id').eq('id', citizenId).maybeSingle()
  if (!citizen) redirect(withFlash(base, 'err', 'not_found'))

  const { error } = await sb()
    .from('financial_profiles')
    .upsert(
      {
        citizen_id: citizenId,
        family_status: family || null,
        dependents,
        income,
        spouse_income: spouse,
        charges,
        personal_contribution: contribution,
        note: opt(form, 'note'),
        updated_by: actor.userId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'citizen_id' }
    )
  if (error) redirect(withFlash(page, 'err', 'generic'))

  // السجلّ يشهد أنّها عُدِّلت — ولا يحمل أرقامها
  await audit(actor, 'citizen.finance_update', 'citizen', citizenId)
  revalidatePath(page)
  redirect(`${withFlash(page, 'ok', 'saved')}#finance`)
}

// ───────────────────────────────────────────────── حساب المواطن

export type IssueCodeState = { code?: string; expiresAt?: string; purpose?: 'activation' | 'reset'; error?: 'not_found' | 'generic' }

/**
 * رمز مؤقّت يمليه العون على المواطن بالهاتف، بعد التثبّت منه: به يفعّل حسابه
 * أو يختار كلمة سرّ جديدة. البديل عن رمز SMS — بلا كلفة على كلّ رسالة.
 *
 * الرمز يرجع مرّة واحدة لشاشة العون ولا يُكتب في أيّ مكان: لا في القاعدة
 * (بصمته فقط)، ولا في سجلّ التدقيق، ولا في عنوان الصفحة.
 */
export async function issueAccountCodeAction(_prev: IssueCodeState, form: FormData): Promise<IssueCodeState> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'citizens.access')
  const citizenId = str(form, 'citizen_id')
  if (!isUuid(citizenId)) return { error: 'not_found' }

  const { data: citizen } = await sb().from('citizens').select('id, user_id').eq('id', citizenId).maybeSingle()
  if (!citizen) return { error: 'not_found' }

  const purpose = citizen.user_id ? 'reset' : 'activation'
  const issued = await issueCode(citizenId, purpose, actor.userId)
  if (!issued) return { error: 'generic' }

  // طلب الاسترجاع المعلَّق عولج: العون اتّصل وأعطى الرمز
  await sb()
    .from('password_reset_requests')
    .update({ status: 'handled', handled_by: actor.userId, handled_at: new Date().toISOString() })
    .eq('citizen_id', citizenId)
    .eq('status', 'pending')

  await audit(actor, 'citizen.account_code', 'citizen', citizenId, { after: { purpose } })
  revalidatePath(`/${locale}/admin/citoyens`)
  return { code: issued.code, expiresAt: issued.expiresAt, purpose }
}

/**
 * العون تأكّد من الحريف بالتليفون (23/11/2026): الرمز يمشي للإيميل اللي كتبو في طلب الاسترجاع — أو المسجّل
 * في ملفّو — والإيميل يتسجّل في ملفّو كي يستعمل الرمز، باش المرّة الجاية يرجّع كلمة سرّو وحدو. الرمز لا
 * يراه العون، لا يُكتب في سجلّ الإيميلات (نسخة بلا أرقام)، ولا في سجلّ التدقيق (الإيميل مخفيّ الوسط).
 *
 * السيكيوريتي (24/11/2026): الرمز يمشي للعنوان اللي شافو العون على الشاشة (يجي مع الضغطة)، لا للي مكتوب في
 * الطلب وقت الضغطة — الطلب ينجم يكتب فيه أيّ واحد يعرف الرقم. عنوان موش المسجّل: العون يأكّد إنّو كلّم
 * الحريف على رقمو. والعنوان ما يتسجّلش في الملفّ وقت البعث: يتسجّل كي يُستعمل الرمز (redeemCodeAction).
 */
export async function emailResetCodeAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'citizens.access')
  const citizenId = str(form, 'citizen_id')
  if (!isUuid(citizenId)) redirect(withFlash(`/${locale}/admin/citoyens`, 'err', 'not_found'))
  const page = `/${locale}/admin/citoyens/${citizenId}`

  const { data: citizen } = await sb().from('citizens').select('id, full_name, email, user_id, users!citizens_user_id_fkey(locale)').eq('id', citizenId).maybeSingle()
  if (!citizen) redirect(withFlash(`/${locale}/admin/citoyens`, 'err', 'not_found'))
  // ملفّ بلا حساب: يُفعَّل برمز يمليه العون، لا بالإيميل
  if (!citizen.user_id) redirect(`${withFlash(page, 'err', 'no_account')}#account`)

  const { data: request } = await sb().from('password_reset_requests').select('id, email').eq('citizen_id', citizenId).eq('status', 'pending').order('created_at', { ascending: false }).limit(1).maybeSingle()
  const to = normalizeEmail(str(form, 'email'))
  if (!isEmail(to)) redirect(`${withFlash(page, 'err', 'email_invalid')}#account`)
  // العنوان تبدّل بين الشاشة والضغطة: العون يعاود يشوف قبل ما يبعث
  const known = [request?.email, citizen.email].map((e) => normalizeEmail(e as string | null)).filter(Boolean)
  if (!known.includes(to)) redirect(`${withFlash(page, 'err', 'reset_email_changed')}#account`)
  if (!sameEmail(citizen.email as string | null, to) && form.get('confirmed') !== 'on') redirect(`${withFlash(page, 'err', 'reset_confirm_call')}#account`)

  const clientLocale = (citizen.users as { locale?: string } | null)?.locale === 'fr' ? 'fr' : 'ar'
  const outcome = await emailResetCode({ id: citizenId, full_name: citizen.full_name as string }, to, clientLocale, actor.userId)
  if (outcome !== 'sent') redirect(`${withFlash(page, 'err', 'email_not_sent')}#account`)

  const now = new Date().toISOString()
  if (request) await sb().from('password_reset_requests').update({ status: 'handled', handled_by: actor.userId, handled_at: now, code_sent_at: now }).eq('id', request.id)
  await audit(actor, 'citizen.reset_code_emailed', 'citizen', citizenId, { after: { email: maskEmail(to) } })
  revalidatePath(`/${locale}/admin/citoyens`)
  redirect(`${withFlash(page, 'ok', 'reset_code_emailed')}#account`)
}

// ───────────────────────────────────────────────── مطلب السكن

export async function createHousingRequestAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  // الإشعارات (21/11/2026): الإيميلات التي كتبتها القاعدة لهذا الحدث تُبعث بعد الردّ
  after(() => flushNotificationEmails())
  const actor = await requireStaff(locale, 'citizens.requests')
  const base = `/${locale}/admin/citoyens`
  const citizenId = str(form, 'citizen_id')
  if (!isUuid(citizenId)) redirect(withFlash(base, 'err', 'not_found'))
  const page = `${base}/${citizenId}`

  const type = str(form, 'housing_type')
  const governorate = str(form, 'governorate_code')
  const areaRaw = str(form, 'desired_area_m2')
  const area = areaRaw ? parseDecimal(areaRaw) : null
  const level = str(form, 'finishing_level_code')
  if (!isHousingType(type)) redirect(withFlash(page, 'err', 'housing_type'))
  if (!governorate) redirect(withFlash(page, 'err', 'zone_required'))
  if (areaRaw && (area === null || area <= 0 || area > 100000)) redirect(withFlash(page, 'err', 'area_invalid'))

  const { data, error } = await sb().rpc('create_housing_request', {
    p_citizen: citizenId,
    p_type: type,
    p_gov: governorate,
    p_area: area,
    p_level: level || null,
    p_description: opt(form, 'description'),
    p_actor: actor.userId,
  })
  if (error || !data) redirect(withFlash(page, 'err', 'generic'))

  await audit(actor, 'request.create', 'housing_request', String(data), { after: { citizen_id: citizenId, housing_type: type } })
  revalidatePath(page)
  redirect(withFlash(`/${locale}/admin/demandes/${data}`, 'ok', 'request_opened'))
}

type RequestRow = { id: string; status: string; citizen_id: string }

async function housingRequestOf(id: string): Promise<RequestRow | null> {
  if (!isUuid(id)) return null
  const { data } = await sb().from('housing_requests').select('id, status, citizen_id').eq('id', id).maybeSingle()
  return data as RequestRow | null
}

const moveError = (message: string): string =>
  message.includes('needs a note') ? 'note_required' : message.includes('transition not allowed') ? 'already_decided' : 'generic'

/** تقدّم المطلب في دراسته — كلّ ما ليس قراراً */
export async function moveHousingRequestAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  // الإشعارات (21/11/2026): الإيميلات التي كتبتها القاعدة لهذا الحدث تُبعث بعد الردّ
  after(() => flushNotificationEmails())
  const actor = await requireStaff(locale, 'citizens.requests')
  const request = await housingRequestOf(str(form, 'request_id'))
  if (!request) redirect(withFlash(`/${locale}/admin/demandes`, 'err', 'not_found'))
  const page = `/${locale}/admin/demandes/${request.id}`

  const to = str(form, 'to')
  const note = opt(form, 'note')
  const projectId = str(form, 'project_id')
  // القرار ليس من هنا: له عمليته وصلاحيته
  if (isDecision(to) || !canMove(request.status, to)) redirect(withFlash(page, 'err', 'already_decided'))
  if (needsNote(to) && !note) redirect(withFlash(page, 'err', 'note_required'))
  if (projectId && !isUuid(projectId)) redirect(withFlash(page, 'err', 'not_found'))

  const { error } = await sb().rpc('set_housing_request_status', {
    p_request: request.id,
    p_to: to,
    p_actor: actor.userId,
    p_note: note,
    p_project: projectId || null,
  })
  if (error) redirect(withFlash(page, 'err', moveError(error.message)))

  await audit(actor, 'request.status', 'housing_request', request.id, { before: { status: request.status }, after: { status: to } })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'saved'))
}

/** القبول المشروط أو الرفض: بيد إنسان، وبملاحظة تُبلَّغ للمواطن */
export async function decideHousingRequestAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  // الإشعارات (21/11/2026): الإيميلات التي كتبتها القاعدة لهذا الحدث تُبعث بعد الردّ
  after(() => flushNotificationEmails())
  const actor = await requireStaff(locale, 'citizens.decide')
  const request = await housingRequestOf(str(form, 'request_id'))
  if (!request) redirect(withFlash(`/${locale}/admin/demandes`, 'err', 'not_found'))
  const page = `/${locale}/admin/demandes/${request.id}`

  const to = str(form, 'decision') === 'accept' ? 'accepted_conditional' : 'refused'
  const note = opt(form, 'note')
  if (!canMove(request.status, to)) redirect(withFlash(page, 'err', 'already_decided'))
  if (!note || note.length < 3) redirect(withFlash(page, 'err', 'note_required'))

  const { error } = await sb().rpc('set_housing_request_status', {
    p_request: request.id,
    p_to: to,
    p_actor: actor.userId,
    p_note: note.slice(0, 1000),
    p_project: null,
  })
  if (error) redirect(withFlash(page, 'err', moveError(error.message)))

  await audit(actor, to === 'refused' ? 'request.refuse' : 'request.accept', 'housing_request', request.id, {
    before: { status: request.status },
    after: { status: to },
  })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', to === 'refused' ? 'request_refused' : 'request_accepted'))
}

/**
 * الفريق يطلب من المواطن تكملة معطياته (الوضعية العائلية والمالية): حين
 * يصير الملفّ جدّياً أو يُقبل، لا قبله. يظهر له نموذج في فضائه ويُبلَّغ به
 * داخل المنصّة؛ والاتّصال به بالهاتف يبقى للفريق.
 */
export async function requestCitizenDetailsAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  // الإشعارات (21/11/2026): الإيميلات التي كتبتها القاعدة لهذا الحدث تُبعث بعد الردّ
  after(() => flushNotificationEmails())
  const actor = await requireStaff(locale, 'citizens.requests')
  const request = await housingRequestOf(str(form, 'request_id'))
  if (!request) redirect(withFlash(`/${locale}/admin/demandes`, 'err', 'not_found'))
  const page = `/${locale}/admin/demandes/${request.id}`

  const { error } = await sb().rpc('request_citizen_details', { p_request: request.id, p_actor: actor.userId, p_note: str(form, 'note').slice(0, 500) || null })
  if (error) redirect(withFlash(page, 'err', error.message.includes('closed') ? 'request_closed' : 'generic'))

  await audit(actor, 'request.details_request', 'housing_request', request.id)
  revalidatePath(page)
  redirect(`${withFlash(page, 'ok', 'details_requested')}#complement`)
}

/** معطيات المطلب: الوصف، المساحة، من يتابعه، والمشروع المرتبط به */
export async function saveHousingRequestAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  // الإشعارات (21/11/2026): الإيميلات التي كتبتها القاعدة لهذا الحدث تُبعث بعد الردّ
  after(() => flushNotificationEmails())
  await requireStaff(locale, 'citizens.requests')
  const request = await housingRequestOf(str(form, 'request_id'))
  if (!request) redirect(withFlash(`/${locale}/admin/demandes`, 'err', 'not_found'))
  const page = `/${locale}/admin/demandes/${request.id}`

  const areaRaw = str(form, 'desired_area_m2')
  const area = areaRaw ? parseDecimal(areaRaw) : null
  const assigned = str(form, 'assigned_to')
  const projectId = str(form, 'project_id')
  const level = str(form, 'finishing_level_code')
  if (areaRaw && (area === null || area <= 0 || area > 100000)) redirect(withFlash(page, 'err', 'area_invalid'))
  if ((assigned && !isUuid(assigned)) || (projectId && !isUuid(projectId))) redirect(withFlash(page, 'err', 'not_found'))

  const { error } = await sb()
    .from('housing_requests')
    .update({
      desired_area_m2: area,
      finishing_level_code: level || null,
      description: opt(form, 'description'),
      assigned_to: assigned || null,
      project_id: projectId || null,
    })
    .eq('id', request.id)
  if (error) redirect(withFlash(page, 'err', 'generic'))

  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'saved'))
}

/** ملاحظة أو اتّصال بالمواطن: سطر في تاريخ المطلب (§9 «Historique des échanges») */
export async function addHistoryNoteAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'citizens.requests')
  const request = await housingRequestOf(str(form, 'request_id'))
  if (!request) redirect(withFlash(`/${locale}/admin/demandes`, 'err', 'not_found'))
  const page = `/${locale}/admin/demandes/${request.id}`

  const kind = str(form, 'kind') === 'contact' ? 'contact' : 'note'
  const note = str(form, 'note')
  if (note.length < 3) redirect(withFlash(page, 'err', 'note_required'))

  const { error } = await sb().from('application_history').insert({ request_id: request.id, kind, note: note.slice(0, 1000), created_by: actor.userId })
  if (error) redirect(withFlash(page, 'err', 'generic'))

  revalidatePath(page)
  redirect(`${withFlash(page, 'ok', 'saved')}#history`)
}

/** وثيقة على المطلب. وثيقة المداخيل يرفعها من يحقّ له رؤية المعطيات المالية. */
export async function uploadApplicationDocumentAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'citizens.requests')
  const request = await housingRequestOf(str(form, 'request_id'))
  if (!request) redirect(withFlash(`/${locale}/admin/demandes`, 'err', 'not_found'))
  const page = `/${locale}/admin/demandes/${request.id}`

  const kind = str(form, 'kind')
  if (!isApplicationDocumentKind(kind)) redirect(withFlash(page, 'err', 'kind_required'))
  if (isFinancialDocument(kind) && !actor.permissions.has('citizens.finance')) redirect(withFlash(page, 'err', 'forbidden'))

  const file = fileOf(form, 'file')
  const stored = await storeUpload('citizen', file)
  if (!stored.ok) redirect(withFlash(page, 'err', stored.error))

  const title = str(form, 'title').slice(0, 120) || titleFromFilename(file?.name ?? '') || kind
  const { data, error } = await sb()
    .from('application_documents')
    .insert({
      request_id: request.id,
      kind,
      title,
      storage_path: stored.file.path,
      mime: stored.file.mime,
      size_bytes: stored.file.size,
      uploaded_by: actor.userId,
    })
    .select('id')
    .single()
  if (error || !data) {
    await removeStored('citizen', stored.file.path)
    redirect(withFlash(page, 'err', 'generic'))
  }

  await sb().from('application_history').insert({ request_id: request.id, kind: 'document', note: title, created_by: actor.userId })
  await audit(actor, 'request.document', 'housing_request', request.id, { after: { document: data.id, kind } })
  revalidatePath(page)
  redirect(`${withFlash(page, 'ok', 'document_added')}#documents`)
}
