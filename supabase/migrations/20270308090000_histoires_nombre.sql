-- عدد قصص النجاح في الصفحة الأولى يتبدّل من الإدارة (03/12/2026، سيف: «خلّي عدد قصص النجاح في الصفحة الأولى يتبدّل من
-- الإدارة»). كانت 3 مكتوبة في الكود. 0 = بلا قسم. في نفس جدول «العدد في الصفحات العمومية» (model_settings).
alter table model_settings
  add column if not exists stories_count smallint not null default 3 check (stories_count between 0 and 12);
