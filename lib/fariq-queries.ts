import 'server-only'
import type { AssignmentKind, StaffStatus } from '@/lib/fariq'
import { sb } from '@/lib/supabase'

/**
 * «فريق اللّبنة» — قراءات ملفّ الموظّف (10/12/2026). الفريق صغير (عشرات): نقراو الجداول ونربطو في الشفرة، بلا
 * ربط PostgREST على مفتاحين لنفس الجدول (staff_id و manager_id).
 * speed (11/12/2026): the one-file reads embed by the foreign key's NAME (no ambiguity between staff_id and manager_id),
 * so a file, its account, its assignments and the people around it come in one wave.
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

export type StaffFileData = {
  file: StaffFile
  assignments: Assignment[]
  reports: { file: StaffFile; assignment: Assignment }[]
  names: Map<string, string>
  account: { id: string; full_name: string; kind: string; status: string } | null
}

// the file with its account; its assignments with their manager's file; the open assignments under it with the staff's file
const FILE_ACCOUNT = `${FILE}, account:users!staff_files_user_id_fkey(id, full_name, kind, status)`
const MINE = `${ASG}, manager:staff_files!staff_assignments_manager_id_fkey(${FILE})`
const UNDER = `${ASG}, staff:staff_files!staff_assignments_staff_id_fkey(${FILE})`
type FileRow = StaffFile & { account: StaffFileData['account'] }
type MineRow = Assignment & { manager: StaffFile | null }
type UnderRow = Assignment & { staff: StaffFile | null }

/** ملفّ واحد: البيانات، تعييناتو، واللي تحت مسؤوليتو لتوّا */
export async function getStaffFile(id: string): Promise<StaffFileData | null> {
  const [{ data: file }, { data: mine }, { data: under }] = await Promise.all([
    sb().from('staff_files').select(FILE_ACCOUNT).eq('id', id).maybeSingle(),
    sb().from('staff_assignments').select(MINE).eq('staff_id', id).order('starts_on', { ascending: false }),
    sb().from('staff_assignments').select(UNDER).eq('manager_id', id).is('ends_on', null),
  ])
  return staffFileOf(file, mine, under)
}

/** ملفّ صاحب الحساب («ملفّي»), the same reads by the account (speed, 11/12/2026: was the file's id, then the file) */
export async function getStaffFileOfUser(userId: string): Promise<StaffFileData | null> {
  const [{ data: file }, { data: mine }, { data: under }] = await Promise.all([
    sb().from('staff_files').select(FILE_ACCOUNT).eq('user_id', userId).maybeSingle(),
    sb()
      .from('staff_assignments')
      .select(`${MINE}, owner:staff_files!staff_assignments_staff_id_fkey!inner(user_id)`)
      .eq('owner.user_id', userId)
      .order('starts_on', { ascending: false }),
    sb()
      .from('staff_assignments')
      .select(`${UNDER}, boss:staff_files!staff_assignments_manager_id_fkey!inner(user_id)`)
      .eq('boss.user_id', userId)
      .is('ends_on', null),
  ])
  return staffFileOf(file, mine, under)
}

function staffFileOf(file: unknown, mine: unknown, under: unknown): StaffFileData | null {
  if (!file) return null
  const { account, ...f } = file as FileRow
  const mineRows = (mine ?? []) as MineRow[]
  const underRows = (under ?? []) as UnderRow[]
  const assignments: Assignment[] = mineRows.map(({ manager: _m, owner: _o, ...a }: MineRow & { owner?: unknown }) => a)
  // the people around the file: its managers and the staff under it (before: one more read by their ids)
  const byId = new Map<string, StaffFile>()
  for (const r of mineRows) if (r.manager) byId.set(r.manager.id, r.manager)
  for (const r of underRows) if (r.staff) byId.set(r.staff.id, r.staff)
  const names = new Map([...byId.values()].map((p) => [p.id, p.full_name]))
  const reports = underRows
    .map(({ staff: _s, boss: _b, ...a }: UnderRow & { boss?: unknown }) => ({ file: byId.get(a.staff_id), assignment: a as Assignment }))
    .filter((r): r is { file: StaffFile; assignment: Assignment } => !!r.file)
    .sort((a, b) => a.file.full_name.localeCompare(b.file.full_name, 'ar'))
  return { file: f, assignments, reports, names, account: account ?? null }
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
