import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { getDict } from '@/lib/i18n'
import { notificationLine } from '@/lib/notifications'
import { ATTENDANCE_CHOICES, ATTENDANCE_MAX, isCounted, payableOf, workerStatement, workerWeek } from '@/lib/sites'

/**
 * «حضور اليوم»، «كشف الفرقة» و«سجّل عملية في الكشف» (04/12/2026، صاحب المشروع: «عنده عهدة وعنده خدامة وش خلص وش مازال
 * لهم … انا ندخل خلصت هذا عطيتو 20,000 كونت، عندي اخر الجمعة حساب نكملو»، وجوابو: «بالمصادقة … يدخل كيف يكتبو الشيف»).
 */

const read = (path: string) => readFileSync(path, 'utf8')
const SITE_ACTIONS = read('lib/actions/sites.ts')
const WORKER_ACTIONS = read('lib/actions/site-workers.ts')
const fnOf = (source: string, name: string) => source.slice(source.indexOf(`export async function ${name}(`), source.indexOf('\n}\n', source.indexOf(`export async function ${name}(`)))
const SITE_DAY = read('components/SiteDay.tsx')
const PAY_PAGE = read('app/[locale]/admin/chantiers/[id]/khlas/page.tsx')
const WORKER_PAGE = read('app/[locale]/admin/chantiers/[id]/khlas/[wid]/page.tsx')
const KASHF_PAGE = read('app/[locale]/admin/kashf/page.tsx')
const QUERIES = read('lib/site-day-queries.ts')
const SQL = read('supabase/migrations/20270318090000_kashf_forqa.sql')

describe('بالمصادقة: النهار يبان في الحين، ويدخل في الفلوس بعد المصادقة', () => {
  // الأسبوع من الأحد 29/11 للسبت 05/12
  const lines = [
    { report_date: '2026-11-24', quantity: 1, amount: 60, status: 'validated' },
    { report_date: '2026-11-26', quantity: 1, amount: 60, status: 'submitted' },
    { report_date: '2026-11-30', quantity: 1, amount: 65, status: 'validated' },
    { report_date: '2026-12-01', quantity: 0.5, amount: 32.5, status: 'submitted' },
    { report_date: '2026-12-02', quantity: 1, amount: 65, status: 'draft' },
  ]
  const pay = (kind: 'advance' | 'pay' | 'settle', amount: number, week_end: string, paid_on = week_end) => ({ kind, amount, week_end, paid_on, cancelled: false })

  it('حالة التقرير: المصادق عليه برك يتحسب (والسطر القديم بلا حالة يتحسب)', () => {
    expect(isCounted({ report_date: '2026-12-01', quantity: 1, amount: 1, status: 'validated' })).toBe(true)
    expect(isCounted({ report_date: '2026-12-01', quantity: 1, amount: 1, status: 'submitted' })).toBe(false)
    expect(isCounted({ report_date: '2026-12-01', quantity: 1, amount: 1, status: 'draft' })).toBe(false)
    expect(isCounted({ report_date: '2026-12-01', quantity: 1, amount: 1 })).toBe(true)
  })

  it('الأسبوع: الأيّام والمستحقّ من المصادق عليه؛ اللي يستنّى يبان وحدو (حتّى من أسبوع قبل)', () => {
    const week = workerWeek(lines, [pay('pay', 60, '2026-11-28'), pay('advance', 20, '2026-12-05', '2026-12-01')], '2026-12-05')
    expect(week).toEqual({ quantity: 1, earned: 65, advances: 20, paid: 0, settled: 0, before: 0, due: 45, pendingQuantity: 2.5, pending: 157.5 })
    expect(payableOf(week)).toBe(45)
  })

  it('كي تتصادق الأيّام: تدخل في الحساب', () => {
    const all = lines.map((l) => ({ ...l, status: 'validated' }))
    const week = workerWeek(all, [pay('pay', 60, '2026-11-28'), pay('advance', 20, '2026-12-05', '2026-12-01')], '2026-12-05')
    expect(week.quantity).toBe(2.5)
    expect(week.before).toBe(60)
    expect(week.due).toBe(60 + 162.5 - 20)
    expect(week.pendingQuantity).toBe(0)
  })

  it('كشف الحساب إلى غاية نهار: نفس القاعدة', () => {
    const st = workerStatement(lines, [pay('settle', 20, '2026-12-05', '2026-12-01')], '2026-12-01')
    expect(st).toEqual({ quantity: 2, earned: 125, advances: 0, paid: 0, settled: 20, balance: 105, pendingQuantity: 1.5, pending: 92.5 })
  })

  it('الخلاص والكشف يحسبو بنفس الدوال (اللي تفرز المصادق عليه)', () => {
    expect(fnOf(WORKER_ACTIONS, 'payWorkerAction')).toContain('workerWeek(ledger.attendance, ledger.payments, saturday)')
    expect(fnOf(WORKER_ACTIONS, 'recordWorkerMoveAction')).toContain('workerStatement(ledger.attendance, ledger.payments, today).balance')
    expect(QUERIES).toContain("status: r?.status ?? 'draft'")
  })
})

describe('«حضور اليوم»: جدول بخدّامة الحضيرة الكلّ', () => {
  const save = fnOf(SITE_ACTIONS, 'saveCrewAction')

  it('نهار كامل، نصّ نهار، غايب', () => {
    expect([...ATTENDANCE_CHOICES]).toEqual([1, 0.5, 0])
    expect(ATTENDANCE_MAX).toBe(3)
    const a = getDict('ar').chantier.attendance
    expect([a.full, a.half, a.absent]).toEqual(['نهار كامل', 'نصّ نهار', 'غايب'])
  })

  it('العملية: خطوة الخدّامة في تقرير مسودّة، غايب ← يتنحّى، حاضر ← يتكتب ولّا يتبدّل، بأجرة القائمة', () => {
    expect(save).toContain("costsGate(session, locale, projectId, date, 'equipe')")
    expect(save).toContain("if (!w.active || w.unit !== 'jour') continue")
    expect(save).toContain('form.get(`att_${w.id}`)')
    expect(save).toContain(".delete().eq('id', line.id).eq('report_id', report.id)")
    expect(save).toContain(".update({ quantity }).eq('id', line.id).eq('report_id', report.id)")
    expect(save).toContain('unit_amount: w.day_rate > 0 ? w.day_rate : trade.amount')
    expect(save).toContain('worker_id: w.id')
    // الخدّام الجديد المكتوب في نفس النموذج ما يضيعش، و«كمّل» يعدّي
    expect(save).toContain('if (added) await addWorkerLine(form, session, locale, projectId, report, page)')
    expect(save).toContain('const target = thenNext(form) ? next : page')
  })

  it('الواجهة: جدول (العامل · حضور اليوم)، معبّي كيما آخر نهار، و«كمّل» يسجّل', () => {
    expect(SITE_DAY).toContain('<form action={saveCrewAction} id="worker-form"')
    expect(SITE_DAY).toContain('name={`att_${w.id}`} form="worker-form"')
    expect(SITE_DAY).toContain('<th className="ui-th">{a.worker}</th>')
    expect(SITE_DAY).toContain('<th className="ui-th">{a.today}</th>')
    expect(SITE_DAY).toContain('const prefill = lines.length === 0 && last ?')
    expect(SITE_DAY).toContain('id="attendance-save" type="submit" form="worker-form" formNoValidate')
    expect(SITE_DAY).toContain('id="crew-next" type="submit" form="worker-form" name="then" value="next" formNoValidate')
    expect(SITE_DAY).toContain('{a.rule}')
  })
})

describe('«كشف الفرقة» و«سجّل عملية في الكشف»', () => {
  const move = fnOf(WORKER_ACTIONS, 'recordWorkerMoveAction')

  it('جدول واحد: العامل، الأيام، المستحق، التسبقات، الخلاص المدفوع، الباقي — والمجموع', () => {
    const p = getDict('ar').chantier.pay
    expect([p.colWorker, p.colDays, p.colEarned, p.colAdvances, p.colPaid, p.colLeft]).toEqual(['العامل', 'الأيام', 'المستحق', 'التسبقات', 'الخلاص المدفوع', 'الباقي'])
    for (const col of ['colWorker', 'colDays', 'colEarned', 'colAdvances', 'colPaid', 'colLeft']) expect(PAY_PAGE).toContain(`<th className="ui-th">{p.${col}}</th>`)
    expect(PAY_PAGE).toContain('<table id="forqa-table"')
    expect(PAY_PAGE).toContain('<tfoot>')
    expect(PAY_PAGE).toContain('{cell(week.paid + week.settled)}')
    expect(PAY_PAGE).toContain('left: sum((r) => payableOf(r.week))')
    expect(PAY_PAGE).toContain('{p.pending}')
    expect(PAY_PAGE.match(/formatMoney\(/g)?.length).toBe(PAY_PAGE.match(/<AmountWords /g)?.length)
  })

  it('الحضائر شيبات فوق، والعهدة عند الفريق للمكتب', () => {
    expect(PAY_PAGE).toContain('<nav id="pay-sites" aria-label={p.sites}')
    expect(PAY_PAGE).toContain('href={`/${locale}/admin/chantiers/${x.id}/khlas`}')
    expect(QUERIES).toContain('export async function getPaySites(session: Session)')
    expect(QUERIES).toContain(".neq('status', 'archived').is('deleted_at', null)")
    expect(PAY_PAGE).toContain('const holders = canPay')
  })

  it('النموذج: الخدّام، النوع (تسبقة مصروفة / خلاص)، المبلغ — «ثبّت في الكشف»', () => {
    const p = getDict('ar').chantier.pay
    expect([p.kindAdvanceSpent, p.kindPayOut, p.record]).toEqual(['تسبقة مصروفة', 'خلاص', 'ثبّت في الكشف'])
    expect(PAY_PAGE).toContain('<form id="record-form" action={recordWorkerMoveAction}')
    expect(PAY_PAGE).toContain('<option value="advance">{p.kindAdvanceSpent}</option>')
    expect(PAY_PAGE).toContain('<option value="pay">{p.kindPayOut}</option>')
    expect(PAY_PAGE).toContain("const canOffice = session.permissions.has('expenses.pay') && open")
  })

  it('العملية: العهدة للشيف في الفريق، المكتب بصلاحيّة الخلاص؛ الخلاص موش أكثر من الباقي، مرّة في الأسبوع', () => {
    expect(move).toContain("requireStaff(locale, 'sites.work')")
    expect(move).toContain("if (office ? !session.permissions.has('expenses.pay') : !(access.pay && access.member)) redirect(back('err', 'forbidden'))")
    expect(move).toContain("if (week.paid > 0) redirect(back('err', 'worker_week_paid'))")
    expect(move).toContain("if (amount > payableOf(week)) redirect(back('err', 'worker_pay_over'))")
    expect(move).toContain("kind: office ? (kind === 'pay' ? 'settle' : 'advance') : kind")
    expect(move).toContain("source: office ? 'office' : 'float'")
    expect(move).toContain("if (method !== null && needsReference(method) && reference.length < 2) redirect(back('err', 'reference_required'))")
    expect(move).toContain('#forqa')
  })

  it('القاعدة: المكتب يعطي تسبقة زادة؛ العهدة بلا طريقة كيما ديما؛ والإشعار يحمل النوع', () => {
    expect(SQL).toContain("(source = 'float' and kind in ('advance', 'pay') and method is null)")
    expect(SQL).toContain("or (source = 'office' and kind in ('advance', 'settle') and method is not null and (method = 'especes' or reference is not null))")
    expect(SQL).toContain("'amount', new.amount, 'kind', new.kind)")
    // تسبقة المكتب ما تخرجش من عهدة حدّ
    const floats = QUERIES.slice(QUERIES.indexOf('export async function getFloats('), QUERIES.indexOf('\n}\n', QUERIES.indexOf('export async function getFloats(')))
    expect(floats).toContain(".eq('source', 'float')")
  })

  it('الإشعار: «المكتب عطى تسبقة لخدّام» ولّا «المكتب خلّص خدّام»', () => {
    const t = getDict('ar')
    const base = { id: 1, request_id: null, read_at: null, created_at: '2026-12-04T10:00:00Z', link: '/admin/chantiers/x/khlas/y' }
    const advance = notificationLine({ ...base, kind: 'site_worker_paid_office', payload: { ref: 'KHL-00009', site: 'دار المنزه', name: 'منير', amount: 20, kind: 'advance' } }, t, 'ar')
    expect(advance.text.startsWith('المكتب عطى تسبقة لخدّام: منير')).toBe(true)
    const settle = notificationLine({ ...base, kind: 'site_worker_paid_office', payload: { ref: 'KHL-00010', site: 'دار المنزه', name: 'منير', amount: 45, kind: 'settle' } }, t, 'ar')
    expect(settle.text.startsWith('المكتب خلّص خدّام: منير')).toBe(true)
  })

  it('الحضيرة في معلومات الخدّام، والأيّام اللي تستنّى في صفحتو وفي الكشف', () => {
    expect(WORKER_PAGE).toContain('<p id="worker-site"')
    expect(WORKER_PAGE).toContain('<p id="worker-pending"')
    expect(KASHF_PAGE).toContain('<p id="kashf-pending"')
  })
})
