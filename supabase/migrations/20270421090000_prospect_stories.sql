-- «قصّة النجاح متاع العون» (11/12/2026، Saif: «زيدوا التاش نتاع يعمل … يصور ويبعث في الرابور … ساكسس ستوري، يبعث قصة
-- النجاح نتاعو هو … ينجم دونك يوضحها ويوثقها بصور ولا بفيديوهات»، ثمّ «قصّة النجاح داخلية، والمدير يقبلها قبل النشر»،
-- ثمّ «نبني «أ» بالخطّة هذي»).
--
-- شركة حلّت حسابها من عند العون ← العون يوثّق كيفاش نجحت: سطرين + صور (حتّى 6) + فيديو اختياري. قصّة وحدة لكلّ شركة.
-- الحالات: 'draft' (يكتب ويهبّط) ← 'pending' (بعثها للإدارة: 'staff.prospect_story' للّي يتابع الشركاء) ← 'approved'
-- (المدير قبلها: تبان للفريق) ولّا 'returned' (رجّعها بسبب: العون يصلّح ويعاود يبعث). 'prospect_story_decided' للعون.
-- داخلية: ما تطلع حتّى بلاصة للعموم. الصور في سلّة صور الحضائر ('site-photos'، بلا GPS ولا EXIF) والفيديو في 'site-videos'
-- (خاصّة، روابط موقّعة)، وتتقرا من /api/files/prospect-story/<id> للفريق برك. قراية وكتابة من الخادم (service role).

create table partner_prospect_stories (
  id uuid primary key default gen_random_uuid(),
  prospect_id uuid not null unique references partner_prospects (id) on delete cascade,
  agent_id uuid not null references users (id) on delete cascade,
  body text not null default '' check (length(body) <= 1000),
  status text not null default 'draft' check (status in ('draft', 'pending', 'approved', 'returned')),
  review_note text check (review_note is null or length(review_note) <= 500),
  reviewed_by uuid references users (id) on delete set null,
  reviewed_at timestamptz,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index partner_prospect_stories_agent_idx on partner_prospect_stories (agent_id, status);
create index partner_prospect_stories_status_idx on partner_prospect_stories (status, sent_at desc);

alter table partner_prospect_stories enable row level security;

create table partner_prospect_story_media (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null references partner_prospect_stories (id) on delete cascade,
  kind text not null check (kind in ('photo', 'video')),
  storage_path text not null,
  mime text not null,
  size_bytes bigint check (size_bytes is null or size_bytes > 0),
  created_by uuid references users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index partner_prospect_story_media_story_idx on partner_prospect_story_media (story_id, created_at);

alter table partner_prospect_story_media enable row level security;

-- إشعارات القصّة: نفس قائمة 20270420090000 + زوز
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
    'staff.prospect_story',
    'prospect_story_decided'
  ));
