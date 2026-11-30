-- عدد النماذج في الصفحات العمومية يتبدّل من الإدارة (30/11/2026، سيف: «خلّي عدد النماذج في الصفحة الأولى يتبدّل من
-- الإدارة»، و«كلّ شيء باراميترابل»).
--   home_count: كم نموذج يدور في الصفحة الأولى، الأحدث في الأوّل. 0 = الكلّ (كيما قبل).
--   latest_count: كم نموذج في شريط «آخر النماذج» فوق المعرض (/modeles). كان 10 في الكود. 0 = بلا شريط.
create table if not exists model_settings (
  id boolean primary key default true check (id),
  home_count smallint not null default 0 check (home_count between 0 and 200),
  latest_count smallint not null default 10 check (latest_count between 0 and 200),
  updated_by uuid references users (id),
  updated_at timestamptz not null default now()
);
insert into model_settings (id) values (true) on conflict (id) do nothing;
alter table model_settings enable row level security;
