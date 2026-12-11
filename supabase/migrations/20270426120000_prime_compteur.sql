-- «بريمي» والعدّاد الأوتوماتيكي — القطعة 1 (11/12/2026، Saif: «ابدا بالقطعة 1 بالاقتراحات هذي»):
--   · كلّ موظّف يتربط بدور البريم من «بطاقة المنصب» متاعو (staff_positions.prime_role = نفس اسم الدور في القواعد)؛
--   · قاعدة النشاط تقول منين يتحسب: الزيارات، قصص النجاح المقبولة، الرابور الأسبوعي المأكّد، ولّا يدوي (القطعة 2)؛
--   · البريم يتحسب من نهار (prime_settings.starts_on، 1 جانفي 2027)؛ قبلو الثلاثي «تجربة».
-- يزيد برك: ما يبدّل حتّى قاعدة ولا نسبة.

alter table staff_positions
  add column if not exists prime_role text check (prime_role is null or char_length(trim(prime_role)) between 1 and 80);

alter table prime_rules
  add column if not exists counter text check (counter is null or counter in ('manual', 'prospect_visit', 'story_approved', 'weekly_report'));

-- القواعد الأولى: الزيارة والقصّة والرابور يتحسبو وحدهم، والدراسات يدوي (ما عندهاش سجلّ)
update prime_rules
   set counter = case unit_ar
                   when 'زيارة مؤهّلة' then 'prospect_visit'
                   when 'قصّة نجاح مقبولة' then 'story_approved'
                   when 'رابور أسبوعي كامل' then 'weekly_report'
                   else 'manual'
                 end
 where source = 'activity' and counter is null;

alter table prime_rules
  add constraint prime_rules_counter_activity check ((source = 'activity') = (counter is not null));

alter table prime_settings
  add column if not exists starts_on date not null default date '2027-01-01';
