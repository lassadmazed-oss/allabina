-- صفحة الشركة على طريقة الصور اللي بعثها صاحب المشروع (23/11/2026) — أفكار elbatima.tn بألوان اللَّبنة:
-- «عجبتني خدمة الباتيوة كيفاش تبريزونتي الشركاء متاعها … نحبّ تعريف الشركة متاعو موجود ومريقل».
--
-- 1. سطر يقول شنوّا تعمل الشركة (تحت اسمها)، وكلمات تعرّفها (حتّى ثمانية: «باب دخول»، «لاكي»…)،
--    وأوقات العمل، ورابط خريطتها (Google Maps) — يكتبها الشريك من «واجهتي».
-- 2. فروع الشركة: مقرّ ثانٍ، معرض، مخزن… بعنوانه وولايته وهاتفه وأوقاته.
-- 3. النظرة العمومية تحملها: لا صفحة تقرأ جدول الشركاء مباشرة.
--
-- كلّه اختياري: صفحة شريكٍ لم يكتبه تبقى كما كانت.

alter table suppliers
  add column if not exists tagline text check (tagline is null or char_length(tagline) <= 160),
  add column if not exists tags text[] not null default '{}' check (cardinality(tags) <= 8),
  add column if not exists opening_hours text check (opening_hours is null or char_length(opening_hours) <= 120),
  add column if not exists maps_url text check (maps_url is null or (char_length(maps_url) <= 300 and maps_url ~ '^https://(www\.google\.[a-z.]+/maps|maps\.google\.[a-z.]+|maps\.app\.goo\.gl|goo\.gl/maps)/'));

create table if not exists partner_branches (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references suppliers (id) on delete cascade,
  label text not null check (char_length(label) between 2 and 60),
  address text check (address is null or char_length(address) <= 200),
  governorate_code text references governorates (code),
  phone text check (phone is null or char_length(phone) <= 30),
  opening_hours text check (opening_hours is null or char_length(opening_hours) <= 120),
  maps_url text check (maps_url is null or (char_length(maps_url) <= 300 and maps_url ~ '^https://(www\.google\.[a-z.]+/maps|maps\.google\.[a-z.]+|maps\.app\.goo\.gl|goo\.gl/maps)/')),
  sort smallint not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists partner_branches_supplier on partner_branches (supplier_id, sort);
alter table partner_branches enable row level security;

-- النظرة: نفس الأعمدة كما كانت، والجديد في آخرها (النظرات التي تقرأ منها لا تتبدّل)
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
  s.tagline, s.tags, s.opening_hours, s.maps_url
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

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
