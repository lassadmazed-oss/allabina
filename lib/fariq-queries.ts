import 'server-only'
import type { AssignmentKind, StaffStatus } from '@/lib/fariq'
import { sb } from '@/lib/supabase'

/**
 * «فريق اللّبنة» — قراءات ملفّ الموظّف (10/12/2026). الفريق صغير (عشرات): نقراو الجداول ونربطو في الشفرة، بلا
 * ربط PostgREST على مفتاحين لنفس الجدول (staff_id و manager_id).
 */

export type Department = { id: string; name_ar: string; name_fr: string | null; active: boolean }
export type Position = {
  id: string
  ref: string
  title_ar: string
  title_fr: string | null
  department_id: string | null
  reports_to: string | null
  duties: string | null
  skills: string | null
  experience_years: number | null
  criteria: string | null
  /** «دور البريم» (نفس اسم الدور في «قواعد البريم») */
  prime_role: string | null
  active: boolean
}
export type StaffFile = {
  id: string
  ref: string
  user_id: string | null
  full_name: string
  phone: string | null
  status: StaffStatus
  left_on: string | null
  left_reason: string | null
  note: string | null
  created_at: string
}
export type Assignment = {
  id: string
  staff_id: string
  position_id: string
  department_id: string | null
  manager_id: string | null
  starts_on: string
  ends_on: string | null
  kind: AssignmentKind
  reason: string | null
  created_at: string
}

const DEPT = 'id, name_ar, name_fr, active'
const POS = 'id, ref, title_ar, title_fr, department_id, reports_to, duties, skills, experience_years, criteria, prime_role, active'
const FILE = 'id, ref, user_id, full_name, phone, status, left_on, left_reason, note, created_at'
const ASG = 'id, staff_id, position_id, department_id, manager_id, starts_on, ends_on, kind, reason, created_at'

export async function getDepartments(): Promise<Department[]> {
  const { data } = await sb().from('staff_departments').select(DEPT).order('name_ar')
  return (data ?? []) as Department[]
}

export async function getPositions(): Promise<Position[]> {
  const { data } = await sb().from('staff_positions').select(POS).order('title_ar')
  return (data ?? []) as Position[]
}

/** الملفّات الكلّ مع تعييناتهم (القائمة والهيكل) */
export async function getStaffBoard(): Promise<{ files: StaffFile[]; assignments: Assignment[]; positions: Position[]; departments: Department[] }> {
  const [{ data: files }, { data: assignments }, positions, departments] = await Promise.all([
    sb().from('staff_files').select(FILE).order('full_name').limit(500),
    sb().from('staff_assignments').select(ASG).order('starts_on').limit(5000),
    getPositions(),
    getDepartments(),
  ])
  return { files: (files ?? []) as StaffFile[], assignments: (assignments ?? []) as Assignment[], positions, departments }
}

/** ملفّ واحد: البيانات، تعييناتو، واللي تحت مسؤوليتو لتوّا */
export async function getStaffFile(id: string): Promise<{
  file: StaffFile
  assignments: Assignment[]
  reports: { file: StaffFile; assignment: Assignment }[]
  names: Map<string, string>
  account: { id: string; full_name: string; kind: string; status: string } | null
} | null> {
  const { data: file } = await sb().from('staff_files').select(FILE).eq('id', id).maybeSingle()
  if (!file) return null
  const f = file as StaffFile
  const [{ data: mine }, { data: under }, { data: account }] = await Promise.all([
    sb().from('staff_assignments').select(ASG).eq('staff_id', id).order('starts_on', { ascending: false }),
    sb().from('staff_assignments').select(ASG).eq('manager_id', id).is('ends_on', null),
    f.user_id ? sb().from('users').select('id, full_name, kind, status').eq('id', f.user_id).maybeSingle() : Promise.resolve({ data: null }),
  ])
  const assignments = (mine ?? []) as Assignment[]
  const open = (under ?? []) as Assignment[]
  const ids = [...new Set([...assignments.map((a) => a.manager_id), ...open.map((a) => a.staff_id)].filter((x): x is string => !!x))]
  const { data: people } = ids.length ? await sb().from('staff_files').select(FILE).in('id', ids) : { data: [] }
  const byId = new Map(((people ?? []) as StaffFile[]).map((p) => [p.id, p]))
  const names = new Map([...byId.values()].map((p) => [p.id, p.full_name]))
  const reports = open
    .map((a) => ({ file: byId.get(a.staff_id), assignment: a }))
    .filter((r): r is { file: StaffFile; assignment: Assignment } => !!r.file)
    .sort((a, b) => a.file.full_name.localeCompare(b.file.full_name, 'ar'))
  return { file: f, assignments, reports, names, account: (account as { id: string; full_name: string; kind: string; status: string } | null) ?? null }
}

/** ملفّ صاحب الحساب (لـ«ملفّي») */
export async function getStaffFileIdOfUser(userId: string): Promise<string | null> {
  const { data } = await sb().from('staff_files').select('id').eq('user_id', userId).maybeSingle()
  return (data?.id as string | undefined) ?? null
}

/** حسابات الفريق (الإدارة مفتوحة) اللي ما عندهمش ملفّ */
export async function getAccountsWithoutFile(): Promise<{ id: string; full_name: string; phone: string | null }[]> {
  const [{ data: users }, { data: linked }] = await Promise.all([
    sb().from('users').select('id, full_name, phone').eq('kind', 'staff').eq('status', 'active').order('full_name').limit(300),
    sb().from('staff_files').select('user_id').not('user_id', 'is', null).limit(500),
  ])
  const taken = new Set(((linked ?? []) as { user_id: string }[]).map((r) => r.user_id))
  return ((users ?? []) as { id: string; full_name: string; phone: string | null }[]).filter((u) => !taken.has(u.id))
}
