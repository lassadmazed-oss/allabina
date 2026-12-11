-- «مهمّة من الإدارة للعون» (11/12/2026، Saif: «الإدارة المدير العام ينجم يعطيه ديما ثم مهمة … يقول له راهو مش تمشي
-- لهدايا اليوم عندك رونديفو على الساعة 3 مساء. دونك يدخلوا في البلانينغ نتاعو. اما فما ميساج يجي من الإدارة»، ثمّ «ابدا
-- بالمهمّة من الإدارة للعون»).
--
-- مهمّة = شركة (بطاقة من «الشركاء المحتملون») + عون + نهار (+ ساعة كان فمّا) + كلمة من الإدارة. تدخل في برنامج العون
-- (فوق لوحتو) ويوصلو إشعار 'prospect_mission' في الجرس. «تعملت» تتحسب: العون كتب حاجة (زيارة، مكالمة، مرحلة) على
-- الشركة هذيكا من بعد ما تعطاتلو — ما تتكتبش باليد. الإدارة تنجّم تنحّيها (cancelled_at).
-- قراية وكتابة من الخادم برك (service role)، كيما بقيّة جداول الـCRM.

create table partner_prospect_missions (
  id uuid primary key default gen_random_uuid(),
  prospect_id uuid not null references partner_prospects (id) on delete cascade,
  agent_id uuid not null references users (id) on delete cascade,
  due_on date not null,
  due_time time,
  note text check (note is null or length(note) <= 500),
  created_by uuid references users (id) on delete set null,
  created_at timestamptz not null default now(),
  cancelled_at timestamptz
);
create index partner_prospect_missions_agent_idx on partner_prospect_missions (agent_id, due_on);
create index partner_prospect_missions_prospect_idx on partner_prospect_missions (prospect_id);
alter table partner_prospect_missions enable row level security;

-- الإشعار للعون: نفس القائمة متاع 20270412090000_v4_notif_choices_sent.sql (آخر تعريف) + 'prospect_mission'.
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
    'prospect_mission'
  ));
