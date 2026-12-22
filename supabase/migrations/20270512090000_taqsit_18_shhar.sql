-- «الخلاص بالتقسيط»، سيف 22/12/2026 (العشيّة، بعد ما شفنا القانون): «خلينا ناخذوا احنا المده دونك 18 شهر في الاقصى … تدفع
-- تسبقه 30% والباقي على 18 شهر، ولا تدفع تسبقه 40%»، ثمّ «مش لازم نزيدوا ل 10% ل 5% ل 3% حتى شيء»، و«اوفر دوفرتير للبنة
-- الاول 50 دار».
--
-- · `facilite_months` يعوّض `facilite_years`: 18 شهر في الأقصى (قرار وزير التجارة 3/2/1999، الفصل 2)، والقاعدة ترفض أكثر.
-- · النسبة صفر، والدفعات 30 و40.
-- · عرض الافتتاح: عدد الديار والمحجوز.
-- · المفتاح يبدّل اسمو (`facilite_on`)، والقديم يتسكّر: الموقع اللي يخدم توّا (قبل النشرة) يقرا القديم، فما يعرضش «0 % على
--   5 سنين» بين الترحيل والنشر، ولا كي نرجعو للنسخة القديمة. `facilite_years` يقعد للنسخة القديمة برك.
-- آمن كي يتعاود: النسبة والدفعات يتبدّلو أوّل مرّة برك (كي العمود الجديد مازال ما فمّاش).

do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = current_schema() and table_name = 'simulator_settings' and column_name = 'facilite_on') then
    alter table simulator_settings add column facilite_on boolean not null default true;
    update simulator_settings set facilite_enabled = false, facilite_rate = 0, facilite_downs = '{30,40}';
  end if;
end $$;

alter table simulator_settings alter column facilite_rate set default 0;
alter table simulator_settings alter column facilite_downs set default '{30,40}';
alter table simulator_settings add column if not exists facilite_months smallint[] not null default '{18}';
alter table simulator_settings add column if not exists facilite_offer_total smallint not null default 50;
alter table simulator_settings add column if not exists facilite_offer_taken smallint not null default 0;

do $$ begin
  alter table simulator_settings add constraint simulator_settings_taqsit_check check (
    cardinality(facilite_months) between 1 and 6 and 3 <= all (facilite_months) and 18 >= all (facilite_months)
    and facilite_offer_total between 0 and 1000 and facilite_offer_taken between 0 and facilite_offer_total
  );
exception when duplicate_object then null; end $$;
