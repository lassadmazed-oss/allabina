-- عدد التصاميم في صفحة كلّ معماري يتبدّل من الإدارة (04/12/2026، سيف: «خلّي عدد النماذج في صفحة المعماريين يتبدّل من الإدارة»؛
-- اختار: «تصاميمه» في صفحة كلّ معماري). كانت تبان الكلّ: 0 = الكلّ كيما قبل. حتّى 100.
-- كي يكون عندو أكثر من العدد، زرّ «شوف الكلّ» (?tous=1) يحلّهم الكلّ.
alter table model_settings
  add column if not exists architect_designs_count smallint not null default 0 check (architect_designs_count between 0 and 100);
