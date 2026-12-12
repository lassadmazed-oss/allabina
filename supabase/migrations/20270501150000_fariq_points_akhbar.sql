-- الفريق: النقاط والأخبار (Saif، 12/12/2026: «add another box for the company team … what they worked, updates, the
-- points system … what they did in the platform»؛ اختار «نقاط + البريم»).
--
-- النقاط ما عندهاش دفتر: تتحسب من سجلّ التدقيق (audit_logs) — كلّ فعل عملو واحد من الفريق ياخذ نقاط القاعدة متاعو.
-- القواعد تتبدّل من الإدارة (/admin/equipe/points): فعل ← نقاط. فعل بلا قاعدة = 0. البريم (الفلوس) يقعد كيما هو.
-- الأخبار: الإدارة تكتب للفريق؛ الإنجازات (شريك جديد، عرض تبعث، قصّة تنشرت…) تطلع وحدها من نفس السجلّ.

create table if not exists team_point_rules (
  action text primary key check (action ~ '^[a-z_]+\.[a-z_.]+$' and length(action) <= 80),
  points integer not null check (points between -100 and 1000),
  updated_by uuid references users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists team_point_rules_updated on team_point_rules;
create trigger team_point_rules_updated before update on team_point_rules
  for each row execute function set_updated_at();
alter table team_point_rules enable row level security;

-- البداية: الأفعال اللي تجيب خدمة حقيقية (الإدارة تبدّلهم، تزيد، ولّا تنحّي)
insert into team_point_rules (action, points) values
  ('report.submit', 2),
  ('report.validate', 1),
  ('tache.weekly_send', 2),
  ('tache.story_send', 3),
  ('tache.metre_send', 3),
  ('request.status', 1),
  ('estimate.submit', 5),
  ('estimate.final', 5),
  ('metre.validate', 3),
  ('client_offer.send', 5),
  ('project.create', 10),
  ('project.payment_add', 2),
  ('site.handover', 20),
  ('purchase.order_create', 2),
  ('prospect.contact', 1),
  ('prospect.signup', 10),
  ('supplier.activate', 10),
  ('pack.subscribe', 10),
  ('pack.invoice_paid', 5),
  ('card.activate', 5),
  ('story.publish', 10),
  ('social.approve', 2)
on conflict (action) do nothing;

create table if not exists team_news (
  id uuid primary key default gen_random_uuid(),
  author_id uuid references users (id) on delete set null,
  body text not null check (length(trim(body)) between 1 and 2000),
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists team_news_live on team_news (pinned desc, created_at desc) where deleted_at is null;
alter table team_news enable row level security;

-- ── الإشعار: خبر جديد للفريق (Saif، 12/12/2026: «build it») ─────────
-- نفس القائمة متاع 20270430120000_prime_tashih.sql (آخر تعريف على v1) + team_news (للفريق الكلّ، بلا اللي كتب).
-- اللي يعاود يعرّف القاعدة هذي من بعد، يبدا من القائمة هذي.
alter table notifications drop constraint if exists notifications_kind_check;
alter table notifications add constraint notifications_kind_check
  check (kind in (
    'request_status', 'account', 'details_request', 'rfq', 'quote_accepted', 'quote_declined',
    'order_sent', 'client_offer', 'staff.request_new', 'staff.offer_answered', 'staff.complement', 'staff.pro_application',
    'staff.ad_request', 'staff.report_submitted', 'staff.estimate_submitted', 'staff.partner_signup', 'staff.pack_request', 'partner.lead',
    'partner.chosen', 'staff.partner_lead', 'staff.password_reset', 'staff.citizen_new', 'staff.site_need', 'site_need_decided',
    'story_mission', 'staff.site_delivery', 'partner.mission', 'staff.mission', 'staff.site_transport', 'site_transport_decided',
    'staff.report_issue', 'site_report_returned', 'site_report_validated', 'site_task_assigned', 'site_task_done', 'site_member_added',
    'site_advance_given', 'staff.site_need_approved', 'staff.purchase_submitted', 'purchase_decided', 'staff.purchase_validated', 'purchase_quote_received',
    'order_cancelled', 'staff.invoice_recorded', 'invoice_paid', 'project_lead_assigned', 'staff.price_proposed', 'price_decided',
    'staff.material_proposed', 'material_decided', 'staff.article_pending', 'article_decided', 'staff.banner_pending', 'banner_decided',
    'partner_status', 'partner_verified', 'pack_subscribed', 'pack_invoice_paid', 'staff.model_submitted', 'model_decided',
    'mission_documents_shared', 'request_assigned', 'staff.client_document', 'client_document_added', 'offer_withdrawn', 'estimate_decided',
    'staff.estimate_validated', 'staff.metre_validated', 'account_rights_changed', 'admin_opened', 'admin_closed', 'prospect_assigned',
    'prospect_signed_up', 'staff.prospect_referred', 'staff.story_media', 'client_site_report', 'staff.site_advance_request', 'site_advance_refused',
    'staff.site_worker_no_rate', 'staff.site_no_report', 'site_pay_day', 'site_worker_rate_changed', 'site_worker_paid_office', 'site_float_returned',
    'staff.consultation', 'staff.rfq_response', 'rfq_team_reply', 'lead_replied', 'staff.choices_sent', 'prospect_mission',
    'staff.prospect_story', 'prospect_story_decided', 'staff.card_request', 'card_activated', 'card_use', 'card_use_decided',
    'staff.card_use_refused', 'prime_line_added', 'staff.prime_closed', 'staff.prime_approved', 'prime_approved', 'prime_paid',
    'prime_correction', 'team_news'
  ));

-- السلّم: من الخادم برك (service_role)، كيما بقيّة الجداول
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
