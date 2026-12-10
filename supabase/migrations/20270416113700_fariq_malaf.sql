-- «فريق اللّبنة» — المرحلة الأولى: ملفّ الموظّف (10/12/2026، Saif: «نبدا بالمرحلة الأولى، ملفّ الموظّف»).
-- من كرّاس الشروط الوظيفي «فريق اللّبنة»: «بطاقة المنصب تضبط القسم والمسؤول والمهام والمهارات والخبرة المطلوبة ومعايير
-- التقييم. يحتفظ النظام بتاريخ كل تعيين وتغيير مسؤول، ويعرض الهيكل حسب التاريخ.»
--
-- 1. العلامتان staff.read (يطّلع على الملفّات) و staff.manage (يفتحها ويعدّلها) — المدير العامّ والإدارة؛ والإدارة تعطيهم
--    لشكون تحبّ (الموارد البشرية) من بطاقة صلاحيات الشخص.
-- 2. الأقسام (staff_departments) وبطاقات المناصب (staff_positions).
-- 3. ملفّ الموظّف (staff_files): واحد لكلّ شخص، مربوط بحسابو كان عندو حساب (الحساب موش شرط: الملفّ ينجم يتحلّ قبل).
-- 4. التعيينات المؤرّخة (staff_assignments): كلّ تعيين وكلّ تبديل مسؤول سطر بتاريخ بدايتو، والقديم يتسكّر نهار قبل.
--    ما يتمسحش ولا يتبدّل تاريخو: هو التاريخ اللي يتعرض بيه الهيكل.
-- 5. الدوال: staff_open (يحلّ الملفّ بأوّل تعيين)، staff_assign (تعيين جديد ولّا مسؤول جديد)، staff_leave (خروج من الخدمة).
--
-- الترحيلة تزيد برك (جداول ودوال وعلامتين)، ما تمسّ حتّى جدول موجود.

-- ── 1. العلامتان ─────────────────────────────────────────────
insert into permissions (code, module, label_ar, label_fr) values
  ('staff.read', 'staff',
   'يطّلع على ملفّات الفريق: المنصب، المسؤول، تاريخ المباشرة وتاريخ التعيينات',
   'Consulte les dossiers de l’équipe : poste, responsable, date d’entrée et historique des affectations'),
  ('staff.manage', 'staff',
   'يفتح ملفّات الفريق ويعدّلها: بطاقات المناصب والأقسام، التعيين، تبديل المسؤول والخروج من الخدمة',
   'Ouvre et modifie les dossiers de l’équipe : fiches de poste et services, affectation, changement de responsable et départ')
on conflict (code) do nothing;

insert into role_permissions (role_id, permission_code)
select r.id, p.code
from (values
  ('super_admin', 'staff.read'),
  ('super_admin', 'staff.manage'),
  ('admin', 'staff.read'),
  ('admin', 'staff.manage')
) as m (role_code, permission_code)
join roles r on r.code = m.role_code
join permissions p on p.code = m.permission_code
on conflict do nothing;

-- ── 2. الأقسام وبطاقات المناصب ───────────────────────────────
create table if not exists staff_departments (
  id uuid primary key default gen_random_uuid(),
  name_ar text not null check (length(trim(name_ar)) between 2 and 80),
  name_fr text check (name_fr is null or length(name_fr) <= 80),
  active boolean not null default true,
  created_by uuid references users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists staff_departments_name_idx on staff_departments (lower(trim(name_ar)));
drop trigger if exists staff_departments_updated on staff_departments;
create trigger staff_departments_updated before update on staff_departments
  for each row execute function set_updated_at();
alter table staff_departments enable row level security;

create sequence if not exists staff_position_ref_seq;
create table if not exists staff_positions (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default 'POS-' || lpad(nextval('staff_position_ref_seq')::text, 3, '0'),
  title_ar text not null check (length(trim(title_ar)) between 2 and 120),
  title_fr text check (title_fr is null or length(title_fr) <= 120),
  department_id uuid references staff_departments (id) on delete restrict,
  -- «المسؤول» في البطاقة: المنصب اللي يرجعلو بالنظر (المسؤول الشخص يتكتب في التعيين)
  reports_to uuid references staff_positions (id) on delete set null,
  -- المهام والمهارات ومعايير التقييم: سطر لكلّ واحدة
  duties text check (duties is null or length(duties) <= 2000),
  skills text check (skills is null or length(skills) <= 1000),
  experience_years smallint check (experience_years is null or experience_years between 0 and 40),
  criteria text check (criteria is null or length(criteria) <= 1500),
  active boolean not null default true,
  created_by uuid references users (id),
  updated_by uuid references users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (reports_to is null or reports_to <> id)
);
create index if not exists staff_positions_department_idx on staff_positions (department_id);
drop trigger if exists staff_positions_updated on staff_positions;
create trigger staff_positions_updated before update on staff_positions
  for each row execute function set_updated_at();
alter table staff_positions enable row level security;

-- ── 3. ملفّ الموظّف ──────────────────────────────────────────
create sequence if not exists staff_file_ref_seq;
create table if not exists staff_files (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default 'EMP-' || lpad(nextval('staff_file_ref_seq')::text, 4, '0'),
  -- حساب الدخول متاعو (فارغ: ما عندوش حساب بعد). حساب واحد = ملفّ واحد
  user_id uuid unique references users (id) on delete set null,
  full_name text not null check (length(trim(full_name)) between 2 and 120),
  phone text check (phone is null or phone ~ '^[0-9]{8}$'),
  -- active: في الخدمة · left: خرج (التعيين الأخير متسكّر بتاريخ خروجو)
  status text not null default 'active' check (status in ('active', 'left')),
  left_on date,
  left_reason text check (left_reason is null or length(left_reason) <= 300),
  note text check (note is null or length(note) <= 500),
  created_by uuid references users (id),
  updated_by uuid references users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status = 'left') = (left_on is not null))
);
create unique index if not exists staff_files_phone_idx on staff_files (phone) where phone is not null;
drop trigger if exists staff_files_updated on staff_files;
create trigger staff_files_updated before update on staff_files
  for each row execute function set_updated_at();
alter table staff_files enable row level security;

-- ── 4. التعيينات المؤرّخة ───────────────────────────────────
create table if not exists staff_assignments (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references staff_files (id) on delete cascade,
  position_id uuid not null references staff_positions (id) on delete restrict,
  -- القسم وقتها (البطاقة تنجم تتبدّل من بعد: التاريخ يقعد كيما كان)
  department_id uuid references staff_departments (id) on delete restrict,
  -- المسؤول المباشر: ملفّ موظّف آخر
  manager_id uuid references staff_files (id) on delete set null,
  starts_on date not null,
  -- فارغ: التعيين الحالي. يتسكّر نهار قبل التعيين اللي بعدو، ولّا نهار الخروج
  ends_on date,
  -- start: مباشرة (أوّل مرّة ولّا رجوع) · position: منصب جديد · manager: مسؤول جديد
  kind text not null check (kind in ('start', 'position', 'manager')),
  reason text check (reason is null or length(reason) <= 300),
  created_by uuid references users (id),
  created_at timestamptz not null default now(),
  check (ends_on is null or ends_on >= starts_on),
  check (manager_id is null or manager_id <> staff_id)
);
-- تعيين حالي واحد برك لكلّ ملفّ، وتاريخ بداية واحد
create unique index if not exists staff_assignments_open_idx on staff_assignments (staff_id) where ends_on is null;
create unique index if not exists staff_assignments_start_idx on staff_assignments (staff_id, starts_on);
create index if not exists staff_assignments_manager_idx on staff_assignments (manager_id) where manager_id is not null;
create index if not exists staff_assignments_position_idx on staff_assignments (position_id);
alter table staff_assignments enable row level security;

-- التاريخ ما يتمسحش (كان المسح النهائي) وما يتبدّلش شكون ولا من وقتاش
create or replace function staff_assignments_guard() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    if coalesce(current_setting('labina.purge', true), '') = 'on' then
      return old;
    end if;
    raise exception 'staff_assignments: history is kept';
  end if;
  if new.staff_id is distinct from old.staff_id or new.starts_on is distinct from old.starts_on then
    raise exception 'staff_assignments: who and since when never change';
  end if;
  return new;
end $$;
drop trigger if exists staff_assignments_guard on staff_assignments;
create trigger staff_assignments_guard before update or delete on staff_assignments
  for each row execute function staff_assignments_guard();

-- ── 5. الدوال ────────────────────────────────────────────────

-- المسؤول الجديد ما يكونش هو نفسو ولا واحد تحتو (نهار البداية): ما فمّاش دورة في الهيكل
create or replace function staff_manager_loops(p_staff uuid, p_manager uuid, p_on date) returns boolean
language sql stable as $$
  with recursive up (id, depth) as (
    select p_manager, 0
    union all
    select a.manager_id, up.depth + 1
    from up
    join staff_assignments a on a.staff_id = up.id
     and a.starts_on <= p_on and (a.ends_on is null or a.ends_on >= p_on)
    where a.manager_id is not null and up.depth < 50
  )
  select p_manager is not null and exists (select 1 from up where id = p_staff)
$$;

-- يحلّ الملفّ بأوّل تعيين (المباشرة). يرجّع المرجع EMP-…
create or replace function staff_open(
  p_name text, p_phone text, p_user uuid, p_note text,
  p_position uuid, p_manager uuid, p_starts_on date, p_actor uuid
) returns text
language plpgsql as $$
declare
  f staff_files;
  pos staff_positions;
begin
  select * into pos from staff_positions where id = p_position;
  if not found or not pos.active then
    raise exception 'staff: position not found';
  end if;
  if p_manager is not null and not exists (select 1 from staff_files where id = p_manager and status = 'active') then
    raise exception 'staff: manager not found';
  end if;
  insert into staff_files (user_id, full_name, phone, note, created_by, updated_by)
  values (p_user, trim(p_name), p_phone, p_note, p_actor, p_actor)
  returning * into f;
  insert into staff_assignments (staff_id, position_id, department_id, manager_id, starts_on, kind, created_by)
  values (f.id, pos.id, pos.department_id, p_manager, p_starts_on, 'start', p_actor);
  return f.ref;
end $$;

-- تعيين جديد: منصب جديد، مسؤول جديد، ولّا رجوع للخدمة. التعيين الحالي يتسكّر نهار قبل البداية الجديدة.
-- نفس نهار البداية الحالية = تصحيح: السطر الحالي يتبدّل (والسجلّ يحفظ القديم).
create or replace function staff_assign(
  p_staff uuid, p_position uuid, p_manager uuid, p_starts_on date, p_reason text, p_actor uuid
) returns text
language plpgsql as $$
declare
  f staff_files;
  pos staff_positions;
  cur staff_assignments;
  last_end date;
  v_kind text;
begin
  select * into f from staff_files where id = p_staff for update;
  if not found then
    raise exception 'staff: file not found';
  end if;
  select * into pos from staff_positions where id = p_position;
  if not found or not pos.active then
    raise exception 'staff: position not found';
  end if;
  if p_manager is not null and not exists (select 1 from staff_files where id = p_manager and status = 'active') then
    raise exception 'staff: manager not found';
  end if;
  if staff_manager_loops(p_staff, p_manager, p_starts_on) then
    raise exception 'staff: manager loop';
  end if;

  select * into cur from staff_assignments where staff_id = p_staff and ends_on is null for update;
  if f.status = 'left' then
    -- رجوع للخدمة: بعد آخر نهار خدمة
    select max(ends_on) into last_end from staff_assignments where staff_id = p_staff;
    if last_end is not null and p_starts_on <= last_end then
      raise exception 'staff: starts before the last day';
    end if;
    insert into staff_assignments (staff_id, position_id, department_id, manager_id, starts_on, kind, reason, created_by)
    values (p_staff, pos.id, pos.department_id, p_manager, p_starts_on, 'start', p_reason, p_actor);
    update staff_files set status = 'active', left_on = null, left_reason = null, updated_by = p_actor where id = p_staff;
    return f.ref;
  end if;
  if not found then
    raise exception 'staff: no current assignment';
  end if;
  if cur.position_id = pos.id and cur.manager_id is not distinct from p_manager then
    raise exception 'staff: nothing changed';
  end if;
  v_kind := case when cur.position_id = pos.id then 'manager' else 'position' end;
  if p_starts_on < cur.starts_on then
    raise exception 'staff: starts before the current assignment';
  end if;
  if p_starts_on = cur.starts_on then
    -- النوع يتحسب من جديد على التعيين اللي قبلو (المباشرة تقعد مباشرة)
    if cur.kind <> 'start' then
      select case when prev.position_id = pos.id then 'manager' else 'position' end into v_kind
        from staff_assignments prev
       where prev.staff_id = p_staff and prev.ends_on = cur.starts_on - 1;
    else
      v_kind := 'start';
    end if;
    update staff_assignments
       set position_id = pos.id, department_id = pos.department_id, manager_id = p_manager,
           kind = coalesce(v_kind, cur.kind), reason = coalesce(p_reason, reason)
     where id = cur.id;
    return f.ref;
  end if;
  update staff_assignments set ends_on = p_starts_on - 1 where id = cur.id;
  insert into staff_assignments (staff_id, position_id, department_id, manager_id, starts_on, kind, reason, created_by)
  values (p_staff, pos.id, pos.department_id, p_manager, p_starts_on, v_kind, p_reason, p_actor);
  return f.ref;
end $$;

-- خروج من الخدمة: التعيين الحالي يتسكّر نهار الخروج. اللي هو مسؤولهم يقعدو بلا مسؤول من النهار اللي بعدو
-- (يتعرضو في الملفّ باش يتعيّنلهم مسؤول جديد).
create or replace function staff_leave(p_staff uuid, p_left_on date, p_reason text, p_actor uuid) returns text
language plpgsql as $$
declare
  f staff_files;
  cur staff_assignments;
begin
  select * into f from staff_files where id = p_staff for update;
  if not found then
    raise exception 'staff: file not found';
  end if;
  if f.status = 'left' then
    return f.ref;
  end if;
  select * into cur from staff_assignments where staff_id = p_staff and ends_on is null for update;
  if found then
    if p_left_on < cur.starts_on then
      raise exception 'staff: leaves before the current assignment';
    end if;
    update staff_assignments set ends_on = p_left_on where id = cur.id;
  end if;
  update staff_files set status = 'left', left_on = p_left_on, left_reason = p_reason, updated_by = p_actor
   where id = p_staff;
  return f.ref;
end $$;

-- ── 6. الجداول والدوال من الخادم وحدو (المفتاح السرّي)، موش من المفتاح العمومي ──
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
