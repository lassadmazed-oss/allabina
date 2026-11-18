-- المحاكي بمراحل الإنجاز بدل مستويات التشطيب، وأنواع سكن أكثر — قرار صاحب المشروع 18/11/2026.
--
-- كلامه: «مش نعملو اقتصادي ومتوسّط ورفيع … الأولى gros œuvre، والثانية الأشغال الثانوية
-- (اللّيقة و…)، وثلاثة التشطيبات كاملة … وهذوما الكلّ الأسوام باليد العاملة، مش اليد العاملة
-- وحدها والأشغال وحدها … نجّم نشوف لحدّ الجيني سيفيل قدّاش تتكلّف لي».
--
-- ثلاثة أسعار للمتر المربّع، كلٌّ منها شاملٌ الموادّ واليد العاملة، وتتراكم:
--   الأشغال الكبرى  ·  + الثانوية = نصف جاهز  ·  + التشطيبات = تشطيب كامل
-- لا سطر «يد عاملة» ولا «مصاريف تكميلية» بعد اليوم: هما داخل كلّ قسم.
--
-- القيم الأولى: سعر «المتوسّط» الذي أكّده (1400 د/م² دون احتساب الأداءات) مقسوماً على
-- الأقسام الثلاثة بنسبة موادّها (357 · 189 · 227)، واليد العاملة والمصاريف التكميلية
-- (563 + 64) موزَّعتان بالنسبة نفسها، ثمّ مقرَّبةً إلى العشرة: 650 + 340 + 410 = 1400.
-- المجموع رقمه هو؛ القسمة اجتهادٌ منّا لا رقمٌ منه — تُصحَّح من /admin/simulateur.

alter table simulator_settings
  add column gros_oeuvre_m2 numeric(14, 3) not null default 0 check (gros_oeuvre_m2 >= 0),
  add column second_oeuvre_m2 numeric(14, 3) not null default 0 check (second_oeuvre_m2 >= 0),
  add column finitions_m2 numeric(14, 3) not null default 0 check (finitions_m2 >= 0);

-- قاعدة ضُبطت فيها أسعار المستويات: نأخذ منها. قاعدة فارغة: تبقى أصفاراً والمحاكي غير منشور.
update simulator_settings
   set gros_oeuvre_m2 = 650, second_oeuvre_m2 = 340, finitions_m2 = 410
 where exists (select 1 from simulator_rates r where r.finishing_level_code = 'standard' and r.gros_oeuvre_m2 > 0);

comment on table simulator_rates is 'أسعار المحاكي حسب مستوى التشطيب — لم يعد المحاكي يقرؤها منذ 18/11/2026 (مراحل الإنجاز في simulator_settings). تبقى تاريخاً.';

-- ── أنواع السكن: فيلا ودوبلكس ───────────────────────────────
alter table housing_requests drop constraint housing_requests_housing_type_check;
alter table housing_requests add constraint housing_requests_housing_type_check
  check (housing_type in ('maison', 'villa', 'duplex', 'appartement', 'autre'));

alter table housing_simulations drop constraint housing_simulations_housing_type_check;
alter table housing_simulations add constraint housing_simulations_housing_type_check
  check (housing_type in ('maison', 'villa', 'duplex', 'appartement', 'autre'));

alter table housing_offers drop constraint housing_offers_housing_type_check;
alter table housing_offers add constraint housing_offers_housing_type_check
  check (housing_type in ('maison', 'villa', 'duplex', 'appartement', 'autre'));

alter table house_models drop constraint house_models_housing_type_check;
alter table house_models add constraint house_models_housing_type_check
  check (housing_type in ('maison', 'villa', 'duplex', 'appartement', 'autre'));

alter table simulator_type_factors drop constraint simulator_type_factors_housing_type_check;
alter table simulator_type_factors add constraint simulator_type_factors_housing_type_check
  check (housing_type in ('maison', 'villa', 'duplex', 'appartement', 'autre'));

insert into simulator_type_factors (housing_type, factor) values ('villa', 1), ('duplex', 1)
on conflict (housing_type) do nothing;

-- ── المحاكاة المحفوظة: مرحلة الإنجاز بدل مستوى التشطيب ─────
-- المحاكاة القديمة تحتفظ بمستواها؛ الجديدة تحمل مرحلتها. واحدٌ من الاثنين على الأقلّ.
alter table housing_simulations alter column finishing_level_code drop not null;
alter table housing_simulations
  add column completion_stage text check (completion_stage in ('gros_oeuvre', 'semi_fini', 'fini'));
alter table housing_simulations add constraint housing_simulations_stage_or_level
  check (completion_stage is not null or finishing_level_code is not null);
