import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { notificationLine, PARTNER_NOTIFICATION_KINDS, STAFF_NOTIFICATION_KINDS } from '@/lib/notifications'

/**
 * «مشكل في الحضيرة» (28/11/2026، صاحب المشروع: «اعطيني الاشكاليه نتاع … تقرير اليوم في الحظيره … وابعث لي دي
 * نوتيفيكاسيون»): ما يتكتب في «مشكل أو حاجة ناقصة؟» يوصل للإدارة من وقتو، بنصّو.
 */

const SQL = readFileSync('supabase/migrations/20270129090000_mochkel_rapport.sql', 'utf8')

describe('القاعدة', () => {
  it('النوع الجديد في القائمة، والقائمة كاملة', () => {
    const list = SQL.slice(SQL.indexOf('add constraint notifications_kind_check'), SQL.indexOf('));', SQL.indexOf('add constraint notifications_kind_check')))
    for (const k of ['request_status', 'account', 'details_request', 'rfq', 'quote_accepted', 'quote_declined', 'order_sent', 'client_offer', 'site_need_decided', 'story_mission', 'site_transport_decided', ...STAFF_NOTIFICATION_KINDS.filter((x) => x !== 'staff.consultation' && x !== 'staff.site_need_approved' && x !== 'staff.purchase_submitted' && x !== 'staff.purchase_validated' && x !== 'staff.invoice_recorded' && x !== 'staff.price_proposed' && x !== 'staff.material_proposed' && x !== 'staff.article_pending' && x !== 'staff.banner_pending' && x !== 'staff.model_submitted' && x !== 'staff.client_document' && x !== 'staff.estimate_validated' && x !== 'staff.metre_validated' && x !== 'staff.prospect_referred' && x !== 'staff.story_media' && x !== 'staff.site_advance_request' && x !== 'staff.site_worker_no_rate' && x !== 'staff.site_no_report'), ...PARTNER_NOTIFICATION_KINDS]) {
      expect(list, k).toContain(`'${k}'`)
    }
  })

  it('لمن يصادق على التقارير، والطريق يتبدّل كيما الإشعارات الأخرى', () => {
    expect(SQL).toContain("insert into notification_routes (kind, permission_code) values ('staff.report_issue', 'sites.validate')")
    expect(SQL).toContain("and e.permission_code = coalesce((select x.permission_code from notification_routes x where x.kind = 'staff.report_issue'), 'sites.validate');")
    expect(SQL).toContain("where u.kind = 'staff' and u.status = 'active'")
  })

  it('كي يتكتب المشكل ولّا يتبدّل برك — موش كلّ تسجيل — وموش لصاحبو', () => {
    expect(SQL).toContain("issue text := nullif(trim(coalesce(new.issues, '')), '');")
    expect(SQL).toContain("if tg_op = 'UPDATE' and nullif(trim(coalesce(old.issues, '')), '') is not distinct from issue then")
    expect(SQL).toContain('and u.id <> new.author_id')
    expect(SQL).toContain('create trigger site_report_entries_issue_trg after insert or update of issues on site_report_entries')
  })

  it('الإشعار فيه الحضيرة ونصّ المشكل، ويحلّ ملخّص التقرير بالتاريخ', () => {
    expect(SQL).toContain("jsonb_build_object('ref', r.ref, 'date', r.report_date, 'site', r.site, 'name', r.author, 'issue', left(issue, 160))")
    expect(SQL).toContain("'/admin/chantiers/' || r.project_id || '/rapport/' || to_char(r.report_date, 'YYYY-MM-DD') || '?step=envoi'")
    expect(SQL).toContain('revoke execute on all functions in schema public from public, anon, authenticated;')
  })
})

describe('الجملة', () => {
  const row = {
    id: 1,
    kind: 'staff.report_issue',
    request_id: null,
    payload: { ref: 'RAP-00007', site: 'فيلا صفاقس', issue: 'الإسمنت ما وصلش', name: 'علي' },
    link: '/admin/chantiers/11111111-1111-1111-1111-111111111111/rapport/2026-11-28?step=envoi',
    read_at: null,
    created_at: '2026-11-28T14:02:56Z',
  }

  it('بالعربي والفرنسي: النوع، الحضيرة والمشكل؛ المرجع وحدو', () => {
    const a = notificationLine(row, ar, 'ar')
    expect(a.text).toBe('مشكل في الحضيرة — فيلا صفاقس: «الإسمنت ما وصلش»')
    expect(a.ref).toBe('RAP-00007')
    expect(a.href).toBe('/ar/admin/chantiers/11111111-1111-1111-1111-111111111111/rapport/2026-11-28?step=envoi')
    expect(notificationLine(row, fr, 'fr').text).toBe('Problème sur le chantier — فيلا صفاقس: «الإسمنت ما وصلش»')
  })

  it('بلا حضيرة ولا نصّ: النوع وحدو', () => {
    expect(notificationLine({ ...row, payload: { ref: 'RAP-00007' } }, ar, 'ar').text).toBe('مشكل في الحضيرة')
  })

  it('الخانة تقول للفريق إنّو الإدارة يوصلها إشعار', () => {
    expect(ar.chantier.issuesHint).toContain('إشعار')
    expect(fr.chantier.issuesHint).toContain('notifiée')
  })
})
