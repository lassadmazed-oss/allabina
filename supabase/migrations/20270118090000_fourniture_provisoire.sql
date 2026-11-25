-- أسوام السلعة «مؤقّتة» (26/11/2026) — سيف: «جيب أسوام من الإنترنت ونكتب عليها مؤقّت».
--
-- 1. في مكتبة البنود: علامة «مؤقّت» على سوم السلعة اللي جا من الإنترنت، ومن وين جا (supply_note).
--    العلامة تتنحّى من الشاشة كي الفريق يبدّل في سوم السلعة.
-- 2. في سطور الديفي: نفس العلامة، تتبع السوم من المكتبة، وتتنحّى كي يتبدّل السوم في السطر.
-- 3. الأسوام الستّة اللي جات من الويب يوم 20/11 («non vérifié») تولّي «مؤقّتة» هي زادة:
--    ملاحظتها كانت مخبّية (المصدر يبدا بـ«Bordereau»).
-- ما نكتبو فوق حتّى سوم كتبو الفريق.

alter table work_items
  add column supply_provisional boolean not null default false,
  add column supply_note text check (supply_note is null or length(supply_note) <= 1000);

alter table estimate_items
  add column supply_provisional boolean not null default false;

-- ── الستّة متاع 20/11: نفس المدى اللي تحطّ يومها، والسوم المعتمد فارغ ──
update work_items w
   set supply_provisional = true, supply_note = v.note
  from (values
    ('3.3', 28, 65, 'web 20/11/2026, non vérifié — marbre local 28–65 DT/m2 (chemtoumarbre.com)'),
    ('3.5', 22.9, 70, 'web 20/11/2026, non vérifié — faïence 22,90–70 DT/m2 (sanitech.com.tn, limmobilier.tn)'),
    ('3.10', 22.9, 30.9, 'web 20/11/2026, non vérifié — faïence 22,90–30,90 DT/m2 (sanitech.com.tn)'),
    ('7.1', 350, 1200, 'web 20/11/2026, non vérifié — porte intérieure 350–1 200 DT selon modèle (limmobilier.tn, aissaoui.tn, comaf.tn, saradeco.tn)'),
    ('7.3', 800, 4500, 'web 20/11/2026, non vérifié — porte bois massif 800–1 500, porte blindée 2 200–4 500 DT (limmobilier.tn, comaf.tn, aissaoui.tn)'),
    ('10.2', 18, 48, 'web 20/11/2026, non vérifié — pavé autobloquant ≈ 18 DT/m2 TTC (comaf.tn), dalles 20–48 DT/m2 HT (miyado-deco.tn)')
  ) as v(code, smin, smax, note)
 where w.code = v.code
   and w.supply_rate is null
   and w.supply_min = v.smin and w.supply_max = v.smax;

-- ── إصدار جديد من الديفي: ينسخ العلامة زادة (نفس الدالّة متاع 20261211090000، زائد العمود) ──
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
      equipment_rate_id, equipment_label, equipment_quantity, equipment_rate, transport_cost, note
    ) values (
      v_new, r.work_category_id, r.sort, r.designation, r.labor_category_id, r.labor_unit, r.labor_quantity, r.labor_rate, r.supply_rate, r.supply_provisional,
      r.equipment_rate_id, r.equipment_label, r.equipment_quantity, r.equipment_rate, r.transport_cost, r.note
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
