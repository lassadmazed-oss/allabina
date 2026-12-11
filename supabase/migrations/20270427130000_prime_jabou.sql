-- البريم، القطعة 2 (11/12/2026، Saif: «ابنيها بالاقتراحات هذي»):
--   · «جابو» في بطاقة المشروع: شكون من الفريق جاب الحريف (ملفّ موظّف). دفعات الحريف تتحسبلو بقواعد دورو، كيما أعضاء المشروع؛
--     فارغة = الحريف جا وحدو من الموقع. يبدّلها اللي عندو حقّ العقد (projects.contract).
--   · السطور اليدوية: المدير يزيد لموظّف وحدات من قاعدة نشاط «يدوي» (الدراسات) في ثلاثي، بالسبب؛ «نحّيه» ما يمسحش، يعلّم برك.
--   · إشعار للموظّف كي يتزادلو سطر.

-- ── 1. «جابو» ──────────────────────────────────────────────
alter table projects
  add column if not exists brought_by_staff uuid references staff_files (id) on delete set null;
create index if not exists projects_brought_by_idx on projects (brought_by_staff) where brought_by_staff is not null;

-- ── 2. السطور اليدوية ──────────────────────────────────────
create table if not exists prime_lines (
  id uuid primary key default gen_random_uuid(),
  -- الثلاثي: 2027-Q1، 2027-Q2…
  quarter text not null check (quarter ~ '^[0-9]{4}-Q[1-4]$'),
  staff_id uuid not null references staff_files (id) on delete cascade,
  rule_id uuid not null references prime_rules (id),
  quantity integer not null check (quantity between 1 and 999),
  note text not null check (char_length(trim(note)) between 2 and 300),
  project_id uuid references projects (id) on delete set null,
  created_by uuid references users (id),
  created_at timestamptz not null default now(),
  removed_at timestamptz,
  removed_by uuid references users (id),
  check ((removed_at is null) = (removed_by is null))
);
create index if not exists prime_lines_quarter_idx on prime_lines (quarter, staff_id) where removed_at is null;
alter table prime_lines enable row level security;

-- ── 3. الإشعارات ───────────────────────────────────────────
-- نفس القائمة متاع 20270425090000_bitaqa_achats.sql (آخر تعريف على v1) + 'prime_line_added'.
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
    'card_use', 'card_use_decided', 'staff.card_use_refused',
    'prime_line_added'
  ));

-- ── الحقوق: الخادم برك (كيما بقيّة الجداول) ─────────────────
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
