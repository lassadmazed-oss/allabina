-- سيف 22/12/2026، زوز حاجات مع بعضهم:
--
-- 1. البلوك ما عادش أرخص: «البلوك ما عادش 690 دينار، البلوك ولا اغلى ب5% بالطريقه العاديه … في الاشغال الكبرى … اما نركزوا
--    كان على انه اسرع». كان −7 % من 08/12/2026 (20270411090000_bloc_moins_7.sql). النسبة تقعد إعداد واحد (discount_rate):
--    موجبة = الأشغال الكبرى أقلّ من التقليدي، سالبة = أغلى. البلوك: −5، يعني أغلى بـ5 %.
--    الموقع اللي يخدم توّا (قبل النشرة هذي) يقرا السالب صفر: ما يغلّطش حتّى رقم بين الترحيل والنشر.
--
-- 2. «الخلاص بالتقسيط» (lib/facilite.ts): الدفعة الأولى 30 ولّا 40 ولّا 50 %، 10 % في العام على الفلوس اللي مازالت، من عام
--    لـ5 سنين. الأرقام الكلّ إعداد في «المحاكي» في الإدارة، ومفتاح يسكّرو.
--
-- replace() يبدّل الجملة كان لقاها برك: كان النصّ تبدّل من اللوحة يبقى كيما هو. آمن كي يتعاود.

alter table construction_methods drop constraint if exists construction_methods_discount_rate_check;
alter table construction_methods add constraint construction_methods_discount_rate_check check (discount_rate >= -60 and discount_rate <= 60);

update construction_methods set
  discount_rate = -5,
  time_note_ar = replace(time_note_ar, 'إنجاز أسرع: بلوك معياري للجدران، وسقف بعناصر جاهزة يربح الوقت.', 'أسرع برشا: دار نصف جاهزة بين 60 و90 يوم. البلوك قياس واحد، والسقف يجي جاهز.'),
  time_note_fr = replace(time_note_fr, 'Exécution plus rapide : blocs modulaires pour les murs et plancher en éléments préfabriqués qui font gagner du temps.', 'Beaucoup plus rapide : une maison semi-finie en 60 à 90 jours. Un seul format de bloc, et un plancher qui arrive prêt.'),
  principle_ar = replace(principle_ar, 'الإنجاز أسرع، والأشغال الكبرى أقلّ كلفة من البناء التقليدي.', 'الإنجاز أسرع برشا من البناء التقليدي.'),
  principle_fr = replace(principle_fr, 'L’exécution est plus rapide, et le gros œuvre coûte moins cher que la construction traditionnelle.', 'L’exécution est beaucoup plus rapide que la construction traditionnelle.')
where code = 'bloc';

alter table simulator_settings add column if not exists facilite_enabled boolean not null default true;
alter table simulator_settings add column if not exists facilite_rate numeric(5, 2) not null default 10;
alter table simulator_settings add column if not exists facilite_downs smallint[] not null default '{30,40,50}';
alter table simulator_settings add column if not exists facilite_years smallint[] not null default '{1,2,3,4,5}';
do $$ begin
  alter table simulator_settings add constraint simulator_settings_facilite_check check (
    facilite_rate >= 0 and facilite_rate <= 40
    and cardinality(facilite_downs) between 1 and 6 and 10 <= all (facilite_downs) and 90 >= all (facilite_downs)
    and cardinality(facilite_years) between 1 and 6 and 1 <= all (facilite_years) and 10 >= all (facilite_years)
  );
exception when duplicate_object then null; end $$;
