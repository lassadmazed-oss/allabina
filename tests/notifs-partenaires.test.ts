import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import {
  MONEY_PERSON_NOTIFICATION_KINDS,
  notificationLine,
  PARTNER_NOTIFICATION_KINDS,
  PARTNER_PERSON_NOTIFICATION_KINDS,
  SITE_PERSON_NOTIFICATION_KINDS,
  STAFF_NOTIFICATION_KINDS,
} from '@/lib/notifications'

/**
 * إشعارات الشركاء — الدفعة الثالثة من «ديما تجي نوتيفيكاسيون أي حاجة» (28/11/2026): اللي يقترحو الشريك يوصل
 * للّي يقرّر، والقرار يرجع للشريك؛ حسابو، الباك، التصاميم، وثائق المهمّة؛ وتصليح «شريك جديد سجّل» مع التفعيل.
 */

const SQL = readFileSync('supabase/migrations/20270201090000_notifs_partenaires.sql', 'utf8')
const fn = (name: string) => SQL.slice(SQL.indexOf(`create or replace function ${name}(`), SQL.indexOf('$$;', SQL.indexOf(`create or replace function ${name}(`)))

describe('القاعدة', () => {
  it('الأنواع الجديدة في القائمة، والقائمة كاملة', () => {
    const list = SQL.slice(SQL.indexOf('add constraint notifications_kind_check'), SQL.indexOf('));', SQL.indexOf('add constraint notifications_kind_check')))
    for (const k of ['request_status', 'account', 'details_request', 'rfq', 'quote_accepted', 'quote_declined', 'order_sent', 'client_offer', 'site_need_decided', 'story_mission', 'site_transport_decided', ...STAFF_NOTIFICATION_KINDS.filter((x) => x !== 'staff.consultation' && x !== 'staff.client_document' && x !== 'staff.estimate_validated' && x !== 'staff.metre_validated' && x !== 'staff.prospect_referred' && x !== 'staff.story_media' && x !== 'staff.site_advance_request' && x !== 'staff.site_worker_no_rate' && x !== 'staff.site_no_report'), ...PARTNER_NOTIFICATION_KINDS, ...SITE_PERSON_NOTIFICATION_KINDS.filter((x) => x !== 'site_advance_refused' && x !== 'site_pay_day' && x !== 'site_worker_rate_changed' && x !== 'site_worker_paid_office' && x !== 'site_float_returned'), ...MONEY_PERSON_NOTIFICATION_KINDS, ...PARTNER_PERSON_NOTIFICATION_KINDS]) {
      expect(list, k).toContain(`'${k}'`)
    }
  })

  it('الطرق: كلّ حاجة يقترحها الشريك لمن يقرّر فيها', () => {
    for (const route of ["('staff.price_proposed', 'prices.validate')", "('staff.material_proposed', 'catalog.validate')", "('staff.article_pending', 'suppliers.content')", "('staff.banner_pending', 'suppliers.content')", "('staff.model_submitted', 'citizens.models')"]) {
      expect(SQL).toContain(route)
    }
    expect(fn('notify_partner')).toContain('join users u on u.id = s.user_id and u.status = \'active\'')
  })

  it('الاقتراح ← الفريق، والقرار ← الشريك بالسبب', () => {
    const price = fn('on_material_price_event')
    expect(price).toContain("if tg_op = 'INSERT' and new.status = 'pending' then")
    expect(price).toContain("elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status in ('validated', 'refused') then")
    expect(price).toContain("'note', left(coalesce(new.decision_note, ''), 160)")
    const material = fn('on_material_proposal_event')
    expect(material).toContain('if new.proposed_by_supplier is null then')
    const article = fn('on_partner_article_event')
    expect(article).toContain("if new.status = 'pending' and (tg_op = 'INSERT' or old.status is distinct from 'pending') then")
    expect(article).toContain("'note', left(coalesce(new.refuse_reason, ''), 160)")
  })

  it('الشريك: الشعار، التفعيل والتوقيف، التثبّت', () => {
    const f = fn('on_supplier_partner_event')
    expect(f).toContain("if new.banner_status = 'pending' then")
    expect(f).toContain("if new.status is distinct from old.status and new.status in ('active', 'suspended') then")
    expect(f).toContain('if old.coordinates_verified_at is null and new.coordinates_verified_at is not null then')
    expect(SQL).toContain('create trigger suppliers_partner_notify_trg after update of banner_status, status, coordinates_verified_at on suppliers')
  })

  it('«شريك جديد سجّل»: كي يأكّد بروحو برك، موش مع التفعيل', () => {
    const f = fn('on_supplier_event')
    expect(f).toContain("elsif old.email_confirmed_at is null and new.email_confirmed_at is not null then\n    if new.status = 'pending' then")
    // الفرعين الآخرين كيما كانو
    expect(f).toContain("if new.email_confirmed_at is not null then\n      perform notify_staff('suppliers.manage', 'staff.partner_signup'")
    expect(f).toContain("perform notify_staff('suppliers.manage', 'staff.pack_request',")
  })

  it('الباك والتصاميم ووثائق المهمّة', () => {
    expect(SQL).toContain('create trigger partner_subscriptions_notify_trg after insert on partner_subscriptions')
    expect(fn('on_pack_invoice_paid')).toContain("'/fournisseur/abonnement/facture/' || new.id")
    const model = fn('on_architect_model_event')
    expect(model).toContain('if old.submitted_at is null and new.submitted_at is not null then')
    expect(model).toContain('elsif old.submitted_at is not null and new.submitted_at is null and new.refuse_reason is not null then')
    expect(model).toContain("elsif new.status = 'published' and old.status is distinct from 'published' then")
    expect(SQL).toContain('referencing new table as new_docs\n  for each statement execute function on_mission_documents_shared();')
  })

  it('صلاحيات الدوالّ مسكّرة', () => {
    expect(SQL).toContain('revoke execute on all functions in schema public from public, anon, authenticated;')
  })
})

describe('الجمل', () => {
  const row = (kind: string, payload: Record<string, string | number>) => ({ id: 1, kind, request_id: null, payload, link: '/fournisseur', read_at: null, created_at: '2026-11-28T15:00:00Z' })

  it('للفريق: الشريك واسم الحاجة', () => {
    expect(notificationLine(row('staff.price_proposed', { ref: 'MAT-00012', name: 'إسمنت', company: 'مواد الساحل' }), ar, 'ar').text).toBe('سوم جديد اقترحو مزوّد: مواد الساحل — إسمنت')
    expect(notificationLine(row('staff.banner_pending', { ref: 'FRN-0012', name: 'مواد الساحل', text: 'أحسن سوم في الساحل' }), ar, 'ar').text).toBe('شعار إشهار يستنّى المراجعة: مواد الساحل — «أحسن سوم في الساحل»')
    expect(notificationLine(row('staff.model_submitted', { ref: 'MOD-0003', name: 'فيلا 3 بيوت', name_fr: 'Villa 3 chambres', company: 'مكتب تجربة' }), fr, 'fr').text).toBe('Modèle d’architecte à valider: مكتب تجربة — Villa 3 chambres')
  })

  it('للشريك: القرار حسب الحالة، والسبب كي يترفض', () => {
    expect(notificationLine(row('price_decided', { ref: 'MAT-00012', name: 'إسمنت', status: 'validated' }), ar, 'ar').text).toBe('سومك تصادق عليه — إسمنت')
    expect(notificationLine(row('article_decided', { ref: 'ART-0004', name: 'باب خشب', status: 'refused', note: 'الصورة ناقصة' }), ar, 'ar').text).toBe('اختيارك ترفض — باب خشب: «الصورة ناقصة»')
    expect(notificationLine(row('banner_decided', { ref: 'FRN-0012', status: 'published' }), ar, 'ar').text).toBe('شعارك تنشر')
    expect(notificationLine(row('partner_status', { ref: 'FRN-0012', status: 'active' }), ar, 'ar').text).toBe('حسابك تفعّل')
    expect(notificationLine(row('partner_status', { ref: 'FRN-0012', status: 'suspended' }), ar, 'ar').text).toBe('حسابك توقّف')
    expect(notificationLine(row('model_decided', { ref: 'MOD-0003', name: 'فيلا', status: 'published' }), ar, 'ar').text).toBe('تصميمك تنشر — فيلا')
  })

  it('الباك ووثائق المهمّة', () => {
    expect(notificationLine(row('pack_subscribed', { pack: 'الظهور', pack_fr: 'Visibilité' }), ar, 'ar').text).toBe('تحلّ اشتراكك: الظهور')
    expect(notificationLine(row('pack_invoice_paid', { ref: 'FAC-0002', pack: 'الظهور', amount: 120 }), ar, 'ar').text).toContain('فاتورة الباك تخلّصت: الظهور — ')
    expect(notificationLine(row('mission_documents_shared', { ref: 'MIS-0002', title: 'رخصة البناء', count: 3 }), ar, 'ar').text).toBe('وثائق المشروع تشاركت معاك: رخصة البناء')
  })

  it('كلّ نوع عندو جملة بالعربي والفرنسي', () => {
    for (const dict of [ar, fr]) {
      const kinds = dict.notify.kinds as Record<string, string>
      for (const k of [...PARTNER_PERSON_NOTIFICATION_KINDS, 'staff.price_proposed', 'staff.material_proposed', 'staff.article_pending', 'staff.banner_pending', 'staff.model_submitted', 'price_validated_mine', 'price_refused_mine', 'material_validated_mine', 'material_refused_mine', 'article_published_mine', 'article_refused_mine', 'banner_published_mine', 'banner_refused_mine', 'model_published_mine', 'model_refused_mine', 'partner_activated', 'partner_suspended', 'partner_rejected']) {
        expect(kinds[k], k).toBeTruthy()
      }
    }
  })
})
