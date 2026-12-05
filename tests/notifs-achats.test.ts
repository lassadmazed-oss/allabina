import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { MONEY_PERSON_NOTIFICATION_KINDS, notificationLine, PARTNER_NOTIFICATION_KINDS, SITE_PERSON_NOTIFICATION_KINDS, STAFF_NOTIFICATION_KINDS } from '@/lib/notifications'

/**
 * إشعارات الشراءات والفلوس — الدفعة الثانية من «ديما تجي نوتيفيكاسيون أي حاجة» (28/11/2026): طلب الشراء
 * (يستنّى، القرار، الطلبية)، عرض سوم، طلبية تلغات، فاتورة ← الخلاص، خلاص ← المزوّد، المسؤول التقني.
 */

const SQL = readFileSync('supabase/migrations/20270131090000_notifs_achats.sql', 'utf8')
const fn = (name: string) => SQL.slice(SQL.indexOf(`create or replace function ${name}(`), SQL.indexOf('$$;', SQL.indexOf(`create or replace function ${name}(`)))

describe('القاعدة', () => {
  it('الأنواع الجديدة في القائمة، والقائمة كاملة', () => {
    const list = SQL.slice(SQL.indexOf('add constraint notifications_kind_check'), SQL.indexOf('));', SQL.indexOf('add constraint notifications_kind_check')))
    for (const k of ['request_status', 'account', 'details_request', 'rfq', 'quote_accepted', 'quote_declined', 'order_sent', 'client_offer', 'site_need_decided', 'story_mission', 'site_transport_decided', ...STAFF_NOTIFICATION_KINDS.filter((x) => x !== 'staff.consultation' && x !== 'staff.price_proposed' && x !== 'staff.material_proposed' && x !== 'staff.article_pending' && x !== 'staff.banner_pending' && x !== 'staff.model_submitted' && x !== 'staff.client_document' && x !== 'staff.estimate_validated' && x !== 'staff.metre_validated' && x !== 'staff.prospect_referred' && x !== 'staff.story_media' && x !== 'staff.site_advance_request' && x !== 'staff.site_worker_no_rate' && x !== 'staff.site_no_report'), ...PARTNER_NOTIFICATION_KINDS, ...SITE_PERSON_NOTIFICATION_KINDS.filter((x) => x !== 'site_advance_refused' && x !== 'site_pay_day' && x !== 'site_worker_rate_changed' && x !== 'site_worker_paid_office' && x !== 'site_float_returned'), ...MONEY_PERSON_NOTIFICATION_KINDS]) {
      expect(list, k).toContain(`'${k}'`)
    }
  })

  it('الطرق: المصادقة، الطلبيات، الخلاص — والدالّة تتعدّى على اللي عمل الحاجة', () => {
    expect(SQL).toContain("('staff.purchase_submitted', 'purchases.validate'),")
    expect(SQL).toContain("('staff.purchase_validated', 'purchases.order'),")
    expect(SQL).toContain("('staff.invoice_recorded', 'expenses.pay')")
    const helper = fn('notify_staff_except')
    expect(helper).toContain('and u.id is distinct from p_skip1')
    expect(helper).toContain('and u.id is distinct from p_skip2')
    expect(helper).toContain('e.permission_code = coalesce((select r.permission_code from notification_routes r where r.kind = p_kind), p_permission)')
  })

  it('طلب الشراء: تبعث ← المصادقين موش اللي عملو؛ القرار ← اللي عملو بالسبب؛ تصادق ← اللي يعملو الطلبيات', () => {
    const f = fn('on_purchase_request_team')
    expect(f).toContain("if new.status = 'submitted' and old.status = 'draft' then")
    expect(f).toContain("perform notify_staff_except('purchases.validate', 'staff.purchase_submitted',")
    expect(f).toContain("'note', left(coalesce(new.decision_note, ''), 160)")
    expect(f).toContain('new.created_by is distinct from new.decided_by')
    expect(f).toContain("perform notify_staff_except('purchases.order', 'staff.purchase_validated',")
    expect(f).toContain('link, new.decided_by, new.created_by);')
  })

  it('المزوّد: أوّل عرض ← اللي عمل الطلب؛ طلبية وصلتو وتلغات ← هو؛ خلاص ← هو', () => {
    expect(SQL).toContain('create trigger supplier_quotes_received_trg after insert on supplier_quotes')
    expect(fn('on_purchase_order_cancelled')).toContain("if new.status = 'cancelled' and old.status in ('sent', 'partially_received') then")
    expect(fn('on_payment_recorded')).toContain("'/fournisseur/commandes/' || po.id")
    expect(fn('on_invoice_recorded')).toContain("'/admin/commandes/' || new.order_id, new.created_by, null);")
  })

  it('المسؤول التقني: الجديد، موش كي يحطّ روحو', () => {
    const f = fn('on_project_lead_assigned')
    expect(f).toContain("(tg_op = 'INSERT' and new.technical_lead_id is distinct from new.created_by)")
    expect(f).toContain("(tg_op = 'UPDATE' and new.technical_lead_id is distinct from old.technical_lead_id)")
  })

  it('صلاحيات الدوالّ مسكّرة', () => {
    expect(SQL).toContain('revoke execute on all functions in schema public from public, anon, authenticated;')
  })
})

describe('الجمل', () => {
  const row = (kind: string, payload: Record<string, string | number>) => ({ id: 1, kind, request_id: null, payload, link: '/admin/achats/x', read_at: null, created_at: '2026-11-28T15:00:00Z' })

  it('بالعربي', () => {
    expect(notificationLine(row('staff.purchase_submitted', { ref: 'DA-00012', site: 'فيلا صفاقس' }), ar, 'ar').text).toBe('طلب شراء يستنّى المصادقة — فيلا صفاقس')
    expect(notificationLine(row('purchase_decided', { ref: 'DA-00012', site: 'فيلا صفاقس', status: 'validated' }), ar, 'ar').text).toBe('طلب الشراء متاعك تصادق عليه — فيلا صفاقس')
    expect(notificationLine(row('purchase_decided', { ref: 'DA-00012', site: 'فيلا صفاقس', status: 'refused', note: 'الثمن غالي' }), ar, 'ar').text).toBe('طلب الشراء متاعك ترفض — فيلا صفاقس: «الثمن غالي»')
    expect(notificationLine(row('staff.purchase_validated', { ref: 'DA-00012', site: 'فيلا صفاقس' }), ar, 'ar').text).toBe('طلب شراء تصادق عليه، تنجّم تعمل الطلبية — فيلا صفاقس')
    const quote = notificationLine(row('purchase_quote_received', { ref: 'OF-00003', request_ref: 'DA-00012', company: 'مواد البناء الساحل', site: 'فيلا صفاقس' }), ar, 'ar')
    expect(quote.text).toBe('عرض سوم جديد: مواد البناء الساحل — فيلا صفاقس')
    expect(quote.ref).toBe('DA-00012')
    expect(notificationLine(row('order_cancelled', { ref: 'BC-00007' }), ar, 'ar').text).toBe('طلبية تلغات')
    expect(notificationLine(row('staff.invoice_recorded', { ref: 'BC-00007', company: 'مواد البناء الساحل', amount: 1200 }), ar, 'ar').text).toContain('فاتورة مزوّد تستنّى الخلاص: مواد البناء الساحل — ')
    expect(notificationLine(row('invoice_paid', { ref: 'BC-00007', amount: 1200 }), ar, 'ar').text).toContain('فاتورتك تخلّصت: ')
    expect(notificationLine(row('project_lead_assigned', { ref: 'PRJ-0004', site: 'فيلا صفاقس' }), ar, 'ar').text).toBe('ولّيت المسؤول التقني متاع مشروع — فيلا صفاقس')
  })

  it('كلّ نوع عندو جملة بالعربي والفرنسي', () => {
    for (const dict of [ar, fr]) {
      const kinds = dict.notify.kinds as Record<string, string>
      for (const k of [...MONEY_PERSON_NOTIFICATION_KINDS, 'staff.purchase_submitted', 'staff.purchase_validated', 'staff.invoice_recorded', 'purchase_validated_mine', 'purchase_refused_mine']) expect(kinds[k], k).toBeTruthy()
    }
  })
})
