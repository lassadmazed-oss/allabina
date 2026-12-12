-- الفريق: النقاط والأخبار (Saif، 12/12/2026: «add another box for the company team … what they worked, updates, the
-- points system … what they did in the platform»؛ اختار «نقاط + البريم»).
--
-- النقاط ما عندهاش دفتر: تتحسب من سجلّ التدقيق (audit_logs) — كلّ فعل عملو واحد من الفريق ياخذ نقاط القاعدة متاعو.
-- القواعد تتبدّل من الإدارة (/admin/equipe/points): فعل ← نقاط. فعل بلا قاعدة = 0. البريم (الفلوس) يقعد كيما هو.
-- الأخبار: الإدارة تكتب للفريق؛ الإنجازات (شريك جديد، عرض تبعث، قصّة تنشرت…) تطلع وحدها من نفس السجلّ.

create table if not exists team_point_rules (
  action text primary key check (action ~ '^[a-z_]+\.[a-z_.]+$' and length(action) <= 80),
  points integer not null check (points between -100 and 1000),
  updated_by uuid references users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists team_point_rules_updated on team_point_rules;
create trigger team_point_rules_updated before update on team_point_rules
  for each row execute function set_updated_at();
alter table team_point_rules enable row level security;

-- البداية: الأفعال اللي تجيب خدمة حقيقية (الإدارة تبدّلهم، تزيد، ولّا تنحّي)
insert into team_point_rules (action, points) values
  ('report.submit', 2),
  ('report.validate', 1),
  ('tache.weekly_send', 2),
  ('tache.story_send', 3),
  ('tache.metre_send', 3),
  ('request.status', 1),
  ('estimate.submit', 5),
  ('estimate.final', 5),
  ('metre.validate', 3),
  ('client_offer.send', 5),
  ('project.create', 10),
  ('project.payment_add', 2),
  ('site.handover', 20),
  ('purchase.order_create', 2),
  ('prospect.contact', 1),
  ('prospect.signup', 10),
  ('supplier.activate', 10),
  ('pack.subscribe', 10),
  ('pack.invoice_paid', 5),
  ('card.activate', 5),
  ('story.publish', 10),
  ('social.approve', 2)
on conflict (action) do nothing;

create table if not exists team_news (
  id uuid primary key default gen_random_uuid(),
  author_id uuid references users (id) on delete set null,
  body text not null check (length(trim(body)) between 1 and 2000),
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists team_news_live on team_news (pinned desc, created_at desc) where deleted_at is null;
alter table team_news enable row level security;

-- السلّم: من الخادم برك (service_role)، كيما بقيّة الجداول
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
