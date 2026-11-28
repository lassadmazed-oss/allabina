-- «حضّر الديفي» في جدول واحد (28/11/2026، صاحب المشروع، مع ماكيت الشاشة: «نفس الجدول، كل واحد يخدم في اختصاصه … المالية
-- تعمّر سوم البيع HT يدويًا أو تجيبو من بارام الإدارة. إذا السوم جاي كسوم بيع، ما نزيدوش عليه هامش مرّة أخرى. تغيير سوم في
-- ديفي يخصّ المشروع هذا وحده»).
--
-- 1. سوم البيع للوحدة دون أداء (sale_rate) في سطر الميتري (يخصّ المشروع وحدو) وفي سطر الديفي اللي يخرج منو. سطر عندو
--    sale_rate: مبلغو للحريف = round(الكمّية × sale_rate, 3)، بلا هامش فوقو. الكلفة (اليد والسلعة) تقعد للإدارة: الهامش
--    = سوم البيع − الكلفة. نفس الحساب في lib/calc.ts.
-- 2. كمّية الميتري تنجم تكون فارغة (null = «كمّية ناقصة»)؛ 0 = «ما يلزمش» في هالمشروع.

alter table metre_lines alter column quantity drop not null;
alter table metre_lines add column if not exists sale_rate numeric(14, 3) check (sale_rate is null or sale_rate >= 0);

alter table estimate_items add column if not exists sale_rate numeric(14, 3) check (sale_rate is null or sale_rate >= 0);

-- الهامش: سطر بسوم بيع ← سوم البيع − كلفة السطر؛ غيرو كيما قبل
create or replace function estimate_version_margin(p_version uuid, p_rate numeric, p_choice_rate numeric) returns numeric
language sql stable as $$
  select
    coalesce((
      select sum(
        round(m.quantity * (1 + m.waste_rate / 100)
              * sale_price(m.unit_price, case when m.price_origin = 'choice' then p_choice_rate else p_rate end), 3)
        - round(m.quantity * (1 + m.waste_rate / 100) * m.unit_price, 3))
      from estimate_item_materials m
      join estimate_items i on i.id = m.item_id
      where i.version_id = p_version
    ), 0)
    + coalesce((
      select sum(
        case when i.sale_rate is not null then
            round(coalesce(i.labor_quantity, 0) * i.sale_rate, 3)
          - round(coalesce(i.labor_quantity, 0) * coalesce(i.supply_rate, 0), 3)
          - round(coalesce(i.labor_quantity, 0) * coalesce(i.labor_rate, 0), 3)
          - round(coalesce(i.equipment_quantity, 0) * coalesce(i.equipment_rate, 0), 3)
          - i.transport_cost
        else
            round(coalesce(i.labor_quantity, 0) * sale_price(i.supply_rate, p_rate), 3)
          - round(coalesce(i.labor_quantity, 0) * coalesce(i.supply_rate, 0), 3)
          + round(coalesce(i.labor_quantity, 0) * sale_price(i.labor_rate, p_rate), 3)
          - round(coalesce(i.labor_quantity, 0) * coalesce(i.labor_rate, 0), 3)
          + round(coalesce(i.equipment_quantity, 0) * sale_price(i.equipment_rate, p_rate), 3)
          - round(coalesce(i.equipment_quantity, 0) * coalesce(i.equipment_rate, 0), 3)
          + sale_price(i.transport_cost, p_rate) - i.transport_cost
        end)
      from estimate_items i where i.version_id = p_version
    ), 0)
$$;

-- إصدار جديد ينسخ سوم البيع متاع كلّ سطر
create or replace function new_estimate_version(p_from uuid, p_actor uuid) returns uuid
language plpgsql as $$
declare
  src estimate_versions;
  v_new uuid;
  v_item uuid;
  r estimate_items;
begin
  select * into src from estimate_versions where id = p_from for update;
  if not found then
    raise exception 'version not found';
  end if;
  if exists (
    select 1 from estimate_versions
    where estimate_id = src.estimate_id and status in ('draft', 'in_preparation', 'pending_validation')
  ) then
    raise exception 'an open version already exists';
  end if;

  insert into estimate_versions (
    estimate_id, version_no, status, tax_mode, vat_rate, indirect_rate, reserve_rate, margin_rate, choice_margin_rate, notes, created_by
  ) values (
    src.estimate_id,
    (select max(version_no) + 1 from estimate_versions where estimate_id = src.estimate_id),
    'in_preparation', src.tax_mode, src.vat_rate, src.indirect_rate, src.reserve_rate, src.margin_rate, src.choice_margin_rate, src.notes, p_actor
  ) returning id into v_new;

  for r in select * from estimate_items where version_id = p_from order by sort, created_at loop
    insert into estimate_items (
      version_id, work_category_id, sort, designation, labor_category_id, labor_unit, labor_quantity, labor_rate, supply_rate, supply_provisional,
      equipment_rate_id, equipment_label, equipment_quantity, equipment_rate, transport_cost, note,
      work_item_id, labor_price_status, supply_price_status, price_note, priced_at, sale_rate
    ) values (
      v_new, r.work_category_id, r.sort, r.designation, r.labor_category_id, r.labor_unit, r.labor_quantity, r.labor_rate, r.supply_rate, r.supply_provisional,
      r.equipment_rate_id, r.equipment_label, r.equipment_quantity, r.equipment_rate, r.transport_cost, r.note,
      r.work_item_id, r.labor_price_status, r.supply_price_status, r.price_note, r.priced_at, r.sale_rate
    ) returning id into v_item;

    insert into estimate_item_materials (
      item_id, material_id, label, article_id, unit_code, quantity, waste_rate, unit_price, price_origin, price_ref_id, sort
    )
    select v_item, m.material_id, m.label, m.article_id, m.unit_code, m.quantity, m.waste_rate, m.unit_price, m.price_origin, m.price_ref_id, m.sort
    from estimate_item_materials m where m.item_id = r.id;
  end loop;

  return v_new;
end $$;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
