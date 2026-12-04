-- النصوص بالفرنسية (04/12/2026) — «ابدا نشرة الفرنسية»، المشكل 2 في أوديت 04/12:
-- 126 صفحة من 155 بالفرنسية فيها نصّ عربي، و107 عنوان فرنسي بالعربي. المصدر نصوص الشركاء
-- (اسم القطعة ووصفها، اسم الشركة، سطرها وتقديمها) وجدول البلوك في «طرق البناء».
--
-- · نصّ الشريك: خانة فرنسية اختيارية بجنب كلّ نصّ. الصفحة الفرنسية تاخذها، وإلّا ترجع للنصّ الأصلي.
--   الشريك يكتبها من فضائه، والفريق يصلّح اسم الشركة وتقديمها من الإدارة.
-- · جدول البلوك نصّنا نحن: الفرنسية مكتوبة هنا.
-- · إضافة فقط: الكود القديم يخدم كيف ما هو.

alter table partner_articles
  add column if not exists name_fr text check (name_fr is null or length(trim(name_fr)) between 2 and 120),
  add column if not exists description_fr text check (description_fr is null or char_length(description_fr) <= 1200);

alter table suppliers
  add column if not exists company_name_fr text check (company_name_fr is null or length(trim(company_name_fr)) between 2 and 160),
  add column if not exists tagline_fr text check (tagline_fr is null or char_length(tagline_fr) <= 160),
  add column if not exists presentation_fr text check (presentation_fr is null or char_length(presentation_fr) <= 1500);

-- الدليل: نفس التعريف (20261221090000_fiche_entreprise.sql) + الخانات الفرنسية في الآخر
create or replace view partner_directory
with (security_invoker = true) as
select
  s.id as supplier_id, s.ref, s.company_name, s.trade, s.presentation, s.governorate_code, s.address, s.website,
  case when p.shows_phone then s.phone end as phone,
  p.code as pack_code, p.name_ar as pack_name_ar, p.name_fr as pack_name_fr,
  p.featured, p.max_photos, p.max_articles, p.sort as pack_sort,
  sub.starts_on, sub.ends_on,
  s.specialties, s.experience_years, s.order_number,
  (select m.id from partner_media m where m.supplier_id = s.id and m.is_logo limit 1) as logo_media_id,
  p.is_free,
  s.tagline, s.tags, s.opening_hours, s.maps_url,
  s.company_name_fr, s.tagline_fr, s.presentation_fr
from suppliers s
left join lateral (
  select x.pack_code, x.starts_on, x.ends_on
  from partner_subscriptions x
  where x.supplier_id = s.id and x.status = 'active' and current_date >= x.starts_on and current_date < x.ends_on
  order by x.ends_on desc
  limit 1
) sub on true
join packs p on p.code = coalesce(
  sub.pack_code,
  (select f.code from packs f where f.is_free and f.is_active and (f.trades is null or s.trade = any (f.trades)) limit 1)
)
where s.status = 'active';

-- الكاتالوج: نفس التعريف (20261126090000_packs_suivi.sql) + الخانات الفرنسية في الآخر
create or replace view choice_catalogue
with (security_invoker = true) as
select
  x.article_id, x.ref, x.category_code, x.name, x.description, x.price, x.created_at,
  x.quantity_mode, x.area_factor, x.count_per_100m2, x.category_sort,
  x.supplier_id, x.partner_ref, x.company_name, x.trade, x.featured, x.pack_sort,
  x.family, x.logo_media_id,
  x.name_fr, x.description_fr, x.company_name_fr
from (
  select
    a.id as article_id, a.ref, a.category_code, a.name, a.description, a.price, a.created_at,
    c.quantity_mode, c.area_factor, c.count_per_100m2, c.sort as category_sort,
    d.supplier_id, d.ref as partner_ref, d.company_name, d.trade, d.featured, d.pack_sort,
    a.family, d.logo_media_id,
    d.max_articles,
    row_number() over (partition by a.supplier_id order by a.created_at, a.id) as rank_in_partner,
    a.name_fr, a.description_fr, d.company_name_fr
  from partner_articles a
  join choice_categories c on c.code = a.category_code and c.is_active
  join partner_directory d on d.supplier_id = a.supplier_id
  where a.status = 'published'
) x
where x.rank_in_partner <= x.max_articles;

-- شركاء البانيير (شعارات الأولى): نفس التعريف (20261128090000_pros_bannieres.sql) + الاسم بالفرنسية في الآخر
create or replace view partner_banners
with (security_invoker = true) as
select
  d.supplier_id, d.ref, d.company_name, d.trade, d.governorate_code, d.logo_media_id, d.featured, d.pack_sort,
  case when s.banner_status = 'published' then s.banner_text end as slogan,
  d.company_name_fr
from partner_directory d
join suppliers s on s.id = d.supplier_id
join packs p on p.code = d.pack_code
where p.has_banner;

-- ── طرق البناء: جدول البلوك (Driss Agglo) بالفرنسية ──
alter table method_offerings add column if not exists label_fr text;
alter table method_components add column if not exists name_fr text, add column if not exists role_fr text;
alter table method_span_limits add column if not exists usage_fr text;
alter table method_quantity_rules add column if not exists unit_fr text, add column if not exists condition_fr text;

update method_offerings o set label_fr = v.label_fr
from (values
  ('DRISS', 'cloture', 'Clôture en blocs — Driss Agglo'),
  ('DRISS', 'mur', 'Murs en blocs — Driss Agglo'),
  ('DRISS', 'plancher', 'Plancher poutrelles/entrevous — Driss Agglo'),
  ('SIREP', 'mur', 'Murs en blocs — SIREP-PREFA'),
  ('SIREP', 'plancher', 'Plancher poutrelles/entrevous — SIREP-PREFA')
) as v (manufacturer_code, element_scope, label_fr)
where o.method_code = 'bloc' and o.manufacturer_code = v.manufacturer_code and o.element_scope = v.element_scope;

update method_components c set name_fr = v.name_fr, role_fr = v.role_fr
from (values
  ('cloture', 'BC20-6N', 'Bloc 20 — 6 alvéoles', 'Corps du mur de clôture'),
  ('cloture', 'BC20-6NR', 'Bloc 20 — poteau rond', 'Empilé, il forme un poteau coulé sur place à chaque trame'),
  ('cloture', 'BC20-FU', 'Bloc de chaînage en U', 'Chaînage horizontal'),
  ('cloture', 'BC20-FH', 'Bloc de coffrage en H', 'Armatures verticales et horizontales'),
  ('cloture', 'PO10-AT', 'Poutrelle 10', '2T10 en bas · T6 en haut · zigzag en D5 espacé de 20 cm'),
  ('mur', 'BC10-3N', 'Bloc 10 — 3 alvéoles', '3 alvéoles — cloisons'),
  ('mur', 'BC15-8N', 'Bloc 15 — 8 alvéoles, demi-bloc', '8 alvéoles, demi-bloc — cloisons'),
  ('mur', 'BC20-6N', 'Bloc 20 — 6 alvéoles', '6 alvéoles — bloc courant porteur'),
  ('mur', 'BC20-6NR', 'Bloc 20 — poteau rond', 'Poteau rond R 8 cm'),
  ('mur', 'BC20-8N', 'Bloc 20 — 8 alvéoles, demi-bloc', '8 alvéoles, demi-bloc'),
  ('mur', 'BC20-8ND', 'Bloc 20 — sécable', 'Sécable (divisible)'),
  ('mur', 'BC20-8NR', 'Bloc 20 — poteau rond', 'Poteau rond R 8 cm'),
  ('mur', 'BC20-8NC', 'Bloc 20 — poteau carré', 'Poteau carré A 12 cm'),
  ('mur', 'BC22-9N', 'Bloc 22 — 9 alvéoles', '9 alvéoles'),
  ('mur', 'BC22-9NC', 'Bloc 22 — poteau carré', 'Poteau carré A 12 cm'),
  ('mur', 'BC25-9N', 'Bloc 25 — 9 alvéoles', '9 alvéoles'),
  ('mur', 'BC25-9NC', 'Bloc 25 — poteau carré', 'Poteau carré A 13 cm'),
  ('mur', 'BC20-FU', 'Bloc de chaînage en U', 'Section 14×17 cm — pour les linteaux ; le creux est rempli de béton de chaînage avec les armatures'),
  ('mur', 'BC20-FH', 'Bloc de coffrage en H', 'Trois évidements de 3 cm pour passer les armatures verticales et horizontales ; remplis de béton, ils forment une sorte de mur armé'),
  ('mur', 'BC20-CS', 'Bloc 20 — hauteur 25', 'Hauteur 25 cm'),
  ('plancher', 'E07', 'Entrevous 7 plein', 'Plein — contrepoids côté balcons et usages particuliers'),
  ('plancher', 'E12', 'Entrevous 12', 'Entrevous pour plancher 12+4'),
  ('plancher', 'E15', 'Entrevous 15', 'Entrevous pour plancher 15+5'),
  ('plancher', 'E20', 'Entrevous 20', 'Entrevous pour plancher 20+6'),
  ('plancher', 'P12-35', 'Poutrelle 12 — 3,50 m', 'Hauteur 12 cm · portée 3,50 m'),
  ('plancher', 'P15-42', 'Poutrelle 15 — 4,20 m', 'Hauteur 15 cm · portée 4,20 m'),
  ('plancher', 'P20-48', 'Poutrelle 20 — 4,80 m', 'Hauteur 20 cm · portée 4,80 m'),
  ('plancher', 'TSP', 'Treillis soudé plan', 'Treillis d''armature de la dalle de compression')
) as v (usage_domain, ref_fabricant, name_fr, role_fr)
where c.usage_domain = v.usage_domain and c.ref_fabricant = v.ref_fabricant
  and c.offering_id in (select id from method_offerings where method_code = 'bloc' and manufacturer_code = 'DRISS');

update method_span_limits s set usage_fr = v.usage_fr
from (values
  ('terrasse_nue', 'Terrasse nue'),
  ('terrasse', 'Terrasse'),
  ('habitation', 'Habitation'),
  ('bureaux', 'Bureaux'),
  ('commerce', 'Commerces')
) as v (usage_code, usage_fr)
where s.usage_code = v.usage_code;

update method_quantity_rules r set unit_fr = v.unit_fr, condition_fr = v.condition_fr
from (values
  ('units_per_m2', 'unités / m²', null),
  ('mortar_l_per_m2', 'litres / m²', 'Joints de 15 mm d''épaisseur'),
  ('entraxe_cm', 'cm', 'Entraxe des poutrelles')
) as v (rule_key, unit_fr, condition_fr)
where r.rule_key = v.rule_key;

-- سبب الاستعمال الممنوع (تحت «الحدود»): كان بالعربية وحدها، والصفحة الفرنسية ما تعرضوش
update construction_methods
set constraints = constraints || jsonb_build_object('excluded_reason_fr', 'Résistance au feu exigée supérieure à une heure — il faut un autre système')
where code = 'bloc' and constraints ? 'excluded_reason_ar' and not constraints ? 'excluded_reason_fr';
