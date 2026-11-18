-- كاتالوج الاختيارات — المرحلة 2 من وجهة صاحب المشروع (18/11/2026).
--
-- كلامه: «يدخل ويختار نوع الدهن، نوع البيبان … الباب هذا عند النجّار هذا … اللي يبيعو الضوّ
-- يكون عندهم انترفاس عندنا: نعمل الثريّة هذه، الضوّ هذا … اللي عندهم شوروم يوريو الأرتيكل،
-- ينجّم يختار الأرتيكل هذا» · «الجيني سيفيل ما عندو ما يختار» · «يشوف السوم ويختار».
--
-- القطعة يكتبها الشريك في فضائه (في حدود باكه)، والفريق يصادق عليها قبل أن تظهر.
-- ثمنها دون احتساب الأداءات، ووحدته من صنفها: المتر المربّع، القطعة، أو جزافي.
-- لا صنف للأشغال الكبرى: الاختيار يبدأ بعدها.

-- ── 1. أصناف الاختيارات، وكيف تُحسب كمّية كلّ صنف في «مشروعي» ──
create table choice_categories (
  code text primary key check (code ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name_ar text not null check (length(trim(name_ar)) >= 2),
  name_fr text not null check (length(trim(name_fr)) >= 2),
  -- area: ثمن للمتر المربّع، والكمّية = المساحة المغطّاة × المعامل
  -- count: ثمن للقطعة، والكمّية يكتبها الحريف (مقترح: عدد لكلّ 100 م²)
  -- fixed: ثمن جزافي، مرّة واحدة
  quantity_mode text not null check (quantity_mode in ('area', 'count', 'fixed')),
  area_factor numeric(6, 3) not null default 1 check (area_factor > 0 and area_factor <= 20),
  count_per_100m2 numeric(6, 2) not null default 0 check (count_per_100m2 >= 0 and count_per_100m2 <= 200),
  sort int not null default 0,
  is_active boolean not null default true,
  updated_by uuid references users (id),
  updated_at timestamptz not null default now()
);

-- المعاملات والأعداد المقترحة اجتهادٌ أوّل (الدهن ≈ 3 م² جدران وسقف لكلّ متر مغطّى،
-- 6 أبواب و8 شبابيك و12 نقطة ضوء لكلّ 100 م²…): تُصحَّح من /admin/choix.
insert into choice_categories (code, name_ar, name_fr, quantity_mode, area_factor, count_per_100m2, sort) values
  ('peinture',       'الدهن',     'Peinture',           'area',  3, 0,  1),
  ('revetement-sol', 'الأرضيات',  'Revêtement de sol',  'area',  1, 0,  2),
  ('portes',         'الأبواب',   'Portes',             'count', 1, 6,  3),
  ('fenetres',       'الشبابيك',  'Fenêtres',           'count', 1, 8,  4),
  ('eclairage',      'الإنارة',   'Éclairage',          'count', 1, 12, 5),
  ('cuisine',        'المطبخ',    'Cuisine',            'fixed', 1, 0,  6),
  ('sanitaire',      'الصحّي',    'Sanitaire',          'count', 1, 2,  7),
  ('mobilier',       'الأثاث',    'Mobilier',           'count', 1, 0,  8),
  ('jardin',         'الحديقة',   'Jardin',             'fixed', 1, 0,  9);

-- ── 2. القطع ───────────────────────────────────────────────
create sequence partner_article_ref_seq;
create table partner_articles (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default 'ART-' || lpad(nextval('partner_article_ref_seq')::text, 5, '0'),
  supplier_id uuid not null references suppliers (id) on delete cascade,
  category_code text not null references choice_categories (code),
  name text not null check (length(trim(name)) >= 2),
  description text,
  -- دون احتساب الأداءات، لوحدة الصنف
  price numeric(14, 3) not null check (price > 0),
  -- pending: ينتظر الفريق · published: ظاهر للعموم · refused: رُدّ بسبب · archived: سحبه صاحبه
  status text not null default 'pending' check (status in ('pending', 'published', 'refused', 'archived')),
  refuse_reason text,
  decided_by uuid references users (id),
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index partner_articles_supplier_idx on partner_articles (supplier_id, created_at desc);
create index partner_articles_public_idx on partner_articles (category_code, price) where status = 'published';
create trigger partner_articles_updated before update on partner_articles
  for each row execute function set_updated_at();

-- صورة القطعة وطلب الاتّصال عنها: العمودان أُنشئا في المرحلة 1، وهذا ربطهما
alter table partner_media add constraint partner_media_article_fkey
  foreign key (article_id) references partner_articles (id) on delete cascade;
create index partner_media_article_idx on partner_media (article_id, sort, created_at) where article_id is not null;
alter table partner_leads add constraint partner_leads_article_fkey
  foreign key (article_id) references partner_articles (id) on delete set null;

-- ── 3. ما يراه العموم: قطعة منشورة لشريكٍ ظاهر (حساب مفعَّل + باك جارٍ) ──
create view choice_catalogue
with (security_invoker = true) as
select
  a.id as article_id, a.ref, a.category_code, a.name, a.description, a.price, a.created_at,
  c.quantity_mode, c.area_factor, c.count_per_100m2, c.sort as category_sort,
  d.supplier_id, d.ref as partner_ref, d.company_name, d.trade, d.featured, d.pack_sort
from partner_articles a
join choice_categories c on c.code = a.category_code and c.is_active
join partner_directory d on d.supplier_id = a.supplier_id
where a.status = 'published';

alter table choice_categories enable row level security;
alter table partner_articles enable row level security;
