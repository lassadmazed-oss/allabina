import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  coversDay,
  cleanLines,
  currentOf,
  dayText,
  firstDayOf,
  isAssignmentKind,
  isFileDay,
  isIsoDay,
  isStaffStatus,
  linesOf,
  onDay,
  orgTree,
  staffErrorCode,
  treeSize,
} from '@/lib/fariq'
import { fariqDict } from '@/lib/i18n/fariq'
import { normalizeGrant, PERMISSIONS, ROLE_MATRIX } from '@/lib/rbac'
import { RIGHTS_GROUPS, TEAM_SECTIONS } from '@/lib/rights'

/**
 * «فريق اللّبنة» — المرحلة الأولى: ملفّ الموظّف (10/12/2026، Saif: «نبدا بالمرحلة الأولى، ملفّ الموظّف»).
 */

const read = (path: string) => readFileSync(path, 'utf8')
const SQL = read('supabase/migrations/20270416113700_fariq_malaf.sql')
const fnBody = (name: string) => {
  const start = SQL.indexOf(`create or replace function ${name}(`)
  return SQL.slice(start, SQL.indexOf('$$;', start + 40))
}
const ACTIONS = read('lib/actions/fariq.ts')
const action = (name: string) => ACTIONS.slice(ACTIONS.indexOf(`export async function ${name}(`), ACTIONS.indexOf('\n}\n', ACTIONS.indexOf(`export async function ${name}(`)))
const LRI = '⁦'
const PDI = '⁩'

describe('التواريخ', () => {
  it('isIsoDay: نهار موجود في الرزنامة برك', () => {
    expect(isIsoDay('2026-12-10')).toBe(true)
    expect(isIsoDay('2028-02-29')).toBe(true)
    expect(isIsoDay('2026-02-29')).toBe(false)
    expect(isIsoDay('2026-13-01')).toBe(false)
    expect(isIsoDay('10/12/2026')).toBe(false)
    expect(isIsoDay('')).toBe(false)
  })

  it('isFileDay: من 1990 لعامين بعد اليوم', () => {
    expect(isFileDay('1990-01-01', '2026-12-10')).toBe(true)
    expect(isFileDay('1989-12-31', '2026-12-10')).toBe(false)
    expect(isFileDay('2028-12-10', '2026-12-10')).toBe(true)
    expect(isFileDay('2028-12-11', '2026-12-10')).toBe(false)
    expect(isFileDay('2026-02-30', '2026-12-10')).toBe(false)
  })

  it('dayText: «يوم/شهر/عام» معزول من اليمين لليسار، وشرطة كي ما فمّاش', () => {
    expect(dayText('2026-06-01')).toBe(`${LRI}01/06/2026${PDI}`)
    expect(dayText('2026-06-01T23:00:00Z')).toBe(`${LRI}01/06/2026${PDI}`)
    expect(dayText(null)).toBe('—')
    expect(dayText('n/a')).toBe('—')
  })

  it('coversDay: البداية والنهاية محسوبين، والمفتوح يغطّي كلّ ما بعدو', () => {
    const closed = { starts_on: '2026-01-05', ends_on: '2026-05-31' }
    expect(coversDay(closed, '2026-01-05')).toBe(true)
    expect(coversDay(closed, '2026-05-31')).toBe(true)
    expect(coversDay(closed, '2026-06-01')).toBe(false)
    expect(coversDay(closed, '2026-01-04')).toBe(false)
    expect(coversDay({ starts_on: '2026-06-01', ends_on: null }, '2030-01-01')).toBe(true)
  })

  it('الحالات وأنواع التبديل', () => {
    expect(isStaffStatus('active') && isStaffStatus('left')).toBe(true)
    expect(isStaffStatus('fired')).toBe(false)
    expect(['start', 'position', 'manager'].every(isAssignmentKind)).toBe(true)
    expect(isAssignmentKind('promotion')).toBe(false)
  })
})

describe('التاريخ والهيكل', () => {
  const A = [
    { id: 'a1', staff_id: 'ali', starts_on: '2026-01-05', ends_on: '2026-05-31' },
    { id: 'a2', staff_id: 'ali', starts_on: '2026-06-01', ends_on: null },
    { id: 's1', staff_id: 'sami', starts_on: '2026-03-01', ends_on: '2026-11-30' },
    { id: 'n1', staff_id: 'nour', starts_on: '2026-02-01', ends_on: '2026-04-30' },
    { id: 'n2', staff_id: 'nour', starts_on: '2026-05-01', ends_on: '2026-09-30' },
  ]

  it('currentOf: المفتوح، ولّا للّي خرج آخر تعيين', () => {
    const cur = currentOf(A)
    expect(cur.get('ali')?.id).toBe('a2')
    expect(cur.get('sami')?.id).toBe('s1')
    expect(cur.get('nour')?.id).toBe('n2')
    // الترتيب ما يأثّرش
    expect(currentOf([...A].reverse()).get('nour')?.id).toBe('n2')
    expect(currentOf([...A].reverse()).get('ali')?.id).toBe('a2')
  })

  it('firstDayOf: أوّل نهار مباشرة', () => {
    const first = firstDayOf([...A].reverse())
    expect(first.get('ali')).toBe('2026-01-05')
    expect(first.get('nour')).toBe('2026-02-01')
  })

  it('onDay: شكون في الخدمة نهار معيّن بتعيينو النهار هذاك', () => {
    const files = [{ id: 'ali' }, { id: 'sami' }, { id: 'nour' }]
    const day = (d: string) => onDay(files, A, d).map((x) => `${x.file.id}:${x.assignment.id}`).sort()
    expect(day('2026-04-15')).toEqual(['ali:a1', 'nour:n1', 'sami:s1'])
    expect(day('2026-06-01')).toEqual(['ali:a2', 'nour:n2', 'sami:s1'])
    expect(day('2026-12-01')).toEqual(['ali:a2'])
    expect(day('2025-12-31')).toEqual([])
    // تعيين بلا ملفّ ما يطلعش
    expect(onDay([{ id: 'ali' }], A, '2026-04-15').map((x) => x.file.id)).toEqual(['ali'])
  })

  const item = (staffId: string, managerId: string | null, name: string) => ({ staffId, managerId, name })

  it('orgTree: كلّ واحد تحت مسؤولو، مرتّبين بالاسم', () => {
    const tree = orgTree([item('b', 'a', 'بشير'), item('a', null, 'أحمد'), item('c', 'a', 'آمنة'), item('d', 'b', 'درّة')])
    expect(tree.map((n) => n.item.staffId)).toEqual(['a'])
    expect(tree[0].children.map((n) => n.item.staffId)).toEqual(['c', 'b'])
    expect(tree[0].children[1].children.map((n) => n.item.staffId)).toEqual(['d'])
    expect(treeSize(tree)).toBe(4)
  })

  it('orgTree: مسؤول موش في الخدمة النهار هذاك ولّا هو نفسو ← في الأعلى', () => {
    const tree = orgTree([item('a', 'gone', 'أحمد'), item('b', 'b', 'بشير')])
    expect(tree.map((n) => n.item.staffId).sort()).toEqual(['a', 'b'])
    expect(treeSize(tree)).toBe(2)
  })

  it('orgTree: دورة (ما تصيرش) ما تطيّحش وما يضيع حتّى واحد', () => {
    const tree = orgTree([item('a', 'b', 'أحمد'), item('b', 'c', 'بشير'), item('c', 'a', 'جميلة'), item('z', null, 'زياد')])
    expect(treeSize(tree)).toBe(4)
    const ids: string[] = []
    const walk = (ns: typeof tree) => ns.forEach((n) => (ids.push(n.item.staffId), walk(n.children)))
    walk(tree)
    expect(ids.sort()).toEqual(['a', 'b', 'c', 'z'])
  })
})

describe('النصوص', () => {
  it('linesOf: سطر لكلّ مهمّة بلا العلامات وبلا الفارغين', () => {
    expect(linesOf('- يزور الشركات\n\n• يسجّل الباك\r\n1. يبرمج المتابعة\n  2) يكتب التقرير  ')).toEqual(['يزور الشركات', 'يسجّل الباك', 'يبرمج المتابعة', 'يكتب التقرير'])
    expect(linesOf(null)).toEqual([])
    expect(linesOf('   ')).toEqual([])
  })

  it('cleanLines: منظّف ومقصوص، وفارغ ← null', () => {
    expect(cleanLines('  أ  \n\n ب \r\n', 100)).toBe('أ\nب')
    expect(cleanLines('abcdef', 3)).toBe('abc')
    expect(cleanLines(' \n ', 100)).toBeNull()
  })

  it('staffErrorCode: رسالة القاعدة ← رمز الصفحة', () => {
    expect(staffErrorCode('staff: manager loop')).toBe('staff_loop')
    expect(staffErrorCode('staff: nothing changed')).toBe('staff_same')
    expect(staffErrorCode('staff: starts before the current assignment')).toBe('staff_date_order')
    expect(staffErrorCode('staff: leaves before the current assignment')).toBe('staff_date_order')
    expect(staffErrorCode('staff: position not found')).toBe('staff_position')
    expect(staffErrorCode('staff: manager not found')).toBe('staff_manager')
    expect(staffErrorCode('duplicate key value violates unique constraint "staff_files_phone_idx"')).toBe('staff_phone_taken')
    expect(staffErrorCode('duplicate key value violates unique constraint "staff_files_user_id_key"')).toBe('staff_account_taken')
    expect(staffErrorCode('duplicate key value violates unique constraint "staff_departments_name_idx"')).toBe('staff_department_taken')
    expect(staffErrorCode('staff: file not found')).toBe('not_found')
    expect(staffErrorCode(undefined)).toBe('generic')
  })

  it('كلّ رمز خطأ عندو رسالة بالعربي وبالفرنسي', () => {
    for (const code of ['staff_loop', 'staff_same', 'staff_date_order', 'staff_position', 'staff_manager', 'staff_phone_taken', 'staff_account_taken', 'staff_department_taken']) {
      expect(fariqDict('ar').err, code).toHaveProperty(code)
      expect(fariqDict('fr').err, code).toHaveProperty(code)
    }
  })

  it('القاموس: نفس المفاتيح بالعربي وبالفرنسي، وحتّى نصّ فارغ', () => {
    const keys = (o: unknown, at = ''): string[] =>
      o && typeof o === 'object' ? Object.entries(o).flatMap(([k, v]) => keys(v, at ? `${at}.${k}` : k)) : [at]
    const ar = fariqDict('ar')
    const fr = fariqDict('fr')
    expect(keys(fr).sort()).toEqual(keys(ar).sort())
    const values = (o: unknown): unknown[] => (o && typeof o === 'object' ? Object.values(o).flatMap(values) : [o])
    for (const v of [...values(ar), ...values(fr)]) if (typeof v === 'string') expect(v.trim().length).toBeGreaterThan(0)
  })

  it('الأرقام ما تتقلبش: حتّى فراغ عادي بين رقمين في القاموس', () => {
    const src = read('lib/i18n/fariq.ts')
    expect(src).not.toMatch(/\d \d/)
  })
})

describe('العلامات', () => {
  it('staff.read / staff.manage: المدير العامّ والإدارة، والتعديل يعطي القراءة', () => {
    expect(PERMISSIONS).toContain('staff.read')
    expect(PERMISSIONS).toContain('staff.manage')
    for (const role of ['super_admin', 'admin'] as const) {
      expect(ROLE_MATRIX[role]).toContain('staff.read')
      expect(ROLE_MATRIX[role]).toContain('staff.manage')
      expect(SQL).toContain(`('${role}', 'staff.read')`)
      expect(SQL).toContain(`('${role}', 'staff.manage')`)
    }
    for (const role of ['resp_financier', 'agent_commercial', 'chef_chantier', 'citoyen'] as const) {
      expect(ROLE_MATRIX[role]).not.toContain('staff.manage')
    }
    expect(normalizeGrant('resp_financier', ['staff.manage'])).toEqual(['staff.read', 'staff.manage'])
  })

  it('تتعطى لشخص من «ملفّات الفريق» في الصلاحيات', () => {
    expect(RIGHTS_GROUPS.find((g) => g.key === 'team')?.codes).toEqual(['staff.read', 'staff.manage'])
    expect(TEAM_SECTIONS.find((s) => s.key === 'staff')?.codes).toEqual(['staff.read', 'staff.manage'])
  })
})

describe('القاعدة', () => {
  it('الجداول الأربعة مقفولة (RLS) والتعيين الحالي واحد برك', () => {
    for (const t of ['staff_departments', 'staff_positions', 'staff_files', 'staff_assignments']) {
      expect(SQL).toContain(`alter table ${t} enable row level security;`)
    }
    expect(SQL).toContain('create unique index if not exists staff_assignments_open_idx on staff_assignments (staff_id) where ends_on is null;')
    expect(SQL).toContain("check ((status = 'left') = (left_on is not null))")
  })

  it('التاريخ ما يتمسحش (كان المسح النهائي) وشكون/من وقتاش ما يتبدّلوش', () => {
    const guard = fnBody('staff_assignments_guard')
    expect(guard).toContain("if coalesce(current_setting('labina.purge', true), '') = 'on' then\n      return old;")
    expect(guard).toContain("raise exception 'staff_assignments: history is kept';")
    expect(guard).toContain('new.staff_id is distinct from old.staff_id or new.starts_on is distinct from old.starts_on')
    expect(SQL).toContain('create trigger staff_assignments_guard before update or delete on staff_assignments')
  })

  it('التعيين: يرفض الدورة وما تبدّل شيء، يسكّر القديم نهار قبل، ونفس النهار تصحيح', () => {
    const assign = fnBody('staff_assign')
    expect(assign).toContain('staff_manager_loops(p_staff, p_manager, p_starts_on)')
    expect(assign).toContain("raise exception 'staff: manager loop'")
    expect(assign).toContain("raise exception 'staff: nothing changed'")
    expect(assign).toContain('p_starts_on - 1')
    expect(fnBody('staff_open')).toContain("'start'")
  })

  it('الخروج يسكّر التعيين المفتوح ويحفظ السبب وحدو', () => {
    const leave = fnBody('staff_leave')
    expect(leave).toContain('ends_on = p_left_on')
    expect(leave).toContain('left_reason')
  })
})

describe('الصفحات والأفعال', () => {
  it('كلّ فعل يطلب staff.manage', () => {
    for (const name of ['openStaffFileAction', 'assignStaffAction', 'saveStaffFileAction', 'leaveStaffAction', 'savePositionAction', 'saveDepartmentAction']) {
      expect(action(name), name).toContain("await requireStaff(locale, 'staff.manage')")
    }
  })

  it('صفحات الإدارة تطلب staff.read، و«ملفّي» لكلّ واحد من الفريق', () => {
    for (const page of ['page.tsx', '[id]/page.tsx', 'fonctions/page.tsx', 'organigramme/page.tsx']) {
      expect(read(`app/[locale]/admin/equipe/${page}`), page).toContain("requireStaff(locale, 'staff.read')")
    }
    const mine = read('app/[locale]/admin/compte/dossier/page.tsx')
    expect(mine).toContain('requireStaff(locale)')
    expect(mine).not.toContain('staff.manage')
  })

  it('في القائمة تحت الإعدادات، والرابط «ملفّي» في «حسابي»', () => {
    expect(read('lib/admin-nav.ts')).toContain("if (has('staff.read')) items.push({ href: `${base}/equipe`")
    expect(read('lib/admin-doors.ts')).toMatch(/\bequipe: '/)
    expect(read('app/[locale]/admin/compte/page.tsx')).toContain('/admin/compte/dossier')
  })

  it('ما فمّاش loading.tsx في ملفّات الفريق (يرجّع 404 كأنّو 200)', () => {
    for (const dir of ['', '[id]/', 'fonctions/', 'organigramme/']) {
      expect(existsSync(`app/[locale]/admin/equipe/${dir}loading.tsx`), dir).toBe(false)
    }
  })
})
