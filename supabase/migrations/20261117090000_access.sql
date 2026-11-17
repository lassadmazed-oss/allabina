-- ============================================================
-- المستخدمون · الأدوار · الصلاحيات · سجلّ التدقيق
-- كرّاس الشروط V1 — §11.1 (الجداول) · §10.3 (الأمان)
-- ============================================================
-- الهويّة عند Supabase Auth (auth.users)، والملفّ والأدوار هنا.
-- والوصول كلّه من الخادم بالمفتاح السرّي بعد فحص الصلاحية في الشفرة؛
-- RLS مفعَّل بلا سياسات، فالمفتاح العمومي لا يقرأ ولا يكتب شيئاً.
-- ============================================================

create type user_kind as enum ('staff', 'supplier', 'citizen');
create type account_status as enum ('active', 'suspended');

create function set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ── users ───────────────────────────────────────────────────
create table users (
  id uuid primary key references auth.users (id) on delete cascade,
  kind user_kind not null,
  full_name text not null check (length(trim(full_name)) >= 2),
  email text,
  phone text,
  locale text not null default 'ar' check (locale in ('ar', 'fr')),
  status account_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger users_updated before update on users
  for each row execute function set_updated_at();

-- ── roles / permissions ─────────────────────────────────────
create table roles (
  id smallint generated always as identity primary key,
  code text not null unique,
  name_ar text not null,
  name_fr text not null,
  -- لمن يُسنَد: دور «مزوّد» لا يُعطى لموظّف، والعكس
  kind user_kind not null,
  sort smallint not null default 0
);

create table permissions (
  code text primary key,
  module text not null,
  label_ar text not null,
  label_fr text not null
);

create table role_permissions (
  role_id smallint not null references roles (id) on delete cascade,
  permission_code text not null references permissions (code) on delete cascade,
  primary key (role_id, permission_code)
);

create table user_roles (
  user_id uuid not null references users (id) on delete cascade,
  role_id smallint not null references roles (id) on delete restrict,
  granted_by uuid references users (id),
  granted_at timestamptz not null default now(),
  primary key (user_id, role_id)
);
create index user_roles_role_idx on user_roles (role_id);

-- ── audit_logs ──────────────────────────────────────────────
-- يُكتب ولا يُعدَّل: سجلٌّ يُمحى منه سطر لا يشهد على شيء.
create table audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references users (id),
  actor_label text,
  action text not null,
  entity text not null,
  entity_id text,
  before jsonb,
  after jsonb,
  note text,
  created_at timestamptz not null default now()
);
create index audit_logs_entity_idx on audit_logs (entity, entity_id);
create index audit_logs_created_idx on audit_logs (created_at desc);

create function audit_logs_append_only() returns trigger
language plpgsql as $$
begin
  raise exception 'audit_logs: append-only — no update, no delete';
end $$;
create trigger audit_logs_no_change before update or delete on audit_logs
  for each row execute function audit_logs_append_only();

-- ── RLS: مغلق افتراضياً ─────────────────────────────────────
alter table users enable row level security;
alter table roles enable row level security;
alter table permissions enable row level security;
alter table role_permissions enable row level security;
alter table user_roles enable row level security;
alter table audit_logs enable row level security;

-- الدوالّ لا تُنفَّذ بالمفتاح العمومي
revoke execute on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
