-- ============================================================
-- الكاتالوج · الوحدات · المزوّدون · الأسعار
-- كرّاس الشروط V1 — §3 (الكاتالوج) · §4 (المزوّدون) · §11.2 (الجداول)
-- ============================================================

-- ── الولايات (المنطقة الجغرافية للأسعار والمزوّدين) ─────────
create table governorates (
  code text primary key,
  name_ar text not null,
  name_fr text not null,
  sort smallint not null default 0
);

-- ── وحدات القيس (§3.4) ──────────────────────────────────────
create table material_units (
  code text primary key,
  name_ar text not null,
  name_fr text not null,
  symbol text not null,
  -- البُعد: وحدتان من بُعدين مختلفين لا تتحوّلان إلّا بمعامل مصادَق عليه لمادّة بعينها
  dimension text not null check (dimension in ('count', 'mass', 'length', 'area', 'volume', 'package', 'lump')),
  sort smallint not null default 0,
  is_active boolean not null default true
);

-- ── الأصناف (§3.2) — قابلة للإدارة بلا تبديل في الشفرة ───────
create table material_categories (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references material_categories (id) on delete restrict,
  code text not null unique check (code ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name_ar text not null,
  name_fr text not null,
  sort int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index material_categories_parent_idx on material_categories (parent_id);
create trigger material_categories_updated before update on material_categories
  for each row execute function set_updated_at();

-- ── المزوّدون (§4) ───────────────────────────────────────────
create type supplier_status as enum ('pending', 'active', 'suspended');
create sequence supplier_ref_seq;

create table suppliers (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default 'FRN-' || lpad(nextval('supplier_ref_seq')::text, 4, '0'),
  user_id uuid unique references users (id) on delete set null,
  company_name text not null check (length(trim(company_name)) >= 2),
  tax_id text,
  presentation text,
  contact_name text,
  phone text,
  email text,
  address text,
  governorate_code text references governorates (code),
  payment_terms text,
  status supplier_status not null default 'pending',
  coordinates_verified_at timestamptz,
  coordinates_verified_by uuid references users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger suppliers_updated before update on suppliers
  for each row execute function set_updated_at();

create table supplier_zones (
  supplier_id uuid not null references suppliers (id) on delete cascade,
  governorate_code text not null references governorates (code),
  delivery_days smallint check (delivery_days is null or delivery_days between 0 and 365),
  transport_note text,
  primary key (supplier_id, governorate_code)
);

create table supplier_categories (
  supplier_id uuid not null references suppliers (id) on delete cascade,
  category_id uuid not null references material_categories (id) on delete cascade,
  primary key (supplier_id, category_id)
);

-- ── الموادّ (§3.3) ───────────────────────────────────────────
create type material_status as enum ('pending', 'validated', 'refused', 'archived');
create sequence material_ref_seq;

create table materials (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default 'MAT-' || lpad(nextval('material_ref_seq')::text, 5, '0'),
  name_ar text not null check (length(trim(name_ar)) >= 2),
  name_fr text not null check (length(trim(name_fr)) >= 2),
  category_id uuid not null references material_categories (id) on delete restrict,
  description_ar text,
  description_fr text,
  brand text,
  manufacturer text,
  unit_code text not null references material_units (code),
  -- مادّة يقترحها مزوّد تبقى pending حتّى تصادق الإدارة
  status material_status not null default 'validated',
  proposed_by_supplier uuid references suppliers (id) on delete set null,
  created_by uuid references users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index materials_category_idx on materials (category_id);
create index materials_status_idx on materials (status);
create trigger materials_updated before update on materials
  for each row execute function set_updated_at();

create table material_specifications (
  id bigint generated always as identity primary key,
  material_id uuid not null references materials (id) on delete cascade,
  label_ar text not null,
  label_fr text not null,
  value text not null,
  sort smallint not null default 0
);
create index material_specifications_material_idx on material_specifications (material_id);

create table material_images (
  id bigint generated always as identity primary key,
  material_id uuid not null references materials (id) on delete cascade,
  storage_path text not null,
  is_primary boolean not null default false,
  sort smallint not null default 0,
  created_at timestamptz not null default now()
);
create index material_images_material_idx on material_images (material_id);

-- ── تحويلات الوحدات (§3.4): مُعرَّفة ومصادَق عليها، لا تخمين ──
create table unit_conversions (
  id bigint generated always as identity primary key,
  -- null = تحويل عامّ (طنّ ← كغ). وإلّا فهو خاصّ بمادّة (كيس إسمنت ← 50 كغ)
  material_id uuid references materials (id) on delete cascade,
  from_unit text not null references material_units (code),
  to_unit text not null references material_units (code),
  factor numeric(18, 6) not null check (factor > 0),
  note text,
  validated_by uuid references users (id),
  validated_at timestamptz,
  created_at timestamptz not null default now(),
  check (from_unit <> to_unit)
);
create unique index unit_conversions_one on unit_conversions
  (coalesce(material_id, '00000000-0000-0000-0000-000000000000'::uuid), from_unit, to_unit);

-- ── منتجات المزوّد: «أنا نبيع هالمادّة» ──────────────────────
create table supplier_products (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references suppliers (id) on delete cascade,
  material_id uuid not null references materials (id) on delete cascade,
  supplier_ref text,
  availability text not null default 'in_stock' check (availability in ('in_stock', 'on_order', 'unavailable')),
  lead_time_days smallint check (lead_time_days is null or lead_time_days between 0 and 365),
  note text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (supplier_id, material_id)
);
create trigger supplier_products_updated before update on supplier_products
  for each row execute function set_updated_at();

-- ── مصادر الأسعار ───────────────────────────────────────────
create table price_sources (
  id smallint generated always as identity primary key,
  code text not null unique,
  name_ar text not null,
  name_fr text not null
);

-- ── الأسعار (§3.5): ثلاثة أنواع، وتاريخ لا يُمحى ─────────────
create type price_type as enum ('indicatif', 'fournisseur', 'verifie');
create type price_status as enum ('pending', 'validated', 'refused', 'superseded');
create type tax_mode as enum ('HT', 'TTC');

create table material_prices (
  id uuid primary key default gen_random_uuid(),
  material_id uuid not null references materials (id) on delete restrict,
  price_type price_type not null,
  supplier_id uuid references suppliers (id) on delete restrict,
  source_id smallint references price_sources (id),
  -- null = سعر وطني، وإلّا فهو خاصّ بولاية
  governorate_code text references governorates (code),
  unit_code text not null references material_units (code),
  amount numeric(14, 3) not null check (amount >= 0),
  amount_min numeric(14, 3) check (amount_min is null or amount_min >= 0),
  amount_max numeric(14, 3) check (amount_max is null or amount_max >= 0),
  currency char(3) not null default 'TND',
  tax_mode tax_mode not null,
  transport_included boolean not null default false,
  transport_cost numeric(14, 3) check (transport_cost is null or transport_cost >= 0),
  fees_note text,
  valid_from date not null default current_date,
  valid_to date,
  status price_status not null,
  -- السعر المرجعي المصادَق عليه الجاري: واحد لكلّ (مادّة، منطقة)
  is_reference boolean not null default false,
  derived_from uuid references material_prices (id),
  note text,
  proposed_by uuid references users (id),
  proposed_at timestamptz not null default now(),
  decided_by uuid references users (id),
  decided_at timestamptz,
  decision_note text,
  -- سعر المزوّد له مزوّد، وغيره لا
  check ((price_type = 'fournisseur') = (supplier_id is not null)),
  -- المرجعي دائماً سعر متثبَّت منه ومصادَق عليه
  check (not is_reference or (price_type = 'verifie' and status = 'validated')),
  check (amount_min is null or amount_max is null or amount_min <= amount_max),
  check (valid_to is null or valid_to >= valid_from)
);
create index material_prices_material_idx on material_prices (material_id, proposed_at desc);
create index material_prices_supplier_idx on material_prices (supplier_id) where supplier_id is not null;
create index material_prices_pending_idx on material_prices (proposed_at) where status = 'pending';
create unique index material_prices_one_reference on material_prices
  (material_id, coalesce(governorate_code, '*')) where is_reference;

-- التاريخ محروس في القاعدة لا في الشفرة وحدها:
-- لا حذف أبداً، وسعرٌ اتُّخذ فيه قرار لا تتبدّل أرقامه — يُنشأ إصدار جديد.
create function material_prices_guard() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'material_prices: no delete — price history is kept';
  end if;
  if old.status <> 'pending' and (
    new.material_id, new.price_type, new.supplier_id, new.governorate_code, new.unit_code,
    new.amount, new.amount_min, new.amount_max, new.currency, new.tax_mode,
    new.transport_included, new.transport_cost, new.valid_from
  ) is distinct from (
    old.material_id, old.price_type, old.supplier_id, old.governorate_code, old.unit_code,
    old.amount, old.amount_min, old.amount_max, old.currency, old.tax_mode,
    old.transport_included, old.transport_cost, old.valid_from
  ) then
    raise exception 'material_prices: a decided price is immutable — create a new version';
  end if;
  return new;
end $$;
create trigger material_prices_guard_trg before update or delete on material_prices
  for each row execute function material_prices_guard();

-- ── هل هذه الوحدة مقبولة لسعر هذه المادّة؟ ──────────────────
-- وحدة المادّة نفسها، أو وحدة لها تحويل **مصادَق عليه** (خاصّ بالمادّة أو عامّ).
create function price_unit_ok(p_material uuid, p_unit text) returns boolean
language sql stable as $$
  select exists (select 1 from materials m where m.id = p_material and m.unit_code = p_unit)
      or exists (
        select 1
        from unit_conversions c
        join materials m on m.id = p_material
        where c.validated_at is not null
          and (c.material_id = p_material or c.material_id is null)
          and ((c.from_unit = p_unit and c.to_unit = m.unit_code)
            or (c.to_unit = p_unit and c.from_unit = m.unit_code))
      )
$$;

-- ── المزوّد يقترح سعراً: لا يمسّ المرجعي أبداً ───────────────
create function propose_supplier_price(
  p_supplier uuid, p_material uuid, p_amount numeric, p_unit text, p_tax tax_mode,
  p_gov text, p_transport_included boolean, p_transport_cost numeric,
  p_valid_to date, p_note text, p_actor uuid
) returns uuid
language plpgsql as $$
declare
  v_id uuid;
begin
  if not exists (select 1 from suppliers where id = p_supplier and status = 'active') then
    raise exception 'supplier is not active';
  end if;
  if not exists (select 1 from materials where id = p_material and status = 'validated') then
    raise exception 'material is not validated';
  end if;
  if not price_unit_ok(p_material, p_unit) then
    raise exception 'unit % has no validated conversion for this material', p_unit;
  end if;

  -- عرضه السابق المعلَّق لنفس المادّة والمنطقة يُستبدَل، ويبقى في التاريخ
  update material_prices
     set status = 'superseded'
   where supplier_id = p_supplier and material_id = p_material
     and coalesce(governorate_code, '*') = coalesce(p_gov, '*')
     and price_type = 'fournisseur' and status = 'pending';

  insert into material_prices (
    material_id, price_type, supplier_id, governorate_code, unit_code, amount, tax_mode,
    transport_included, transport_cost, valid_to, status, note, proposed_by
  ) values (
    p_material, 'fournisseur', p_supplier, p_gov, p_unit, p_amount, p_tax,
    coalesce(p_transport_included, false), p_transport_cost, p_valid_to, 'pending', p_note, p_actor
  ) returning id into v_id;

  return v_id;
end $$;

-- ── الإدارة تصادق أو ترفض عرض مزوّد ─────────────────────────
create function decide_supplier_price(p_price uuid, p_validate boolean, p_actor uuid, p_note text)
returns void
language plpgsql as $$
declare
  r material_prices;
begin
  select * into r from material_prices where id = p_price for update;
  if not found then
    raise exception 'price not found';
  end if;
  if r.price_type <> 'fournisseur' or r.status <> 'pending' then
    raise exception 'not a pending supplier price';
  end if;

  if p_validate then
    -- سعره المصادَق عليه السابق لنفس المادّة والمنطقة ينتهي اليوم
    update material_prices
       set status = 'superseded', valid_to = greatest(valid_from, current_date)
     where supplier_id = r.supplier_id and material_id = r.material_id
       and coalesce(governorate_code, '*') = coalesce(r.governorate_code, '*')
       and price_type = 'fournisseur' and status = 'validated';
    update material_prices
       set status = 'validated', decided_by = p_actor, decided_at = now(), decision_note = p_note
     where id = p_price;
  else
    update material_prices
       set status = 'refused', decided_by = p_actor, decided_at = now(), decision_note = p_note
     where id = p_price;
  end if;
end $$;

-- ── الإدارة تسجّل سعراً استرشادياً (تقدير مرجعي) ─────────────
create function set_indicative_price(
  p_material uuid, p_gov text, p_amount numeric, p_min numeric, p_max numeric,
  p_unit text, p_tax tax_mode, p_source smallint, p_note text, p_actor uuid
) returns uuid
language plpgsql as $$
declare
  v_id uuid;
begin
  if not price_unit_ok(p_material, p_unit) then
    raise exception 'unit % has no validated conversion for this material', p_unit;
  end if;

  update material_prices
     set status = 'superseded', valid_to = greatest(valid_from, current_date)
   where material_id = p_material and price_type = 'indicatif' and status = 'validated'
     and coalesce(governorate_code, '*') = coalesce(p_gov, '*');

  insert into material_prices (
    material_id, price_type, source_id, governorate_code, unit_code, amount, amount_min, amount_max,
    tax_mode, status, note, proposed_by, decided_by, decided_at
  ) values (
    p_material, 'indicatif', p_source, p_gov, p_unit, p_amount, p_min, p_max,
    p_tax, 'validated', p_note, p_actor, p_actor, now()
  ) returning id into v_id;

  return v_id;
end $$;

-- ── الإدارة تثبّت السعر المرجعي: إصدار جديد، والقديم يبقى في التاريخ ──
create function set_reference_price(
  p_material uuid, p_gov text, p_amount numeric, p_unit text, p_tax tax_mode,
  p_source smallint, p_derived uuid, p_transport_included boolean, p_note text, p_actor uuid
) returns uuid
language plpgsql as $$
declare
  v_id uuid;
begin
  if not price_unit_ok(p_material, p_unit) then
    raise exception 'unit % has no validated conversion for this material', p_unit;
  end if;

  update material_prices
     set is_reference = false, status = 'superseded', valid_to = greatest(valid_from, current_date)
   where material_id = p_material and is_reference
     and coalesce(governorate_code, '*') = coalesce(p_gov, '*');

  insert into material_prices (
    material_id, price_type, source_id, governorate_code, unit_code, amount, tax_mode,
    transport_included, status, is_reference, derived_from, note, proposed_by, decided_by, decided_at
  ) values (
    p_material, 'verifie', p_source, p_gov, p_unit, p_amount, p_tax,
    coalesce(p_transport_included, false), 'validated', true, p_derived, p_note, p_actor, p_actor, now()
  ) returning id into v_id;

  return v_id;
end $$;

-- ── RLS + الدوالّ مغلقة على المفتاح العمومي ─────────────────
alter table governorates enable row level security;
alter table material_units enable row level security;
alter table material_categories enable row level security;
alter table suppliers enable row level security;
alter table supplier_zones enable row level security;
alter table supplier_categories enable row level security;
alter table materials enable row level security;
alter table material_specifications enable row level security;
alter table material_images enable row level security;
alter table unit_conversions enable row level security;
alter table supplier_products enable row level security;
alter table price_sources enable row level security;
alter table material_prices enable row level security;

revoke execute on all functions in schema public from public, anon, authenticated;
