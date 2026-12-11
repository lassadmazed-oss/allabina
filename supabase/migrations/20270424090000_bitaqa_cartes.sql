-- «بطاقة اللّبنة» — القطعة الثانية (11/12/2026، صاحب المشروع: «ابدا بالقطعة الثانية»): التفعيل والبطاقة نفسها.
--
-- 1. الفريق يقبض الـ50 د كاش من الحريف (اللي طلبها في القطعة الأولى) ويضغط «قبضنا … فعّل البطاقة»: سطر في cards برقم
--    LB-00001، صالحة 12 شهر من نهار الخلاص، بالاسم اللي يتطبع عليها، والسوم والأداء كيما كانو نهارها (الوصل يتعاود
--    يتطبع بنفس الأرقام حتّى كان السوم ولّا الأداء تبدّلو من بعد). البطاقة متاع الطلب واحدة (request_id unique).
-- 2. token: سرّ عشوائي في رمز QR اللي على البطاقة ← صفحة التحقّق العمومية (صالحة؟ حتّى وقتاش؟ الاسم الأوّل برك).
-- 3. «ألغي البطاقة» بسبب مكتوب (غلطة في الحريف ولّا في الخلاص): الحالة تولّي cancelled، وما يتمحى حتّى سطر.
-- 4. إشعار للحريف «بطاقتك تفعّلت» (الجرس برك، بلا SMS ولا إيميل): نوع 'card_activated'.
--
-- الحريف يتمسح من السلّة (purge_citizen)؟ البطاقة تقعد بالاسم والرقم (citizen_id يولّي فارغ): خلاص تسجّل ما يضيعش.
-- هذا الترحيل يزيد برك: جدول جديد وقاعدة الإشعارات بنفس الأنواع + نوع واحد.

create sequence if not exists card_number_seq;

create table cards (
  id uuid primary key default gen_random_uuid(),
  number text not null unique default 'LB-' || lpad(nextval('card_number_seq')::text, 5, '0'),
  citizen_id uuid references citizens (id) on delete set null,
  request_id uuid unique references card_requests (id) on delete set null,
  -- الاسم كيما يتطبع على البطاقة (الفريق ينجم يصلّحو نهار التفعيل)
  holder_name text not null check (length(trim(holder_name)) between 2 and 60),
  locale text not null default 'ar' check (locale in ('ar', 'fr')),
  token text not null unique check (token ~ '^[A-Za-z0-9_-]{16,64}$'),
  -- السوم بالأداء ونسبة الأداء نهار الخلاص
  price_ttc numeric(10, 3) not null check (price_ttc > 0),
  vat_percent numeric(5, 2) not null check (vat_percent >= 0 and vat_percent < 100),
  pay_method text not null default 'cash' check (pay_method in ('cash')),
  paid_on date not null,
  valid_until date not null,
  received_by uuid references users (id) on delete set null,
  status text not null default 'active' check (status in ('active', 'cancelled')),
  cancel_reason text check (cancel_reason is null or char_length(cancel_reason) between 3 and 300),
  cancelled_by uuid references users (id) on delete set null,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  constraint cards_dates_check check (valid_until > paid_on),
  constraint cards_cancel_check check ((status = 'cancelled') = (cancelled_at is not null and cancel_reason is not null))
);
alter table cards enable row level security;
create index cards_citizen_idx on cards (citizen_id, created_at desc);
create index cards_created_idx on cards (created_at desc);

-- الإشعار للحريف: نفس القائمة متاع 20270422090000_bitaqa.sql (آخر تعريف على v1) + 'card_activated'.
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
    'staff.card_request', 'card_activated'
  ));

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
