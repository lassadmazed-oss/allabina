-- مهام الفريق بالكعبة (07/12/2026، «استوديو التصميم» T0 … T8): المدير يملك كلّ المهام ويعطي أيّ مهمّة من الثمانية
-- لأيّ شخص، وكان يحبّ لورشات بعينها، بلا وظيفة ثابتة. الشخص يشوف شاشات مهامو برك.
--
-- المهمّة تزيد برك: ما تنحّي حتّى صلاحية، وما تبدّل حتّى دور. هي باب لشاشتها وعملياتها وحدهم، مفحوص في الخادم.
-- الترحيلة تزيد برك (جداول وأعمدة جديدة)، وتنعاد بلا ضرر.

-- ───────────────────────────────────────── T0: المهمّة المخزّنة (شخص × مهمّة × ورشة اختيارية)
create table if not exists user_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users (id) on delete cascade,
  task text not null check (task in ('photo', 'histoires', 'commercial', 'khlas', 'besoins', 'rapport', 'achats', 'devis')),
  -- فارغة = كلّ الورشات؛ معمّرة = هذي الورشة برك
  project_id uuid references projects (id) on delete cascade,
  granted_by uuid references users (id),
  granted_at timestamptz not null default now()
);

create unique index if not exists user_tasks_one_idx
  on user_tasks (user_id, task, coalesce(project_id, '00000000-0000-0000-0000-000000000000'::uuid));
create index if not exists user_tasks_project_idx on user_tasks (project_id) where project_id is not null;

alter table user_tasks enable row level security;

-- ───────────────────────────────────────── T5 ← T7 ← الكميون: طلب المادّة بكمّيتو وسلسلتو
alter table site_needs add column if not exists material_key text;
alter table site_needs add column if not exists quantity numeric(14, 3);
alter table site_needs add column if not exists unit text;
alter table site_needs add column if not exists material_id uuid references materials (id) on delete set null;
alter table site_needs add column if not exists order_id uuid references purchase_orders (id) on delete set null;
alter table site_needs add column if not exists transport_id uuid references site_transports (id) on delete set null;
alter table site_needs add column if not exists arrived_at timestamptz;
alter table site_needs add column if not exists arrived_by uuid references users (id);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'site_needs_material_key_check') then
    alter table site_needs add constraint site_needs_material_key_check
      check (material_key is null or material_key in ('ciment', 'sable', 'gravier', 'fer', 'brique', 'autre'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'site_needs_quantity_check') then
    alter table site_needs add constraint site_needs_quantity_check check (quantity is null or (quantity > 0 and quantity <= 1000000));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'site_needs_unit_check') then
    alter table site_needs add constraint site_needs_unit_check check (unit is null or char_length(trim(unit)) between 1 and 20);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'site_needs_arrived_check') then
    alter table site_needs add constraint site_needs_arrived_check check ((arrived_at is null) = (arrived_by is null));
  end if;
end $$;

create index if not exists site_needs_order_idx on site_needs (order_id) where order_id is not null;

-- ───────────────────────────────────────── T6: تقرير الجمعة للحريف
create sequence if not exists site_weekly_report_ref_seq;

create table if not exists site_weekly_reports (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default ('JMA-' || lpad(nextval('site_weekly_report_ref_seq')::text, 5, '0')),
  project_id uuid not null references projects (id) on delete cascade,
  -- الجمعة اللي يسكّر الأسبوع: تقرير واحد لكلّ ورشة في كلّ أسبوع
  week_end date not null,
  -- المرحلة المكمّلة هذا الأسبوع (من project_phases، بلا عدد مكتوب في الكود)
  phase_code text references project_phases (code),
  summary text not null check (char_length(trim(summary)) between 5 and 400),
  -- تصاور من التصوير الميداني (site_media)، بلا ما تتعاود تترفع
  media_ids uuid[] not null default '{}' check (cardinality(media_ids) <= 12),
  status text not null default 'sent' check (status in ('sent', 'validated', 'returned')),
  sent_by uuid references users (id),
  sent_at timestamptz not null default now(),
  decided_by uuid references users (id),
  decided_at timestamptz,
  return_note text check (return_note is null or char_length(return_note) <= 400),
  check ((status = 'sent') = (decided_at is null)),
  check (status <> 'returned' or char_length(trim(coalesce(return_note, ''))) >= 3),
  unique (project_id, week_end)
);

create index if not exists site_weekly_reports_project_idx on site_weekly_reports (project_id, week_end desc);

alter table site_weekly_reports enable row level security;

-- ───────────────────────────────────────── T2 و T8: «ابعث للمدير»
alter table success_stories add column if not exists submitted_at timestamptz;
alter table success_stories add column if not exists submitted_by uuid references users (id);
alter table metres add column if not exists submitted_at timestamptz;
alter table metres add column if not exists submitted_by uuid references users (id);

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
