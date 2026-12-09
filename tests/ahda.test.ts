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
import { floatState } from '@/lib/sites'

/**
 * العهدة وطلب التسبقة، وفريق الحضيرة ترجعلو الإشعارات (30/11/2026، صاحب المشروع: «يبدا من الفوق قداش عنده فيها
 * فلوس وكيف يصرف حاجة منها تنقص … عنده 500 دينار خرج منها 20 دينار يولي عنده 480»، «أي عهدة عند الشيف»، «فريق
 * الحضيرة تجيه إشعارات»).
 */

const read = (path: string) => readFileSync(path, 'utf8')
const SQL = read('supabase/migrations/20270224090000_ahda_talab.sql')
const fnBody = (name: string) => SQL.slice(SQL.indexOf(`create or replace function ${name}(`), SQL.indexOf('end $$;', SQL.indexOf(`create or replace function ${name}(`)))
const MONEY = read('lib/actions/site-money.ts')
const action = (name: string) => MONEY.slice(MONEY.indexOf(`export async function ${name}(`), MONEY.indexOf('\n}\n', MONEY.indexOf(`export async function ${name}(`)))
const SITE_PAGE = read('app/[locale]/admin/chantiers/[id]/page.tsx')
const REQUEST_PAGE = read('app/[locale]/admin/chantiers/[id]/ahda/page.tsx')
const DECIDE_PAGE = read('app/[locale]/admin/projets/[id]/budget/ahda/[rid]/page.tsx')
const SITE_DAY = read('components/SiteDay.tsx')

describe('العهدة تنقص من أوّل ما يكتب المصروف', () => {
  it('500 تسلّم، 20 مكتوبة في مسودّة ← 480 في عهدتو', () => {
    expect(floatState([500], [], [20]).left).toBe(480)
    expect(floatState([500], [15], [5])).toEqual({ given: 500, returned: 0, spent: 15, pending: 5, left: 480 })
  })

  it('الكارطة في أوّل صفحة الحضيرة (قبل القائمة متاع الأقسام)، لمن يسيّر الحضيرة', () => {
    // admin compact (09/12): the kit's Notice and a tighter chips row
    expect(SITE_PAGE.indexOf('<MyFloatCard')).toBeGreaterThan(SITE_PAGE.indexOf('<Notice ok={sp.ok}'))
    expect(SITE_PAGE.indexOf('<MyFloatCard')).toBeLessThan(SITE_PAGE.indexOf('<nav className="mb-3'))
    expect(SITE_PAGE.match(/<MyFloatCard/g)?.length).toBe(1)
    expect(SITE_PAGE).toContain('const holdsFloat = access.costs && access.member')
    expect(SITE_PAGE).toContain("requestHref={holdsFloat && project.status !== 'archived' ? `${page}/ahda` : null}")
  })

  it('الرقم الكبير هو الباقي بحروفو، والمسودّة تتعرض وحدها؛ «اطلب عهدة» ← شاشة وحدها، موش كي فمّا طلب يستنّى', () => {
    const card = SITE_DAY.slice(SITE_DAY.indexOf('export function MyFloatCard('), SITE_DAY.indexOf('export function AdvancesCard('))
    expect(card).toContain('id="ma-caisse"')
    expect(card).toContain('formatMoney(Math.abs(state.left), locale)')
    expect(card).toContain('<AmountWords amount={Math.abs(state.left)} locale={locale} />')
    expect(card).toContain('formatMoney(state.spent + state.pending, locale)')
    expect(card).toContain('{requestHref && !pending && (')
    expect(card).toContain('href={requestHref}')
    // كلّ مبلغ بحروفو
    expect(card.match(/formatMoney\(/g)?.length).toBe(card.match(/<AmountWords /g)?.length)
  })
})

describe('القاعدة', () => {
  it('الطلب: مبلغ موجب، حالة من أربعة، العهدة مربوطة كي «تعطى» برك، والرفض بسبب', () => {
    expect(SQL).toContain("ref text not null unique default 'TAS-' || lpad(nextval('site_advance_request_ref_seq')::text, 5, '0')")
    expect(SQL).toContain('amount numeric(16, 3) not null check (amount > 0 and amount <= 10000000)')
    expect(SQL).toContain("status text not null default 'pending' check (status in ('pending', 'given', 'refused', 'cancelled'))")
    expect(SQL).toContain("check ((status = 'given') = (advance_id is not null))")
    expect(SQL).toContain("check (status <> 'refused' or char_length(coalesce(decision_note, '')) >= 3)")
    expect(SQL).toContain('alter table site_advance_requests enable row level security;')
  })

  it('طلب واحد يستنّى لكلّ شخص في كلّ حضيرة (الضغطتين)', () => {
    expect(SQL).toContain("create unique index if not exists site_advance_requests_one_pending on site_advance_requests (project_id, user_id) where status = 'pending';")
    expect(action('requestSiteAdvanceAction')).toContain("if (error?.code === '23505') redirect(withFlash(page, 'err', 'advance_request_pending'))")
  })

  it('القرار مرّة وحدة، والطلب ما يتمسحش', () => {
    const guard = fnBody('site_advance_requests_guard')
    expect(guard).toContain("raise exception 'site advance requests are never deleted';")
    expect(guard).toContain("if old.status <> 'pending' then")
    expect(SQL).toContain('create trigger site_advance_requests_guard_trg before update or delete on site_advance_requests')
  })

  it('«اعطي»: العهدة والطلب مع بعضهم، المبلغ ≤ المطلوب، لعضو مازال في الفريق', () => {
    const give = fnBody('give_site_advance_request')
    expect(give).toContain('for update;')
    expect(give).toContain("if req.status <> 'pending' then")
    expect(give).toContain('if p_amount is null or p_amount <= 0 or p_amount > req.amount then')
    expect(give).toContain('from project_members m where m.project_id = req.project_id and m.user_id = req.user_id')
    expect(give).toContain('insert into site_advances (project_id, user_id, amount, given_on, method, note, created_by)')
    expect(give).toContain("set status = 'given', advance_id = adv_id")
  })

  it('الأنواع الجديدة في القائمة، والقائمة كاملة', () => {
    const list = SQL.slice(SQL.indexOf('add constraint notifications_kind_check'), SQL.indexOf('));', SQL.indexOf('add constraint notifications_kind_check')))
    const all = [
      'request_status', 'account', 'details_request', 'rfq', 'quote_accepted', 'quote_declined', 'order_sent', 'client_offer', 'site_need_decided', 'story_mission', 'site_transport_decided', 'client_site_report',
      // خلاص السبت (20270227090000) جا من بعد
      ...STAFF_NOTIFICATION_KINDS.filter((x) => x !== 'staff.consultation' && x !== 'staff.site_worker_no_rate' && x !== 'staff.site_no_report'), ...PARTNER_NOTIFICATION_KINDS, ...SITE_PERSON_NOTIFICATION_KINDS.filter((x) => x !== 'site_pay_day' && x !== 'site_worker_rate_changed' && x !== 'site_worker_paid_office' && x !== 'site_float_returned'), ...MONEY_PERSON_NOTIFICATION_KINDS, ...PARTNER_PERSON_NOTIFICATION_KINDS, ...CLIENT_PERSON_NOTIFICATION_KINDS.filter((x) => x !== 'lead_replied'), ...ACCOUNT_PERSON_NOTIFICATION_KINDS,
    ]
    for (const k of all) expect(list, k).toContain(`'${k}'`)
    expect(STAFF_NOTIFICATION_KINDS).toContain('staff.site_advance_request')
    expect(SITE_PERSON_NOTIFICATION_KINDS).toContain('site_advance_refused')
  })

  it('الطلب ← اللي يعطي العهدة (موش صاحبو)، والرابط شاشة القرار؛ القرار ← مقروء عند الكلّ؛ الرفض ← صاحبو بالسبب', () => {
    expect(SQL).toContain("insert into notification_routes (kind, permission_code) values ('staff.site_advance_request', 'expenses.advance')")
    const created = fnBody('on_site_advance_request')
    expect(created).toContain("'/admin/projets/' || new.project_id || '/budget/ahda/' || new.id")
    expect(created).toContain('and u.id <> new.user_id')
    const decided = fnBody('on_site_advance_request_decided')
    expect(decided).toContain("perform resolve_notifications(array['staff.site_advance_request'], new.ref);")
    expect(decided).toContain("if new.status = 'refused' and new.decided_by is distinct from new.user_id then")
    expect(decided).toContain("'/admin/chantiers/' || new.project_id || '/ahda'")
    // العهدة تسجّلت ← الكارطة اللي في أوّل الصفحة
    expect(fnBody('on_site_advance_given')).toContain("'#ma-caisse'")
  })

  it('فريق الحضيرة ترجعلو الإشعارات، إلّا اللي يطلب مصادقة الإدارة على تقرير حضيرتو', () => {
    const guard = fnBody('notifications_site_team_guard')
    expect(guard).toContain('if not team_on then\n    return null;')
    expect(guard).toContain("if new.kind in ('staff.report_submitted', 'staff.report_issue') then\n    return null;")
    expect(SQL).toContain('update notification_settings set site_team = true, updated_at = now() where id;')
    // اللي موش في فريق الحضيرة، ولّا رابط موش رابط حضيرة: كيما ديما
    expect(guard).toContain('if site is null or not exists (select 1 from project_members m where m.project_id = site::uuid and m.user_id = new.user_id) then\n    return new;')
  })

  it('الصلاحيات للخدمة العادية برك، والترحيل يسكّر بالـ grants', () => {
    expect(SQL.trim().endsWith('grant execute on all functions in schema public to service_role;')).toBe(true)
    expect(SQL).toContain('revoke all on all tables in schema public from anon, authenticated;')
  })
})

describe('العمليات', () => {
  it('الطلب: يسيّر الحضيرة وفي فريقها، مبلغ موجب، والحضيرة موش مؤرشفة', () => {
    const a = action('requestSiteAdvanceAction')
    expect(a).toContain("requireStaff(locale, 'sites.work')")
    expect(a).toContain("if (!access.costs || !access.member) redirect(withFlash(site, 'err', 'forbidden'))")
    expect(a).toContain('if (amount === null || amount <= 0 || amount > ADVANCE_REQUEST_MAX)')
    expect(a).toContain("project.status === 'archived'")
    expect(a).toContain("redirect(`${withFlash(site, 'ok', 'advance_requested')}#ma-caisse`)")
  })

  it('الإلغاء: صاحب الطلب برك، وما دام يستنّى', () => {
    const a = action('cancelSiteAdvanceRequestAction')
    expect(a).toContain(".eq('user_id', session.userId)")
    expect(a).toContain(".eq('status', 'pending')")
  })

  it('القرار: صلاحية العهدة، الرفض بسبب، والعطاء بالدالّة (موش زوز كتابات)', () => {
    const a = action('decideSiteAdvanceRequestAction')
    expect(a).toContain("requireStaff(locale, 'expenses.advance')")
    expect(a).toContain("if (note.length < 3) redirect(withFlash(page, 'err', 'reason_required'))")
    expect(a).toContain("sb().rpc('give_site_advance_request'")
    expect(a).toContain('amount > Number(request.amount)')
    expect(a).not.toContain(".from('site_advances').insert")
  })
})

describe('الشاشات', () => {
  it('«اطلب عهدة»: الباقي بحروفو، الطلب ولّا اللي يستنّى (يتلغى)، والقدم', () => {
    expect(REQUEST_PAGE).toContain('action={requestSiteAdvanceAction}')
    expect(REQUEST_PAGE).toContain('action={cancelSiteAdvanceRequestAction}')
    expect(REQUEST_PAGE).toContain('<Banner tone="warn">{f.requestNotMember}</Banner>')
    expect(REQUEST_PAGE).toContain('id="ahda-history"')
    expect(REQUEST_PAGE).not.toContain('<p>{') // لا <p> في Banner
  })

  it('شاشة القرار: المبلغ معمّر بالمطلوب، «اعطي» و«ارفض» كي يستنّى برك', () => {
    expect(DECIDE_PAGE).toContain("await requireStaff(locale, 'expenses.advance')")
    expect(DECIDE_PAGE).toContain('defaultValue={decimal(request.amount)}')
    expect(DECIDE_PAGE).toContain("const open = request.status === 'pending' && project.status !== 'archived'")
    expect(DECIDE_PAGE).toContain('<input type="hidden" name="to" value="given" />')
    expect(DECIDE_PAGE).toContain('<input type="hidden" name="to" value="refused" />')
  })

  it('صفحة الميزانية: الطلبات اللي تستنّى في أوّل «العهدة»، كلّ واحد ← شاشة القرار', () => {
    const card = SITE_DAY.slice(SITE_DAY.indexOf('export function AdvancesCard('))
    expect(card).toContain("const waiting = requests.filter((r) => r.status === 'pending')")
    expect(card).toContain('href={`/${locale}/admin/projets/${projectId}/budget/ahda/${r.id}`}')
    expect(read('app/[locale]/admin/projets/[id]/budget/page.tsx')).toContain('requests={advanceRequests}')
  })
})

describe('الإشعار بلغة القارئ', () => {
  const t = getDict('ar')
  const base = { id: 1, request_id: null, read_at: null, created_at: '2026-11-30T10:00:00Z' }

  it('الطلب: المبلغ والحضيرة وشكون', () => {
    const line = notificationLine({ ...base, kind: 'staff.site_advance_request', payload: { ref: 'TAS-00001', site: 'دار المنزه', amount: 300, name: 'علي' }, link: '/admin/projets/x/budget/ahda/y' }, t, 'ar')
    expect(line.text).toContain(t.notify.kinds['staff.site_advance_request' as keyof typeof t.notify.kinds])
    expect(line.text).toContain('دار المنزه')
    expect(line.text).toContain('علي')
    expect(line.ref).toBe('TAS-00001')
    expect(line.href).toBe('/ar/admin/projets/x/budget/ahda/y')
  })

  it('الرفض: بالسبب', () => {
    const line = notificationLine({ ...base, kind: 'site_advance_refused', payload: { ref: 'TAS-00002', site: 'دار المنزه', amount: 300, note: 'استنّى السبت' }, link: '/admin/chantiers/x/ahda' }, t, 'ar')
    expect(line.text).toContain('«استنّى السبت»')
  })
})

describe('«اعطي عهدة» — شاشة وحدها (30/11/2026، «العهده منين نزيدها؟ … اعمل زرّ اعطي عهدة»)', () => {
  const GIVE = read('app/[locale]/admin/projets/[id]/ahda/page.tsx')
  const SITE = read('app/[locale]/admin/chantiers/[id]/page.tsx')
  const MONEY_ACTIONS = read('lib/actions/site-money.ts')

  it('لمن يعطي العهدة برك (حتّى كان ما يدخلش الحضائر)، والنموذج يرجع لنفس الشاشة', () => {
    expect(GIVE).toContain("await requireStaff(locale, 'expenses.advance')")
    expect(GIVE).toContain('action={addSiteAdvanceAction}')
    expect(GIVE).toContain('<input type="hidden" name="from" value="ahda" />')
    expect(MONEY_ACTIONS).toContain("const fromGive = str(form, 'from') === 'ahda'")
    expect(MONEY_ACTIONS).toContain('fromGive ? `/${locale}/admin/projets/${projectId}/ahda`')
  })

  it('الفريق فارغ ← يقول زيد الشيف للفريق؛ تحت: عهدة كلّ واحد وطلبات العهدة؛ كلّ مبلغ بحروفو', () => {
    expect(GIVE).toContain('{f.noMembers}')
    expect(GIVE).toContain('id="aati-holders"')
    expect(GIVE).toContain('/budget/ahda/${r.id}')
    expect(GIVE.match(/formatMoney\(/g)?.length).toBe(GIVE.match(/<AmountWords /g)?.length)
  })

  it('الزرّ في صفحة الحضيرة لمن يعطي العهدة، ورابط «كشف الحساب» يجي لنفس الشاشة', () => {
    expect(SITE).toContain("session.permissions.has('expenses.advance') && project.status !== 'archived' ? (")
    expect(SITE).toContain('href={`/${locale}/admin/projets/${id}/ahda`}')
    expect(read('app/[locale]/admin/kashf/page.tsx')).toContain('/admin/projets/${site.id}/ahda?pour=${holder.id}')
  })
})
