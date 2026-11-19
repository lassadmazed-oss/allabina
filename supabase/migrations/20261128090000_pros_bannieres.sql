-- المزوّدون، المهنيون، البانيير، والمعماري الداخلي — وجهة صاحب المشروع (19/11/2026، مساءً).
--
-- كلامه: «في ليزوفر ما فمّاش مهني: فمّا مزوّد، ديزارشيتاكت، وبنوك» · «مزوّدين أنواع وأشكال: اللي
-- يبيعو الألومنيوم … من اللي يبيع بروفيلي للّي يبيع البلّار. أيّ انترفينو بطريقة مباشرة أو غير
-- مباشرة في مشروع البني يدخل معانا» · «المهني اللي يحبّ يخدم: يبعث لنا السي في نتاعو، شنوّة يخدم
-- وشنوّة خدم، للإدارة. كان شافت يستحقّ، نكلّموه — حتّى واحد ترونسبورتور» · «الـ199 نخلّيو له
-- إيليميتي … الـ119 ستّين … الـ59 عشرة» · «مساحة إشهارية للّي يشري باك: بانيير إشهاري يعرّف بيه،
-- ديما موجود، رولون» · «عندنا المهندس المعماري، وعندنا الأرشيتاكت انتيريور، زادة يظهّر أعماله».

-- ── 1. المهن: ثلاث تُزاد ───────────────────────────────────
-- المعماري الداخلي مهنة قائمة بذاتها (لا اختصاصاً للمعماري)؛ والألومنيوم والبلّار مزوّدان سمّاهما.
alter table suppliers drop constraint suppliers_trade_check;
alter table suppliers add constraint suppliers_trade_check check (trade in (
  'materiaux', 'architecte', 'architecteinterieur', 'menuiserie', 'aluminium', 'vitrerie', 'peinture', 'revetement',
  'eclairage', 'cuisine', 'sanitaire', 'mobilier', 'jardin', 'banque', 'autre'
));

-- ── 2. الباكات: كاتالوج بلا حدّ لأعلى باك، والبانيير الإشهاري ميزة ──
-- «بلا حدّ» = أقصى ما يقبله القيد (5000): مزوّدٌ واحد لا يبلغه. الـ119 (60) والـ59 (10) كما هما.
update packs set max_articles = 5000 where code = 'premium';
alter table packs add column has_banner boolean not null default false;
-- «للناس اللي تشري من عندنا باك»: كلّ باك مدفوع يحمل البانيير؛ يُبدَّل لكلّ باك من اللوحة
update packs set has_banner = true where not is_free;

-- ── 3. البانيير: الشريك يكتب جملته، والفريق يصادق عليها قبل أن تظهر ──
-- البانيير نفسه يُركَّب وحده من شعار الشريك واسمه ومهنته؛ الجملة اختيارية.
alter table suppliers
  add column banner_text text check (banner_text is null or length(trim(banner_text)) between 3 and 80),
  add column banner_status text not null default 'none' check (banner_status in ('none', 'pending', 'published', 'refused')),
  add column banner_refuse_reason text,
  add constraint suppliers_banner_text_state check ((banner_status = 'none') = (banner_text is null));

-- من يظهر في الشريط الدوّار: شريكٌ ظاهر (النظرة partner_directory) باكُه يحمل البانيير.
-- الجملة لا تخرج إلّا مصادَقاً عليها.
create view partner_banners
with (security_invoker = true) as
select
  d.supplier_id, d.ref, d.company_name, d.trade, d.governorate_code, d.logo_media_id, d.featured, d.pack_sort,
  case when s.banner_status = 'published' then s.banner_text end as slogan
from partner_directory d
join suppliers s on s.id = d.supplier_id
join packs p on p.code = d.pack_code
where p.has_banner;

-- ── 4. «مهني تحبّ تخدم؟»: طلبٌ يُبعث للإدارة، لا باك ولا صفحة عمومية ──
create sequence pro_application_ref_seq;
create table pro_applications (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default 'PRO-' || lpad(nextval('pro_application_ref_seq')::text, 4, '0'),
  full_name text not null check (length(trim(full_name)) between 2 and 120),
  phone text not null check (phone ~ '^[0-9]{8}$'),
  email text check (email is null or email ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'),
  governorate_code text references governorates (code),
  -- حرفته: من القائمة، أو «أخرى» مع ما كتبه
  craft text not null check (craft ~ '^[a-z]+$'),
  craft_other text,
  experience_years smallint check (experience_years is null or experience_years between 0 and 70),
  -- «شنوّة يخدم وشنوّة يعمل وشنوّة خدم»
  about text not null check (length(trim(about)) between 10 and 2000),
  -- السيرة الذاتية أو صورة من عمله (ملفّ واحد، اختياري) — في سلّة خاصّة، لا تُقرأ إلّا بجلسة موظّف
  cv_path text unique,
  cv_mime text check (cv_mime is null or cv_mime in ('application/pdf', 'image/jpeg', 'image/png')),
  cv_size int check (cv_size is null or cv_size > 0),
  status text not null default 'new' check (status in ('new', 'contacted', 'accepted', 'refused')),
  note text,
  decided_by uuid references users (id),
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  check ((cv_path is null) = (cv_mime is null))
);
create index pro_applications_status_idx on pro_applications (status, created_at desc);
create index pro_applications_phone_idx on pro_applications (phone, created_at desc);
alter table pro_applications enable row level security;

-- ── 5. الإيميل: تنبيه للفريق عند كلّ طلب مهني ───────────────
alter table email_outbox drop constraint email_outbox_kind_check;
alter table email_outbox add constraint email_outbox_kind_check check (kind in (
  'partner.welcome', 'partner.activated', 'pack.requested', 'pack.subscribed',
  'pack.ending', 'pack.ended', 'pack.reminder',
  'team.partner_signup', 'team.pack_request', 'team.pro_application', 'team.test'
));

revoke execute on all functions in schema public from public, anon, authenticated;
