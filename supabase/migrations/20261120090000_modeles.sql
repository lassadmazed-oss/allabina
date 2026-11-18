-- ============================================================
-- نماذج المساكن — أمثلة مخطّطات بصور 3D و2D حسب المساحة
-- ============================================================
-- طلب صاحب المشروع (17/11/2026): «نحبّك تزيدلي les plans ولا propositions
-- de plans … تعطي صورة جميلة جدّاً للّي يخمّم ويحبّ يعمل فكرة … أمثلة 3D
-- وأمثلة 2D … 10 ولا 15 exemple … des surfaces».
--
-- هذا يعوّض قراراً سابقاً («مكتبة النماذج القديمة لا تُعاد في V1»): النماذج
-- ترجع، لا رسماً بالخطوط بل صوراً توضيحية — واجهة 3D، مخطّط 3D، مخطّط 2D،
-- وصور داخلية — لكلّ نموذج مساحته وعدد غرفه وطوابقه.
--
-- 1. النموذج **مثال توضيحي**، لا مخطّط تنفيذي ولا عرض: الصفحة تقول ذلك،
--    والمخطّط النهائي يُرسم لكلّ مشروع بعد الدراسة.
-- 2. كلّ شيء في الإدارة: نصّ النموذج، صوره، ترتيبه ونشره.
-- 3. لا نموذج يُزرع من ترحيل: يُكتب من اللوحة، أو يُحمَّل من مجلّد
--    content/modeles بسكريبت (npm run seed:models).
-- ============================================================

create type house_model_status as enum ('draft', 'published', 'archived');
create sequence house_model_ref_seq;

create table house_models (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default 'MOD-' || lpad(nextval('house_model_ref_seq')::text, 4, '0'),
  -- في عنوان الصفحة العمومية: /modeles/maison-120
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title_ar text not null check (length(trim(title_ar)) >= 2),
  title_fr text not null check (length(trim(title_fr)) >= 2),
  summary_ar text,
  summary_fr text,
  housing_type text not null check (housing_type in ('maison', 'appartement', 'autre')),
  area_m2 numeric(10, 2) not null check (area_m2 > 0),
  floors smallint not null default 1 check (floors between 1 and 5),
  bedrooms smallint check (bedrooms is null or bedrooms between 0 and 20),
  bathrooms smallint check (bathrooms is null or bathrooms between 0 and 20),
  status house_model_status not null default 'draft',
  sort int not null default 0,
  created_by uuid references users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz
);
create index house_models_public_idx on house_models (status, sort, area_m2);
create trigger house_models_updated before update on house_models
  for each row execute function set_updated_at();

-- صور النموذج: واجهة 3D، مخطّط 3D، مخطّط 2D، صورة داخلية
create table house_model_images (
  id uuid primary key default gen_random_uuid(),
  model_id uuid not null references house_models (id) on delete cascade,
  kind text not null check (kind in ('exterior', 'plan3d', 'plan2d', 'interior')),
  storage_path text not null unique,
  mime text not null,
  size_bytes int not null check (size_bytes > 0),
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create index house_model_images_model_idx on house_model_images (model_id, sort);

-- المطلب يذكر النموذج الذي أعجب صاحبه
alter table housing_requests add column model_id uuid references house_models (id) on delete set null;

alter table house_models enable row level security;
alter table house_model_images enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
