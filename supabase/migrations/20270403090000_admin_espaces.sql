-- باك-أوفيس الإدارة كيما «استوديو التصميم» (07/12/2026، A2 · A4 في public/pitch/design-proposal.html).
-- يزيد برك: لا يبدّل ولا يفسخ حتّى جدول ولا عمود قائم. يتعاود بلا ضرر (if not exists).
--
-- A2: «عرض الباك» خطوة في شريط بطاقة الشريك (المرحلة ← عرض الباك ← الاتّصالات ← الدعوة ← التفعيل): الباك اللي عرضو
-- الكوميرسيال على الشريك المحتمل، وقتاش وشكون. السوم ما يتخزّنش هوني: يتقرا ديما من packs.
alter table partner_prospects add column if not exists offered_pack text references packs (code) on delete set null;
alter table partner_prospects add column if not exists offered_at timestamptz;
alter table partner_prospects add column if not exists offered_by uuid references users (id);

-- A4: «محضر التسليم» عند إغلاق الورشة — مرّة وحدة للمشروع، يتكتب ويتطبع، ما يتبدّلش من الواجهة.
create table if not exists site_handovers (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null unique references projects (id) on delete restrict,
  handed_on date not null,
  client_name text not null check (char_length(trim(client_name)) between 2 and 120),
  team_present text check (team_present is null or char_length(trim(team_present)) between 1 and 300),
  reserves text check (reserves is null or char_length(trim(reserves)) between 1 and 2000),
  keys_handed boolean not null default false,
  note text check (note is null or char_length(trim(note)) between 1 and 1000),
  created_by uuid references users (id),
  created_at timestamptz not null default now()
);

alter table site_handovers enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
