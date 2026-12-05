'use server'

import { randomBytes } from 'node:crypto'
import { revalidatePath, revalidatePublic } from '@/lib/revalidate'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { normalizePhone } from '@/lib/citizens'
import { isEmailAddress, isUuid, opt, str, withFlash } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { TRADES } from '@/lib/partners'
import { isAddable, labelMap, markDuplicates, parseImport, type ImportRow } from '@/lib/prospect-import'
import { findPartnerByRef, getDuplicateCandidates, getLinkedPartner, getProspectOwners } from '@/lib/prospect-queries'
import {
  PIPELINE,
  PROSPECT_EXTRA_TRADES,
  PROSPECT_LIMITS,
  RETRY_AFTER_DAYS,
  activationOf,
  canInvite,
  findDuplicates,
  isActivated,
  isContactKind,
  isContactOutcome,
  isProspectStatus,
  isProspectTrade,
  prospectGroup,
  prospectHasBranches,
  stageAfterContact,
  stageAfterInvite,
  stageProblem,
  type DuplicateCandidate,
} from '@/lib/prospects'
import { getGovernorates } from '@/lib/queries'
import { isIsoDate, tunisToday } from '@/lib/sites'
import { sb } from '@/lib/supabase'
import { BRANCHES_MAX, BRANCH_ADDRESS_MAX, BRANCH_LABEL_MAX, cleanLine } from '@/lib/partner-profile'

/**
 * الـCRM متاع الشركاء (lib/prospects.ts): الفريق يسجّل كلّ جهة في بطاقة، يتّبع المسار مرحلة بمرحلة، ويكتب كلّ
 * اتصال. لا شيء من هنا يُنشر، ولا يُنشئ حساباً ولا شريكاً: الجهة تولّي شريكاً كي تسجّل هي، و«مفعّل» ما يتحطّش
 * كان كي حسابها يعدّي شروط التفعيل.
 */

const LIST = (locale: string) => `/${locale}/admin/prospection`
const CARD = (locale: string, ref: string) => `${LIST(locale)}/${ref}`

/** «تمّ» ولّا «خطأ» قبل علامة القسم (#stage…): كي تجي بعدها، المتصفّح ما يبعثهاش للصفحة */
const flash = (path: string, kind: 'ok' | 'err', code: string): string => {
  const [base, hash] = path.split('#')
  return hash ? `${withFlash(base, kind, code)}#${hash}` : withFlash(base, kind, code)
}

const addDays = (iso: string, days: number): string => {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** الولايات المختارة في استمارة (رمز، رقمين): المعروفة الشكل وحدها، بلا تكرار */
const governorateCodes = (form: FormData, key: string): string[] => [...new Set(form.getAll(key).map(String).filter((v) => /^\d{2}$/.test(v)))].slice(0, 24)

async function logStage(prospectId: string, from: string, to: string, actorId: string, note: string | null): Promise<void> {
  await sb().from('partner_prospect_contacts').insert({ prospect_id: prospectId, kind: 'stage', stage_from: from, stage_to: to, note, created_by: actorId })
}

// ─────────────────────────────────────── جهة جديدة

export type AddProspectState = {
  error?: string
  /** «الـERP ينبّه للتكرار قبل خلق بطاقة ثانية»: نفس الاسم، التليفون ولّا الإيميل */
  duplicates?: DuplicateCandidate[]
  values?: Record<string, string>
}

export async function addProspectAction(_prev: AddProspectState, form: FormData): Promise<AddProspectState> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.followup')
  const values: Record<string, string> = {}
  for (const k of ['company_name', 'trade', 'phone', 'email', 'contact_name', 'governorate', 'source', 'speciality', 'note']) values[k] = str(form, k)

  const name = values.company_name
  const trade = values.trade
  const phone = values.phone ? normalizePhone(values.phone) : null
  const email = values.email ? values.email.toLowerCase() : null
  if (name.length < 2) return { error: 'company_required', values }
  if (trade && !isProspectTrade(trade)) return { error: 'generic', values }
  if (values.phone && !phone) return { error: 'phone_invalid', values }
  if (email && !isEmailAddress(email)) return { error: 'email_invalid', values }
  const governorate = /^\d{2}$/.test(values.governorate) ? values.governorate : null

  if (str(form, 'confirm_duplicate') !== '1') {
    const duplicates = findDuplicates({ name, phone, email }, await getDuplicateCandidates())
    if (duplicates.length > 0) return { duplicates: duplicates.slice(0, 8), values }
  }

  const { data: row, error } = await sb()
    .from('partner_prospects')
    .insert({
      company_name: name.slice(0, PROSPECT_LIMITS.name),
      trade: trade || null,
      phone,
      email,
      contact_name: values.contact_name.slice(0, 120) || null,
      governorate_code: governorate,
      coverage: governorate ? [governorate] : [],
      source: values.source.slice(0, 160) || null,
      speciality: values.speciality.slice(0, PROSPECT_LIMITS.speciality) || null,
      note: values.note.slice(0, PROSPECT_LIMITS.note) || null,
      // اللي زادها هو المسؤول عليها، حتّى يبدّلو المنسّق
      owner_id: actor.userId,
      created_by: actor.userId,
      updated_by: actor.userId,
    })
    .select('id, ref')
    .single()
  if (error || !row) return { error: 'generic', values }

  await audit(actor, 'prospect.create', 'partner_prospect', row.id as string, {
    after: { ref: row.ref, company_name: name, trade: trade || null, group: prospectGroup(trade || null) },
    note: str(form, 'confirm_duplicate') === '1' ? 'duplicate_confirmed' : null,
  })
  revalidatePath(LIST(locale))
  redirect(withFlash(CARD(locale, row.ref as string), 'ok', 'prospect_added'))
}

// ─────────────────────────────────────── بطاقة الشريك

/** معطيات البطاقة: جهة الاتصال، الولاية والتغطية، الصنف، المصدر، المسؤول… */
export async function saveProspectCardAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.followup')
  const id = str(form, 'id')
  if (!isUuid(id)) redirect(withFlash(LIST(locale), 'err', 'not_found'))
  const { data: before } = await sb().from('partner_prospects').select('id, ref, company_name, trade, phone, email, owner_id').eq('id', id).maybeSingle()
  if (!before) redirect(withFlash(LIST(locale), 'err', 'not_found'))
  const page = `${CARD(locale, before.ref as string)}#card`
  const fail = (code: string): never => redirect(flash(page, 'err', code))

  const name = str(form, 'company_name')
  const trade = str(form, 'trade')
  const rawPhone = str(form, 'phone')
  const phone = rawPhone ? normalizePhone(rawPhone) : null
  const email = str(form, 'email').toLowerCase() || null
  const owner = str(form, 'owner_id')
  if (name.length < 2) fail('company_required')
  if (trade && !isProspectTrade(trade)) fail('generic')
  if (rawPhone && !phone) fail('phone_invalid')
  if (email && !isEmailAddress(email)) fail('email_invalid')
  if (owner && !isUuid(owner)) fail('generic')
  const governorate = str(form, 'governorate')

  const after = {
    company_name: name.slice(0, PROSPECT_LIMITS.name),
    trade: trade || null,
    phone,
    email,
    contact_name: opt(form, 'contact_name')?.slice(0, 120) ?? null,
    contact_role: opt(form, 'contact_role')?.slice(0, 80) ?? null,
    governorate_code: /^\d{2}$/.test(governorate) ? governorate : null,
    coverage: governorateCodes(form, 'coverage'),
    speciality: opt(form, 'speciality')?.slice(0, PROSPECT_LIMITS.speciality) ?? null,
    address: opt(form, 'address')?.slice(0, PROSPECT_LIMITS.address) ?? null,
    website: opt(form, 'website')?.slice(0, PROSPECT_LIMITS.website) ?? null,
    source: opt(form, 'source')?.slice(0, 160) ?? null,
    note: opt(form, 'note')?.slice(0, PROSPECT_LIMITS.note) ?? null,
    owner_id: owner || null,
    updated_by: actor.userId,
  }
  const { error } = await sb().from('partner_prospects').update(after).eq('id', id)
  if (error) fail('generic')

  await audit(actor, 'prospect.card', 'partner_prospect', id, {
    before: { company_name: before.company_name, trade: before.trade, phone: before.phone, email: before.email, owner_id: before.owner_id },
    after: { ref: before.ref, company_name: after.company_name, trade: after.trade, phone, email, owner_id: after.owner_id },
  })
  revalidatePath(LIST(locale))
  // الولاية تبان في «دليل الشركات»: يتحدّث في الحين، موش بعد خمس دقايق (أوديت 05/12/2026)
  revalidatePublic('/annuaire')
  redirect(flash(page, 'ok', 'prospect_card'))
}

// ─────────────────────────────────────── فروع الجهة

/**
 * «عندك شي مقرّ آخر؟» (صاحب المشروع، 04/12/2026: «في البروسبكسيون… يقول له عندك شي مقر آخر… يعطينا عنوان»):
 * الفريق يكتب فروع الجهة في بطاقتها، ورابط الدعوة يعمّرهم في التسجيل. للشركات والبنوك برك.
 */
export async function addProspectBranchAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.followup')
  const id = str(form, 'id')
  if (!isUuid(id)) redirect(withFlash(LIST(locale), 'err', 'not_found'))
  const { data: prospect } = await sb().from('partner_prospects').select('id, ref, trade').eq('id', id).maybeSingle()
  if (!prospect) redirect(withFlash(LIST(locale), 'err', 'not_found'))
  const page = `${CARD(locale, prospect.ref as string)}#branches`
  if (!prospectHasBranches(prospect.trade as string | null)) redirect(flash(page, 'err', 'branches_trade'))

  const label = cleanLine(form.get('label'), BRANCH_LABEL_MAX)
  if (!label || label.length < 2) redirect(flash(page, 'err', 'branch_label'))
  const gov = str(form, 'governorate_code')
  if (gov) {
    const { data } = await sb().from('governorates').select('code').eq('code', gov).maybeSingle()
    if (!data) redirect(flash(page, 'err', 'zone_required'))
  }
  const { count } = await sb().from('partner_prospect_branches').select('id', { count: 'exact', head: true }).eq('prospect_id', id)
  if ((count ?? 0) >= BRANCHES_MAX) redirect(flash(page, 'err', 'branches_full'))

  const { error } = await sb()
    .from('partner_prospect_branches')
    .insert({ prospect_id: id, label, address: cleanLine(form.get('address'), BRANCH_ADDRESS_MAX), governorate_code: gov || null, sort: count ?? 0, created_by: actor.userId })
  if (error) redirect(flash(page, 'err', 'generic'))
  await audit(actor, 'prospect.branch_add', 'partner_prospect', id, { after: { ref: prospect.ref, label } })
  redirect(flash(page, 'ok', 'saved'))
}

/** فرع تكتب بالغلط: يتنحّى بزرّ واضح، ويتسجّل في السجلّ */
export async function removeProspectBranchAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.followup')
  const id = str(form, 'id')
  const branchId = str(form, 'branch_id')
  if (!isUuid(id) || !isUuid(branchId)) redirect(withFlash(LIST(locale), 'err', 'not_found'))
  const { data: prospect } = await sb().from('partner_prospects').select('id, ref').eq('id', id).maybeSingle()
  if (!prospect) redirect(withFlash(LIST(locale), 'err', 'not_found'))
  const page = `${CARD(locale, prospect.ref as string)}#branches`
  // فرع هذي الجهة: المعرّف يُقرن بالجهة في نفس الطلب
  const { data, error } = await sb().from('partner_prospect_branches').delete().eq('id', branchId).eq('prospect_id', id).select('label')
  if (error) redirect(flash(page, 'err', 'generic'))
  if (!data || data.length === 0) redirect(flash(page, 'err', 'not_found'))
  await audit(actor, 'prospect.branch_remove', 'partner_prospect', id, { before: { ref: prospect.ref, label: data[0].label } })
  redirect(flash(page, 'ok', 'deleted'))
}

/** المرحلة والخطوة الجاية: المؤجّل بتاريخ رجوع، المرفوض بسبب، المفعّل بحساب يعدّي الشروط */
export async function setProspectStageAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.followup')
  const id = str(form, 'id')
  const stage = str(form, 'status')
  if (!isUuid(id) || !isProspectStatus(stage)) redirect(withFlash(LIST(locale), 'err', 'not_found'))
  const { data: before } = await sb().from('partner_prospects').select('id, ref, status, supplier_id, next_step, next_step_on').eq('id', id).maybeSingle()
  if (!before) redirect(withFlash(LIST(locale), 'err', 'not_found'))
  const page = `${CARD(locale, before.ref as string)}#stage`
  const today = tunisToday()

  const nextOn = str(form, 'next_step_on')
  const postponed = str(form, 'postponed_until')
  if ((nextOn && !isIsoDate(nextOn)) || (postponed && !isIsoDate(postponed))) redirect(flash(page, 'err', 'prospect_date_invalid'))
  const refusal = opt(form, 'refusal_reason')?.slice(0, 300) ?? null
  const supplierId = (before.supplier_id as string | null) ?? null
  const partner = stage === 'active' && supplierId ? await getLinkedPartner(supplierId) : null
  const problem = stageProblem(
    stage,
    { postponed_until: postponed || null, refusal_reason: refusal, supplier_id: supplierId, activated: !!partner && isActivated(activationOf(partner)) },
    today
  )
  if (problem) redirect(flash(page, 'err', `prospect_${problem}`))

  const changed = stage !== before.status
  const update = {
    status: stage,
    next_step: opt(form, 'next_step')?.slice(0, 200) ?? null,
    next_step_on: nextOn || null,
    postponed_until: stage === 'postponed' ? postponed : null,
    refusal_reason: stage === 'refused' ? refusal : null,
    ...(changed ? { stage_changed_at: new Date().toISOString() } : {}),
    updated_by: actor.userId,
  }
  const { error } = await sb().from('partner_prospects').update(update).eq('id', id)
  if (error) redirect(flash(page, 'err', 'generic'))
  if (changed) await logStage(id, before.status as string, stage, actor.userId, stage === 'refused' ? refusal : null)

  await audit(actor, 'prospect.stage', 'partner_prospect', id, {
    before: { status: before.status, next_step: before.next_step, next_step_on: before.next_step_on },
    after: { ref: before.ref, status: stage, next_step: update.next_step, next_step_on: update.next_step_on },
    note: refusal,
  })
  revalidatePath(LIST(locale))
  redirect(flash(page, 'ok', changed ? 'prospect_status' : 'prospect_next'))
}

/** اتصال: مكالمة، زيارة، رسالة ولّا إيميل، بنتيجته؛ وخطوة جاية كان تحبّ */
export async function addProspectContactAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.followup')
  const id = str(form, 'id')
  const kind = str(form, 'kind')
  const outcome = str(form, 'outcome')
  if (!isUuid(id)) redirect(withFlash(LIST(locale), 'err', 'not_found'))
  const { data: before } = await sb().from('partner_prospects').select('id, ref, status').eq('id', id).maybeSingle()
  if (!before) redirect(withFlash(LIST(locale), 'err', 'not_found'))
  const page = `${CARD(locale, before.ref as string)}#contacts`
  if (!isContactKind(kind) || !isContactOutcome(outcome)) redirect(flash(page, 'err', 'generic'))
  const nextOn = str(form, 'next_step_on')
  if (nextOn && !isIsoDate(nextOn)) redirect(flash(page, 'err', 'prospect_date_invalid'))
  const note = opt(form, 'note')?.slice(0, 500) ?? null
  const now = new Date().toISOString()

  const { error } = await sb().from('partner_prospect_contacts').insert({ prospect_id: id, kind, outcome, note, created_by: actor.userId, created_at: now })
  if (error) redirect(flash(page, 'err', 'generic'))

  // ما جاوبش ولا خطوة مكتوبة: نعاودو بعد يومين، موش نفس النهار
  const t = getDict(locale).prospects
  const nextStep = opt(form, 'next_step')?.slice(0, 200) ?? (outcome === 'no_answer' ? t.retryStep : null)
  const nextDate = nextOn || (outcome === 'no_answer' ? addDays(tunisToday(), RETRY_AFTER_DAYS) : null)
  const moved = stageAfterContact(before.status as string, outcome)
  await sb()
    .from('partner_prospects')
    .update({
      last_contact_at: now,
      ...(nextStep || nextDate ? { next_step: nextStep, next_step_on: nextDate } : {}),
      ...(moved ? { status: moved, stage_changed_at: now } : {}),
      updated_by: actor.userId,
    })
    .eq('id', id)
  if (moved) await logStage(id, before.status as string, moved, actor.userId, null)

  await audit(actor, 'prospect.contact', 'partner_prospect', id, { after: { ref: before.ref, kind, outcome, status: moved ?? before.status }, note })
  revalidatePath(LIST(locale))
  redirect(flash(page, 'ok', 'prospect_contact'))
}

/**
 * ربط الجهة بحساب الشريك كي يسجّل (مرجعو FRN-…): منّو تتفحص شروط التفعيل. جهة في أوّل المسار تولّي
 * «بيانات قيد المراجعة». فارغ = نحّي الربط (موش للمفعّل).
 */
export async function linkProspectPartnerAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.followup')
  const id = str(form, 'id')
  if (!isUuid(id)) redirect(withFlash(LIST(locale), 'err', 'not_found'))
  const { data: before } = await sb().from('partner_prospects').select('id, ref, status, supplier_id').eq('id', id).maybeSingle()
  if (!before) redirect(withFlash(LIST(locale), 'err', 'not_found'))
  const page = `${CARD(locale, before.ref as string)}#activation`
  const ref = str(form, 'partner_ref')

  if (!ref) {
    if (before.status === 'active') redirect(flash(page, 'err', 'prospect_unlink_active'))
    await sb().from('partner_prospects').update({ supplier_id: null, updated_by: actor.userId }).eq('id', id)
    await audit(actor, 'prospect.unlink', 'partner_prospect', id, { before: { supplier_id: before.supplier_id }, after: { ref: before.ref } })
    revalidatePath(LIST(locale))
    // رابط «صفحة الشريك» في الدليل
    revalidatePublic('/annuaire')
    redirect(flash(page, 'ok', 'prospect_unlinked'))
  }

  const partner = await findPartnerByRef(ref)
  if (!partner) redirect(flash(page, 'err', 'prospect_partner_unknown'))
  const { data: taken } = await sb().from('partner_prospects').select('ref').eq('supplier_id', partner.id).neq('id', id).maybeSingle()
  if (taken) redirect(flash(page, 'err', 'prospect_partner_taken'))

  // جهة ما وصلتش لـ«المراجعة» تولّيلها كي يسجّل؛ المؤجّل والمرفوض يقعدو كيما هوما حتّى يبدّلهم الفريق
  const early = (PIPELINE as readonly string[]).includes(before.status as string) && PIPELINE.indexOf(before.status as (typeof PIPELINE)[number]) < PIPELINE.indexOf('review')
  const now = new Date().toISOString()
  const { error } = await sb()
    .from('partner_prospects')
    .update({ supplier_id: partner.id, ...(early ? { status: 'review', stage_changed_at: now } : {}), updated_by: actor.userId })
    .eq('id', id)
  if (error) redirect(flash(page, 'err', 'generic'))
  if (early) await logStage(id, before.status as string, 'review', actor.userId, partner.ref)

  await audit(actor, 'prospect.link', 'partner_prospect', id, { before: { supplier_id: before.supplier_id }, after: { ref: before.ref, partner: partner.ref } })
  revalidatePath(LIST(locale))
  revalidatePublic('/annuaire')
  redirect(flash(page, 'ok', 'prospect_linked'))
}

// ─────────────────────────────────────── التوزيع (الدفعة الثانية، 25/11/2026)

/** أقصى عدد جهات في توزيعة وحدة */
const MAX_ASSIGN = 500

/** الرجوع للقائمة بفلاترها: كان العنوان موش متاع القائمة، نرجعو للقائمة بلا فلاتر */
function safeListBack(locale: string, back: string): string {
  const base = LIST(locale)
  return back.startsWith(`${base}?`) || back === base ? back.slice(0, 600) : base
}

/** «المنسّق يوزّع القوائم»: الجهات المختارة في القائمة لمسؤول واحد (ولّا بلا مسؤول) */
export async function assignProspectsAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.followup')
  const back = safeListBack(locale, str(form, 'back'))
  const ids = [...new Set(form.getAll('ids').map(String).filter(isUuid))].slice(0, MAX_ASSIGN)
  if (ids.length === 0) redirect(withFlash(back, 'err', 'prospect_none_selected'))
  const owner = str(form, 'owner_id')
  if (owner && !isUuid(owner)) redirect(withFlash(back, 'err', 'generic'))
  // المسؤول لازم يكون من اللي ينجّمو يتابعو الشركاء، موش أيّ حساب
  if (owner && !(await getProspectOwners()).some((o) => o.id === owner)) redirect(withFlash(back, 'err', 'prospect_owner_invalid'))

  const { data: rows, error } = await sb().from('partner_prospects').update({ owner_id: owner || null, updated_by: actor.userId }).in('id', ids).select('ref')
  if (error) redirect(withFlash(back, 'err', 'generic'))
  await audit(actor, 'prospect.assign', 'partner_prospect', null, { after: { owner_id: owner || null, refs: (rows ?? []).map((r) => r.ref as string) } })
  revalidatePath(LIST(locale))
  redirect(withFlash(back, 'ok', 'prospect_assigned'))
}

// ─────────────────────────────────────── إدخال قائمة (الدفعة الثانية، 25/11/2026)

export type ImportPreviewRow = Pick<ImportRow, 'line' | 'company_name' | 'trade' | 'phone' | 'email' | 'governorate' | 'problems' | 'warnings' | 'repeatOf'> & {
  duplicate: { ref: string; name: string; kind: 'prospect' | 'partner' } | null
}
export type ImportState = {
  error?: string
  preview?: { rows: ImportPreviewRow[]; addable: number; header: boolean; tooMany: boolean }
  values?: { text: string; trade: string; governorate: string; source: string; owner_id: string }
}

const tradeLabels = () =>
  labelMap([
    ...TRADES.map((c) => [c, [ar.partners.trades[c], fr.partners.trades[c]]] as [string, string[]]),
    ...PROSPECT_EXTRA_TRADES.map((c) => [c, [ar.prospects.extraTrades[c], fr.prospects.extraTrades[c]]] as [string, string[]]),
  ])

/**
 * «ثبّت» يقرا اللصقة ويرجّع كلّ سطر بحالو (جديد، يشبه جهة عندنا، غلطة) بلا ما يزيد حتّى شيء؛ «زيد» يعاود
 * يقرا نفس اللصقة ويزيد الجديدين برك. المكرّر ما يتزادش هوني: يتزاد وحدو من «زيد جهة» بعد ما الفريق يثبّت.
 */
export async function importProspectsAction(_prev: ImportState, form: FormData): Promise<ImportState> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.followup')
  const values = {
    text: String(form.get('text') ?? '').slice(0, 400_000),
    trade: str(form, 'trade'),
    governorate: str(form, 'governorate'),
    source: str(form, 'source').slice(0, 160),
    owner_id: str(form, 'owner_id'),
  }
  if (!values.text.trim()) return { error: 'prospect_import_empty', values }
  if (values.trade && !isProspectTrade(values.trade)) return { error: 'generic', values }
  if (values.owner_id && !isUuid(values.owner_id)) return { error: 'generic', values }
  if (values.owner_id && !(await getProspectOwners()).some((o) => o.id === values.owner_id)) return { error: 'prospect_owner_invalid', values }
  const governorates = await getGovernorates()
  const governorate = governorates.some((g) => g.code === values.governorate) ? values.governorate : null

  const parsed = parseImport(values.text, {
    trades: tradeLabels(),
    governorates: labelMap(governorates.map((g) => [g.code, [g.name_ar, g.name_fr]] as [string, string[]])),
    defaults: { trade: values.trade || null, governorate, source: values.source || null },
  })
  if (parsed.rows.length === 0) return { error: 'prospect_import_empty', values }
  const rows = markDuplicates(parsed.rows, await getDuplicateCandidates())
  const addable = rows.filter(isAddable)

  if (str(form, 'step') !== 'add') {
    return {
      values,
      preview: {
        rows: rows.map((r) => ({
          line: r.line,
          company_name: r.company_name,
          trade: r.trade,
          phone: r.phone,
          email: r.email,
          governorate: r.governorate,
          problems: r.problems,
          warnings: r.warnings,
          repeatOf: r.repeatOf,
          duplicate: r.duplicate ? { ref: r.duplicate.ref, name: r.duplicate.name, kind: r.duplicate.kind } : null,
        })),
        addable: addable.length,
        header: parsed.header,
        tooMany: parsed.tooMany,
      },
    }
  }
  if (addable.length === 0) return { error: 'prospect_import_nothing', values }

  const { data: created, error } = await sb()
    .from('partner_prospects')
    .insert(
      addable.map((r) => ({
        company_name: r.company_name,
        trade: r.trade,
        phone: r.phone,
        email: r.email,
        contact_name: r.contact_name,
        governorate_code: r.governorate,
        coverage: r.governorate ? [r.governorate] : [],
        source: r.source,
        note: r.note,
        owner_id: values.owner_id || null,
        created_by: actor.userId,
        updated_by: actor.userId,
      }))
    )
    .select('ref')
  if (error || !created) return { error: 'generic', values }

  await audit(actor, 'prospect.import', 'partner_prospect', null, {
    after: { count: created.length, source: values.source || null, owner_id: values.owner_id || null, refs: created.map((r) => r.ref as string) },
    note: `${rows.length - addable.length} skipped`,
  })
  revalidatePath(LIST(locale))
  const q = new URLSearchParams({ groupe: prospectGroup(addable[0].trade) })
  if (values.source) q.set('source', values.source)
  redirect(withFlash(`${LIST(locale)}?${q.toString()}`, 'ok', 'prospect_imported'))
}

// ─────────────────────────────────────── الدعوة (الدفعة الثانية، 25/11/2026)

/**
 * «دعوة للفضاء»: رابط تسجيل خاصّ بالجهة. المنصّة ما تبعث حتّى شيء: الفريق يبعث الرابط من واتساب ولّا من
 * إيميلو. البطاقة تولّي «دعوة» كي تكون قبلها، واللي يسجّل من الرابط يتربط حسابو بالبطاقة وحدو.
 */
export async function inviteProspectAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.followup')
  const id = str(form, 'id')
  if (!isUuid(id)) redirect(withFlash(LIST(locale), 'err', 'not_found'))
  const { data: before } = await sb().from('partner_prospects').select('id, ref, status, supplier_id, invite_token').eq('id', id).maybeSingle()
  if (!before) redirect(withFlash(LIST(locale), 'err', 'not_found'))
  const page = `${CARD(locale, before.ref as string)}#invite`
  if (!canInvite({ status: before.status as string, supplier_id: (before.supplier_id as string | null) ?? null })) redirect(flash(page, 'err', 'prospect_invite_closed'))

  // نفس الرابط كي تعاود: الرابط اللي تبعث قبل يقعد يخدم
  const token = (before.invite_token as string | null) ?? randomBytes(18).toString('base64url')
  const moved = stageAfterInvite(before.status as string)
  const now = new Date().toISOString()
  const { error } = await sb()
    .from('partner_prospects')
    .update({ invite_token: token, invited_at: now, ...(moved ? { status: moved, stage_changed_at: now } : {}), updated_by: actor.userId })
    .eq('id', id)
  if (error) redirect(flash(page, 'err', 'generic'))
  if (moved) await logStage(id, before.status as string, moved, actor.userId, null)

  await audit(actor, 'prospect.invite', 'partner_prospect', id, { after: { ref: before.ref, status: moved ?? before.status, first: !before.invite_token } })
  revalidatePath(LIST(locale))
  redirect(flash(page, 'ok', 'prospect_invited'))
}
