'use server'

import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { normalizePhone } from '@/lib/citizens'
import { FARIQ_LIMITS, cleanLines, isFileDay, staffErrorCode } from '@/lib/fariq'
import { isUuid, opt, str, withFlash, withOpen } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { revalidatePath } from '@/lib/revalidate'
import { tunisToday } from '@/lib/sites'
import { sb } from '@/lib/supabase'

/**
 * «فريق اللّبنة» — ملفّ الموظّف (10/12/2026، Saif: «نبدا بالمرحلة الأولى، ملفّ الموظّف»). كلّ فعل لمن عندو staff.manage،
 * والتعيينات تمشي في دوال القاعدة (staff_open، staff_assign، staff_leave) باش التاريخ يتسكّر ويتحلّ في نفس الوقت.
 */

const LIST = (locale: string) => `/${locale}/admin/equipe`
const FILE = (locale: string, id: string) => `/${locale}/admin/equipe/${id}`
const POSITIONS = (locale: string) => `/${locale}/admin/equipe/fonctions`

const refuse = (page: string, sheet: string, code: string): never => redirect(withOpen(withFlash(page, 'err', code), sheet))

function refresh(locale: string, id?: string): void {
  revalidatePath(LIST(locale))
  revalidatePath(`${LIST(locale)}/organigramme`)
  if (id) revalidatePath(FILE(locale, id))
  // «دور البريم» في بطاقة المنصب يبدّل «الثلاثي» و«بريمي»
  revalidatePath(`${LIST(locale)}/primes`)
  revalidatePath(`${LIST(locale)}/primes/trimestre`)
  revalidatePath(`/${locale}/admin/compte/prime`)
}

/** النومرو: فارغ ← null؛ غالط ← false */
function phoneOf(form: FormData): string | null | false {
  const raw = str(form, 'phone')
  if (!raw) return null
  return normalizePhone(raw) ?? false
}

/** ملفّ جديد بأوّل تعيين (المباشرة) */
export async function openStaffFileAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'staff.manage')
  const page = LIST(locale)
  const fail = (code: string) => refuse(page, 'new', code)

  const name = str(form, 'full_name').replace(/\s+/g, ' ')
  if (name.length < 2) fail('name_required')
  const phone = phoneOf(form)
  if (phone === false) fail('phone_invalid')
  const userId = str(form, 'user_id')
  if (userId && !isUuid(userId)) fail('generic')
  const positionId = str(form, 'position_id')
  if (!isUuid(positionId)) fail('staff_position')
  const managerId = str(form, 'manager_id')
  if (managerId && !isUuid(managerId)) fail('staff_manager')
  const startsOn = str(form, 'starts_on')
  if (!isFileDay(startsOn, tunisToday())) fail('date_invalid')
  if (userId) {
    const { data: u } = await sb().from('users').select('id, kind').eq('id', userId).maybeSingle()
    if (!u || u.kind !== 'staff') fail('generic')
  }

  const { data: ref, error } = await sb().rpc('staff_open', {
    p_name: name.slice(0, FARIQ_LIMITS.name),
    p_phone: phone || null,
    p_user: userId || null,
    p_note: opt(form, 'note')?.slice(0, FARIQ_LIMITS.note) ?? null,
    p_position: positionId,
    p_manager: managerId || null,
    p_starts_on: startsOn,
    p_actor: actor.userId,
  })
  if (error || typeof ref !== 'string') fail(staffErrorCode(error?.message))
  const { data: row } = await sb().from('staff_files').select('id').eq('ref', ref as string).maybeSingle()
  await audit(actor, 'staff.open', 'staff_file', (row?.id as string | undefined) ?? null, {
    after: { ref, position_id: positionId, manager_id: managerId || null, starts_on: startsOn, user_id: userId || null },
  })
  refresh(locale, row?.id as string | undefined)
  redirect(withFlash(row?.id ? FILE(locale, row.id as string) : page, 'ok', 'file_opened'))
}

/** تعيين جديد: منصب جديد، مسؤول جديد، ولّا رجوع للخدمة */
export async function assignStaffAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'staff.manage')
  const id = str(form, 'id')
  if (!isUuid(id)) redirect(withFlash(LIST(locale), 'err', 'not_found'))
  const page = FILE(locale, id)
  const fail = (code: string) => refuse(page, 'assign', code)

  const positionId = str(form, 'position_id')
  if (!isUuid(positionId)) fail('staff_position')
  const managerId = str(form, 'manager_id')
  if (managerId && !isUuid(managerId)) fail('staff_manager')
  const startsOn = str(form, 'starts_on')
  if (!isFileDay(startsOn, tunisToday())) fail('date_invalid')
  const reason = opt(form, 'reason')?.slice(0, FARIQ_LIMITS.reason) ?? null

  const { data: before } = await sb().from('staff_assignments').select('id, position_id, manager_id, starts_on, kind').eq('staff_id', id).is('ends_on', null).maybeSingle()
  const { data: ref, error } = await sb().rpc('staff_assign', {
    p_staff: id,
    p_position: positionId,
    p_manager: managerId || null,
    p_starts_on: startsOn,
    p_reason: reason,
    p_actor: actor.userId,
  })
  if (error || typeof ref !== 'string') fail(staffErrorCode(error?.message))
  await audit(actor, 'staff.assign', 'staff_file', id, {
    before: before ?? null,
    after: { ref, position_id: positionId, manager_id: managerId || null, starts_on: startsOn },
    note: reason,
  })
  refresh(locale, id)
  redirect(withFlash(page, 'ok', 'assigned'))
}

/** البيانات: الاسم، النومرو، الحساب المربوط، الملاحظة */
export async function saveStaffFileAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'staff.manage')
  const id = str(form, 'id')
  if (!isUuid(id)) redirect(withFlash(LIST(locale), 'err', 'not_found'))
  const page = FILE(locale, id)
  const fail = (code: string) => refuse(page, 'edit', code)

  const { data: before } = await sb().from('staff_files').select('id, full_name, phone, user_id, note').eq('id', id).maybeSingle()
  if (!before) redirect(withFlash(LIST(locale), 'err', 'not_found'))
  const name = str(form, 'full_name').replace(/\s+/g, ' ')
  if (name.length < 2) fail('name_required')
  const phone = phoneOf(form)
  if (phone === false) fail('phone_invalid')
  const userId = str(form, 'user_id')
  if (userId && !isUuid(userId)) fail('generic')
  if (userId && userId !== before.user_id) {
    const { data: u } = await sb().from('users').select('id, kind').eq('id', userId).maybeSingle()
    if (!u || u.kind !== 'staff') fail('generic')
  }

  const after = {
    full_name: name.slice(0, FARIQ_LIMITS.name),
    phone: phone || null,
    user_id: userId || null,
    note: opt(form, 'note')?.slice(0, FARIQ_LIMITS.note) ?? null,
  }
  const { error } = await sb().from('staff_files').update({ ...after, updated_by: actor.userId }).eq('id', id)
  if (error) fail(staffErrorCode(error.message))
  await audit(actor, 'staff.file', 'staff_file', id, { before, after })
  refresh(locale, id)
  redirect(withFlash(page, 'ok', 'file_saved'))
}

/** خروج من الخدمة: آخر نهار خدمة وسببو */
export async function leaveStaffAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'staff.manage')
  const id = str(form, 'id')
  if (!isUuid(id)) redirect(withFlash(LIST(locale), 'err', 'not_found'))
  const page = FILE(locale, id)
  const fail = (code: string) => refuse(page, 'leave', code)

  const leftOn = str(form, 'left_on')
  if (!isFileDay(leftOn, tunisToday())) fail('date_invalid')
  const reason = opt(form, 'reason')?.slice(0, FARIQ_LIMITS.reason) ?? null
  const { data: ref, error } = await sb().rpc('staff_leave', { p_staff: id, p_left_on: leftOn, p_reason: reason, p_actor: actor.userId })
  if (error || typeof ref !== 'string') fail(staffErrorCode(error?.message))
  await audit(actor, 'staff.leave', 'staff_file', id, { after: { ref, left_on: leftOn }, note: reason })
  refresh(locale, id)
  redirect(withFlash(page, 'ok', 'left'))
}

/** بطاقة منصب: جديدة (بلا id) ولّا تبديل */
export async function savePositionAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'staff.manage')
  const page = POSITIONS(locale)
  const id = str(form, 'id')
  if (id && !isUuid(id)) redirect(withFlash(page, 'err', 'not_found'))
  const fail = (code: string) => (id ? redirect(`${withFlash(page, 'err', code)}&edit=${id}#pos-${id}`) : refuse(page, 'new-position', code))

  const title = str(form, 'title_ar').replace(/\s+/g, ' ')
  if (title.length < 2) fail('title_required')
  const departmentId = str(form, 'department_id')
  if (departmentId && !isUuid(departmentId)) fail('generic')
  const reportsTo = str(form, 'reports_to')
  if (reportsTo && (!isUuid(reportsTo) || reportsTo === id)) fail('generic')
  const rawYears = str(form, 'experience_years')
  const years = rawYears === '' ? null : Number(rawYears)
  if (years !== null && (!Number.isInteger(years) || years < 0 || years > FARIQ_LIMITS.experience)) fail('experience_invalid')

  const row = {
    title_ar: title.slice(0, FARIQ_LIMITS.title),
    title_fr: opt(form, 'title_fr')?.replace(/\s+/g, ' ').slice(0, FARIQ_LIMITS.title) ?? null,
    department_id: departmentId || null,
    reports_to: reportsTo || null,
    duties: cleanLines(str(form, 'duties'), FARIQ_LIMITS.duties),
    skills: cleanLines(str(form, 'skills'), FARIQ_LIMITS.skills),
    experience_years: years,
    criteria: cleanLines(str(form, 'criteria'), FARIQ_LIMITS.criteria),
    // «دور البريم» (قواعد البريم، القطعة 1): نفس اسم الدور في القواعد، ولّا فارغ
    prime_role: opt(form, 'prime_role')?.replace(/\s+/g, ' ').trim().slice(0, 80) || null,
    active: id ? form.get('active') === 'on' : true,
    updated_by: actor.userId,
  }
  if (id) {
    const { data: before } = await sb().from('staff_positions').select('id, ref, title_ar, department_id, reports_to, prime_role, active').eq('id', id).maybeSingle()
    if (!before) redirect(withFlash(page, 'err', 'not_found'))
    const { error } = await sb().from('staff_positions').update(row).eq('id', id)
    if (error) fail(staffErrorCode(error.message))
    await audit(actor, 'staff.position', 'staff_position', id, {
      before,
      after: { title_ar: row.title_ar, department_id: row.department_id, reports_to: row.reports_to, prime_role: row.prime_role, active: row.active },
    })
  } else {
    const { data: created, error } = await sb().from('staff_positions').insert({ ...row, created_by: actor.userId }).select('id, ref').single()
    if (error || !created) fail(staffErrorCode(error?.message))
    await audit(actor, 'staff.position', 'staff_position', (created?.id as string | undefined) ?? null, { after: { ref: created?.ref, title_ar: row.title_ar, prime_role: row.prime_role } })
  }
  revalidatePath(page)
  refresh(locale)
  redirect(withFlash(page, 'ok', 'position_saved'))
}

/** قسم: جديد (بلا id) ولّا تبديل الاسم والحالة */
export async function saveDepartmentAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'staff.manage')
  const page = POSITIONS(locale)
  const id = str(form, 'id')
  if (id && !isUuid(id)) redirect(withFlash(page, 'err', 'not_found'))
  const fail = (code: string) => (id ? redirect(`${withFlash(page, 'err', code)}#departments`) : refuse(page, 'new-department', code))

  const name = str(form, 'name_ar').replace(/\s+/g, ' ')
  if (name.length < 2) fail('department_required')
  const row = {
    name_ar: name.slice(0, FARIQ_LIMITS.department),
    name_fr: opt(form, 'name_fr')?.replace(/\s+/g, ' ').slice(0, FARIQ_LIMITS.department) ?? null,
    active: id ? form.get('active') === 'on' : true,
  }
  if (id) {
    const { error } = await sb().from('staff_departments').update(row).eq('id', id)
    if (error) fail(staffErrorCode(error.message))
  } else {
    const { error } = await sb().from('staff_departments').insert({ ...row, created_by: actor.userId })
    if (error) fail(staffErrorCode(error.message))
  }
  await audit(actor, 'staff.department', 'staff_department', id || null, { after: row })
  revalidatePath(page)
  refresh(locale)
  redirect(withFlash(`${page}#departments`, 'ok', 'department_saved'))
}
