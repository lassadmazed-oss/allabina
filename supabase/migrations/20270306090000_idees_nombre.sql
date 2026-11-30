-- عدد التصاور في الصفحة الأولى يتبدّل من الإدارة (30/11/2026، سيف: «خلّي عدد التصاور في الصفحة الأولى يتبدّل من الإدارة»).
-- شريط «أفكار للديكور الداخلي»: تصاور من داخل النماذج، كانت 5 مكتوبة في الكود. 0 = بلا شريط.
alter table model_settings
  add column if not exists ideas_count smallint not null default 5 check (ideas_count between 0 and 40);
