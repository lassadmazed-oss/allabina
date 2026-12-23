-- تنقيص 5 % للّي يخلّص الكلّ كاش مرّة وحدة (سيف 23/12/2026: «add remise 5% for full payment كاش»)، على نفس الأشغال اللي
-- تتقسّط: الأشغال الكبرى والنصف جاهز. النسبة من الإدارة، و0 = بلا تنقيص. عمود جديد برك: النسخة القديمة ما تقراهش.
alter table simulator_settings add column if not exists facilite_cash_off smallint not null default 5;

do $$ begin
  alter table simulator_settings add constraint simulator_settings_kash_check check (facilite_cash_off between 0 and 30);
exception when duplicate_object then null; end $$;
