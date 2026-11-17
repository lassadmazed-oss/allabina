-- ============================================================
-- المرحلة 3 — التصرّف الإداري (الشطر 2)
-- المواطنون · مطالب السكن · تاريخها · وثائقها
-- كرّاس الشروط V1 — §9 · §11.5
-- ============================================================
-- 1. المعطيات المالية والعائلية في جدول وحدها، بصلاحية وحدها: من يرى ملفّ
--    المواطن لا يرى بالضرورة مداخيله. والمزوّد لا يصل أيّاً منهما (§10.3).
-- 2. «Les décisions d'acceptation et de financement doivent rester soumises
--    à validation humaine»: لا قبول ولا رفض إلّا بيد صاحب صلاحية القرار،
--    وبملاحظة مكتوبة.
-- 3. تاريخ المطلب يُكتب ولا يُعدَّل: كلّ تبديل حالة سطرٌ فيه.
-- ============================================================

create sequence citizen_ref_seq;

create table citizens (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default 'CIT-' || lpad(nextval('citizen_ref_seq')::text, 5, '0'),
  -- حسابه في المنصّة — يُربط مع بوّابة المواطن (المرحلة 4)
  user_id uuid unique references users (id) on delete set null,
  full_name text not null check (length(trim(full_name)) >= 2),
  -- ثمانية أرقام، بلا مفتاح البلاد
  phone text not null unique check (phone ~ '^[0-9]{8}$'),
  email text,
  governorate_code text not null references governorates (code),
  address text,
  notes text,
  created_by uuid references users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger citizens_updated before update on citizens
  for each row execute function set_updated_at();

-- ── الوضعية العائلية والمالية (§9) — صلاحية citizens.finance ──
create table financial_profiles (
  citizen_id uuid primary key references citizens (id) on delete cascade,
  family_status text check (family_status is null or family_status in ('single', 'married', 'divorced', 'widowed')),
  dependents smallint check (dependents is null or dependents between 0 and 30),
  -- مبالغ شهرية بالدينار
  income numeric(14, 3) check (income is null or income >= 0),
  spouse_income numeric(14, 3) check (spouse_income is null or spouse_income >= 0),
  charges numeric(14, 3) check (charges is null or charges >= 0),
  -- التمويل الذاتي: مبلغ جملي
  personal_contribution numeric(16, 3) check (personal_contribution is null or personal_contribution >= 0),
  note text,
  updated_by uuid references users (id),
  updated_at timestamptz not null default now()
);

-- ── مطالب السكن ─────────────────────────────────────────────
create type housing_request_status as enum (
  'new', 'under_study', 'missing_documents', 'pending_decision',
  'accepted_conditional', 'refused', 'in_progress', 'completed'
);
create sequence housing_request_ref_seq;

create table housing_requests (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default 'DEM-' || lpad(nextval('housing_request_ref_seq')::text, 5, '0'),
  citizen_id uuid not null references citizens (id) on delete restrict,
  -- «Type de logement recherché» — نفس قائمة المحاكي (§6.2)
  housing_type text not null check (housing_type in ('maison', 'appartement', 'autre')),
  governorate_code text not null references governorates (code),
  desired_area_m2 numeric(10, 2) check (desired_area_m2 is null or desired_area_m2 > 0),
  finishing_level_code text references finishing_levels (code),
  description text,
  status housing_request_status not null default 'new',
  assigned_to uuid references users (id),
  -- المشروع الذي يُنجَز به المطلب، إن وُجد
  project_id uuid references projects (id) on delete set null,
  created_by uuid references users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  decided_by uuid references users (id),
  decided_at timestamptz,
  decision_note text
);
create index housing_requests_citizen_idx on housing_requests (citizen_id, created_at desc);
create index housing_requests_status_idx on housing_requests (status);
create trigger housing_requests_updated before update on housing_requests
  for each row execute function set_updated_at();

-- ── تاريخ المطلب: تبديلات الحالة والمراسلات (§9 «Historique des échanges») ──
create table application_history (
  id bigint generated always as identity primary key,
  request_id uuid not null references housing_requests (id) on delete restrict,
  kind text not null check (kind in ('status', 'note', 'contact', 'document')),
  from_status housing_request_status,
  to_status housing_request_status,
  note text,
  created_by uuid references users (id),
  created_at timestamptz not null default now()
);
create index application_history_request_idx on application_history (request_id, created_at desc);
create trigger application_history_guard_trg before update or delete on application_history
  for each row execute function append_only_guard();

-- ── وثائق المطلب ────────────────────────────────────────────
create table application_documents (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references housing_requests (id) on delete restrict,
  -- «revenus» وثيقة مالية: تُقرأ بصلاحية citizens.finance وحدها
  kind text not null check (kind in ('identite', 'revenus', 'propriete', 'plan', 'autre')),
  title text not null check (length(trim(title)) >= 1),
  storage_path text not null unique,
  mime text not null,
  size_bytes int not null check (size_bytes > 0),
  uploaded_by uuid references users (id),
  created_at timestamptz not null default now()
);
create index application_documents_request_idx on application_documents (request_id);
create trigger application_documents_guard_trg before update or delete on application_documents
  for each row execute function append_only_guard();

-- الحالة والقرار لا يتبدّلان إلّا من الدالّة: تبديل مباشر يُرفض
create function housing_requests_guard() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'housing_requests: no delete — a request is kept';
  end if;
  if (new.status is distinct from old.status
      or new.decided_by is distinct from old.decided_by
      or new.decided_at is distinct from old.decided_at
      or new.decision_note is distinct from old.decision_note)
     and coalesce(current_setting('labina.status_change', true), '') <> 'on' then
    raise exception 'housing_requests: status changes go through set_housing_request_status';
  end if;
  return new;
end $$;
create trigger housing_requests_guard_trg before update or delete on housing_requests
  for each row execute function housing_requests_guard();

-- ── تبديل حالة مطلب: الانتقال المسموح + سطر في التاريخ، معاً ──
create function set_housing_request_status(
  p_request uuid, p_to housing_request_status, p_actor uuid, p_note text, p_project uuid default null
) returns void
language plpgsql as $$
declare
  r housing_requests;
  v_decision boolean;
begin
  select * into r from housing_requests where id = p_request for update;
  if not found then
    raise exception 'request not found';
  end if;

  if not (
       (r.status = 'new' and p_to = 'under_study')
    or (r.status = 'under_study' and p_to in ('missing_documents', 'pending_decision'))
    or (r.status = 'missing_documents' and p_to = 'under_study')
    or (r.status = 'pending_decision' and p_to in ('under_study', 'accepted_conditional', 'refused'))
    or (r.status = 'accepted_conditional' and p_to = 'in_progress')
    or (r.status = 'in_progress' and p_to = 'completed')
  ) then
    raise exception 'transition not allowed: % -> %', r.status, p_to;
  end if;

  v_decision := p_to in ('accepted_conditional', 'refused');
  -- القرار والوثائق الناقصة لا يُكتبان بلا ملاحظة: المواطن يُبلَّغ بها
  if (v_decision or p_to = 'missing_documents') and (p_note is null or length(trim(p_note)) < 3) then
    raise exception 'this status needs a note';
  end if;

  perform set_config('labina.status_change', 'on', true);
  update housing_requests
     set status = p_to,
         decided_by = case when v_decision then p_actor else decided_by end,
         decided_at = case when v_decision then now() else decided_at end,
         decision_note = case when v_decision then trim(p_note) else decision_note end,
         project_id = case when p_to = 'in_progress' and p_project is not null then p_project else project_id end
   where id = p_request;
  perform set_config('labina.status_change', 'off', true);

  insert into application_history (request_id, kind, from_status, to_status, note, created_by)
  values (p_request, 'status', r.status, p_to, nullif(trim(coalesce(p_note, '')), ''), p_actor);
end $$;

-- ── مطلب جديد: سطره وأوّل سطر في تاريخه ─────────────────────
create function create_housing_request(
  p_citizen uuid, p_type text, p_gov text, p_area numeric, p_level text, p_description text, p_actor uuid
) returns uuid
language plpgsql as $$
declare
  v_id uuid;
begin
  if not exists (select 1 from citizens where id = p_citizen) then
    raise exception 'citizen not found';
  end if;
  insert into housing_requests (citizen_id, housing_type, governorate_code, desired_area_m2, finishing_level_code, description, created_by)
  values (p_citizen, p_type, p_gov, p_area, p_level, p_description, p_actor)
  returning id into v_id;
  insert into application_history (request_id, kind, to_status, created_by) values (v_id, 'status', 'new', p_actor);
  return v_id;
end $$;

-- ── الصلاحيات ───────────────────────────────────────────────
insert into permissions (code, module, label_ar, label_fr) values
  ('citizens.read',    'citizens', 'الاطّلاع على المواطنين ومطالبهم',              'Consulter les citoyens et leurs demandes'),
  ('citizens.manage',  'citizens', 'تسجيل المواطنين ومعالجة المطالب',             'Enregistrer les citoyens et traiter les demandes'),
  ('citizens.finance', 'citizens', 'الاطّلاع على الوضعية العائلية والمالية',       'Consulter la situation familiale et financière'),
  ('citizens.decide',  'citizens', 'قرار القبول أو الرفض في مطلب',                'Décider l’acceptation ou le refus d’une demande')
on conflict (code) do nothing;

insert into role_permissions (role_id, permission_code)
select r.id, p.code
from (values
  ('super_admin', 'citizens.read'), ('super_admin', 'citizens.manage'),
  ('super_admin', 'citizens.finance'), ('super_admin', 'citizens.decide'),

  ('admin', 'citizens.read'), ('admin', 'citizens.manage'),
  ('admin', 'citizens.finance'), ('admin', 'citizens.decide'),

  ('resp_financier', 'citizens.read'), ('resp_financier', 'citizens.finance'),

  ('resp_technique', 'citizens.read'),

  ('agent_commercial', 'citizens.read'), ('agent_commercial', 'citizens.manage'), ('agent_commercial', 'citizens.finance')
) as m (role_code, permission_code)
join roles r on r.code = m.role_code
join permissions p on p.code = m.permission_code
on conflict do nothing;

-- ── مغلق على المفتاح العمومي، مفتوح للخادم ──────────────────
alter table citizens enable row level security;
alter table financial_profiles enable row level security;
alter table housing_requests enable row level security;
alter table application_history enable row level security;
alter table application_documents enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
