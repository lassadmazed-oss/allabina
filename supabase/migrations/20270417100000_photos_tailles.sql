-- السرعة، صور «قصص النجاح» (المدير 10/12/2026، U1): مقاس كلّ صورة وصورة صغيرة مغبّشة تبان في بلاصتها قبل ما توصل.
-- اليوم الصفحة ما تعرفش مقاس الصورة: تطلب النسخة على عرض البلاصة، والصورة العرضية في بلاصة طويلة (object-fit:
-- cover) تجي مغبّشة ولّا أكبر من اللازم. بالمقاس الصفحة تطلب النسخة الصحيحة (S1)، وبالمغبّشة ما تبانش بلاصة فارغة.
--
-- إضافة برك، والأعمدة فارغة مسموحة: الكود اللي ما يعرفهاش يخدم كيما قبل، والكود اللي يقراها يرجع للسلوك القديم كي
-- تكون فارغة. تتعمّر كي تترفع الصورة (lib/photo-meta.ts) وللصور القديمة شويّة شويّة (/api/cron/photo-sizes).
--   width, height: بالبكسل، بعد ما الصورة تتدار كيما تتشاف (EXIF orientation)
--   blur: صورة WebP صغيرة (12 بكسل) data:…؛ '' = الملفّ ما يتقراش (ما تتعاودش تتجرّب)؛ null = مازال ما تحسبتش

alter table site_media add column if not exists width smallint;
alter table site_media add column if not exists height smallint;
alter table site_media add column if not exists blur text;

alter table site_media drop constraint if exists site_media_size_check;
alter table site_media add constraint site_media_size_check check (
  (width is null and height is null)
  or (kind = 'photo' and width between 1 and 20000 and height between 1 and 20000)
);
alter table site_media drop constraint if exists site_media_blur_check;
alter table site_media add constraint site_media_blur_check check (
  blur is null
  or (kind = 'photo' and (blur = '' or (blur like 'data:image/webp;base64,%' and length(blur) <= 600)))
);

-- الصور اللي مازال ما تحسبتش (للـcron): صغير، ويفرغ كي يكمل
create index if not exists site_media_unsized_idx on site_media (created_at) where kind = 'photo' and blur is null;
