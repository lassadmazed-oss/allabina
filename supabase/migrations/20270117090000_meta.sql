-- الربط مع Meta (فيسبوك + إنستغرام) — صاحب المشروع، 25/11/2026: «lets link it with the meta … so we can post
-- through the apps … on the facebook and instagram directly … i want a full link».
--
-- تطبيق Meta «Al Labina Publication» (ID 1668426014733733، config 2390986395065763). مسؤول النشر والمونتاج يربط
-- مرّة بزرّ؛ المنصّة تحفظ مفتاح الصفحة مشفّراً (AES-256-GCM، مفتاحو مشتقّ من META_APP_SECRET — ما يتقراش من
-- القاعدة وحدها)، وتنشر الفيديو النهائي مباشرة، وتسجّل رابط المنشور وحدها.

-- ── 1. الربط: سطر واحد للشركة ─────────────────────────────────
create table if not exists meta_connection (
  id smallint primary key default 1 check (id = 1),
  page_id text not null check (page_id ~ '^[0-9]{5,30}$'),
  page_name text not null check (char_length(page_name) between 1 and 200),
  page_token_enc text not null check (page_token_enc like 'v1.%'),
  ig_user_id text check (ig_user_id is null or ig_user_id ~ '^[0-9]{5,30}$'),
  ig_username text check (ig_username is null or char_length(ig_username) between 1 and 100),
  user_token_expires_at timestamptz,
  connected_by uuid references users (id),
  connected_at timestamptz not null default now()
);
alter table meta_connection enable row level security;

-- ── 2. المنشورات: باليد (رابط) ولّا مباشرة من المنصّة ───────────
-- إنستغرام يحضّر الفيديو قبل ما ينشر: «pending» برقم الحاوية، والرابط يجي كي يتنشر
alter table media_posts alter column url drop not null;
alter table media_posts add column if not exists via_api boolean not null default false;
alter table media_posts add column if not exists external_id text check (external_id is null or external_id ~ '^[0-9_]{3,60}$');
alter table media_posts add column if not exists status text not null default 'done';
alter table media_posts drop constraint if exists media_posts_status_check;
alter table media_posts add constraint media_posts_status_check check (status in ('pending', 'done'));
alter table media_posts drop constraint if exists media_posts_url_done_check;
alter table media_posts add constraint media_posts_url_done_check check (status = 'pending' or url is not null);
alter table media_posts drop constraint if exists media_posts_pending_check;
alter table media_posts add constraint media_posts_pending_check check (status = 'done' or (via_api and external_id is not null));

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
