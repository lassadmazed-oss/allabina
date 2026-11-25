-- مراحل الـCRM وبطاقة الشريك (25/11/2026) — خطّة الشركاء قبل الحملة للعموم: «الهدف: 500 مزوّد و50 معماري
-- عندهم فضاء مفعّل … نبدأوا بصفاقس»، و«أول خدمة غدوة: المنسّق والمطوّر يركّبوا مراحل الـCRM وبطاقة الشريك».
--
-- «شركات نتّصل بها» (partner_prospects) تولّي الـCRM متاع الشركاء: المسار
--   جديد → مؤهّل → تمّ الاتصال → موعد → موافقة مبدئية → دعوة → بيانات قيد المراجعة → مفعّل
-- وزوز نهايات: مؤجّل بتاريخ رجوع، ولّا مرفوض بسبب. «حساب مخلوق ما يتحسبش شريك مفعّل»: «مفعّل» ما يتحطّش
-- كان كي تكون الجهة مربوطة بحساب شريك يعدّي شروط التفعيل (تتفحص في البرنامج، lib/prospects.ts).
-- لا شيء يُمحى.

-- ── 0. نسخة من الحالات قبل ما تتبدّل ──
create table sauvegarde_prospects_statuts as select id, status from partner_prospects;
alter table sauvegarde_prospects_statuts enable row level security;

-- ── 1. المراحل ──
-- interested (مهتمّ) ← agreed (موافقة مبدئية)؛ signed (سجّل) ← review (بيانات قيد المراجعة): الحساب المخلوق
-- ما زال ما تفعّلش بالشروط الجديدة.
alter table partner_prospects drop constraint partner_prospects_status_check;
update partner_prospects set status = 'agreed' where status = 'interested';
update partner_prospects set status = 'review' where status = 'signed';
alter table partner_prospects add constraint partner_prospects_status_check check (status in (
  'new', 'qualified', 'contacted', 'meeting', 'agreed', 'invited', 'review', 'active', 'postponed', 'refused'
));

-- ── 2. بطاقة الشريك ──
alter table partner_prospects
  add column contact_name text check (contact_name is null or length(contact_name) <= 120),
  add column contact_role text check (contact_role is null or length(contact_role) <= 80),
  add column email text check (email is null or length(email) <= 160),
  add column governorate_code text references governorates (code),
  -- مناطق التغطية / التدخّل: رموز الولايات
  add column coverage text[] not null default '{}' check (cardinality(coverage) <= 24),
  -- المسؤول عن الجهة في الفريق
  add column owner_id uuid references users (id),
  add column last_contact_at timestamptz,
  add column next_step text check (next_step is null or length(next_step) <= 200),
  add column next_step_on date,
  add column postponed_until date,
  add column refusal_reason text check (refusal_reason is null or length(refusal_reason) <= 300),
  -- حساب الشريك كي يسجّل: منّو تتفحص شروط التفعيل
  add column supplier_id uuid references suppliers (id) on delete set null,
  add column stage_changed_at timestamptz not null default now();

-- المرفوضين من قبل: السبب ما تكتبش وقتها
update partner_prospects set refusal_reason = coalesce(nullif(trim(note), ''), 'ما تسجّلش السبب (قبل 25/11/2026)')
  where status = 'refused' and refusal_reason is null;

alter table partner_prospects
  add constraint partner_prospects_postponed_date check (status <> 'postponed' or postponed_until is not null),
  add constraint partner_prospects_refused_reason check (status <> 'refused' or refusal_reason is not null),
  add constraint partner_prospects_active_partner check (status <> 'active' or supplier_id is not null);

create index partner_prospects_owner_idx on partner_prospects (owner_id, next_step_on);
create unique index partner_prospects_supplier_idx on partner_prospects (supplier_id) where supplier_id is not null;

-- ── 3. سجلّ الاتصال ──
-- كلّ مكالمة، زيارة، رسالة ولّا إيميل بنتيجتها؛ وكلّ تبديل مرحلة يتكتب وحدو (kind = 'stage').
create table partner_prospect_contacts (
  id uuid primary key default gen_random_uuid(),
  prospect_id uuid not null references partner_prospects (id) on delete cascade,
  kind text not null check (kind in ('call', 'visit', 'message', 'email', 'stage')),
  -- reached: جاوب / تلاقينا · no_answer: ما جاوبش
  outcome text check (outcome is null or outcome in ('reached', 'no_answer')),
  stage_from text,
  stage_to text,
  note text check (note is null or length(note) <= 500),
  created_by uuid references users (id),
  created_at timestamptz not null default now(),
  check (kind <> 'stage' or stage_to is not null)
);
create index partner_prospect_contacts_prospect_idx on partner_prospect_contacts (prospect_id, created_at desc);
create index partner_prospect_contacts_week_idx on partner_prospect_contacts (created_at);
alter table partner_prospect_contacts enable row level security;

-- ── 4. فضاء المعماري: مناطق التدخّل، المهام اللي ياخذها، وتوفّره ──
-- «المعماري يتحسب كي يتثبّت ملفّه المهني، يدخل لفضائه ويكمّل اختصاصاته، مناطق تدخّله، وطريقة استقبال
-- مهام اللبنة.» المهام: دراسة، تنسيق، متابعة ما يخصّ اختصاصه.
alter table suppliers
  add column zones text[] not null default '{}' check (cardinality(zones) <= 24),
  add column mission_types text[] not null default '{}' check (mission_types <@ array['etude', 'coordination', 'suivi']::text[]),
  add column availability text check (availability is null or availability in ('available', 'limited', 'busy'));
