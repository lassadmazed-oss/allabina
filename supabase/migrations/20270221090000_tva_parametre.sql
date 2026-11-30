-- نسبة الأداء تتبدّل من الإدارة (30/11/2026، سيف: «كلّ شيء باراميترابل من الإدارة … باش ديما ندخلوا نبدلوا ما
-- نعاودوش نطوروا»). كانت 19 مكتوبة في الكود (DEVIS_VAT_RATE) وفي القاعدة (الافتراضي متاع estimate_versions.vat_rate).
--   - estimate_settings.vat_rate: الافتراضي 19 كيما قبل، بين 0 و100.
--   - الديفي الجديد (الإصدار الأوّل) ياخذها كيما ياخذ نسب الربح؛ الإصدارات التالية تنسخ سابقها (new_estimate_version)؛
--     الإصدارات الموجودة والمبعوثة ما تتبدّلش.
--   - المحاكي والجدول («حضّر الديفي» بلا إصدار) يقراوها من الإدارة.

alter table estimate_settings
  add column if not exists vat_rate numeric(5, 2) not null default 19 check (vat_rate between 0 and 100);

create or replace function estimate_versions_margin_defaults() returns trigger
language plpgsql as $$
declare
  s estimate_settings;
begin
  if new.version_no = 1 then
    select * into s from estimate_settings where id;
    if found then
      new.margin_rate := s.margin_rate;
      new.choice_margin_rate := s.choice_margin_rate;
      new.vat_rate := coalesce(s.vat_rate, new.vat_rate);
    end if;
  end if;
  return new;
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
