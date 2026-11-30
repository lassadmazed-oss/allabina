-- المنشورات، الدفعة الثانية (30/11/2026، سيف: «زيد الفيديوات النهائية متاع المونتاج للمنشورات»).
-- الفيديو النهائي اللي يتطلّع في «المونتاج والنشر» يجيب منشوراً «يستنّى المصادقة» كيما قصّة النجاح والنموذج:
-- فيسبوك (فيديو على الصفحة)، إنستغرام (Reel، MP4 ولّا MOV برك)، تيك توك بيد. الفيديو يتنحّى ولّا يرجع خام ←
-- المنشور اللي مازال ما تنشرش يتنحّى.

alter table social_posts add column if not exists video_media_id uuid references site_media (id) on delete cascade;

alter table social_posts drop constraint if exists social_posts_source_kind_check;
alter table social_posts add constraint social_posts_source_kind_check check (source_kind in ('story', 'model', 'video'));
alter table social_posts drop constraint if exists social_posts_video_check;
alter table social_posts add constraint social_posts_video_check check ((source_kind = 'video') = (video_media_id is not null));
create unique index if not exists social_posts_video_idx on social_posts (video_media_id) where video_media_id is not null;

-- إنستغرام ما يقبلش WebM: «تستنّى يدك» بسبب الشكل
alter table social_post_results drop constraint if exists social_post_results_manual_reason_check;
alter table social_post_results add constraint social_post_results_manual_reason_check
  check (manual_reason is null or manual_reason in ('no_account', 'no_instagram', 'tiktok_manual', 'no_photo', 'video_format'));

create or replace function social_post_from_video() returns trigger
language plpgsql as $$
begin
  if new.is_final and new.discarded_at is null
     and (tg_op = 'INSERT' or not old.is_final or old.discarded_at is not null) then
    insert into social_posts (source_kind, video_media_id) values ('video', new.id) on conflict do nothing;
  elsif tg_op = 'UPDATE' and old.is_final and old.discarded_at is null
     and (not new.is_final or new.discarded_at is not null) then
    delete from social_posts where video_media_id = new.id and status in ('pending', 'scheduled');
  end if;
  return new;
exception when others then
  raise warning 'social_post_from_video: %', sqlerrm;
  return new;
end $$;

drop trigger if exists site_media_social on site_media;
create trigger site_media_social after insert or update of is_final, discarded_at on site_media
  for each row execute function social_post_from_video();

-- مرّة وحدة: الفيديوات النهائية اللي مازالت ما تنشرت في حتّى شبكة من «المونتاج والنشر»
insert into social_posts (source_kind, video_media_id)
  select 'video', m.id
    from site_media m
   where m.is_final and m.discarded_at is null
     and not exists (select 1 from media_posts p where p.media_id = m.id)
  on conflict do nothing;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
