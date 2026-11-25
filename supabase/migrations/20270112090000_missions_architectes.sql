-- مهام المعماريين (الـCRM، الدفعة الثالثة، 25/11/2026). خطّة الشركاء: «فضاء المعماري: الملف المهني، الأعمال
-- والاختصاصات، التوفّر، والمهام المسندة. يشوف الوثائق اللازمة للمهمة، ويرفع عرض المهمة والبلانات والتقارير. ما
-- يدخلش لملفات مشاريع أخرى.» و«نوضّحوا كيفاش يستقبل مهمة، يحدّد نطاقها وآجالها وأتعابها، ويرفع البلانات
-- والتقارير في ملف المشروع. طريقة الإسناد والأتعاب تتّفق عليها قبل كل مهمة.» وقبل الحملة: «نجرّبوا عمليًا … مهمة
-- لمعماري على مشروع تجريبي، من الإسناد حتى الردّ واعتماد اللبنة.»
--
-- المسار: بُعثت (اللَّبنة) → عرض (المعماري: النطاق، الأجل، الأتعاب) → مقبولة (اللَّبنة تعتمد العرض) → سُلّمت
-- (المعماري يرفع خدمته) → مكمّلة (اللَّبنة تستلم). ونهايات: اعتذر (المعماري)، العرض مرفوض (اللَّبنة)، ملغاة.
-- «النشط» في الـCRM: معماري عندو مهمة مقبولة على الأقل.

-- ── 1. العلامة ──────────────────────────────────────────────
insert into permissions (code, module, label_ar, label_fr) values
  ('projects.missions', 'projects', 'يكلّف معماري بمهمة في مشروع، يعتمد عرضه ويستلم خدمته', 'Confier une mission à un architecte sur un projet, valider son offre et réceptionner son travail')
on conflict (code) do nothing;

-- يوم التبديل: نفس اللي يفتحو المشاريع ويعدّلو بطاقاتها (projects.file)، بدورهم كما هو في القاعدة اليوم، وبما
-- زِيد لشخص ولّا نُزع منه. نفس شكل التقسيمات اللي قبلها؛ هنا «القديمة» ما تتقاعدش: تقعد كيما هي.
create temporary table permission_splits (old_code text not null, new_code text not null);
insert into permission_splits (old_code, new_code) values
  ('projects.file', 'projects.missions');

insert into role_permissions (role_id, permission_code)
select rp.role_id, s.new_code
from role_permissions rp
join permission_splits s on s.old_code = rp.permission_code
on conflict do nothing;

insert into user_permissions (user_id, permission_code, granted, set_by, set_at)
select x.user_id, s.new_code, x.granted, x.set_by, x.set_at
from user_permissions x
join permission_splits s on s.old_code = x.permission_code
on conflict (user_id, permission_code) do nothing;

drop table permission_splits;

-- ── 2. المهام ───────────────────────────────────────────────
create sequence architect_mission_ref_seq;
create table architect_missions (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default 'MS-' || lpad(nextval('architect_mission_ref_seq')::text, 4, '0'),
  project_id uuid not null references projects (id) on delete restrict,
  -- المعماري ولّا المعماري الداخلي (حساب شريك)
  supplier_id uuid not null references suppliers (id) on delete restrict,
  kind text not null check (kind in ('etude', 'coordination', 'suivi')),
  title text not null check (length(trim(title)) between 3 and 160),
  scope text not null check (length(trim(scope)) between 3 and 2000),
  wanted_by date,
  status text not null default 'sent' check (status in ('sent', 'offered', 'accepted', 'delivered', 'done', 'declined', 'refused', 'cancelled')),
  -- عرض المعماري: النطاق كيما فهمو، الأجل، والأتعاب دون أداء
  offer_scope text check (offer_scope is null or length(offer_scope) <= 2000),
  offer_due date,
  offer_fee_ht numeric(14, 3) check (offer_fee_ht is null or offer_fee_ht > 0),
  offer_note text check (offer_note is null or length(offer_note) <= 1000),
  offered_at timestamptz,
  -- قرار اللَّبنة على العرض، واعتذار المعماري
  decided_at timestamptz,
  decided_by uuid references users (id),
  decision_note text check (decision_note is null or length(decision_note) <= 1000),
  delivered_at timestamptz,
  delivery_note text check (delivery_note is null or length(delivery_note) <= 1000),
  closed_at timestamptz,
  created_by uuid references users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- العرض كامل قبل ما يتحسب عرض
  constraint architect_missions_offer_complete check (status in ('sent', 'declined', 'cancelled') or (offer_due is not null and offer_fee_ht is not null and offered_at is not null))
);
create index architect_missions_project_idx on architect_missions (project_id, created_at desc);
create index architect_missions_supplier_idx on architect_missions (supplier_id, created_at desc);
alter table architect_missions enable row level security;

-- الوثائق اللي يشوفها المعماري: الفريق يختارها من وثائق المشروع، وما يشوف حتّى وثيقة أخرى
create table architect_mission_documents (
  mission_id uuid not null references architect_missions (id) on delete cascade,
  document_id uuid not null references project_documents (id) on delete restrict,
  primary key (mission_id, document_id)
);
alter table architect_mission_documents enable row level security;

-- خدمة المعماري (بلانات وتقارير) تتحطّ في ملف المشروع، مربوطة بالمهمة
alter table project_documents add column mission_id uuid references architect_missions (id) on delete restrict;
create index project_documents_mission_idx on project_documents (mission_id) where mission_id is not null;

-- ── 3. الإشعارات ────────────────────────────────────────────
-- للمعماري: مهمة جديدة، وقرار اللَّبنة على عرضه. للفريق: عرض وصل، خدمة تسلّمت (لمن يكلّف المعماريين).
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
    -- النقلة كطلب وحدها (20270113090000_naqla.sql، جلسة أخرى): كيفما يتنشر الأوّل، القائمة تقعد كاملة
    'staff.site_transport', 'site_transport_decided'
  ));
insert into notification_routes (kind, permission_code) values ('staff.mission', 'projects.missions')
on conflict (kind) do nothing;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
