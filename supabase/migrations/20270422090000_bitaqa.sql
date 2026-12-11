-- «بطاقة اللّبنة» — القطعة الأولى (11/12/2026). صاحب المشروع، على دراستو «ALLABINA HOME+»: «السوم 50 دينار تو تاكس …
-- يخلص الحريف كاش … البطاقة المادية توّا … اسم اللبنة … الشعار دارك تستاهل أكثر وانت تخلص أقل … الشركاء الكل وكل حد
-- قداش يعطي تخفيض»، ثمّ «باهي ابدا بالقطعة الأولى».
--
-- 1. كلّ شريك يحدّد تخفيضو لحاملي البطاقة: نسبة (من 1 إلى 50 %) وشرط قصير اختياري بالعربي وبالفرنسي. الشريك يكتبو في
--    فضاءو، والفريق ينجم يصلّحو ولّا ينحّيه من ملفّ الشريك. فارغ = الشريك ما يشاركش.
-- 2. الحريف المسجّل يطلب البطاقة: سطر في card_requests، والفريق يتبلّغ بالجرس («staff.card_request»، للّي يتبعو
--    المطالب) ويكلّمو باش يقبض الـ50 د كاش. التفعيل والبطاقة نفسها (الرقم، QR، الطباعة) في القطعة الثانية.
--
-- هذا الترحيل يزيد برك: أعمدة فارغة وجدول جديد وقاعدة الإشعارات بنفس الأنواع + نوع واحد. حتّى سطر ما يتبدّل ولا يتمحى.

alter table suppliers
  add column if not exists card_discount numeric(4, 1),
  add column if not exists card_terms text,
  add column if not exists card_terms_fr text,
  add column if not exists card_updated_at timestamptz;
alter table suppliers drop constraint if exists suppliers_card_discount_check;
alter table suppliers add constraint suppliers_card_discount_check check (card_discount is null or (card_discount >= 1 and card_discount <= 50));
alter table suppliers drop constraint if exists suppliers_card_terms_check;
alter table suppliers add constraint suppliers_card_terms_check check (card_terms is null or char_length(card_terms) between 2 and 160);
alter table suppliers drop constraint if exists suppliers_card_terms_fr_check;
alter table suppliers add constraint suppliers_card_terms_fr_check check (card_terms_fr is null or char_length(card_terms_fr) between 2 and 160);

create table card_requests (
  id uuid primary key default gen_random_uuid(),
  -- الحريف اللي طلبها؛ الاسم والرقم كيما كانو نهار الطلب (الفريق يكلّمو عليهم)
  citizen_id uuid references citizens (id) on delete set null,
  full_name text not null check (length(trim(full_name)) between 2 and 120),
  phone text not null check (phone ~ '^[0-9]{8}$'),
  locale text not null default 'ar' check (locale in ('ar', 'fr')),
  -- جديد · كلّمناه · تسكّر (ما يتمحى حتّى طلب)
  status text not null default 'new' check (status in ('new', 'called', 'closed')),
  handled_by uuid references users (id) on delete set null,
  handled_at timestamptz,
  created_at timestamptz not null default now()
);
alter table card_requests enable row level security;
create index card_requests_created_idx on card_requests (created_at desc);
-- طلب واحد مفتوح لكلّ حريف: يعاود يطلب كان كي يتسكّر اللي قبلو
create unique index card_requests_open_idx on card_requests (citizen_id) where status <> 'closed' and citizen_id is not null;

-- الإشعار للفريق: نفس القائمة متاع 20270420090000_prospect_missions.sql (آخر تعريف على v1) + زوز أنواع «قصّة النجاح
-- متاع العون» ('staff.prospect_story' و'prospect_story_decided'، ترحيل 20270421090000_prospect_stories اللي يحضّر فيه شات
-- آخر في نفس النهار — هوني باش ما يطيحش حتّى واحد كان نزل قبل ولّا بعد) + 'staff.card_request'.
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
    'staff.card_request'
  ));

-- شكون يتبلّغ: اللي يتبعو المطالب (كيما «احجز استشارة»)
insert into notification_routes (kind, permission_code) values ('staff.card_request', 'citizens.requests')
on conflict (kind) do nothing;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
