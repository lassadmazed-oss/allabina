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
import { addDays, isSaturday, payableOf, recentSaturdays, weekEndOf, weekStartOf, workerWeek, type WorkerPaymentLine } from '@/lib/sites'

/**
 * خدّامة الحضيرة، الحضور، وخلاص السبت من العهدة (30/11/2026، صاحب المشروع: «الشيف هو اللي يزيد الخدامة»، «الشيف
 * يشوف أجرة الخدامة ويسجل الحضور»، «كلّ السبت … يخلّص الخدّام آخر الجمعة: الشيف من العهدة»، «الأجرة: الشيف يكتبها
 * كي يزيد الخدّام، والإدارة تنجّم تصلّحها»).
 */

const read = (path: string) => readFileSync(path, 'utf8')
const SQL = read('supabase/migrations/20270227090000_khlas_sebt.sql')
const fnBody = (name: string) => SQL.slice(SQL.indexOf(`create or replace function ${name}(`), SQL.indexOf('end $$;', SQL.indexOf(`create or replace function ${name}(`)))
const ACTIONS = read('lib/actions/site-workers.ts')
const action = (name: string) => ACTIONS.slice(ACTIONS.indexOf(`export async function ${name}(`), ACTIONS.indexOf('\n}\n', ACTIONS.indexOf(`export async function ${name}(`)))
const QUERIES = read('lib/site-day-queries.ts')
const PAY_PAGE = read('app/[locale]/admin/chantiers/[id]/khlas/page.tsx')
const WORKER_PAGE = read('app/[locale]/admin/chantiers/[id]/khlas/[wid]/page.tsx')
const SITE_ACTIONS = read('lib/actions/sites.ts')

describe('الأسبوع يتسكّر نهار السبت', () => {
  it('السبت اللي يسكّر الأسبوع: الاثنين ← السبت الجاي، السبت ← روحو، الأحد ← السبت اللي بعدو', () => {
    expect(weekEndOf('2026-11-30')).toBe('2026-12-05')
    expect(weekEndOf('2026-12-05')).toBe('2026-12-05')
    expect(weekEndOf('2026-12-06')).toBe('2026-12-12')
    expect(weekStartOf('2026-12-05')).toBe('2026-11-29')
    expect(isSaturday('2026-12-05')).toBe(true)
    expect(isSaturday('2026-12-04')).toBe(false)
    expect(isSaturday('05/12/2026')).toBe(false)
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(recentSaturdays('2026-11-30', 3)).toEqual(['2026-12-05', '2026-11-28', '2026-11-21'])
    // نفس الحساب في القاعدة
    expect(fnBody('site_week_end')).toContain('select p_day + ((6 - extract(isodow from p_day)::int + 7) % 7)')
  })
})

describe('حساب الخدّام للسبت', () => {
  const lines = [
    { report_date: '2026-11-24', quantity: 1, amount: 50 },
    { report_date: '2026-11-30', quantity: 1, amount: 50 },
    { report_date: '2026-12-01', quantity: 0.5, amount: 25 },
  ]
  const pay = (kind: 'advance' | 'pay', amount: number, week_end: string, cancelled = false): WorkerPaymentLine => ({ kind, amount, week_end, cancelled })

  it('الأسبوع: الأيّام، قدّاش استحقّ، التسبقة تتنقص، والقديم تخلّص', () => {
    const week = workerWeek(lines, [pay('pay', 50, '2026-11-28'), pay('advance', 20, '2026-12-05')], '2026-12-05')
    expect(week).toEqual({
      quantity: 1.5,
      earned: 75,
      advances: 20,
      paid: 0,
      settled: 0,
      before: 0,
      due: 55,
      pendingQuantity: 0,
      pending: 0,
    })
    expect(payableOf(week)).toBe(55)
  })

  it('تصحيح بعد الخلاص يتعدّى للأسبوع الجاي؛ الملغى ما يتحسبش', () => {
    const week = workerWeek(lines, [pay('pay', 40, '2026-11-28'), pay('pay', 10, '2026-11-28', true)], '2026-12-05')
    expect(week.before).toBe(10)
    expect(week.due).toBe(85)
  })

  it('خذا أكثر (تسبقة كبيرة): الباقي سالب، و«خلّص» ما يعطي شيء', () => {
    const week = workerWeek(lines, [pay('pay', 50, '2026-11-28'), pay('advance', 100, '2026-12-05')], '2026-12-05')
    expect(week.due).toBe(-25)
    expect(payableOf(week)).toBe(0)
  })

  it('تخلّص الأسبوع: الباقي صفر', () => {
    const week = workerWeek(lines, [pay('pay', 50, '2026-11-28'), pay('pay', 75, '2026-12-05')], '2026-12-05')
    expect(week.paid).toBe(75)
    expect(week.due).toBe(0)
  })
})

describe('القاعدة', () => {
  it('قائمة الخدّامة: اسم واحد في الحضيرة، أجرة من 0، وأوّل قائمة من التقارير القدم', () => {
    expect(SQL).toContain("name_key text generated always as (lower(regexp_replace(btrim(name), '\\s+', ' ', 'g'))) stored")
    expect(SQL).toContain('create unique index if not exists site_workers_name_idx on site_workers (project_id, name_key);')
    expect(SQL).toContain('day_rate numeric(14, 3) not null default 0 check (day_rate >= 0 and day_rate <= 100000)')
    expect(SQL).toContain('insert into site_workers (project_id, name, labor_category_id, unit, day_rate, created_by, created_at)')
    expect(SQL).toContain('on conflict (project_id, name_key) do nothing;')
    expect(SQL).toContain('alter table site_workers enable row level security;')
  })

  it('الحضور: سطر التقرير يتربط بالخدّام، مرّة وحدة في التقرير', () => {
    expect(SQL).toContain('alter table site_report_costs add column if not exists worker_id uuid references site_workers (id) on delete restrict;')
    expect(SQL).toContain('create unique index if not exists site_report_costs_worker_once on site_report_costs (report_id, worker_id) where worker_id is not null;')
  })

  it('الخلاص: نهار سبت، خلاص واحد في الأسبوع، ما يتمسحش (يتلغى بسبب)، والخدّام من نفس الحضيرة', () => {
    expect(SQL).toContain("kind text not null check (kind in ('advance', 'pay'))")
    expect(SQL).toContain('week_end date not null check (extract(isodow from week_end) = 6)')
    expect(SQL).toContain("create unique index if not exists site_worker_payments_week_once on site_worker_payments (worker_id, week_end) where kind = 'pay' and cancelled_at is null;")
    expect(SQL).toContain('for each row execute function money_guard();')
    expect(fnBody('site_worker_payments_check')).toContain("raise exception 'worker not on this site';")
  })

  it('الأنواع الجديدة في القائمة، والقائمة كاملة', () => {
    const list = SQL.slice(SQL.indexOf('add constraint notifications_kind_check'), SQL.indexOf('));', SQL.indexOf('add constraint notifications_kind_check')))
    const all = [
      'request_status',
      'account',
      'details_request',
      'rfq',
      'quote_accepted',
      'quote_declined',
      'order_sent',
      'client_offer',
      'site_need_decided',
      'story_mission',
      'site_transport_decided',
      'client_site_report',
      ...STAFF_NOTIFICATION_KINDS.filter((x) => x !== 'staff.consultation'),
      ...PARTNER_NOTIFICATION_KINDS,
      ...SITE_PERSON_NOTIFICATION_KINDS.filter((x) => x !== 'site_worker_paid_office' && x !== 'site_float_returned'),
      ...MONEY_PERSON_NOTIFICATION_KINDS,
      ...PARTNER_PERSON_NOTIFICATION_KINDS,
      ...CLIENT_PERSON_NOTIFICATION_KINDS.filter((x) => x !== 'lead_replied'),
      ...ACCOUNT_PERSON_NOTIFICATION_KINDS,
    ]
    for (const k of all) expect(list, k).toContain(`'${k}'`)
  })

  it('التنبيهات: الأجرة 0 ← الإدارة مرّة وحدة؛ الأجرة تبدّلت ← اللي يخلّصو (موش اللي بدّلها)', () => {
    const noRate = fnBody('on_site_worker_no_rate')
    expect(noRate).toContain("if new.kind <> 'labor' or new.worker_id is null or new.unit_amount > 0 then")
    expect(noRate).toContain("n.kind = 'staff.site_worker_no_rate' and n.read_at is null and n.payload->>'worker' = w.id::text")
    const rate = fnBody('on_site_worker_rate')
    expect(rate).toContain("e.permission_code = 'sites.pay'")
    expect(rate).toContain('and m.user_id is distinct from new.rate_set_by;')
    expect(rate).toContain("where kind = 'staff.site_worker_no_rate' and read_at is null")
  })

  it('نهار بلا تقرير: حضيرة جارية فيها فريق، موش الأحد، مرّة وحدة؛ والتقرير كي يتكتب يقضّيه', () => {
    const missing = fnBody('notify_missing_site_reports')
    expect(missing).toContain('if p_day is null or extract(isodow from p_day) = 7 then')
    expect(missing).toContain("where pr.status = 'active'")
    expect(missing).toContain('and not exists (select 1 from site_reports r where r.project_id = pr.id and r.report_date = p_day)')
    expect(missing).toContain("x.payload->>'date' = p_day::text")
    expect(fnBody('on_site_report_written')).toContain("perform resolve_notifications(array['staff.site_no_report'], v_ref, jsonb_build_object('date', new.report_date::text));")
  })

  it('السبت: اللي يخلّصو الخدّامة في الحضيرة، كي فمّا خدّام خدم وما تخلّصش', () => {
    const day = fnBody('notify_site_pay_day')
    expect(day).toContain('if p_day is null or extract(isodow from p_day) <> 6 then')
    expect(day).toContain("s.kind = 'pay' and s.week_end = p_day and s.cancelled_at is null")
    expect(day).toContain("'/admin/chantiers/' || p.id || '/khlas'")
  })

  it('تنبيهات الإدارة ما توصلش لفريق حضيرتها', () => {
    expect(fnBody('notifications_site_team_guard')).toContain("if new.kind in ('staff.report_submitted', 'staff.report_issue', 'staff.site_worker_no_rate', 'staff.site_no_report') then")
  })

  it('الكرون متاع الصباح ينادي التنبيهات', () => {
    expect(read('lib/site-alerts.ts')).toContain("sb().rpc('notify_missing_site_reports', { p_day: addDays(today, -1) })")
    expect(read('lib/site-alerts.ts')).toContain("sb().rpc('notify_site_pay_day', { p_day: today })")
    expect(read('app/api/cron/emails/route.ts')).toContain('await runSiteAlerts()')
  })
})

describe('العهدة: الحضور ما ينقصش، الخلاص والتسبقة ينقصو', () => {
  it('سطور الحضور (worker_id) خارج العهدة؛ خلاص الخدّامة وتسبقاتهم من عهدة اللي خلّص', () => {
    const floats = QUERIES.slice(QUERIES.indexOf('export async function getFloats('), QUERIES.indexOf('\n}\n', QUERIES.indexOf('export async function getFloats(')))
    expect(floats).toContain('.filter((c) => !c.worker_id)')
    expect(floats).toContain(".from('site_worker_payments').select('amount, paid_by').eq('project_id', projectId).eq('source', 'float').is('cancelled_at', null)")
    expect(floats).toContain('...pays.filter((p) => p.paid_by === user).map((p) => p.amount)')
  })
})

describe('العمليات', () => {
  it('سطر الخدّام في التقرير يتربط بالقائمة (يتزاد ليها كان جديد)', () => {
    expect(SITE_ACTIONS).toContain('const worker = await ensureSiteWorker(projectId, name, trade, rate, session.userId)')
    expect(SITE_ACTIONS).toContain('worker_id: worker.id,')
    const ensure = read('lib/site-workers.ts')
    expect(ensure).toContain('if (found.day_rate === 0 && rate > 0) {')
    expect(ensure).toContain("if (error?.code === '23505') return find()")
  })

  it('الخلاص: يكتب الخدّامة وفي الفريق، سبت موش جاي، مرّة في الأسبوع، موش أكثر من الباقي', () => {
    const a = action('payWorkerAction')
    expect(a).toContain("requireStaff(locale, 'sites.work')")
    expect(ACTIONS).toContain("if (!access.pay || !access.member) redirect(withFlash(payPage(locale, projectId), 'err', 'forbidden'))")
    expect(a).toContain('if (!isSaturday(saturday) || saturday > weekEndOf(today))')
    expect(a).toContain("if (week.paid > 0) redirect(back('err', 'worker_week_paid'))")
    expect(a).toContain("if (amount > payableOf(week)) redirect(back('err', 'worker_pay_over'))")
    expect(a).toContain("if (error?.code === '23505') redirect(back('err', 'worker_week_paid'))")
    expect(a).toContain('paid_by: session.userId')
  })

  it('التسبقة: من العهدة، للأسبوع اللي فيه', () => {
    const a = action('advanceWorkerAction')
    expect(a).toContain("kind: 'advance'")
    expect(a).toContain('week_end: weekEndOf(today)')
  })

  it('الأجرة: الإدارة برك (موش فريق الحضيرة)، وتتبدّل في الأيّام اللي ما تصادقش', () => {
    const a = action('setWorkerRateAction')
    expect(a).toContain("requireStaff(locale, 'sites.validate')")
    expect(a).toContain("if (!access.validator) redirect(withFlash(page, 'err', 'validate_member'))")
    expect(a).toContain(".in('status', ['draft', 'submitted'])")
  })

  it('الإلغاء: سبب، ما يتمسحش', () => {
    const a = action('cancelWorkerPaymentAction')
    expect(a).toContain("requireStaff(locale, 'expenses.cancel')")
    expect(a).toContain("if (reason.length < 3) redirect(withFlash(page, 'err', 'reason_required'))")
    expect(a).not.toContain('.delete(')
  })
})

describe('الشاشات', () => {
  it('شاشة الخلاص: السبت يتختار، كلّ خدّام وقدّاش يتسال، «خلّص» لمن يخلّص من عهدتو', () => {
    // «كشف الفرقة» (04/12/2026): «خلّص» و«تسبقة» من «سجّل عملية في الكشف» (tests/kashf-forqa.test.ts)
    expect(PAY_PAGE).toContain('const canPay = access.pay && access.member && open')
    expect(PAY_PAGE).toContain('action={recordWorkerMoveAction}')
    expect(PAY_PAGE).toContain('<input type="hidden" name="week_end" value={saturday} />')
    expect(PAY_PAGE).toContain('action={addSiteWorkerAction}')
    expect(PAY_PAGE.match(/formatMoney\(/g)?.length).toBe(PAY_PAGE.match(/<AmountWords /g)?.length)
  })

  it('شاشة الخدّام: التسبقة، الأجرة للإدارة، الفلوس والأيّام', () => {
    expect(WORKER_PAGE).toContain('action={advanceWorkerAction}')
    expect(WORKER_PAGE).toContain('const canRate = access.validator && open')
    expect(WORKER_PAGE).toContain('action={setWorkerRateAction}')
    expect(WORKER_PAGE).toContain('action={cancelWorkerPaymentAction}')
    expect(WORKER_PAGE.match(/formatMoney\(/g)?.length).toBe(WORKER_PAGE.match(/<AmountWords /g)?.length)
  })

  it('الطريق: «الخلاص» في صفحة الحضيرة، و«الخدّامة والخلاص» في خطوة الخدّامة', () => {
    expect(read('app/[locale]/admin/chantiers/[id]/page.tsx')).toContain('href={`${page}/khlas`}')
    expect(read('app/[locale]/admin/chantiers/[id]/rapport/[date]/page.tsx')).toContain('payHref={`${site}/khlas`}')
  })
})

describe('الإشعار بلغة القارئ', () => {
  const t = getDict('ar')
  const base = {
    id: 1,
    request_id: null,
    read_at: null,
    created_at: '2026-11-30T10:00:00Z',
  }

  it('نهار بلا تقرير: الحضيرة والنهار', () => {
    const line = notificationLine(
      {
        ...base,
        kind: 'staff.site_no_report',
        payload: { ref: 'PRJ-0001', site: 'دار المنزه', date: '2026-11-28' },
        link: '/admin/chantiers/x',
      },
      t,
      'ar'
    )
    expect(line.text).toContain('دار المنزه')
    expect(line.text).toContain('28/11/2026')
  })

  it('الأجرة تصلّحت: الاسم والأجرة', () => {
    const line = notificationLine(
      {
        ...base,
        kind: 'site_worker_rate_changed',
        payload: { ref: 'PRJ-0001', site: 'دار المنزه', name: 'علي', rate: 55 },
        link: '/admin/chantiers/x/khlas/y',
      },
      t,
      'ar'
    )
    expect(line.text).toContain('علي')
    expect(line.text).toContain('55')
  })
})
