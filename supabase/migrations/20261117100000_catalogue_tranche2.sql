-- ============================================================
-- الكاتالوج — الشطر الثاني
-- الصور والبطاقات التقنية · حراسة التحويلات · اقتراح مادّة · تعديل الصلاحيات
-- كرّاس الشروط V1 — §3.3 · §3.4 · §4.1 · §4.2 · §10.3 · §11.1
-- ============================================================

-- ── صور الموادّ (§3.3 «Photo du produit») ───────────────────
-- الملفّ في التخزين الخاصّ؛ هنا مساره ونوعه الحقيقي (من بايتاته، لا من اسمه).
alter table material_images
  add column mime text,
  add column size_bytes int check (size_bytes is null or size_bytes > 0),
  add column uploaded_by uuid references users (id);
create unique index material_images_path on material_images (storage_path);
-- صورة رئيسية واحدة لكلّ مادّة
create unique index material_images_one_primary on material_images (material_id) where is_primary;

create function set_primary_material_image(p_image bigint) returns void
language plpgsql as $$
declare
  v_material uuid;
begin
  select material_id into v_material from material_images where id = p_image;
  if not found then
    raise exception 'image not found';
  end if;
  update material_images set is_primary = false where material_id = v_material and is_primary and id <> p_image;
  update material_images set is_primary = true where id = p_image;
end $$;

-- ── البطاقات التقنية (§4.2 «Ajouter des fiches techniques») ──
-- supplier_id فارغ = وثيقة الكاتالوج، وضعتها الإدارة.
-- وإلّا فهي وثيقة مزوّدٍ عن منتَجه: يراها هو والإدارة، ولا يراها مزوّد آخر.
create table material_documents (
  id uuid primary key default gen_random_uuid(),
  material_id uuid not null references materials (id) on delete cascade,
  supplier_id uuid references suppliers (id) on delete cascade,
  kind text not null default 'fiche_technique' check (kind in ('fiche_technique')),
  title text not null check (length(trim(title)) >= 1),
  storage_path text not null unique,
  mime text not null,
  size_bytes int not null check (size_bytes > 0),
  uploaded_by uuid references users (id),
  created_at timestamptz not null default now()
);
create index material_documents_material_idx on material_documents (material_id);
create index material_documents_supplier_idx on material_documents (supplier_id) where supplier_id is not null;

-- ── سبب القرار على مادّة مقترحة: المزوّد يقراه ──────────────
alter table materials add column status_note text;

-- ── التحويلات (§3.4): «jamais convertir automatiquement des unités incompatibles» ──
-- زوج الوحدتين مرّة واحدة في كلّ نطاق، أيّاً كان الاتّجاه: «كيس ← كغ» و«كغ ← كيس»
-- بمعاملين متناقضين لا يجتمعان.
create unique index unit_conversions_pair on unit_conversions (
  coalesce(material_id, '00000000-0000-0000-0000-000000000000'::uuid),
  least(from_unit, to_unit),
  greatest(from_unit, to_unit)
);

-- التحويل العامّ (بلا مادّة) بين وحدتين من نفس البُعد القابل للقيس فقط:
-- طنّ ↔ كغ نعم؛ كيس ↔ كغ لا — وزن الكيس يتبع المادّة.
create function unit_conversions_guard() returns trigger
language plpgsql as $$
declare
  d_from text;
  d_to text;
begin
  if new.material_id is null then
    select dimension into d_from from material_units where code = new.from_unit;
    select dimension into d_to from material_units where code = new.to_unit;
    if d_from is distinct from d_to or d_from not in ('mass', 'length', 'area', 'volume') then
      raise exception 'unit_conversions: a general conversion needs two units of the same measurable dimension';
    end if;
  end if;
  return new;
end $$;
create trigger unit_conversions_guard_trg before insert or update on unit_conversions
  for each row execute function unit_conversions_guard();

-- ── المزوّد يقترح مادّة غير موجودة (§4.2 «Ajouter des produits») ──
-- تدخل «تنتظر المصادقة»، وتُضاف لقائمته في نفس العملية. لا سعر عليها قبل المصادقة.
create function propose_material(
  p_supplier uuid, p_name_ar text, p_name_fr text, p_category uuid, p_unit text,
  p_brand text, p_manufacturer text, p_description_ar text, p_description_fr text, p_actor uuid
) returns uuid
language plpgsql as $$
declare
  v_id uuid;
begin
  if not exists (select 1 from suppliers where id = p_supplier and status = 'active') then
    raise exception 'supplier is not active';
  end if;
  if not exists (select 1 from material_categories where id = p_category and is_active) then
    raise exception 'category not found';
  end if;
  if not exists (select 1 from material_units where code = p_unit and is_active) then
    raise exception 'unit not found';
  end if;
  -- نفس الاسم موجود (ولم يُرفض): يُضاف من الكاتالوج، لا يُقترح من جديد
  if exists (
    select 1 from materials
    where status <> 'refused'
      and (lower(trim(name_fr)) = lower(trim(p_name_fr)) or trim(name_ar) = trim(p_name_ar))
  ) then
    raise exception 'material already exists';
  end if;
  if (select count(*) from materials where proposed_by_supplier = p_supplier and status = 'pending') >= 20 then
    raise exception 'too many pending proposals';
  end if;

  insert into materials (
    name_ar, name_fr, category_id, unit_code, brand, manufacturer,
    description_ar, description_fr, status, proposed_by_supplier, created_by
  ) values (
    trim(p_name_ar), trim(p_name_fr), p_category, p_unit, p_brand, p_manufacturer,
    p_description_ar, p_description_fr, 'pending', p_supplier, p_actor
  ) returning id into v_id;

  insert into supplier_products (supplier_id, material_id) values (p_supplier, v_id);
  return v_id;
end $$;

-- ── أصناف المزوّد (§4.1 «Associer le fournisseur à des catégories») ──
create function set_supplier_categories(p_supplier uuid, p_categories uuid[]) returns void
language plpgsql as $$
begin
  if not exists (select 1 from suppliers where id = p_supplier) then
    raise exception 'supplier not found';
  end if;
  delete from supplier_categories
   where supplier_id = p_supplier and not (category_id = any (coalesce(p_categories, '{}')));
  insert into supplier_categories (supplier_id, category_id)
  select p_supplier, c.id
  from material_categories c
  where c.id = any (coalesce(p_categories, '{}')) and c.parent_id is null
  on conflict do nothing;
end $$;

-- ── صلاحيات دور (§11.1) ─────────────────────────────────────
-- القفل هنا، في القاعدة: المدير العامّ لا تُنقَص صلاحياته (لا أحد يُقفل الباب
-- على نفسه)، وإدارة الحسابات لا تُعطى لدور آخر، وفضاء المزوّد لا يُعطى لموظّف.
create function set_role_permissions(p_role text, p_permissions text[]) returns void
language plpgsql as $$
declare
  v_role smallint;
  v_kind user_kind;
begin
  select id, kind into v_role, v_kind from roles where code = p_role;
  if not found then
    raise exception 'role not found';
  end if;
  if v_kind <> 'staff' or p_role = 'super_admin' then
    raise exception 'role is locked';
  end if;
  if coalesce(p_permissions, '{}') && array['users.manage', 'supplier.self'] then
    raise exception 'permission is locked';
  end if;
  if exists (
    select 1 from unnest(coalesce(p_permissions, '{}')) as x (code)
    where not exists (select 1 from permissions p where p.code = x.code)
  ) then
    raise exception 'unknown permission';
  end if;

  delete from role_permissions
   where role_id = v_role and not (permission_code = any (coalesce(p_permissions, '{}')));
  insert into role_permissions (role_id, permission_code)
  select v_role, x.code from unnest(coalesce(p_permissions, '{}')) as x (code)
  on conflict do nothing;
end $$;

-- ── مغلق على المفتاح العمومي، مفتوح للخادم ──────────────────
alter table material_documents enable row level security;
revoke all on material_documents from anon, authenticated;
grant all on material_documents to service_role;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
