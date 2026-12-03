-- عدد الشركاء في الصفحة الأولى يتبدّل من الإدارة (03/12/2026، سيف: «خلّي عدد الشركاء في الصفحة الأولى يتبدّل من الإدارة»).
-- بلوك «شركاء اللَّبنة» (الشعارات، في الحاسوب): كانت 12 مكتوبة في الكود. 0 = بلا قسم. حتّى 40 (حدّ getBanners).
alter table model_settings
  add column if not exists partners_count smallint not null default 12 check (partners_count between 0 and 40);
