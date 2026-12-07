import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import {
  ACCOUNT_PERSON_NOTIFICATION_KINDS,
  CLIENT_PERSON_NOTIFICATION_KINDS,
  MONEY_PERSON_NOTIFICATION_KINDS,
  notificationLine,
  PARTNER_NOTIFICATION_KINDS,
  PARTNER_PERSON_NOTIFICATION_KINDS,
  SITE_PERSON_NOTIFICATION_KINDS,
  STAFF_NOTIFICATION_KINDS,
} from '@/lib/notifications'

/**
 * «حضيرتك» — تنبيه في الجرس للحريف كي الإدارة تصادق على تقرير (سيف، 29/11/2026: «زيد التنبيه في الجرس كي يتصادق تقرير»).
 */

const SQL = readFileSync('supabase/migrations/20270210090000_notif_client_rapport.sql', 'utf8')
const fn = SQL.slice(SQL.indexOf('create or replace function on_site_report_for_client('), SQL.indexOf('$$;', SQL.indexOf('create or replace function on_site_report_for_client(')))

describe('القاعدة', () => {
  it('النوع الجديد في القائمة، والقائمة كاملة', () => {
    const list = SQL.slice(SQL.indexOf('add constraint notifications_kind_check'), SQL.indexOf('));', SQL.indexOf('add constraint notifications_kind_check')))
    for (const k of ['request_status', 'account', 'details_request', 'rfq', 'quote_accepted', 'quote_declined', 'order_sent', 'client_offer', 'site_need_decided', 'story_mission', 'site_transport_decided', 'client_site_report', ...STAFF_NOTIFICATION_KINDS.filter((x) => x !== 'staff.consultation' && x !== 'staff.site_advance_request' && x !== 'staff.site_worker_no_rate' && x !== 'staff.site_no_report'), ...PARTNER_NOTIFICATION_KINDS, ...SITE_PERSON_NOTIFICATION_KINDS.filter((x) => x !== 'site_advance_refused' && x !== 'site_pay_day' && x !== 'site_worker_rate_changed' && x !== 'site_worker_paid_office' && x !== 'site_float_returned'), ...MONEY_PERSON_NOTIFICATION_KINDS, ...PARTNER_PERSON_NOTIFICATION_KINDS, ...CLIENT_PERSON_NOTIFICATION_KINDS.filter((x) => x !== 'lead_replied'), ...ACCOUNT_PERSON_NOTIFICATION_KINDS]) {
      expect(list, k).toContain(`'${k}'`)
    }
  })

  it('كي التقرير يولّي مصادق عليه برك، مرّة وحدة', () => {
    expect(fn).toContain("if new.status <> 'validated' or old.status is not distinct from 'validated' then")
    expect(SQL).toContain('create trigger site_reports_client_trg after update of status on site_reports')
  })

  it('لكلّ حريف مربوط بالمشروع وعندو حساب، تنبيه واحد على مطلبو الأحدث', () => {
    expect(fn).toContain('where r.project_id = new.project_id')
    expect(fn).toContain('join citizens c on c.id = r.citizen_id')
    expect(fn).toContain("join users u on u.id = c.user_id and u.status = 'active'")
    expect(fn).toContain('select distinct on (c.user_id)')
    expect(fn).toContain('order by c.user_id, r.created_at desc')
  })

  it('الرابط لصفحة «حضيرتك» على النهار، وفي الجرس برك: لا إيميل، لا SMS', () => {
    expect(fn).toContain("'/citoyen/demandes/' || r.id || '/chantier#r-' || to_char(new.report_date, 'YYYY-MM-DD')")
    expect(fn).not.toMatch(/notification_emails|queue_notification_email|sms/i)
    expect(SQL).not.toContain('insert into notification_emails')
    // فريق الحضيرة ما يتبدّلّو شي
    expect(SQL).not.toContain('on_site_report_reviewed()')
  })
})

describe('السطر في الجرس', () => {
  const row = (payload: Record<string, string>, link: string | null) => ({ id: 1, kind: 'client_site_report', request_id: 'req-1', payload, link, read_at: null, created_at: '2026-11-29T10:00:00Z' })

  it('الجملة بالنهار، ورقم المطلب وحدو', () => {
    const line = notificationLine(row({ ref: 'DEM-00004', date: '2026-11-18' }, '/citoyen/demandes/req-1/chantier#r-2026-11-18'), ar, 'ar')
    expect(line.text.startsWith('تقرير جديد في «حضيرتك» — ')).toBe(true)
    expect(line.text).toContain('18/11/2026')
    expect(line.ref).toBe('DEM-00004')
    expect(line.href).toBe('/ar/citoyen/demandes/req-1/chantier#r-2026-11-18')
    expect(notificationLine(row({ ref: 'DEM-00004', date: '2026-11-18' }, null), fr, 'fr').text.startsWith('Nouveau rapport dans « Votre chantier »')).toBe(true)
  })

  it('بلا رابط: صفحة «حضيرتك» متاع المطلب؛ ونهار موش صحيح ما يتكتبش', () => {
    const line = notificationLine(row({ ref: 'DEM-00004', date: 'x' }, null), ar, 'ar')
    expect(line.href).toBe('/ar/citoyen/demandes/req-1/chantier')
    expect(line.text).toBe(ar.notify.kinds.client_site_report)
  })
})
