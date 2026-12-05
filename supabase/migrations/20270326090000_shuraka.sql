-- «شركاء اللّبنة» (05/12/2026، الواجهة اللي بعثها صاحب المشروع: code_artifact.html)
--
-- 1. بلاصة الشركة على الخريطة: lat / lng (المقرّ الرئيسي). يحطّها الشريك من «فضائي» ولّا الإدارة من بطاقته،
--    بدبّوس على الخريطة. فارغة = الشركة تبان في البطاقات برك، موش على الخريطة. الزوز مع بعضهم ولّا لا.
--    الحدود تقريباً حدود تونس (30–38 شمالاً، 7–12 شرقاً): دبّوس غالط برّا البلاد ما يتسجّلش.
-- 2. «امتياز خاص بحرفاء اللّبنة»: وعد من الشركة للحرفاء (كيف «-15 % على الجليز»). تكتبو الإدارة برك (قرارو
--    05/12/2026): سطر قصير يبان في البطاقة وفلتر «امتياز»، ونصّ أطول في صفحة الشركة. بالفرنسية زادة، اختياري.
--
-- يزيد برك: ولا خانة تتنحّى، والنظرة partner_directory تتعاود بنفس تعريفها (20270313090000_textes_francais.sql)
-- والخانات الجديدة في الآخر — النسخة القديمة من الموقع تقرا خاناتها بأسمائها وما تتأثّرش.

alter table suppliers
  add column if not exists lat numeric(8, 5),
  add column if not exists lng numeric(8, 5),
  add column if not exists perk_label text,
  add column if not exists perk_text text,
  add column if not exists perk_label_fr text,
  add column if not exists perk_text_fr text;

alter table suppliers drop constraint if exists suppliers_lat_check;
alter table suppliers add constraint suppliers_lat_check check (lat is null or lat between 30 and 38);
alter table suppliers drop constraint if exists suppliers_lng_check;
alter table suppliers add constraint suppliers_lng_check check (lng is null or lng between 7 and 12);
alter table suppliers drop constraint if exists suppliers_latlng_pair;
alter table suppliers add constraint suppliers_latlng_pair check ((lat is null) = (lng is null));
alter table suppliers drop constraint if exists suppliers_perk_label_check;
alter table suppliers add constraint suppliers_perk_label_check check (perk_label is null or char_length(perk_label) between 2 and 60);
alter table suppliers drop constraint if exists suppliers_perk_text_check;
alter table suppliers add constraint suppliers_perk_text_check check (perk_text is null or char_length(perk_text) between 2 and 400);
alter table suppliers drop constraint if exists suppliers_perk_label_fr_check;
alter table suppliers add constraint suppliers_perk_label_fr_check check (perk_label_fr is null or char_length(perk_label_fr) between 2 and 60);
alter table suppliers drop constraint if exists suppliers_perk_text_fr_check;
alter table suppliers add constraint suppliers_perk_text_fr_check check (perk_text_fr is null or char_length(perk_text_fr) between 2 and 400);

comment on column suppliers.lat is 'بلاصة المقرّ على الخريطة (خطّ العرض) — «شركاء اللّبنة» 05/12/2026';
comment on column suppliers.lng is 'بلاصة المقرّ على الخريطة (خطّ الطول)';
comment on column suppliers.perk_label is 'امتياز لحرفاء اللّبنة، سطر قصير (تكتبو الإدارة برك)';
comment on column suppliers.perk_text is 'امتياز لحرفاء اللّبنة، الشرح في صفحة الشركة (تكتبو الإدارة برك)';

-- نفس التعريف حرفاً بحرف + الخانات الجديدة في الآخر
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
  s.company_name_fr, s.tagline_fr, s.presentation_fr,
  s.lat, s.lng, s.perk_label, s.perk_text, s.perk_label_fr, s.perk_text_fr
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
