-- ============================================================
-- المرحلة 4 — الشطر 2: العروض السكنية
-- كرّاس الشروط V1 — §2.1 «Consultation des offres de logement» · §12.1
-- ============================================================
-- عروض تكتبها الإدارة وتنشرها: نوع السكن، الولاية، المساحة، مستوى
-- التشطيب، وصف قصير، وسعر «ابتداءً من» إن أرادت. المواطن يتصفّحها بلا
-- حساب، ويضغط «يهمّني» فيُفتح له مطلب مربوط بالعرض.
--
-- لا عرض يُزرع من ترحيل: الصفحة العمومية لا تعرض إلّا ما كتبه إنسان ونشره.
-- وإدارتها بصلاحية معالجة مطالب المواطنين (citizens.manage): من يستقبل
-- المطالب هو من يكتب ما تُعرض عليه.
-- ============================================================

create type housing_offer_status as enum ('draft', 'published', 'archived');
create sequence housing_offer_ref_seq;

create table housing_offers (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default 'OFR-' || lpad(nextval('housing_offer_ref_seq')::text, 4, '0'),
  title_ar text not null check (length(trim(title_ar)) >= 2),
  title_fr text not null check (length(trim(title_fr)) >= 2),
  summary_ar text,
  summary_fr text,
  housing_type text not null check (housing_type in ('maison', 'appartement', 'autre')),
  governorate_code text not null references governorates (code),
  -- المنطقة بكلمات الإدارة («طريق تونس كم 7»)
  locality text,
  area_m2 numeric(10, 2) check (area_m2 is null or area_m2 > 0),
  rooms smallint check (rooms is null or rooms between 0 and 50),
  finishing_level_code text references finishing_levels (code),
  -- «ابتداءً من»، بالدينار. فارغ = «السعر عند الدراسة»
  price_from numeric(16, 3) check (price_from is null or price_from >= 0),
  status housing_offer_status not null default 'draft',
  sort int not null default 0,
  -- صورة واحدة، في سلّة خاصّة: تُقرأ عبر /api/files/offer متى كان العرض منشوراً
  photo_path text,
  photo_mime text,
  created_by uuid references users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz
);
create index housing_offers_public_idx on housing_offers (status, sort, created_at desc);
create trigger housing_offers_updated before update on housing_offers
  for each row execute function set_updated_at();

-- المطلب يذكر العرض الذي جاء منه
alter table housing_requests add column offer_id uuid references housing_offers (id) on delete set null;

alter table housing_offers enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
