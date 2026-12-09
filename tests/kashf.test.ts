import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { getDict } from '@/lib/i18n'
import {
  ACCOUNT_PERSON_NOTIFICATION_KINDS,
  CLIENT_PERSON_NOTIFICATION_KINDS,
  MONEY_PERSON_NOTIFICATION_KINDS,
  PARTNER_NOTIFICATION_KINDS,
  PARTNER_PERSON_NOTIFICATION_KINDS,
  SITE_PERSON_NOTIFICATION_KINDS,
  STAFF_NOTIFICATION_KINDS,
  notificationLine,
} from '@/lib/notifications'
import { cleanReference, floatStatement, isOfficeMethod, needsReference, workerStatement, workerWeek } from '@/lib/sites'

/**
 * «كشف الحساب» للمالية (30/11/2026، صاحب المشروع: «تختار الشخص والحضيرة وتاريخ «إلى غاية»، وتشوف تفاصيل الأيام والتسبقات
 * والدفعات. تنجّم تطبعه وتثبّت الخلاص الفعلي مع التاريخ والمرجع. نفس الدفعة ما تتسجّلش مرّتين» — وجوابو «الزوز»: خلاص
 * خدّام من المكتب، وتسوية عهدة الشيف).
 */

const read = (path: string) => readFileSync(path, 'utf8')
const SQL = read('supabase/migrations/20270301090000_kashf_hisab.sql')
const fnBody = (name: string) => SQL.slice(SQL.indexOf(`create or replace function ${name}(`), SQL.indexOf('end $$;', SQL.indexOf(`create or replace function ${name}(`)))
const ACTIONS = read('lib/actions/kashf.ts')
const action = (name: string) => ACTIONS.slice(ACTIONS.indexOf(`export async function ${name}(`), ACTIONS.indexOf('\n}\n', ACTIONS.indexOf(`export async function ${name}(`)))
const PAGE = read('app/[locale]/admin/kashf/page.tsx')
const QUERIES = read('lib/site-day-queries.ts')

describe('الحساب', () => {
  const lines = [
    { report_date: '2026-11-24', quantity: 1, amount: 60 },
    { report_date: '2026-11-30', quantity: 1, amount: 65 },
    { report_date: '2026-12-02', quantity: 1, amount: 65 },
  ]
  const pays = [
    { kind: 'advance' as const, amount: 20, week_end: '2026-12-05', paid_on: '2026-11-30', cancelled: false },
    { kind: 'pay' as const, amount: 60, week_end: '2026-11-28', paid_on: '2026-11-28', cancelled: false },
    { kind: 'settle' as const, amount: 45, week_end: '2026-12-05', paid_on: '2026-12-01', cancelled: false },
    { kind: 'settle' as const, amount: 999, week_end: '2026-12-05', paid_on: '2026-12-01', cancelled: true },
  ]

  it('الخدّام إلى غاية نهار: كلّ ما خدم ناقص كلّ ما خذا، بتاريخ الفلوس؛ الملغى ما يتحسبش', () => {
    expect(workerStatement(lines, pays, '2026-12-01')).toEqual({ quantity: 2, earned: 125, advances: 20, paid: 60, settled: 45, balance: 0, pendingQuantity: 0, pending: 0 })
    expect(workerStatement(lines, pays, '2026-12-02').balance).toBe(65)
    expect(workerStatement(lines, pays, '2026-11-25')).toEqual({ quantity: 1, earned: 60, advances: 0, paid: 0, settled: 0, balance: 60, pendingQuantity: 0, pending: 0 })
  })

  it('خلاص المكتب ينقص من اللي يتسال نهار السبت', () => {
    const week = workerWeek(lines, pays, '2026-12-05')
    expect(week.settled).toBe(45)
    expect(week.due).toBe(65)
  })

  it('العهدة: تسلّم − رجّع − صرف − خلّص الخدّامة', () => {
    expect(floatStatement({ given: [500, 250], returned: [100], spent: [45, 315], paidWorkers: [47.5, 20] })).toEqual({ given: 750, returned: 100, spent: 360, paidWorkers: 67.5, inHand: 222.5 })
    expect(floatStatement({ given: [100], returned: [], spent: [130], paidWorkers: [] }).inHand).toBe(-30)
  })

  it('الطريقة والمرجع', () => {
    expect(isOfficeMethod('virement')).toBe(true)
    expect(isOfficeMethod('carte')).toBe(false)
    expect(needsReference('cheque')).toBe(true)
    expect(needsReference('especes')).toBe(false)
    expect(cleanReference('  VIR   0042 ')).toBe('VIR 0042')
  })
})

describe('القاعدة', () => {
  it('خلاص المكتب: طريقة ديما، التحويل والشيك بمرجع؛ العهدة بلا طريقة', () => {
    expect(SQL).toContain("add column if not exists source text not null default 'float' check (source in ('float', 'office'))")
    expect(SQL).toContain("add constraint site_worker_payments_kind_check check (kind in ('advance', 'pay', 'settle'))")
    expect(SQL).toContain("(source = 'float' and kind in ('advance', 'pay') and method is null)")
    expect(SQL).toContain("or (source = 'office' and kind = 'settle' and method is not null and (method = 'especes' or reference is not null))")
  })

  it('نفس المرجع ما يتسجّلش مرّتين (ما دام موش ملغى)', () => {
    expect(SQL).toContain('on site_worker_payments (method, lower(btrim(reference)))\n  where reference is not null and cancelled_at is null;')
    expect(SQL).toContain('on site_float_returns (method, lower(btrim(reference)))\n  where reference is not null and cancelled_at is null;')
    expect(action('recordOfficePaymentAction')).toContain("if (error?.code === '23505') redirect(back('err', 'reference_used'))")
    expect(action('recordFloatReturnAction')).toContain("if (error?.code === '23505') redirect(back('err', 'reference_used'))")
  })

  it('رجوع العهدة: ما يتمسحش (يتلغى بسبب)', () => {
    expect(SQL).toContain('create trigger site_float_returns_guard_trg before update or delete on site_float_returns\n  for each row execute function money_guard();')
    expect(SQL).toContain('alter table site_float_returns enable row level security;')
  })

  it('الأنواع الجديدة في القائمة، والقائمة كاملة', () => {
    const list = SQL.slice(SQL.indexOf('add constraint notifications_kind_check'), SQL.indexOf('));', SQL.indexOf('add constraint notifications_kind_check')))
    const all = [
      'request_status', 'account', 'details_request', 'rfq', 'quote_accepted', 'quote_declined', 'order_sent', 'client_offer', 'site_need_decided', 'story_mission', 'site_transport_decided', 'client_site_report',
      ...STAFF_NOTIFICATION_KINDS.filter((x) => x !== 'staff.consultation'), ...PARTNER_NOTIFICATION_KINDS, ...SITE_PERSON_NOTIFICATION_KINDS, ...MONEY_PERSON_NOTIFICATION_KINDS, ...PARTNER_PERSON_NOTIFICATION_KINDS, ...CLIENT_PERSON_NOTIFICATION_KINDS.filter((x) => x !== 'lead_replied'), ...ACCOUNT_PERSON_NOTIFICATION_KINDS,
    ]
    for (const k of all) expect(list, k).toContain(`'${k}'`)
  })

  it('المكتب خلّص ← اللي يخلّصو الخدّامة في الحضيرة (موش اللي سجّل)؛ رجوع ← صاحب العهدة', () => {
    const office = fnBody('on_site_worker_paid_office')
    expect(office).toContain("if new.source <> 'office' then")
    expect(office).toContain("e.permission_code = 'sites.pay'")
    expect(office).toContain('and m.user_id is distinct from new.paid_by;')
    expect(fnBody('on_site_float_returned')).toContain('if new.created_by is distinct from new.user_id then')
  })
})

describe('العهدة: خلاص المكتب ما يخرجش منها، والرجوع ينقص منها', () => {
  it('getFloats', () => {
    const floats = QUERIES.slice(QUERIES.indexOf('export async function getFloats('), QUERIES.indexOf('\n}\n', QUERIES.indexOf('export async function getFloats(')))
    expect(floats).toContain(".eq('source', 'float')")
    expect(floats).toContain(".from('site_float_returns').select('amount, user_id')")
    // 09/12 (جولة الفلوس): الرجوع يمشي وحدو لـfloatState وينقص من الباقي، موش من «تسلّم»
    expect(floats).toContain('returns.filter((r) => r.user_id === user).map((r) => r.amount)')
  })
})

describe('العمليات', () => {
  it('خلاص المكتب: المالية (expenses.pay)، موش أكثر من الباقي، مرجع للتحويل والشيك، ما يخرجش من العهدة', () => {
    const a = action('recordOfficePaymentAction')
    expect(a).toContain("requireStaff(locale, 'expenses.pay')")
    expect(a).toContain("if (needsReference(method) && reference.length < 2) redirect(back('err', 'reference_required'))")
    // التسبقة من المكتب بلا سقف؛ الخلاص موش أكثر من الباقي (05/12/2026)
    expect(a).toContain("const kind = str(form, 'kind') === 'advance' ? 'advance' : 'settle'")
    expect(a).toContain("if (kind === 'settle' && amount > balance) redirect(back('err', 'worker_pay_over'))")
    expect(a).toContain("kind,\n      source: 'office',")
    expect(a).toContain("redirect(back('ok', kind === 'advance' ? 'office_advanced' : 'office_paid'))")
    expect(a).toContain('if (!DATE.test(paidOn) || paidOn > today)')
  })

  it('رجوع العهدة: اللي يعطي العهدة (expenses.advance)، موش أكثر من اللي عندو', () => {
    const a = action('recordFloatReturnAction')
    expect(a).toContain("requireStaff(locale, 'expenses.advance')")
    expect(a).toContain("if (amount > left) redirect(back('err', 'float_return_over'))")
  })

  it('إلغاء الرجوع: سبب، ما يتمسحش', () => {
    const a = action('cancelFloatReturnAction')
    expect(a).toContain("requireStaff(locale, 'expenses.cancel')")
    expect(a).not.toContain('.delete(')
  })
})

describe('الشاشة', () => {
  it('الكشف: يقرا budgets.read، يتطبع بلا النماذج، وكلّ مبلغ بحروفو', () => {
    expect(PAGE).toContain("await requireStaff(locale, 'budgets.read')")
    expect(PAGE).toContain('<PrintButton')
    expect(PAGE).toContain('className="print-doc')
    // compact (08/12/2026): the two forms open in a sheet (a <dialog>: never printed); their hint is the sheet's first line
    expect(PAGE).toContain('<Sheet id={PAY_SHEET} title={k.payTitle}')
    expect(PAGE).toContain('<Sheet id={RETURN_SHEET} title={k.returnTitle}')
    expect(PAGE).toContain('{k.payHint}</p>')
    expect(PAGE).toContain('{k.returnHint}</p>')
    expect(PAGE.match(/formatMoney\(/g)?.length).toBe(PAGE.match(/<AmountWords /g)?.length)
  })

  it('«إلى غاية» ما يفوتش اليوم', () => {
    expect(PAGE).toContain('const until = sp.jusqua && DATE.test(sp.jusqua) && sp.jusqua <= today ? sp.jusqua : today')
  })

  it('في المينو تحت «الإنجاز»، ومن شاشة الخدّام', () => {
    expect((read('app/[locale]/admin/layout.tsx') + read('lib/admin-nav.ts'))).toContain("if (has('budgets.read')) items.push({ href: `${base}/kashf`, label: t.nav.statement, icon: 'file', group: g.works })")
    expect(read('app/[locale]/admin/chantiers/[id]/khlas/[wid]/page.tsx')).toContain('/admin/kashf?chantier=${id}&personne=w:${wid}')
  })
})

describe('الإشعار بلغة القارئ', () => {
  const t = getDict('ar')
  const base = { id: 1, request_id: null, read_at: null, created_at: '2026-11-30T10:00:00Z' }

  it('المكتب خلّص: الاسم والمبلغ والحضيرة', () => {
    const line = notificationLine({ ...base, kind: 'site_worker_paid_office', payload: { ref: 'KHL-00003', site: 'دار المنزه', name: 'منير', amount: 45 }, link: '/admin/chantiers/x/khlas/y' }, t, 'ar')
    expect(line.text).toContain('منير')
    expect(line.text).toContain('45')
    expect(line.text).toContain('دار المنزه')
  })
})
