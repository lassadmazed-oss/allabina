import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { notificationLine, PARTNER_NOTIFICATION_KINDS, SITE_PERSON_NOTIFICATION_KINDS, STAFF_NOTIFICATION_KINDS } from '@/lib/notifications'

/**
 * إشعارات الحضيرة (28/11/2026، صاحب المشروع: «دونك كمل على النوتيفيكاسيون، ديما تجي نوتيفيكاسيون أي حاجة»):
 * التقرير رجع ولّا تصادق، مهمّة تعطات ولّا كملت، واحد تزاد للفريق، تسبقة باسمو، سلعة تصادق عليها.
 */

const SQL = readFileSync('supabase/migrations/20270130090000_notifs_chantier.sql', 'utf8')
const fn = (name: string) => SQL.slice(SQL.indexOf(`create or replace function ${name}()`), SQL.indexOf('end $$;', SQL.indexOf(`create or replace function ${name}()`)))

describe('القاعدة', () => {
  it('الأنواع الجديدة في القائمة، والقائمة كاملة', () => {
    const list = SQL.slice(SQL.indexOf('add constraint notifications_kind_check'), SQL.indexOf('));', SQL.indexOf('add constraint notifications_kind_check')))
    for (const k of ['request_status', 'account', 'details_request', 'rfq', 'quote_accepted', 'quote_declined', 'order_sent', 'client_offer', 'site_need_decided', 'story_mission', 'site_transport_decided', ...STAFF_NOTIFICATION_KINDS.filter((x) => x !== 'staff.consultation' && x !== 'staff.purchase_submitted' && x !== 'staff.purchase_validated' && x !== 'staff.invoice_recorded' && x !== 'staff.price_proposed' && x !== 'staff.material_proposed' && x !== 'staff.article_pending' && x !== 'staff.banner_pending' && x !== 'staff.model_submitted' && x !== 'staff.client_document' && x !== 'staff.estimate_validated' && x !== 'staff.metre_validated' && x !== 'staff.prospect_referred' && x !== 'staff.story_media' && x !== 'staff.site_advance_request' && x !== 'staff.site_worker_no_rate' && x !== 'staff.site_no_report'), ...PARTNER_NOTIFICATION_KINDS, ...SITE_PERSON_NOTIFICATION_KINDS.filter((x) => x !== 'site_advance_refused' && x !== 'site_pay_day' && x !== 'site_worker_rate_changed' && x !== 'site_worker_paid_office' && x !== 'site_float_returned')]) {
      expect(list, k).toContain(`'${k}'`)
    }
  })

  it('التقرير: رجع ← اللي بعثو وكلّ من كتب فيه بالسبب؛ تصادق ← اللي بعثو', () => {
    const f = fn('on_site_report_reviewed')
    expect(f).toContain("if old.status is distinct from 'submitted' or new.status not in ('draft', 'validated') then")
    expect(f).toContain('from (select old.submitted_by as uid union select e.author_id from site_report_entries e where e.report_id = new.id) x')
    expect(f).toContain("'note', left(coalesce(new.return_note, ''), 160)")
    expect(f).toContain("select old.submitted_by, 'site_report_validated'")
    expect(SQL).toContain('create trigger site_reports_reviewed_trg after update of status on site_reports')
  })

  it('المهامّ: الجديدة إشعار واحد بعددها، موش لمن يعطيها لروحو؛ تبدّل صاحبها؛ كملت ← اللي عملها والرؤساء موش اللي كمّلها', () => {
    const added = fn('on_site_tasks_added')
    expect(added).toContain("'count', count(*)")
    expect(added).toContain('where t.assigned_to is distinct from t.created_by')
    expect(added).toContain('group by t.assigned_to, t.project_id, p.name')
    expect(SQL).toContain('referencing new table as new_tasks\n  for each statement execute function on_site_tasks_added();')
    const changed = fn('on_site_task_changed')
    expect(changed).toContain("and new.status <> 'done' and new.status is not distinct from old.status then")
    expect(changed).toContain("select m.user_id from project_members m where m.project_id = new.project_id and m.site_role in ('chef_projet', 'chef_chantier')")
    expect(changed).toContain('where x.uid is not null and x.uid is distinct from new.done_by;')
  })

  it('الفريق والتسبقة: للمعني، موش كي يعملها لروحو', () => {
    expect(fn('on_site_member_added')).toContain('if new.added_by is distinct from new.user_id then')
    expect(fn('on_site_advance_given')).toContain('if new.created_by is distinct from new.user_id then')
    expect(fn('on_site_advance_given')).toContain("'#avances'")
  })

  it('السلعة: الفرع القديم كيما هو، والموافقة للّي يشريو موش للّي صادق', () => {
    const f = fn('on_site_need_event')
    expect(f).toContain("perform notify_staff('purchases.needs', 'staff.site_need', jsonb_build_object('ref', new.ref), '/admin/achats#besoins');")
    expect(f).toContain("values (new.requested_by, 'site_need_decided', jsonb_build_object('ref', new.ref, 'status', new.status), '/admin/chantiers/' || new.project_id);")
    expect(f).toContain('and u.id is distinct from new.decided_by')
    expect(SQL).toContain("insert into notification_routes (kind, permission_code) values ('staff.site_need_approved', 'purchases.request')")
  })

  it('صلاحيات الدوالّ مسكّرة', () => {
    expect(SQL).toContain('revoke execute on all functions in schema public from public, anon, authenticated;')
  })
})

describe('الجمل', () => {
  const row = (kind: string, payload: Record<string, string | number>) => ({ id: 1, kind, request_id: null, payload, link: '/admin/chantiers/x', read_at: null, created_at: '2026-11-28T15:00:00Z' })

  it('بالعربي: الحضيرة دايماً، وما يلزم باش تتفهم', () => {
    expect(notificationLine(row('site_report_returned', { ref: 'RAP-00009', site: 'فيلا صفاقس', note: 'نسيت الخدّامة' }), ar, 'ar').text).toBe('تقرير رجع للتصحيح — فيلا صفاقس: «نسيت الخدّامة»')
    expect(notificationLine(row('site_report_validated', { ref: 'RAP-00009', site: 'فيلا صفاقس' }), ar, 'ar').text).toBe('تقريرك تصادق عليه — فيلا صفاقس')
    expect(notificationLine(row('site_task_assigned', { site: 'فيلا صفاقس', title: 'صبّ القواعد', count: 1 }), ar, 'ar').text).toBe('مهمّة جديدة ليك — فيلا صفاقس: «صبّ القواعد»')
    expect(notificationLine(row('site_task_assigned', { site: 'فيلا صفاقس', title: 'الحفر', count: 6 }), ar, 'ar').text).toBe('6 مهامّ جديدة ليك — فيلا صفاقس')
    expect(notificationLine(row('site_task_done', { site: 'فيلا صفاقس', title: 'الحفر', name: 'علي' }), ar, 'ar').text).toBe('مهمّة كملت — فيلا صفاقس: «الحفر» · علي')
    expect(notificationLine(row('site_member_added', { site: 'فيلا صفاقس', role: 'chef_chantier' }), ar, 'ar').text).toBe('تزدت لفريق حضيرة — فيلا صفاقس (رئيس الحضيرة)')
    expect(notificationLine(row('site_advance_given', { ref: 'AVC-00003', site: 'فيلا صفاقس', amount: 250 }), ar, 'ar').text).toContain('تسبقة تسجّلت باسمك — فيلا صفاقس: ')
    expect(notificationLine(row('staff.site_need_approved', { ref: 'BES-00004', site: 'فيلا صفاقس' }), ar, 'ar').text).toBe('سلعة حضيرة تصادق عليها وتستنّى الشراء — فيلا صفاقس')
  })

  it('المرجع وحدو كي يكون عندو معنى', () => {
    expect(notificationLine(row('site_report_returned', { ref: 'RAP-00009' }), ar, 'ar').ref).toBe('RAP-00009')
    expect(notificationLine(row('site_task_done', { ref: 'X' }), ar, 'ar').ref).toBeNull()
  })

  it('كلّ نوع عندو جملة بالعربي والفرنسي', () => {
    for (const dict of [ar, fr]) {
      const kinds = dict.notify.kinds as Record<string, string>
      for (const k of [...SITE_PERSON_NOTIFICATION_KINDS.filter((x) => x !== 'site_advance_refused' && x !== 'site_pay_day' && x !== 'site_worker_rate_changed' && x !== 'site_worker_paid_office' && x !== 'site_float_returned'), 'site_tasks_assigned', 'staff.site_need_approved']) expect(kinds[k], k).toBeTruthy()
    }
  })
})
