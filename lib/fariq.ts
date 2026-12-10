import { ltr } from '@/lib/format'

/**
 * «فريق اللّبنة» — المرحلة الأولى: ملفّ الموظّف (10/12/2026، Saif: «نبدا بالمرحلة الأولى، ملفّ الموظّف»).
 * القواعد الخالصة (بلا قاعدة ولا جلسة): الحدود، التواريخ، من هو في الخدمة نهار معيّن، وشجرة الهيكل.
 * الجداول والدوال في supabase/migrations/20270416113700_fariq_malaf.sql.
 */

export const FARIQ_LIMITS = {
  name: 120,
  note: 500,
  reason: 300,
  title: 120,
  duties: 2000,
  skills: 1000,
  criteria: 1500,
  department: 80,
  experience: 40,
} as const

export const STAFF_STATUSES = ['active', 'left'] as const
export type StaffStatus = (typeof STAFF_STATUSES)[number]
export const isStaffStatus = (v: string): v is StaffStatus => (STAFF_STATUSES as readonly string[]).includes(v)

/** start: مباشرة (أوّل مرّة ولّا رجوع) · position: منصب جديد · manager: مسؤول جديد */
export const ASSIGNMENT_KINDS = ['start', 'position', 'manager'] as const
export type AssignmentKind = (typeof ASSIGNMENT_KINDS)[number]
export const isAssignmentKind = (v: string): v is AssignmentKind => (ASSIGNMENT_KINDS as readonly string[]).includes(v)

/** تاريخ «YYYY-MM-DD» صحيح (نهار موجود في الرزنامة) */
export function isIsoDay(v: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false
  const d = new Date(`${v}T12:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v
}

/** تاريخ مقبول في ملفّ: بين 1990 وعامين بعد اليوم (تاريخ مباشرة يتكتب قبل النهار) */
export function isFileDay(v: string, today: string): boolean {
  if (!isIsoDay(v) || v < '1990-01-01') return false
  const limit = `${Number(today.slice(0, 4)) + 2}${today.slice(4)}`
  return v <= limit
}

/** «01/06/2026» من «2026-06-01» — بلا منطقة زمنية (نهار، موش وقت) */
export function dayText(day: string | null | undefined): string {
  if (!day || !isIsoDay(day.slice(0, 10))) return '—'
  return ltr(`${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(0, 4)}`)
}

/** التعيين يغطّي النهار هذا؟ (البداية والنهاية محسوبين) */
export function coversDay(a: { starts_on: string; ends_on: string | null }, day: string): boolean {
  return a.starts_on <= day && (a.ends_on === null || a.ends_on >= day)
}

type Dated = { staff_id: string; starts_on: string; ends_on: string | null }

/** التعيين الحالي لكلّ ملفّ: المفتوح، ولّا (للّي خرج) الأخير */
export function currentOf<A extends Dated>(assignments: readonly A[]): Map<string, A> {
  const out = new Map<string, A>()
  for (const a of assignments) {
    const now = out.get(a.staff_id)
    if (!now || (now.ends_on !== null && (a.ends_on === null || a.starts_on > now.starts_on))) out.set(a.staff_id, a)
  }
  return out
}

/** أوّل نهار مباشرة لكلّ ملفّ */
export function firstDayOf(assignments: readonly Dated[]): Map<string, string> {
  const out = new Map<string, string>()
  for (const a of assignments) {
    const d = out.get(a.staff_id)
    if (!d || a.starts_on < d) out.set(a.staff_id, a.starts_on)
  }
  return out
}

/** شكون في الخدمة نهار معيّن، بتعيينو النهار هذاك (الهيكل) */
export function onDay<F extends { id: string }, A extends Dated>(files: readonly F[], assignments: readonly A[], day: string): { file: F; assignment: A }[] {
  const byId = new Map(files.map((f) => [f.id, f]))
  const out: { file: F; assignment: A }[] = []
  for (const a of assignments) {
    if (!coversDay(a, day)) continue
    const file = byId.get(a.staff_id)
    if (file) out.push({ file, assignment: a })
  }
  return out
}

/** سطر لكلّ مهمّة / مهارة / معيار: بلا الفارغين وبلا العلامات في أوّل السطر («- » «• » «1. ») */
export function linesOf(text: string | null | undefined): string[] {
  if (!text) return []
  return text
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*(?:[-•*·]|\d{1,2}[.)-])\s*/, '').trim())
    .filter((l) => l.length > 0)
}

/** نصّ متعدّد الأسطر كما يتحفظ: الأسطر منظّفة، بلا فراغات زايدة، مقصوص على الحدّ */
export function cleanLines(text: string, max: number): string | null {
  const out = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .join('\n')
    .slice(0, max)
  return out.length > 0 ? out : null
}

export type OrgNode<T> = { item: T; children: OrgNode<T>[] }

/**
 * شجرة الهيكل نهار معيّن: كلّ واحد تحت مسؤولو كان مسؤولو في الخدمة النهار هذاك، وإلّا في الأعلى.
 * دورة (ما تصيرش: القاعدة ترفضها) ما تطيّحش: اللي يتعاود يتنحّى. الترتيب بالاسم.
 */
export function orgTree<T extends { staffId: string; managerId: string | null; name: string }>(items: readonly T[]): OrgNode<T>[] {
  const byId = new Map(items.map((i) => [i.staffId, i]))
  const kids = new Map<string, T[]>()
  const roots: T[] = []
  for (const i of items) {
    if (i.managerId && i.managerId !== i.staffId && byId.has(i.managerId)) {
      const list = kids.get(i.managerId) ?? []
      list.push(i)
      kids.set(i.managerId, list)
    } else roots.push(i)
  }
  const byName = (a: T, b: T) => a.name.localeCompare(b.name, 'ar')
  const seen = new Set<string>()
  const build = (i: T): OrgNode<T> => {
    seen.add(i.staffId)
    const children = (kids.get(i.staffId) ?? []).filter((c) => !seen.has(c.staffId)).sort(byName).map(build)
    return { item: i, children }
  }
  const tree = roots.sort(byName).map(build)
  // من بقى (دورة كاملة بلا جذر): يطلعو في الأعلى باش ما يضيع حتّى واحد
  for (const i of [...items].sort(byName)) if (!seen.has(i.staffId)) tree.push(build(i))
  return tree
}

/** عدد الناس في الشجرة (للعنوان) */
export function treeSize<T>(nodes: readonly OrgNode<T>[]): number {
  return nodes.reduce((n, x) => n + 1 + treeSize(x.children), 0)
}

/** رسالة القاعدة (raise exception 'staff: …') ← رمز الخطأ في الصفحة */
export function staffErrorCode(message: string | undefined | null): string {
  const m = message ?? ''
  if (m.includes('manager loop')) return 'staff_loop'
  if (m.includes('nothing changed')) return 'staff_same'
  if (m.includes('starts before') || m.includes('leaves before')) return 'staff_date_order'
  if (m.includes('position not found')) return 'staff_position'
  if (m.includes('manager not found')) return 'staff_manager'
  if (m.includes('staff_files_phone_idx')) return 'staff_phone_taken'
  if (m.includes('staff_files_user_id_key')) return 'staff_account_taken'
  if (m.includes('staff_departments_name_idx')) return 'staff_department_taken'
  if (m.includes('file not found')) return 'not_found'
  return 'generic'
}
