-- عدد المعماريين في الصفحة الأولى يتبدّل من الإدارة (04/12/2026، سيف: «خلّي عدد المعماريين في الصفحة الأولى يتبدّل من الإدارة»).
-- سطر «اختر معماريك» تحت البلوك الذهبي: كانت 3 مكتوبة في الكود. 0 = بلا سطر (البلوك وزرّ «كلّ المعماريين» يقعدو). حتّى 12.
alter table model_settings
  add column if not exists architects_count smallint not null default 3 check (architects_count between 0 and 12);
