-- «احجز استشارة» (05/12/2026، من إضافات ملفّ Gemini اللي اختارها صاحب المشروع): من نتيجة الحاسبة، الزائر يخلّي
-- اسمو ورقمو ووين وصل في مشروعو ووقتاش يحبّ يبدا، والفريق يكلّمو. التقدير يتحسب من جديد في الخادم (موش الأرقام
-- اللي جات من المتصفّح) ويتسجّل مع الطلب. هذا الترحيل يزيد برك: لا جدول يتبدّل ولا سطر يتمحى.
--
-- ما يتبعث للزائر حتّى SMS ولا إيميل: الفريق يكلّمو بالتليفون. الإشعار للّي يتبعو المطالب (citizens.requests).

create table consultation_requests (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (length(trim(full_name)) between 2 and 120),
  phone text not null check (phone ~ '^[0-9]{8}$'),
  -- وين وصل: عندو أرض ويحضّر الرخصة · الرخصة والأمثلة حاضرين · الهيكل الأسود برك · يكمّل تشطيب بناية موجودة
  project_stage text not null check (project_stage in ('land', 'permit_ready', 'structure', 'finish_existing')),
  -- وقتاش يبدا: خلال شهر · خلال 3 أشهر · مازال يدرس ويلمّ في المعطيات
  start_when text not null check (start_when in ('month', 'quarter', 'studying')),
  -- التقدير كيما حسبتو الحاسبة في الخادم (النوع، المساحة، الطوابق، المرحلة، الجهة، من… إلى…، والرابط)
  estimate jsonb check (estimate is null or jsonb_typeof(estimate) = 'object'),
  citizen_id uuid references citizens (id) on delete set null,
  locale text not null default 'ar' check (locale in ('ar', 'fr')),
  -- جديد · كلّمناه · تسكّر (ما يتمحى حتّى طلب)
  status text not null default 'new' check (status in ('new', 'called', 'closed')),
  handled_by uuid references users (id) on delete set null,
  handled_at timestamptz,
  created_at timestamptz not null default now()
);
alter table consultation_requests enable row level security;
create index consultation_requests_created_idx on consultation_requests (created_at desc);
create index consultation_requests_phone_idx on consultation_requests (phone, created_at desc);

-- النوع الجديد في قائمة الإشعارات: القائمة الكاملة (كيما 20270301090000) + «staff.consultation»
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
    'staff.consultation'
  ));

-- شكون يتبلّغ: اللي يتبعو المطالب
insert into notification_routes (kind, permission_code) values ('staff.consultation', 'citizens.requests')
on conflict (kind) do nothing;

-- طلب جديد ← جرس للفريق بالاسم (بلا رقم في الجملة). الإشعار ما يكسرش الطلب
create or replace function on_consultation_request() returns trigger
language plpgsql as $$
begin
  perform notify_staff('citizens.requests', 'staff.consultation', jsonb_build_object('name', new.full_name), '/admin/consultations/' || new.id);
  return new;
exception when others then
  return new;
end $$;
drop trigger if exists consultation_requests_notify_trg on consultation_requests;
create trigger consultation_requests_notify_trg after insert on consultation_requests
  for each row execute function on_consultation_request();

-- حدّ الفورم (take_form_slot): «consultation» في lib/form-limit-rules.ts — الجدول نفسو ما يتبدّلش

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
