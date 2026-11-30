-- عدد القطع والتصاور بلا باك يتبدّل من الإدارة (30/11/2026، سيف: «خلّي عدد الاختيارات المجانية يتبدّل من الإدارة»،
-- و«كلّ شيء باراميترابل … ما نعاودوش نطوروا»). كانو 3 و3 مكتوبين في الكود (FREE_ARTICLES وFREE_PHOTOS).
-- الشريك بلا باك مدفوع يحضّر كاتالوجو وصفحتو بهالعدد؛ اللي يبان للعموم يقرّرو المستوى المجّاني (packs) كيما قبل.
alter table pack_settings
  add column if not exists free_articles smallint not null default 3 check (free_articles between 0 and 100),
  add column if not exists free_photos smallint not null default 3 check (free_photos between 0 and 100);
