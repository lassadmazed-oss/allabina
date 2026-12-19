-- «نجم الشهر» وتسكير الشهر (Saif، 19/12/2026: «ابدا بـ«نجم الشهر» وتسكير الشهر»، ثمّ «ابنيها بالنصيحتين»:
-- المدير يسكّر بيدّو، والجائزة كلام برك ما تدخلش في البريم ولا في الخلاص).
--
-- النقاط تتحسب من سجلّ التدقيق بالقواعد متاع توّا (20270501150000_fariq_points_akhbar.sql). كي المدير يسكّر شهر
-- وفى، الترتيب يتسجّل هنا كيما هو (الاسم، النقاط، عدد الأفعال، المرتبة) وما عاد يتبدّل حتّى كان القواعد تبدّلت.
-- «نجم الشهر» = المرتبة الأولى (التعادل = الزوز). آخر شهر مسكّر برك ينجم يتحلّ (السطر يتنحّى، والخبر يتخبّى).
-- ما فمّاش نوع إشعار جديد: خبر النجم يمشي بـ team_news كيما أيّ خبر للفريق.

create table if not exists team_months (
  ym text primary key check (ym ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  board jsonb not null default '[]'::jsonb check (jsonb_typeof(board) = 'array'),
  stars uuid[] not null default '{}',
  prize text check (prize is null or char_length(prize) between 1 and 200),
  news_id uuid references team_news (id) on delete set null,
  closed_by uuid references users (id) on delete set null,
  closed_at timestamptz not null default now()
);

alter table team_months enable row level security;

-- من الخادم برك (service_role)، كيما بقيّة الجداول
revoke all on team_months from anon, authenticated;
grant all on team_months to service_role;
