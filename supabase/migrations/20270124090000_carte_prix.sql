-- الكاتالوج، المرحلة 2: بطاقة السوم وحالتو (26/11/2026) — سيف: «كمّل المرحلة 2، سجل وانشر».
--
-- المراجعة: «كل سعر عنده بطاقة: مرجع المنتج، المزوّد، المصدر، تاريخ العرض والصلاحية، وحدة الشراء، حجم
-- العبوة، الكمية الدنيا، HT أو TTC، والتوصيل لموقع المشروع. التركيب واليد العاملة يتسجّلوا منفصلين إلا
-- إذا العرض يقول إنّهم داخلين.» و«حالة السعر تكون: ناقص → استرشادي → عرض مزوّد → معتمد للديفي → منتهي.
-- ما نحطّوش صفر في بلاصة سوم ناقص.»
--
-- موجود من قبل: المادّة، المزوّد، المصدر، valid_from / valid_to، الوحدة، HT/TTC، النقل (transport_*).
-- جديد: العبوة، الكمّية الدنيا، التركيب داخل؛ صفر ممنوع؛ حالة السوم لكلّ مادّة؛ والنظرة تعطيها للقائمة.

alter table material_prices
  add column pack_quantity numeric(14, 3) check (pack_quantity is null or pack_quantity > 0),
  add column pack_unit text references material_units (code),
  add column min_quantity numeric(14, 3) check (min_quantity is null or min_quantity > 0),
  add column installation_included boolean not null default false,
  add constraint material_prices_pack_pair check ((pack_quantity is null) = (pack_unit is null));

-- ── البطاقة تتكتب مع السوم، في نفس اللحظة ──
-- السوم المقرَّر ما يتبدّلش (material_prices_guard: الرقم، الوحدة، الأداء، النقل…)، فالبطاقة ما تتزادش بعدو:
-- الدالّتين ياخذو p_card (jsonb، اختياري) ويكتبوها في نفس السطر. الاستدعاءات القديمة بلا p_card تخدم كيف قبل.
drop function set_indicative_price(uuid, text, numeric, numeric, numeric, text, tax_mode, smallint, text, uuid);
create function set_indicative_price(
  p_material uuid, p_gov text, p_amount numeric, p_min numeric, p_max numeric,
  p_unit text, p_tax tax_mode, p_source smallint, p_note text, p_actor uuid,
  p_card jsonb default null
) returns uuid
language plpgsql as $$
declare
  v_id uuid;
  v_to date := nullif(p_card ->> 'valid_to', '')::date;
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
    tax_mode, status, note, proposed_by, decided_by, decided_at,
    transport_included, transport_cost, valid_to, pack_quantity, pack_unit, min_quantity, installation_included
  ) values (
    p_material, 'indicatif', p_source, p_gov, p_unit, p_amount, p_min, p_max,
    p_tax, 'validated', p_note, p_actor, p_actor, now(),
    coalesce((p_card ->> 'transport_included')::boolean, false),
    nullif(p_card ->> 'transport_cost', '')::numeric,
    case when v_to >= current_date then v_to end,
    nullif(p_card ->> 'pack_quantity', '')::numeric,
    nullif(p_card ->> 'pack_unit', ''),
    nullif(p_card ->> 'min_quantity', '')::numeric,
    coalesce((p_card ->> 'installation_included')::boolean, false)
  ) returning id into v_id;

  return v_id;
end $$;

drop function set_reference_price(uuid, text, numeric, text, tax_mode, smallint, uuid, boolean, text, uuid);
create function set_reference_price(
  p_material uuid, p_gov text, p_amount numeric, p_unit text, p_tax tax_mode,
  p_source smallint, p_derived uuid, p_transport_included boolean, p_note text, p_actor uuid,
  p_card jsonb default null
) returns uuid
language plpgsql as $$
declare
  v_id uuid;
  v_to date := nullif(p_card ->> 'valid_to', '')::date;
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
    transport_included, status, is_reference, derived_from, note, proposed_by, decided_by, decided_at,
    transport_cost, valid_to, pack_quantity, pack_unit, min_quantity, installation_included
  ) values (
    p_material, 'verifie', p_source, p_gov, p_unit, p_amount, p_tax,
    coalesce(p_transport_included, false), 'validated', true, p_derived, p_note, p_actor, p_actor, now(),
    nullif(p_card ->> 'transport_cost', '')::numeric,
    case when v_to >= current_date then v_to end,
    nullif(p_card ->> 'pack_quantity', '')::numeric,
    nullif(p_card ->> 'pack_unit', ''),
    nullif(p_card ->> 'min_quantity', '')::numeric,
    coalesce((p_card ->> 'installation_included')::boolean, false)
  ) returning id into v_id;

  return v_id;
end $$;

-- «ما نحطّوش صفر في بلاصة سوم ناقص»: سوم ناقص = ما فمّاش سطر، موش سطر بصفر
alter table material_prices add constraint material_prices_amount_positive check (amount > 0) not valid;
do $$
begin
  if not exists (select 1 from material_prices where amount <= 0) then
    alter table material_prices validate constraint material_prices_amount_positive;
  end if;
end $$;

-- ── حالة السوم لمادّة: معتمد للديفي ← عرض مزوّد ← استرشادي ← منتهي ← ناقص ──
-- «منتهي»: كان عندها سوم مصادق عليه أمّا «صالح حتّى» متاعو فات. السوم اللي تعوّض (superseded) تاريخ، موش منتهي.
create or replace function material_price_state(p_material uuid) returns text
language sql stable as $$
  select case
    when exists (
      select 1 from material_prices p
       where p.material_id = p_material and p.is_reference and p.status = 'validated'
         and (p.valid_to is null or p.valid_to >= current_date)
    ) then 'approuve'
    when exists (
      select 1 from material_prices p
       where p.material_id = p_material and p.price_type = 'fournisseur' and p.status = 'validated'
         and (p.valid_to is null or p.valid_to >= current_date)
    ) then 'offre'
    when exists (
      select 1 from material_prices p
       where p.material_id = p_material and p.price_type = 'indicatif' and p.status = 'validated'
         and (p.valid_to is null or p.valid_to >= current_date)
    ) then 'indicatif'
    when exists (
      select 1 from material_prices p
       where p.material_id = p_material and p.status = 'validated' and p.valid_to < current_date
    ) then 'expire'
    else 'manquant'
  end
$$;

-- ── النظرة: نفس الأعمدة، وزايد في الآخر العائلة والحالة ──
create or replace view material_overview
with (security_invoker = true) as
select
  m.id, m.ref, m.name_ar, m.name_fr, m.category_id, m.unit_code, m.status,
  m.brand, m.manufacturer, m.proposed_by_supplier, m.created_at, m.updated_at,
  rp.amount   as reference_amount,
  rp.unit_code as reference_unit,
  rp.tax_mode as reference_tax,
  rp.decided_at as reference_at,
  ip.amount   as indicative_amount,
  ip.amount_min as indicative_min,
  ip.amount_max as indicative_max,
  ip.unit_code as indicative_unit,
  ip.tax_mode as indicative_tax,
  m.is_family,
  m.parent_id,
  material_price_state(m.id) as price_state
from materials m
left join material_prices rp
  on rp.material_id = m.id and rp.is_reference and rp.governorate_code is null
left join lateral (
  select p.amount, p.amount_min, p.amount_max, p.unit_code, p.tax_mode
  from material_prices p
  where p.material_id = m.id and p.price_type = 'indicatif'
    and p.status = 'validated' and p.governorate_code is null
  order by p.proposed_at desc
  limit 1
) ip on true;

revoke all on material_overview from anon, authenticated;
grant select on material_overview to service_role;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
