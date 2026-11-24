-- قصّة النجاح: تصاور بالكاميرا ولّا من التليفون، وفيديو لقاء مع الحريف ولّا مول المحلّ في كلّ طور، ورضا الحريف —
-- صاحب المشروع (24/11/2026): «صور القصّة … ما عندوش لا تحمل صور ولا عنده الكاميرا … ينجّم يصوّر فيديو، في لقاء مع
-- مول المحلّ ولّا في لقاء مع الحريف يحكي فيه القصّة متاعو … في كلّ طور … والساتيسفاكسيون متاعو».
--
-- الفيديو كان رابط برك (يوتيوب، فيسبوك…). توّا زادة ملفّ مرفوع مباشرة للتخزين (سلّة site-videos، خاصّة):
--   kind = 'video' ← إمّا video_url إمّا storage_path، واحد منهم بالضبط؛ والصورة storage_path وحدو.
--   mime: أنواع الصور كيما قبل، وزادة video/mp4 · video/webm · video/quicktime — الصورة بنوع صورة، والفيديو بنوع فيديو.
--   speaker: شكون يحكي — الحريف (client)، مول المحلّ (owner)، ولّا فريق اللَّبنة (team).
--   rating: رضا الحريف من 1 لـ5 — لفيديو الحريف وحدو.
-- ما سبق يبقى صالح: صور بمسار ونوع صورة، وفيديوهات برابط وبلا نوع.

do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'site_media'::regclass and contype = 'c'
      and (pg_get_constraintdef(oid) like '%storage_path%'
        or pg_get_constraintdef(oid) like '%mime%'
        or (pg_get_constraintdef(oid) like '%kind%' and pg_get_constraintdef(oid) like '%video_url%'))
  loop
    execute format('alter table site_media drop constraint %I', c.conname);
  end loop;
end $$;

alter table site_media add constraint site_media_mime_check
  check (mime is null or mime in ('image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime'));
alter table site_media add constraint site_media_source_check
  check ((kind = 'photo' and storage_path is not null and video_url is null)
      or (kind = 'video' and (storage_path is not null) <> (video_url is not null)));
alter table site_media add constraint site_media_mime_kind_check
  check (mime is null or (kind = 'photo') = (mime like 'image/%'));

alter table site_media add column if not exists speaker text;
alter table site_media add column if not exists rating smallint;
alter table site_media drop constraint if exists site_media_speaker_check;
alter table site_media add constraint site_media_speaker_check check (speaker is null or (kind = 'video' and speaker in ('client', 'owner', 'team')));
alter table site_media drop constraint if exists site_media_rating_check;
alter table site_media add constraint site_media_rating_check check (rating is null or (rating between 1 and 5 and kind = 'video' and speaker = 'client'));
