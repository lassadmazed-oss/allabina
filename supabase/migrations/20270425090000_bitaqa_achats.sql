-- «بطاقة اللّبنة» — القطعة الثالثة (11/12/2026، صاحب المشروع: «باهي ابدا بالقطعة الثالثة»): الشريك يسجّل الشراء.
--
-- 1. الشريك يمسح رمز البطاقة، وهو داخل بحساب شركتو (مفعّل، وحاطط نسبة تخفيض): يكتب مبلغ الشراء قبل التخفيض، والموقع
--    يحسب التخفيض بنسبتو هو (ما يبدّلهاش وقت التسجيل) ويقلّو قدّاش يخلّص الحريف. سطر في card_uses «يستنّى».
-- 2. الحريف يلقى إشعار في الجرس ('card_use') ويأكّد في «بطاقتي» ولّا يقول «موش أنا». عدّاد «وفّرت حتّى توّا» يحسب
--    المأكّد برك.
-- 3. الشريك يتبلّغ بالجواب ('card_use_decided'، فضاء الشركة من رابطو «/fournisseur…»)، و«موش أنا» يبلّغ الفريق
--    ('staff.card_use_refused') اللي يتبع الطلبات (citizens.requests).
--
-- ما نمسّو حتّى فلوس: الخلاص بين الحريف والشريك كيما العادة. حتّى سطر ما يتمحى. اسم الشركة ونسبتها يتحفظو نهار
-- التسجيل (الشركة تتمسح من السلّة؟ supplier_id يولّي فارغ والتاريخ يقعد). المبالغ بالدينار بثلاث أرقام بعد الفاصل.
-- هذا الترحيل يزيد برك: جدول جديد، قاعدة الإشعارات بنفس الأنواع + ثلاثة، وطريق واحد للفريق.

create table card_uses (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references cards (id) on delete restrict,
  supplier_id uuid references suppliers (id) on delete set null,
  supplier_name text not null check (char_length(trim(supplier_name)) between 1 and 200),
  -- مبلغ الشراء قبل التخفيض، النسبة نهار التسجيل، والتخفيض المحسوب (للمليم)
  amount numeric(12, 3) not null check (amount >= 1 and amount <= 9999999),
  discount_percent numeric(4, 1) not null check (discount_percent between 1 and 50),
  saving numeric(12, 3) not null check (saving >= 0 and saving < amount),
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'refused')),
  recorded_by uuid references users (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  constraint card_uses_decided_check check ((status = 'pending') = (decided_at is null))
);
alter table card_uses enable row level security;
create index card_uses_card_idx on card_uses (card_id, created_at desc);
create index card_uses_supplier_idx on card_uses (supplier_id, created_at desc);

-- الإشعارات: نفس القائمة متاع 20270424090000_bitaqa_cartes.sql (آخر تعريف على v1) + ثلاثة أنواع.
-- اللي يعاود يعرّف القاعدة هذي من بعد، يبدا من القائمة هذي.
alter table notifications drop constraint if exists notifications_kind_check;
alter table notifications add constraint notifications_kind_check
  check (kind in (
    'request_status', 'account', 'details_request', 'rfq', 'quote_accepted', 'quote_declined', 'order_sent', 'client_offer',
    'staff.request_new', 'staff.offer_answered', 'staff.complement', 'staff.pro_application', 'staff.ad_request',
    'staff.report_submitted', 'staff.estimate_submitted', 'staff.partner_signup', 'staff.pack_request',
    'partner.lead', 'partner.chosen', 'staff.partner_lead',
    'staff.password_reset', 'staff.citizen_new',
    'staff.site_need', 'site_need_decided',
    'story_mission',
    'staff.site_delivery',
    'partner.mission', 'staff.mission',
    'staff.site_transport', 'site_transport_decided',
    'staff.report_issue',
    'site_report_returned', 'site_report_validated',
    'site_task_assigned', 'site_task_done',
    'site_member_added', 'site_advance_given',
    'staff.site_need_approved',
    'staff.purchase_submitted', 'purchase_decided', 'staff.purchase_validated', 'purchase_quote_received',
    'order_cancelled', 'staff.invoice_recorded', 'invoice_paid',
    'project_lead_assigned',
    'staff.price_proposed', 'price_decided',
    'staff.material_proposed', 'material_decided',
    'staff.article_pending', 'article_decided',
    'staff.banner_pending', 'banner_decided',
    'partner_status', 'partner_verified',
    'pack_subscribed', 'pack_invoice_paid',
    'staff.model_submitted', 'model_decided',
    'mission_documents_shared',
    'request_assigned', 'staff.client_document', 'client_document_added', 'offer_withdrawn',
    'estimate_decided', 'staff.estimate_validated', 'staff.metre_validated',
    'account_rights_changed', 'admin_opened', 'admin_closed',
    'prospect_assigned', 'prospect_signed_up', 'staff.prospect_referred',
    'staff.story_media',
    'client_site_report',
    'staff.site_advance_request', 'site_advance_refused',
    'staff.site_worker_no_rate', 'staff.site_no_report', 'site_pay_day', 'site_worker_rate_changed',
    'site_worker_paid_office', 'site_float_returned',
    'staff.consultation',
    'staff.rfq_response', 'rfq_team_reply',
    'lead_replied',
    'staff.choices_sent',
    'prospect_mission',
    'staff.prospect_story', 'prospect_story_decided',
    'staff.card_request', 'card_activated',
    'card_use', 'card_use_decided', 'staff.card_use_refused'
  ));

-- «موش أنا»: للّي يتبعو طلبات البطاقة (نفس طريق 'staff.card_request')
insert into notification_routes (kind, permission_code) values ('staff.card_use_refused', 'citizens.requests')
on conflict (kind) do nothing;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
