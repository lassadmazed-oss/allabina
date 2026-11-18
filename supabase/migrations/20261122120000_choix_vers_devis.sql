-- من اختيارات الحريف إلى الديفي — المرحلة 4 من وجهة صاحب المشروع (18/11/2026).
--
-- كلامه: «البوردرو حسب اختياراتو … اللَّبنة هي اللي تعمل الإكزيكيسيون». ما اختاره الحريف في
-- «مشروعي» يصير سطوراً في ديفي يكمّله التقني ويصادق عليه كأيّ ديفي.
--
-- سطر المادّة في الديفي كان دائماً مادّة من كاتالوج الموادّ. الآن قد يكون **قطعة اختارها
-- الحريف** من كاتالوج الشركاء: لا مادّة مرجعية له، فاسمه مكتوب في السطر نفسه ومعه القطعة.
-- الحساب لا يتبدّل: كمّية × سعر، في مجموع «الموادّ» — نفس الدوالّ ونفس المجاميع المحروسة.

alter table estimate_item_materials alter column material_id drop not null;
alter table estimate_item_materials add column label text;
alter table estimate_item_materials add column article_id uuid references partner_articles (id) on delete set null;
-- واحدٌ من الاثنين: مادّة من الكاتالوج، أو اسمٌ مكتوب
alter table estimate_item_materials add constraint estimate_item_materials_what
  check (material_id is not null or length(trim(coalesce(label, ''))) >= 2);

-- من أين جاء السعر: زيد «اختيار الحريف» (ثمن القطعة يوم بعث مشروعه)
alter table estimate_item_materials drop constraint estimate_item_materials_price_origin_check;
alter table estimate_item_materials add constraint estimate_item_materials_price_origin_check
  check (price_origin in ('reference', 'indicative', 'manual', 'choice'));

-- كلّ صنف اختيارات يُحسب في لوطٍ من لوطات الأشغال (يُصحَّح من القاعدة إن تبدّلت اللوطات)
alter table choice_categories add column lot_code text;
update choice_categories set lot_code = case code
  when 'peinture' then 'peinture'
  when 'revetement-sol' then 'revetements'
  when 'portes' then 'menuiserie'
  when 'fenetres' then 'menuiserie'
  when 'eclairage' then 'electricite'
  when 'cuisine' then 'menuiserie'
  when 'sanitaire' then 'sanitaires'
  when 'mobilier' then 'menuiserie'
  when 'jardin' then 'exterieurs'
end;

-- إصدار جديد من إصدار سابق: السطور تُنسخ باسمها المكتوب وقطعتها أيضاً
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
    estimate_id, version_no, status, tax_mode, vat_rate, indirect_rate, reserve_rate, notes, created_by
  ) values (
    src.estimate_id,
    (select max(version_no) + 1 from estimate_versions where estimate_id = src.estimate_id),
    'in_preparation', src.tax_mode, src.vat_rate, src.indirect_rate, src.reserve_rate, src.notes, p_actor
  ) returning id into v_new;

  for r in select * from estimate_items where version_id = p_from order by sort, created_at loop
    insert into estimate_items (
      version_id, work_category_id, sort, designation, labor_category_id, labor_unit, labor_quantity, labor_rate,
      equipment_rate_id, equipment_label, equipment_quantity, equipment_rate, transport_cost, note
    ) values (
      v_new, r.work_category_id, r.sort, r.designation, r.labor_category_id, r.labor_unit, r.labor_quantity, r.labor_rate,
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

revoke execute on all functions in schema public from public, anon, authenticated;
