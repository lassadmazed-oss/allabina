-- المنشورات على فيسبوك وإنستغرام وتيك توك (30/11/2026، سيف، بتصويرة شاشة «Réseaux» متاع مزاد):
-- «قصص النجاح اعتبارها بابليكاسيون كيما في مزال … نربطوها في الفيسبوك وبالانستغرام وبالتيك توك … أي حاجة تهبط
-- تجيني هوني نشوف شنو فما انونسي للسوشيال ميديا، وانا نبرو فيها ولا نصلح فيها ولا نزيدها ولا نمنجلها».
--
-- كلّ حاجة تتنشر في الموقع (قصّة نجاح، نموذج مسكن) تجيب منشوراً «يستنّى المصادقة»: النصّ يتولّد في الكود حسب
-- المصدر وحسب الشبكة، ومسؤول النشر (media.publish) يصلّحو، يختار الشبكات، يبرمج الوقت، يصادق ولّا يرفض.
-- النتيجة لكلّ شبكة وحدها (تنشرت، فشلت، ولّا تستنّى يد بشرية — تيك توك توّا).

create table social_posts (
  id uuid primary key default gen_random_uuid(),
  -- المرجع اللي يبان في الشاشة وفي المنشور: LB-XXXXXX
  ref text generated always as ('LB-' || upper(substr(replace(id::text, '-', ''), 1, 6))) stored,
  source_kind text not null check (source_kind in ('story', 'model')),
  story_project_id uuid references success_stories (project_id) on delete cascade,
  model_id uuid references house_models (id) on delete cascade,
  channels text[] not null default array['facebook', 'instagram', 'tiktok']::text[]
    check (cardinality(channels) >= 1 and channels <@ array['facebook', 'instagram', 'tiktok']::text[]),
  -- نصّ مصلَّح لكلّ شبكة؛ فارغ = النصّ المولَّد (lib/social.ts). 2200 = حدّ إنستغرام وتيك توك
  body_facebook text check (body_facebook is null or char_length(body_facebook) between 10 and 2200),
  body_instagram text check (body_instagram is null or char_length(body_instagram) between 10 and 2200),
  body_tiktok text check (body_tiktok is null or char_length(body_tiktok) between 10 and 2200),
  status text not null default 'pending' check (status in ('pending', 'scheduled', 'publishing', 'published', 'partial', 'refused')),
  scheduled_for timestamptz,
  decided_by uuid references users (id) on delete set null,
  decided_at timestamptz,
  refuse_reason text check (refuse_reason is null or char_length(refuse_reason) <= 300),
  edited_by uuid references users (id) on delete set null,
  edited_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((source_kind = 'story') = (story_project_id is not null)),
  check ((source_kind = 'model') = (model_id is not null)),
  check (status <> 'scheduled' or scheduled_for is not null)
);
create unique index social_posts_story_idx on social_posts (story_project_id) where story_project_id is not null;
create unique index social_posts_model_idx on social_posts (model_id) where model_id is not null;
create index social_posts_status_idx on social_posts (status, created_at desc);
create index social_posts_due_idx on social_posts (scheduled_for) where status = 'scheduled';
create trigger social_posts_updated before update on social_posts
  for each row execute function set_updated_at();

-- النتيجة لكلّ شبكة: done (تنشرت، بالرابط)، failed (الغلطة)، manual (تستنّى يد: انسخ، انشر، حطّ الرابط)
create table social_post_results (
  post_id uuid not null references social_posts (id) on delete cascade,
  channel text not null check (channel in ('facebook', 'instagram', 'tiktok')),
  status text not null check (status in ('pending', 'done', 'failed', 'manual')),
  manual_reason text check (manual_reason is null or manual_reason in ('no_account', 'no_instagram', 'tiktok_manual', 'no_photo')),
  external_id text check (external_id is null or char_length(external_id) <= 120),
  url text check (url is null or (url ~ '^https://' and char_length(url) <= 500)),
  error text check (error is null or char_length(error) <= 300),
  attempts integer not null default 0 check (attempts >= 0),
  done_by uuid references users (id) on delete set null,
  done_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (post_id, channel),
  check ((status = 'manual') = (manual_reason is not null)),
  check (status <> 'done' or url is not null)
);
create trigger social_post_results_updated before update on social_post_results
  for each row execute function set_updated_at();

alter table social_posts enable row level security;
alter table social_post_results enable row level security;

-- ── اللي يتنشر في الموقع يجي للمنشورات ──

create or replace function social_post_from_story() returns trigger
language plpgsql as $$
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') then
    insert into social_posts (source_kind, story_project_id) values ('story', new.project_id) on conflict do nothing;
  elsif tg_op = 'UPDATE' and old.status = 'published' and new.status <> 'published' then
    -- القصّة رجعت مسودّة: المنشور اللي مازال ما تنشرش يتنحّى (رابطو يولّي «غير موجود»)
    delete from social_posts where story_project_id = new.project_id and status in ('pending', 'scheduled');
  end if;
  return new;
exception when others then
  raise warning 'social_post_from_story: %', sqlerrm;
  return new;
end $$;

create trigger success_stories_social after insert or update of status on success_stories
  for each row execute function social_post_from_story();

create or replace function social_post_from_model() returns trigger
language plpgsql as $$
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') then
    insert into social_posts (source_kind, model_id) values ('model', new.id) on conflict do nothing;
  elsif tg_op = 'UPDATE' and old.status = 'published' and new.status <> 'published' then
    delete from social_posts where model_id = new.id and status in ('pending', 'scheduled');
  end if;
  return new;
exception when others then
  raise warning 'social_post_from_model: %', sqlerrm;
  return new;
end $$;

create trigger house_models_social after insert or update of status on house_models
  for each row execute function social_post_from_model();

-- ── مرّة وحدة: قصص النجاح المنشورة، والنماذج اللي تنشرت في الثلاث أيّام اللي فاتو (العشرة الجدد) ──
insert into social_posts (source_kind, story_project_id)
  select 'story', project_id from success_stories where status = 'published'
  on conflict do nothing;
insert into social_posts (source_kind, model_id)
  select 'model', id from house_models where status = 'published' and published_at >= now() - interval '3 days'
  on conflict do nothing;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
