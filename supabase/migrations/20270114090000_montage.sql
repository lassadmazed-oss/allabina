-- المونتاج والنشر — صاحب المشروع، 25/11/2026: «شوف الصور اللي تجينا من عند أي واحد عطيناه الأوبسيون بتاع
-- التصوير، دونك احنا نمنجوها ونرجعوها سكس ستوري … ما فما حتى واحد ينشر … إلا اللي مش نعطيوه البوبليكاسيون يثبت
-- فيها ويمنتجها ويخرجها فيديو واضح ومزيان … حتى المونتاج راهو تاج عنا»، ثمّ «صور كل مشروع … تجي تبع المشروع
-- هذاك … الصور الكل تتلمّ في بلاصة بتاع المونتاج … وتجيب اسم المشروع متاعها».
--
-- 1. علامة جديدة للشخص: «مسؤول النشر والمونتاج» (media.publish). هو وحدو يختار للقصّة، ينحّي، يطلّع المونتاج،
--    وينشر — على موقعنا وعلى فيسبوك وإنستغرام وتيك توك.
-- 2. الخام: ما يبعثو المصوّرون ما يدخلش القصّة وحدو (الكود). اللي يتنحّى يتخبّى، ما يتفسخش.
-- 3. الفيديو النهائي (المونتاج)، وروابط نشرو على كلّ شبكة.

-- ── 1. العلامة ───────────────────────────────────────────────
insert into permissions (code, module, label_ar, label_fr) values
  ('media.publish', 'sites',
   'مسؤول النشر والمونتاج: يشوف تصاوير وفيديوات الحضائر الكلّ، يختار وينحّي، يطلّع المونتاج، وينشر',
   'Responsable publication et montage : voit les photos et vidéos de tous les chantiers, trie, dépose le montage et publie')
on conflict (code) do nothing;

-- المدير العامّ والإدارة عندهم العلامة؛ وأيّ شخص آخر تعطيهولو الإدارة من بطاقتو
insert into role_permissions (role_id, permission_code)
select r.id, p.code
from (values
  ('super_admin', 'media.publish'),
  ('admin', 'media.publish')
) as m (role_code, permission_code)
join roles r on r.code = m.role_code
join permissions p on p.code = m.permission_code
on conflict do nothing;

-- ── 2. الخام: ينحّى (يتخبّى) ولّا يتختار ─────────────────────
alter table site_media add column if not exists discarded_at timestamptz;
alter table site_media add column if not exists discarded_by uuid references users (id);
-- الفيديو النهائي بعد المونتاج
alter table site_media add column if not exists is_final boolean not null default false;

alter table site_media drop constraint if exists site_media_discarded_check;
alter table site_media add constraint site_media_discarded_check check (discarded_at is null or not in_story);
alter table site_media drop constraint if exists site_media_final_check;
alter table site_media add constraint site_media_final_check check (not is_final or (kind = 'video' and storage_path is not null));

-- ── 3. النشر على الشبكات: رابط المنشور، شكون، ووقتاش ──────────
create table if not exists media_posts (
  id uuid primary key default gen_random_uuid(),
  media_id uuid not null references site_media (id) on delete cascade,
  network text not null check (network in ('facebook', 'instagram', 'tiktok')),
  url text not null check (url ~ '^https://[^[:space:]]+$' and length(url) between 14 and 300),
  posted_by uuid references users (id),
  posted_at timestamptz not null default now(),
  unique (media_id, network)
);
create index if not exists media_posts_media_idx on media_posts (media_id);
alter table media_posts enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
