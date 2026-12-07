import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import {
  CLIENT_PERSON_NOTIFICATION_KINDS,
  MONEY_PERSON_NOTIFICATION_KINDS,
  notificationLine,
  PARTNER_NOTIFICATION_KINDS,
  PARTNER_PERSON_NOTIFICATION_KINDS,
  SITE_PERSON_NOTIFICATION_KINDS,
  STAFF_NOTIFICATION_KINDS,
} from '@/lib/notifications'

/**
 * إشعارات الحرفاء والديفي — الدفعة الرابعة من «ديما تجي نوتيفيكاسيون أي حاجة» (28/11/2026): مطلب تعطى لواحد،
 * الوثائق في الاتّجاهين، عرض تسحب، القرار في الديفي، ميتري تصادق. ولا واحد لفريق الحضيرة.
 */

const SQL = readFileSync('supabase/migrations/20270203090000_notifs_clients.sql', 'utf8')
const fn = (name: string) => SQL.slice(SQL.indexOf(`create or replace function ${name}(`), SQL.indexOf('$$;', SQL.indexOf(`create or replace function ${name}(`)))

describe('القاعدة', () => {
  it('الأنواع الجديدة في القائمة، والقائمة كاملة', () => {
    const list = SQL.slice(SQL.indexOf('add constraint notifications_kind_check'), SQL.indexOf('));', SQL.indexOf('add constraint notifications_kind_check')))
    for (const k of ['request_status', 'account', 'details_request', 'rfq', 'quote_accepted', 'quote_declined', 'order_sent', 'client_offer', 'site_need_decided', 'story_mission', 'site_transport_decided', ...STAFF_NOTIFICATION_KINDS.filter((x) => x !== 'staff.consultation' && x !== 'staff.prospect_referred' && x !== 'staff.story_media' && x !== 'staff.site_advance_request' && x !== 'staff.site_worker_no_rate' && x !== 'staff.site_no_report'), ...PARTNER_NOTIFICATION_KINDS, ...SITE_PERSON_NOTIFICATION_KINDS.filter((x) => x !== 'site_advance_refused' && x !== 'site_pay_day' && x !== 'site_worker_rate_changed' && x !== 'site_worker_paid_office' && x !== 'site_float_returned'), ...MONEY_PERSON_NOTIFICATION_KINDS, ...PARTNER_PERSON_NOTIFICATION_KINDS, ...CLIENT_PERSON_NOTIFICATION_KINDS.filter((x) => x !== 'lead_replied')]) {
      expect(list, k).toContain(`'${k}'`)
    }
  })

  it('الطرق، وما فمّا حتّى رابط تحت الحضيرة', () => {
    expect(SQL).toContain("('staff.client_document', 'citizens.requests'),")
    expect(SQL).toContain("('staff.estimate_validated', 'citizens.offer'),")
    expect(SQL).toContain("('staff.metre_validated', 'estimates.prepare')")
    expect(SQL).not.toContain('/admin/chantiers/')
  })

  it('المطلب تعطى لواحد: هو، موش كي يعطيه لروحو وهو يعملو', () => {
    const f = fn('on_request_assigned')
    expect(f).toContain("(tg_op = 'INSERT' and new.assigned_to is distinct from new.created_by)")
    expect(f).toContain("(tg_op = 'UPDATE' and new.assigned_to is distinct from old.assigned_to)")
  })

  it('الوثائق: من الحريف ← اللي يتبّع ولّا اللي يسيّرو؛ من الفريق ← الحريف', () => {
    const f = fn('on_application_document')
    expect(f).toContain('if new.uploaded_by is not null and new.uploaded_by is not distinct from r.client then')
    expect(f).toContain("perform notify_staff('citizens.requests', 'staff.client_document',")
    expect(f).toContain("'/citoyen/demandes/' || r.id || '#documents'")
  })

  it('العرض والديفي والميتري', () => {
    expect(fn('on_offer_withdrawn')).toContain("if new.status = 'withdrawn' and old.status is distinct from 'withdrawn' then")
    const est = fn('on_estimate_decided')
    expect(est).toContain("if old.status is distinct from 'pending_validation' or new.status not in ('validated', 'refused') then")
    expect(est).toContain('preparer is distinct from new.decided_by')
    expect(est).toContain("perform notify_staff_except('citizens.offer', 'staff.estimate_validated',")
    expect(fn('on_metre_validated')).toContain("'/admin/metres/' || new.id, new.validated_by, null);")
  })

  it('صلاحيات الدوالّ مسكّرة', () => {
    expect(SQL).toContain('revoke execute on all functions in schema public from public, anon, authenticated;')
  })
})

describe('الجمل', () => {
  const row = (kind: string, payload: Record<string, string | number>) => ({ id: 1, kind, request_id: null, payload, link: '/admin/demandes/x', read_at: null, created_at: '2026-11-28T15:00:00Z' })

  it('بالعربي', () => {
    expect(notificationLine(row('request_assigned', { ref: 'DEM-00007', name: 'علي التجربة' }), ar, 'ar').text).toBe('مطلب تعطاك تتبّعو: علي التجربة')
    expect(notificationLine(row('staff.client_document', { ref: 'DEM-00007', name: 'علي التجربة', title: 'بطاقة التعريف' }), ar, 'ar').text).toBe('الحريف رفع وثيقة: علي التجربة — «بطاقة التعريف»')
    expect(notificationLine(row('client_document_added', { ref: 'DEM-00007', title: 'العقد' }), ar, 'ar').text).toBe('وثيقة جديدة في ملفّك: «العقد»')
    expect(notificationLine(row('offer_withdrawn', { ref: 'DEM-00007' }), ar, 'ar').text).toBe('العرض اللي وصلك تسحب')
    expect(notificationLine(row('estimate_decided', { ref: 'DEV-00003', site: 'فيلا صفاقس', status: 'refused', note: 'ناقص الحديد' }), ar, 'ar').text).toBe('الديفي متاعك ترفض — فيلا صفاقس: «ناقص الحديد»')
    expect(notificationLine(row('staff.estimate_validated', { ref: 'DEV-00003', site: 'فيلا صفاقس' }), ar, 'ar').text).toBe('ديفي تصادق عليه، تنجّم تبعث العرض للحريف — فيلا صفاقس')
    expect(notificationLine(row('staff.metre_validated', { ref: 'MET-00002', title: 'الطابق الأرضي', site: 'فيلا صفاقس' }), ar, 'ar').text).toBe('ميتري تصادق عليه، تنجّم تحضّر الديفي: الطابق الأرضي — فيلا صفاقس')
  })

  it('صفحة الحريف: باقي الأنواع (بلا مطلب) بنفس جملة الجرس ورابطها، موش فارغين', () => {
    // «مطالبي» وإشعاراتها في باب «الديفي والعقد» (07/12/2026)
    const page = readFileSync('components/client/RequestsBlock.tsx', 'utf8')
    expect(page).toContain("select('id, kind, request_id, payload, link, read_at, created_at')")
    expect(page).toContain('const line = notificationLine(n as unknown as BellRow, t, locale)')
  })

  it('كلّ نوع عندو جملة بالعربي والفرنسي', () => {
    for (const dict of [ar, fr]) {
      const kinds = dict.notify.kinds as Record<string, string>
      for (const k of [...CLIENT_PERSON_NOTIFICATION_KINDS, 'staff.client_document', 'staff.estimate_validated', 'staff.metre_validated', 'estimate_validated_mine', 'estimate_refused_mine']) expect(kinds[k], k).toBeTruthy()
    }
  })
})
