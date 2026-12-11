import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { prospectionBoardDict } from '@/lib/i18n/prospection-board'
import {
  BOARD_COLUMNS,
  DAILY_VISITS,
  PER_COLUMN,
  buildBoard,
  columnOf,
  figuresOf,
  inGroup,
  isAccount,
  isBoardGroup,
  isCommercialOnly,
  isDue,
  isRange,
  isRefusal,
  isYes,
  rangeStart,
  teamLines,
  visitOrder,
  type BoardEvent,
  type BoardRow,
} from '@/lib/prospection-board'

/**
 * «Prospection» كيما مزاد (10/12/2026، Saif: «البروسبكسيون … مش ندخلوا شركات … مش يمشيولهم لي كوميرسيال»، ثمّ «نبدا»):
 * الشركات في أربعة أعمدة، العون يشوف متاعو و5 برك في «نزوروها»، المدير يشوف الكلّ وحصيلة الفريق.
 */

const read = (file: string) => readFileSync(file, 'utf8')
const TODAY = '2026-12-10' // خميس

let n = 0
const row = (over: Partial<BoardRow> = {}): BoardRow => {
  n += 1
  return {
    id: `id-${n}`,
    ref: `PRS-${String(n).padStart(4, '0')}`,
    company_name: `Société ${n}`,
    trade: null,
    phone: null,
    governorate_code: null,
    status: 'new',
    owner_id: null,
    next_step_on: null,
    postponed_until: null,
    stage_changed_at: null,
    created_at: `2026-11-${String(10 + (n % 18)).padStart(2, '0')}T08:00:00Z`,
    ...over,
  }
}
const ev = (over: Partial<BoardEvent>): BoardEvent => ({
  prospect_id: 'p1',
  kind: 'stage',
  stage_from: null,
  stage_to: null,
  created_by: null,
  created_at: `${TODAY}T09:00:00Z`,
  ...over,
})

describe('الأعمدة', () => {
  it('كلّ مرحلة في عمودها، والمأجّل والرافض مطويين', () => {
    expect(BOARD_COLUMNS).toEqual(['visit', 'visited', 'yes', 'account'])
    expect(['new', 'qualified'].map(columnOf)).toEqual(['visit', 'visit'])
    expect(['contacted', 'meeting'].map(columnOf)).toEqual(['visited', 'visited'])
    expect(['agreed', 'invited'].map(columnOf)).toEqual(['yes', 'yes'])
    expect(['review', 'active'].map(columnOf)).toEqual(['account', 'account'])
    expect(['postponed', 'refused', 'whatever'].map(columnOf)).toEqual(['closed', 'closed', 'closed'])
  })

  it('«مزوّدين» و«معماريين»', () => {
    expect(isBoardGroup('architects')).toBe(true)
    expect(isBoardGroup('x')).toBe(false)
    expect(inGroup('architecte', 'architects')).toBe(true)
    expect(inGroup('architecte', 'suppliers')).toBe(false)
    expect(inGroup('materiaux', 'suppliers')).toBe(true)
    expect(inGroup(null, 'all')).toBe(true)
  })
})

describe('«عاود ارجعلها» والترتيب', () => {
  it('الخطوة الجاية اليوم ولّا فاتت، والتأجيل اللي وفى', () => {
    expect(isDue({ status: 'new', next_step_on: TODAY, postponed_until: null }, TODAY)).toBe(true)
    expect(isDue({ status: 'contacted', next_step_on: '2026-12-01', postponed_until: null }, TODAY)).toBe(true)
    expect(isDue({ status: 'new', next_step_on: '2026-12-11', postponed_until: null }, TODAY)).toBe(false)
    expect(isDue({ status: 'review', next_step_on: '2026-12-01', postponed_until: null }, TODAY)).toBe(false)
    expect(isDue({ status: 'refused', next_step_on: '2026-12-01', postponed_until: null }, TODAY)).toBe(false)
    expect(isDue({ status: 'postponed', next_step_on: null, postponed_until: TODAY }, TODAY)).toBe(true)
    expect(isDue({ status: 'postponed', next_step_on: '2026-12-01', postponed_until: '2027-01-01' }, TODAY)).toBe(false)
  })

  it('«نزوروها»: اللي نهارها جا الأوّلين، من بعد الأقدم دخولاً', () => {
    const old = row({ created_at: '2026-10-01T00:00:00Z' })
    const due = row({ created_at: '2026-11-30T00:00:00Z', next_step_on: '2026-12-09' })
    const recent = row({ created_at: '2026-12-05T00:00:00Z' })
    expect(visitOrder([recent, old, due], TODAY).map((r) => r.id)).toEqual([due.id, old.id, recent.id])
  })
})

describe('اللوحة', () => {
  const rows = [
    ...Array.from({ length: 9 }, () => row({ status: 'new' })),
    row({ status: 'meeting' }),
    row({ status: 'agreed', stage_changed_at: '2026-12-01T00:00:00Z' }),
    row({ status: 'invited', stage_changed_at: '2026-12-09T00:00:00Z' }),
    row({ status: 'review' }),
    row({ status: 'postponed', postponed_until: '2026-12-01' }),
    row({ status: 'refused' }),
  ]

  it('العون التجاري يشوف 5 برك في «نزوروها»، والعدد الكامل يبقى في المجموع', () => {
    const b = buildBoard(rows, TODAY, DAILY_VISITS)
    expect(DAILY_VISITS).toBe(5)
    expect(b.columns.visit).toHaveLength(5)
    expect(b.totals).toEqual({ visit: 9, visited: 1, yes: 2, account: 1 })
    expect(b.closed).toHaveLength(2)
    expect(b.due).toBe(1)
  })

  it('المدير يشوف حتّى PER_COLUMN، و«قالت إيه» الأحدث فوق', () => {
    const b = buildBoard(rows, TODAY, PER_COLUMN)
    expect(b.columns.visit).toHaveLength(9)
    expect(b.columns.yes.map((r) => r.status)).toEqual(['invited', 'agreed'])
  })
})

describe('الأرقام', () => {
  it('«إيه»، «حساب»، «رفض»', () => {
    expect(isYes(ev({ stage_from: 'meeting', stage_to: 'agreed' }))).toBe(true)
    expect(isYes(ev({ stage_from: 'new', stage_to: 'review' }))).toBe(true)
    expect(isYes(ev({ stage_from: 'invited', stage_to: 'review' }))).toBe(false)
    expect(isYes(ev({ kind: 'visit', stage_to: 'agreed' }))).toBe(false)
    expect(isAccount(ev({ stage_to: 'review' }))).toBe(true)
    expect(isRefusal(ev({ stage_to: 'refused' }))).toBe(true)
  })

  it('زيارتين لنفس الشركة = زيارة وحدة، والعون يتحسبلو اللي كتبو هو', () => {
    const events = [
      ev({ kind: 'visit', prospect_id: 'a', created_by: 'u1' }),
      ev({ kind: 'visit', prospect_id: 'a', created_by: 'u1' }),
      ev({ kind: 'visit', prospect_id: 'b', created_by: 'u2' }),
      ev({ prospect_id: 'a', stage_from: 'new', stage_to: 'agreed', created_by: 'u1' }),
      ev({ prospect_id: 'b', stage_from: 'invited', stage_to: 'review' }),
    ]
    expect(figuresOf(events, null)).toEqual({ visits: 2, yes: 1, accounts: 1, refused: 0 })
    expect(figuresOf(events, new Set(['a']), 'u1')).toEqual({ visits: 1, yes: 1, accounts: 0, refused: 0 })
  })

  it('حصيلة الفريق: كلّ رقم لواحد برك، ومجموع الأسطر = المجموع', () => {
    const owners = new Map<string, string | null>([
      ['a', 'u1'],
      ['b', 'u2'],
      ['c', null],
    ])
    const events = [
      ev({ kind: 'visit', prospect_id: 'a', created_by: 'u1' }),
      ev({ kind: 'visit', prospect_id: 'c', created_by: 'u2' }),
      // «إيه» على بطاقة بلا مسؤول: للّي كتبها
      ev({ prospect_id: 'c', stage_from: 'new', stage_to: 'agreed', created_by: 'u2' }),
      // التسجيل من رابط الدعوة (ما يكتبوش حدّ): لصاحب البطاقة
      ev({ prospect_id: 'b', stage_from: 'invited', stage_to: 'review', created_by: null }),
      ev({ prospect_id: 'a', stage_from: 'meeting', stage_to: 'refused', created_by: 'u1' }),
    ]
    const lines = teamLines(events, owners)
    const byUser = Object.fromEntries(lines.map(({ userId, ...f }) => [userId, f]))
    expect(byUser).toEqual({
      u1: { visits: 1, yes: 0, accounts: 0, refused: 1 },
      u2: { visits: 1, yes: 1, accounts: 1, refused: 0 },
    })
    const total = figuresOf(events, null)
    for (const k of ['visits', 'yes', 'accounts', 'refused'] as const) expect(lines.reduce((s, l) => s + l[k], 0)).toBe(total[k])
  })

  it('اليوم، الجمعة (من الاثنين)، الشهر', () => {
    expect(isRange('week')).toBe(true)
    expect(isRange('year')).toBe(false)
    expect(rangeStart('day', TODAY)).toBe(TODAY)
    expect(rangeStart('week', TODAY)).toBe('2026-12-07')
    expect(rangeStart('week', '2026-12-07')).toBe('2026-12-07')
    expect(rangeStart('week', '2026-12-13')).toBe('2026-12-07')
    expect(rangeStart('month', TODAY)).toBe('2026-12-01')
  })
})

describe('شكون يشوف شنوّة', () => {
  it('حساب كلّ أدوارو «عون تجاري» يوصل للوحة بعد الدخول', () => {
    expect(isCommercialOnly(['agent_commercial'])).toBe(true)
    expect(isCommercialOnly(['agent_commercial', 'super_admin'])).toBe(false)
    expect(isCommercialOnly([])).toBe(false)
  })
})

describe('الكلام', () => {
  const keys = (o: unknown, at = ''): string[] =>
    o && typeof o === 'object' ? Object.entries(o).flatMap(([k, v]) => keys(v, `${at}${k}.`)) : [at]
  const strings = (o: unknown): string[] => (typeof o === 'string' ? [o] : o && typeof o === 'object' ? Object.values(o).flatMap(strings) : [])

  it('العربي والفرنسي عندهم نفس المفاتيح، وما فمّا حتّى رقم بفراغ عادي', () => {
    expect(keys(prospectionBoardDict('fr')).sort()).toEqual(keys(prospectionBoardDict('ar')).sort())
    for (const s of [...strings(prospectionBoardDict('ar')), ...strings(prospectionBoardDict('fr'))]) expect(s).not.toMatch(/\d \d{3}/)
  })
})

describe('التوصيل', () => {
  const PAGE = read('app/[locale]/admin/prospection/page.tsx')
  const BOARD = read('components/admin/prospection/ProspectionBoard.tsx')
  const QUERIES = read('lib/prospection-board-queries.ts')
  const AUTH = read('lib/actions/auth.ts')
  const TACHES = read('lib/actions/taches.ts')
  const T3 = read('app/[locale]/tache/commercial/page.tsx')
  const OWNERS = read('lib/prospect-queries.ts')
  const DOORS = read('lib/admin-doors.ts')

  it('الصفحة ترسم اللوحة بعد الصلاحية، والروابط القديمة (والرسائل) يمشيو للشركاء', () => {
    expect(PAGE).toContain('<ProspectionBoard')
    expect(PAGE.indexOf("requireStaff(locale, 'suppliers.read')")).toBeGreaterThan(-1)
    expect(PAGE.indexOf("requireStaff(locale, 'suppliers.read')")).toBeLessThan(PAGE.indexOf('redirect('))
    for (const k of ['statut', 'retard', 'ok', 'err']) expect(PAGE).toContain(`'${k}'`)
  })

  it('العون يشوف متاعو برك، والكارطة تحلّ باب الزيارة', () => {
    expect(BOARD).toContain("has('suppliers.followup')")
    expect(BOARD).toContain('DAILY_VISITS')
    expect(BOARD).toContain('/tache/commercial?p=')
    expect(QUERIES).toContain("eq('owner_id'")
  })

  it('العون التجاري يوصل للوحة بعد الدخول (كلمة السرّ والدخول السريع)', () => {
    expect(AUTH.match(/await staffStart\(data\.user\.id, locale\)/g)?.length).toBe(2)
    expect(QUERIES).toContain('/admin/prospection')
  })

  it('رسالة الواتساب فيها رابط الدعوة، والرمز يتصنع مرّة وحدة', () => {
    expect(TACHES).toContain("randomBytes(18).toString('base64url')")
    expect(TACHES).toContain('supplier_id ? null')
    expect(T3).toContain('/fournisseur/inscription?invitation=')
    expect(T3).toContain('x.msgSignup')
    expect(T3).toContain("session.permissions.has('suppliers.read')")
  })

  it('التوزيع يعطي حتّى للعون التجاري، والباب «الشركاء» يبقى على اللوحة متاعو', () => {
    expect(OWNERS).toContain("select('user_id, roles!inner(code)').eq('roles.code', 'agent_commercial')")
    expect(OWNERS).toContain("eq('task', 'commercial')")
    expect(DOORS).toMatch(/partners:\s*'\/fournisseurs'/)
  })
})
