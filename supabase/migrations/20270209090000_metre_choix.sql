-- التشطيبات في نفس «حضّر الديفي» (29/11/2026، صاحب المشروع: «التشطيبات يظهروا ديما في نفس البيج … وقت اللي نحل
-- التشطيبات نلقى فيها شنو اختار، ولاكسي باش انا نبدل الاسوام … كل سوم قابل للتعديل»).
--
-- القطع اللي اختارها الحريف في «مشروعي» تبان في الجدول، كلّ قطعة سطر بكمّيتها وسوم بيعها. الكمّية وسوم البيع يبداو من
-- اختيار الحريف (كمّيتو وسوم الكاتالوج بهامش الاختيارات)، وكي يتبدّلو يتسجّلو هنا — للمشروع هذا وحدو. فارغ = كيما
-- اختارها الحريف. السطر يتجمّد مع الميتري (نفس الحارس متاع سطور الميتري).

create table if not exists metre_choices (
  id uuid primary key default gen_random_uuid(),
  metre_id uuid not null references metres (id) on delete cascade,
  article_id uuid not null references partner_articles (id) on delete cascade,
  quantity numeric(14, 3) check (quantity is null or quantity >= 0),
  sale_rate numeric(14, 3) check (sale_rate is null or sale_rate >= 0),
  updated_by uuid references users (id),
  updated_at timestamptz not null default now(),
  unique (metre_id, article_id)
);
create index if not exists metre_choices_metre_idx on metre_choices (metre_id);

-- نفس حارس سطور الميتري: ميتري مصادَق عليه ما يتبدّلش
drop trigger if exists metre_choices_guard_trg on metre_choices;
create trigger metre_choices_guard_trg before insert or update or delete on metre_choices
  for each row execute function metre_lines_guard();

alter table metre_choices enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
