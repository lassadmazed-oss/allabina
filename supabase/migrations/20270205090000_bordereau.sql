-- البوردرو في شاشة وحدة (28/11/2026، صاحب المشروع، مع ملفّو AL_LABINA_Bordereau_Maison_100m2.xlsx: «يخرج لنا تابلو
-- منظم بوردورو فيه للتفاصيل كل خطوه واش فيها واش ما فيهاش … خاطر انا كي كحريف كي يجيني انا رقم هكاكا ما نفهموش»).
--
-- 1. كلّ بند في المكتبة عندو «ما يشملش» (بالعربي والفرنسي): البوردرو والديفي يكتبوه تحت السطر، والحريف يعرف وين يوقف
--    كلّ بند. التسمية نفسها تقول شنوّة يشمل. الأولى من «Inclusions et limites» في ملفّو، مقابلة ببنود مكتبتنا.
-- 2. بندين من ملفّو ما عندناش: تركيز الحظيرة وإزالتها (اللوط «تركيز الحضيرة» كان فارغ)، وتحميل الأتربة ونقلها.
--    بلا سوم: الأسوام في ملفّو مخترعة («fictifs»)؛ يبانو «السوم ناقص» وتعمّروهم مرّة.

alter table work_items
  add column if not exists excludes_ar text check (excludes_ar is null or length(excludes_ar) <= 300),
  add column if not exists excludes_fr text check (excludes_fr is null or length(excludes_fr) <= 300);

insert into work_items (code, work_category_id, name_ar, name_fr, unit, sort, source, excludes_ar, excludes_fr)
select '0.1', c.id, 'تركيز الحظيرة وإزالتها في الآخر (مرّة وحدة للمشروع)', 'Installation et repli du chantier (une fois pour le projet)', 'forfait', 100,
       'Bordereau maison 100 m² (28/11/2026)', 'الدراسة والإجراءات الإدارية', 'L’étude et les démarches administratives'
  from work_categories c where c.code = 'installation'
on conflict (code) do nothing;

insert into work_items (code, work_category_id, name_ar, name_fr, unit, sort, source, excludes_ar, excludes_fr)
select '1.14', c.id, 'تحميل الأتربة الزايدة ونقلها لبرّا الحظيرة', 'Chargement et évacuation des déblais hors du chantier', 'm3', 135,
       'Bordereau maison 100 m² (28/11/2026)', null, null
  from work_categories c where c.code = 'terrassement'
on conflict (code) do nothing;

-- «ما يشملش» لبنود موجودة: من ملفّو. بلا كود بند: الديفي يرقّم سطورو بترتيبو هو
update work_items set excludes_ar = 'نقل الأتربة لبرّا الحظيرة (سطر وحدو)', excludes_fr = 'Évacuation hors du chantier (ligne à part)' where code = '1.2' and excludes_ar is null;
update work_items set excludes_ar = 'طبقة الحجر تحت الدالّة (سطر وحدو)', excludes_fr = 'Couche sous dallage (ligne à part)' where code = '1.3' and excludes_ar is null;
update work_items set excludes_ar = 'طبقة التسوية قبل الفرش (سطر وحدو)', excludes_fr = 'Chape de dressage (ligne à part)' where code = '1.7' and excludes_ar is null;
update work_items set excludes_ar = 'الدالّة الفوقانية (سطر وحدو)', excludes_fr = 'Dalle haute (ligne à part)' where code = '1.8' and excludes_ar is null;
update work_items set excludes_ar = 'الكمرات والإحكام (كلّ واحد سطر وحدو)', excludes_fr = 'Poutres et étanchéité (lignes à part)' where code in ('1.9', '1.10') and excludes_ar is null;
update work_items set excludes_ar = 'التلبيس والنجارة', excludes_fr = 'Enduits et menuiseries' where code in ('1.11', '1.12') and excludes_ar is null;
update work_items set excludes_ar = 'الدهن والتغطية النهائية', excludes_fr = 'Peinture et revêtements finaux' where code = '2.1' and excludes_ar is null;
update work_items set excludes_ar = 'دهن الواجهة وتزويقها', excludes_fr = 'Peinture et finitions décoratives de façade' where code = '2.2' and excludes_ar is null;
update work_items set excludes_ar = 'الجليز ولّا الرخام (سطر وحدو)', excludes_fr = 'Carrelage ou marbre (ligne à part)' where code = '3.1' and excludes_ar is null;
update work_items set excludes_ar = 'الأجهزة الصحّية والحنفيات (سطر وحدو)', excludes_fr = 'Appareils sanitaires et robinetterie (ligne à part)' where code = '6.3' and excludes_ar is null;
update work_items set excludes_ar = 'اللوحة الكهربائية (سطر وحدو)', excludes_fr = 'Tableau électrique (ligne à part)' where code = '6.1' and excludes_ar is null;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
