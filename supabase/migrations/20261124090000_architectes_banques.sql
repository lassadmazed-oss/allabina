-- المعماري في الصدارة، البنوك شريكاً، كاتالوج كلّ شركة، وسلّة الاختيارات — طلب صاحب المشروع (19/11/2026).
--
-- كلامه: «نركّزو على الأرشيتكت … الفرق ما بين المهندسين هو في الكونسيبت: فمّا الذوّاق، وفمّا
-- اللي عندو خبرة نتاع مصحّات ونتاع عمارات، وفمّا اللي يخدم فيلات … نحبّو نفالوريزيو المهنة هذه
-- برشا … اللي باش يعمّر يبدا عندو يختار شكون المهندس … لي زيكزومبلير اللي حطّيناهم ينجّمو يكونو
-- بروبوزيسيون حاطّهم الأرشيتكت: نحطّو عليه اللوجو نتاعو، هذايا مهندس معماري فلان اللي خدمها …
-- وأنا نحبّ نكونسيلتي الأرشيتكت هذا».
-- «عندنا انترفينون آخر: البنوك … كونت يجيري لو كونت ولي دوموند نتاع العباد من الانترفاس نتاعنا».
-- «كي ننزل على الدهن يخرجولي الشركات الكلّ، وأنا ندخل نلقى الكتالوج … وكلّ ما يختارو يمشيلو
-- للباني نتاعو، ويعطينا لي برودوي واحنا نعملولو ديفي».

-- ── 1. الشريك: مهنة «بنك»، اختصاصات المعماري وخبرته، والشعار ─────
alter table suppliers drop constraint suppliers_trade_check;
alter table suppliers add constraint suppliers_trade_check check (trade in (
  'materiaux', 'architecte', 'menuiserie', 'peinture', 'revetement', 'eclairage',
  'cuisine', 'sanitaire', 'mobilier', 'jardin', 'banque', 'autre'
));

alter table suppliers
  -- ما يتقنه المعماري: «فمّا اللي عندو خبرة نتاع مصحّات ونتاع عمارات، وفمّا اللي يخدم فيلات»
  add column specialties text[] not null default '{}' check (
    specialties <@ array['villa', 'maison', 'immeuble', 'sante', 'commerce', 'tourisme', 'renovation', 'interieur']::text[]
  ),
  add column experience_years smallint check (experience_years is null or experience_years between 0 and 80),
  -- رقم الترسيم بهيئة المهندسين المعماريين: يكتبه هو، والفريق يتثبّت منه قبل التفعيل
  add column order_number text check (order_number is null or length(order_number) <= 40);

-- شعار الشريك: صورة واحدة، خارج معرض أعماله وخارج عدد صور باكه
alter table partner_media add column is_logo boolean not null default false;
create unique index partner_media_logo_idx on partner_media (supplier_id) where is_logo;

-- ── 2. تصاميم المعماري: نموذج المسكن يحمل اسم صاحبه ─────────
alter table house_models
  add column architect_id uuid references suppliers (id) on delete set null,
  -- المعماري بعثه للمصادقة (يبقى مسودّة إلى أن ينشره الفريق)
  add column submitted_at timestamptz,
  add column refuse_reason text;
create index house_models_architect_idx on house_models (architect_id) where architect_id is not null;

-- ── 3. كاتالوج الشركة: مجموعة القطعة داخله («الألوان»، «دهن داخلي»…) ──
alter table partner_articles add column family text check (family is null or length(trim(family)) between 2 and 60);

-- ── 4. طلب الاتّصال له نوع: اتّصال، استشارة معماري، أو طلب تمويل من بنك ──
alter table partner_leads
  add column kind text not null default 'contact' check (kind in ('contact', 'consultation', 'financing')),
  -- التمويل المطلوب ومدّته، كما كتبهما صاحب الطلب. لا شيء من ملفّه يُبعث للبنك غير ما كتبه هنا.
  add column amount numeric(14, 3) check (amount is null or (amount > 0 and amount <= 100000000)),
  add column duration_years smallint check (duration_years is null or duration_years between 1 and 40),
  -- التصميم الذي سُئل عنه المعماري
  add column model_id uuid references house_models (id) on delete set null;

-- ── 5. السلّة تُفتح بأوّل اختيار: معطيات الدار تُكتب بعده ──────
-- لوحةٌ فُتحت باختيار قطعة تحمل مساحة مقترحة؛ `details_confirmed` يصير true حين يكتب صاحبها
-- معطيات داره، وعندها تُعاد كمّيات اختياراته على مساحته. ولا تُبعث للَّبنة قبل ذلك.
alter table client_projects add column details_confirmed boolean not null default true;

-- ── 6. الظهور للعموم: نفس الشرط، مع ما زاد ───────────────────
create or replace view partner_directory
with (security_invoker = true) as
select
  s.id as supplier_id, s.ref, s.company_name, s.trade, s.presentation, s.governorate_code, s.address, s.website,
  case when p.shows_phone then s.phone end as phone,
  p.code as pack_code, p.name_ar as pack_name_ar, p.name_fr as pack_name_fr,
  p.featured, p.max_photos, p.max_articles, p.sort as pack_sort,
  sub.starts_on, sub.ends_on,
  s.specialties, s.experience_years, s.order_number,
  (select m.id from partner_media m where m.supplier_id = s.id and m.is_logo limit 1) as logo_media_id
from suppliers s
join lateral (
  select x.pack_code, x.starts_on, x.ends_on
  from partner_subscriptions x
  where x.supplier_id = s.id and x.status = 'active' and current_date >= x.starts_on and current_date < x.ends_on
  order by x.ends_on desc
  limit 1
) sub on true
join packs p on p.code = sub.pack_code
where s.status = 'active';

create or replace view choice_catalogue
with (security_invoker = true) as
select
  a.id as article_id, a.ref, a.category_code, a.name, a.description, a.price, a.created_at,
  c.quantity_mode, c.area_factor, c.count_per_100m2, c.sort as category_sort,
  d.supplier_id, d.ref as partner_ref, d.company_name, d.trade, d.featured, d.pack_sort,
  a.family, d.logo_media_id
from partner_articles a
join choice_categories c on c.code = a.category_code and c.is_active
join partner_directory d on d.supplier_id = a.supplier_id
where a.status = 'published';

revoke execute on all functions in schema public from public, anon, authenticated;
