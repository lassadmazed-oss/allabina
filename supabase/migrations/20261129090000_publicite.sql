-- المساحات الإشهارية — وجهة صاحب المشروع (19/11/2026، ليلاً):
--
-- «المساحة الإشهارية بالكلّية نعملوها كبيرة ومحترمة، وفيها لي برودوي: اللي عندو برودوي زادة يبدا
-- يدور … صحيح ما عندناش برودويات: تمشي لجيميناي وتصنع لنا برودويات تونس — دهن، بيبان، أرضيات —
-- وخلّيهم يدورو … تيست واضح، اكتب عليهم تيست … وخلّق لنا مساحات إشهارية، على خاطر مش نبيعوها
-- للعباد احنا زادة».
--
-- مساحتان تبيعهما اللَّبنة: «الواجهة الكبيرة» في الصفحة الأولى، و«الشريط الدوّار» تحت الرأس في
-- كلّ صفحة عمومية. الإعلان بطاقة: صورة، عنوان، اسم المعلن. ما هو للتجربة يحمل علامته (is_test)
-- ويُكتب عليه «تجربة» في كلّ مكان يظهر فيه. لا ثمن مزروع: الأثمان يكتبها صاحب المشروع.
-- ولا دفع على المنصّة: طلب المعلن يصل الفريق، والباقي بالهاتف والفاتورة.

-- ── 1. المساحات ─────────────────────────────────────────────
create table ad_spaces (
  code text primary key check (code in ('vitrine', 'bandeau')),
  name_ar text not null,
  name_fr text not null,
  summary_ar text not null,
  summary_fr text not null,
  -- بالدينار للشهر، دون أداء. صفر = لا ثمن معلَن («اتّصل بنا»)
  monthly_price numeric(12, 3) not null default 0 check (monthly_price >= 0),
  is_active boolean not null default true,
  sort int not null default 0,
  updated_by uuid references users (id),
  updated_at timestamptz not null default now()
);
insert into ad_spaces (code, name_ar, name_fr, summary_ar, summary_fr, sort) values
  ('vitrine', 'الواجهة الكبيرة', 'Grande vitrine',
   'بطاقة كبيرة بصورة منتَجك في الصفحة الأولى، تدور مع غيرها — وتدخل الشريط الدوّار كذلك.',
   'Une grande carte avec la photo de votre produit sur la page d’accueil, en défilement — et présente aussi dans le bandeau.', 1),
  ('bandeau', 'الشريط الدوّار', 'Bandeau défilant',
   'بطاقة بصورتك واسمك تحت الرأس في كلّ صفحة عمومية، ديما ظاهرة.',
   'Une carte avec votre image et votre nom sous l’en-tête de chaque page publique, toujours visible.', 2);

-- ── 2. الإعلانات ────────────────────────────────────────────
create sequence ad_ref_seq;
create table ads (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default 'PUB-' || lpad(nextval('ad_ref_seq')::text, 4, '0'),
  space_code text not null references ad_spaces (code),
  -- المعلن شريكٌ عندنا (فيُفتح الإعلان على صفحته)، أو معلنٌ من خارج المنصّة
  supplier_id uuid references suppliers (id) on delete set null,
  advertiser_name text not null check (length(trim(advertiser_name)) between 2 and 80),
  title text not null check (length(trim(title)) between 2 and 80),
  subtitle text check (subtitle is null or length(subtitle) <= 140),
  -- رابط خارجي آمن، أو صفحة داخل الموقع
  link_url text check (link_url is null or link_url ~ '^https://[^[:space:]]+$' or link_url ~ '^/[a-z0-9/_?=&-]*$'),
  storage_path text not null unique,
  mime text not null check (mime in ('image/jpeg', 'image/png', 'image/webp')),
  size_bytes int not null check (size_bytes > 0),
  starts_on date not null default current_date,
  -- أوّل يوم خارج الإعلان؛ فارغ = مفتوح
  ends_on date check (ends_on is null or ends_on > starts_on),
  is_active boolean not null default true,
  -- «تيست واضح، اكتب عليهم تيست»: إعلان تجربة، مكتوب عليه في كلّ مكان يظهر فيه
  is_test boolean not null default false,
  sort int not null default 0,
  created_by uuid references users (id),
  created_at timestamptz not null default now()
);
create index ads_space_idx on ads (space_code, sort, created_at);
alter table ad_spaces enable row level security;
alter table ads enable row level security;

-- ما يظهر للعموم: إعلان مفعَّل، في مدّته، في مساحة مفعَّلة. لا صفحة تعيد كتابة هذا الشرط.
create view ad_showcase
with (security_invoker = true) as
select
  a.id, a.ref, a.space_code, a.advertiser_name, a.title, a.subtitle, a.link_url, a.is_test, a.sort, a.created_at,
  s.ref as partner_ref
from ads a
join ad_spaces sp on sp.code = a.space_code and sp.is_active
left join suppliers s on s.id = a.supplier_id and s.status = 'active'
where a.is_active and current_date >= a.starts_on and (a.ends_on is null or current_date < a.ends_on);

-- ── 3. «أعلن معنا»: طلبٌ يصل الفريق ─────────────────────────
create table ad_requests (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (length(trim(full_name)) between 2 and 120),
  phone text not null check (phone ~ '^[0-9]{8}$'),
  company text,
  space_code text references ad_spaces (code),
  message text check (message is null or length(message) <= 600),
  status text not null default 'new' check (status in ('new', 'contacted', 'closed')),
  note text,
  decided_by uuid references users (id),
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create index ad_requests_status_idx on ad_requests (status, created_at desc);
create index ad_requests_phone_idx on ad_requests (phone, created_at desc);
alter table ad_requests enable row level security;

revoke execute on all functions in schema public from public, anon, authenticated;
