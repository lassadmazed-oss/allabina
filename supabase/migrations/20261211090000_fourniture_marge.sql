-- السلعة واليد في كلّ بند، وربح الشركة في الديفي — صاحب المشروع (20/11/2026 ليلاً):
-- «احنا اليد العاملة وحدها والسلعة وحدها … كل فصل فيه سلعة ويد عاملة، يتعمّر سلعة ويد عاملة» ·
-- «نسبة ربح الشركة 35%، وخلّي لي زادة خانة في الإدارة نكتبها أنا … نسبة للديفي كلّه» ·
-- «التشطيبات يختارهم [الحريف] وحده، وما عندناش عليهم، ممكن نزيدوهم 1 ولا 2% وكاو».
-- وسُئل كيف يظهر الربح للحريف فاختار: «داخل أسوام السطور»، و1% على اختيارات الحريف.
--
-- 1. مكتبة البنود: مدى للسلعة وسعر معتمد لها بجانب اليد (نفس القواعد).
-- 2. بند الديفي: «سوم السلعة للوحدة» — كمّية الشغل × سوم السلعة يدخل مجموع الموادّ.
-- 3. الربح: نسبة الديفي كلّه، ونسبة صغيرة على قطع اختارها الحريف. كلّ سعر فردي يُرفع بنسبته
--    ويُقرَّب للملّيم، ثمّ السطر بالسعر المرفوع؛ الربح = مجموع البيع − مجموع الكلفة. نفس القاعدة
--    في lib/calc.ts (saleUnit / versionTotals)، فما يُطبع للحريف يساوي ما يُجمَّد عند المصادقة.
-- 4. الميزانية تبقى كلفة (بلا ربح)، وتحسب السلعة الجديدة.
-- لا شيء يتبدّل في ديفي موجود: نسبه صفر إلى أن يكتبها التقني.

-- ── 1. السلعة في مكتبة البنود ──────────────────────────────
alter table work_items
  add column supply_min numeric(14, 3) check (supply_min is null or supply_min >= 0),
  add column supply_max numeric(14, 3) check (supply_max is null or supply_max >= 0),
  add column supply_rate numeric(14, 3) check (supply_rate is null or supply_rate >= 0),
  add constraint work_items_supply_range check (supply_min is null or supply_max is null or supply_max >= supply_min);

-- ما وُجد في الويب «fourniture» بنفس الوحدة (20/11/2026، غير مؤكَّد)، حيث السلعة ما زالت فارغة
update work_items w
   set supply_min = v.smin, supply_max = v.smax, source = coalesce(w.source, '') || v.note
  from (values
    ('7.1', 350, 1200, ' · Fourniture : web 20/11/2026, non vérifié — porte intérieure 350–1 200 DT selon modèle (limmobilier.tn, aissaoui.tn, comaf.tn, saradeco.tn)'),
    ('7.3', 800, 4500, ' · Fourniture : web 20/11/2026, non vérifié — porte bois massif 800–1 500, porte blindée 2 200–4 500 DT (limmobilier.tn, comaf.tn, aissaoui.tn)'),
    ('3.10', 22.9, 30.9, ' · Fourniture : web 20/11/2026, non vérifié — faïence 22,90–30,90 DT/m² (sanitech.com.tn)'),
    ('10.2', 18, 48, ' · Fourniture : web 20/11/2026, non vérifié — pavé autobloquant ≈ 18 DT/m² TTC (comaf.tn), dalles 20–48 DT/m² HT (miyado-deco.tn)'),
    ('3.3', 28, 65, ' · Fourniture : web 20/11/2026, non vérifié — marbre local 28–65 DT/m² (chemtoumarbre.com)'),
    ('3.5', 22.9, 70, ' · Fourniture : web 20/11/2026, non vérifié — faïence 22,90–70 DT/m² (sanitech.com.tn, limmobilier.tn)')
  ) as v (code, smin, smax, note)
 where w.code = v.code and w.supply_min is null and w.supply_max is null and w.supply_rate is null;

-- ── 2. السلعة في بند الديفي ────────────────────────────────
alter table estimate_items
  add column supply_rate numeric(14, 3) check (supply_rate is null or supply_rate >= 0);

-- ── 3. ربح الشركة ───────────────────────────────────────────
-- الخانة التي يكتبها صاحب المشروع: تُنسخ في كلّ ديفي جديد، ويبدّلها التقني في ديفيه
create table estimate_settings (
  id boolean primary key default true check (id),
  margin_rate numeric(5, 2) not null default 35 check (margin_rate between 0 and 100),
  choice_margin_rate numeric(5, 2) not null default 1 check (choice_margin_rate between 0 and 100),
  updated_by uuid references users (id),
  updated_at timestamptz not null default now()
);
insert into estimate_settings (id, margin_rate, choice_margin_rate) values (true, 35, 1) on conflict (id) do nothing;
create trigger estimate_settings_updated before update on estimate_settings
  for each row execute function set_updated_at();
alter table estimate_settings enable row level security;

alter table estimate_versions
  add column margin_rate numeric(5, 2) not null default 0 check (margin_rate between 0 and 100),
  add column choice_margin_rate numeric(5, 2) not null default 0 check (choice_margin_rate between 0 and 100),
  add column margin_amount numeric(16, 3);

-- الإصدار الأوّل يأخذ نسب الإدارة؛ الإصدارات التالية تنسخ نسب سابقها (new_estimate_version)
create function estimate_versions_margin_defaults() returns trigger
language plpgsql as $$
begin
  if new.version_no = 1 then
    select s.margin_rate, s.choice_margin_rate into new.margin_rate, new.choice_margin_rate
    from estimate_settings s where s.id;
  end if;
  return new;
end $$;
create trigger estimate_versions_margin_defaults_trg before insert on estimate_versions
  for each row execute function estimate_versions_margin_defaults();

-- ── المجاميع: السلعة تدخل الموادّ (نفس lib/calc.ts) ────────
create or replace function estimate_version_sums(p_version uuid)
returns table (materials numeric, labor numeric, equipment numeric, transport numeric)
language sql stable as $$
  select
    coalesce((
      select sum(round(m.quantity * (1 + m.waste_rate / 100) * m.unit_price, 3))
      from estimate_item_materials m
      join estimate_items i on i.id = m.item_id
      where i.version_id = p_version
    ), 0)
    + coalesce((
      select sum(round(coalesce(i.labor_quantity, 0) * coalesce(i.supply_rate, 0), 3))
      from estimate_items i where i.version_id = p_version
    ), 0),
    coalesce((
      select sum(round(coalesce(i.labor_quantity, 0) * coalesce(i.labor_rate, 0), 3))
      from estimate_items i where i.version_id = p_version
    ), 0),
    coalesce((
      select sum(round(coalesce(i.equipment_quantity, 0) * coalesce(i.equipment_rate, 0), 3))
      from estimate_items i where i.version_id = p_version
    ), 0),
    coalesce((select sum(i.transport_cost) from estimate_items i where i.version_id = p_version), 0)
$$;

-- سعر البيع: السعر × (1 + النسبة)، مقرَّب للملّيم (نفس saleUnit في lib/calc.ts)
create function sale_price(p_price numeric, p_rate numeric) returns numeric
language sql immutable as $$
  select round(coalesce(p_price, 0) * (1 + coalesce(p_rate, 0) / 100), 3)
$$;

-- الربح = مجموع السطور بأسعار البيع − مجموعها بالكلفة
create function estimate_version_margin(p_version uuid, p_rate numeric, p_choice_rate numeric) returns numeric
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
          round(coalesce(i.labor_quantity, 0) * sale_price(i.supply_rate, p_rate), 3)
        - round(coalesce(i.labor_quantity, 0) * coalesce(i.supply_rate, 0), 3)
        + round(coalesce(i.labor_quantity, 0) * sale_price(i.labor_rate, p_rate), 3)
        - round(coalesce(i.labor_quantity, 0) * coalesce(i.labor_rate, 0), 3)
        + round(coalesce(i.equipment_quantity, 0) * sale_price(i.equipment_rate, p_rate), 3)
        - round(coalesce(i.equipment_quantity, 0) * coalesce(i.equipment_rate, 0), 3)
        + sale_price(i.transport_cost, p_rate) - i.transport_cost)
      from estimate_items i where i.version_id = p_version
    ), 0)
$$;

-- المصادقة تجمّد الربح مع المجاميع
create or replace function set_estimate_status(p_version uuid, p_to estimate_status, p_actor uuid, p_note text)
returns void
language plpgsql as $$
declare
  v estimate_versions;
  s record;
  v_subtotal numeric;
  v_indirect numeric;
  v_reserve numeric;
  v_margin numeric;
begin
  select * into v from estimate_versions where id = p_version for update;
  if not found then
    raise exception 'version not found';
  end if;

  if not (
       (v.status = 'draft' and p_to in ('in_preparation', 'pending_validation', 'archived'))
    or (v.status = 'in_preparation' and p_to in ('pending_validation', 'archived'))
    or (v.status = 'pending_validation' and p_to in ('in_preparation', 'validated', 'refused'))
    or (v.status in ('validated', 'refused') and p_to = 'archived')
  ) then
    raise exception 'transition not allowed: % -> %', v.status, p_to;
  end if;

  if p_to in ('pending_validation', 'validated')
     and not exists (select 1 from estimate_items where version_id = p_version) then
    raise exception 'estimate is empty';
  end if;

  if p_to = 'pending_validation' then
    update estimate_versions
       set status = p_to, submitted_by = p_actor, submitted_at = now()
     where id = p_version;

  elsif p_to = 'validated' then
    select * into s from estimate_version_sums(p_version);
    v_subtotal := s.materials + s.labor + s.equipment + s.transport;
    v_indirect := round(v_subtotal * v.indirect_rate / 100, 3);
    v_reserve := round(v_subtotal * v.reserve_rate / 100, 3);
    v_margin := estimate_version_margin(p_version, v.margin_rate, v.choice_margin_rate);
    update estimate_versions
       set status = p_to, decided_by = p_actor, decided_at = now(), decision_note = p_note,
           total_materials = s.materials, total_labor = s.labor,
           total_equipment = s.equipment, total_transport = s.transport,
           subtotal = v_subtotal, indirect_amount = v_indirect, reserve_amount = v_reserve,
           margin_amount = v_margin,
           total = v_subtotal + v_indirect + v_reserve + v_margin,
           project_snapshot = (
             select jsonb_build_object(
               'ref', p.ref, 'name', p.name, 'address', p.address,
               'type_ar', t.name_ar, 'type_fr', t.name_fr,
               'governorate_ar', g.name_ar, 'governorate_fr', g.name_fr,
               'built_area_m2', p.built_area_m2, 'floors', p.floors, 'dwellings', p.dwellings,
               'level_ar', l.name_ar, 'level_fr', l.name_fr,
               'technical_lead', u.full_name
             )
             from cost_estimates e
             join projects p on p.id = e.project_id
             join project_types t on t.code = p.project_type_code
             join governorates g on g.code = p.governorate_code
             join finishing_levels l on l.code = p.finishing_level_code
             join users u on u.id = p.technical_lead_id
             where e.id = v.estimate_id
           )
     where id = p_version;

  elsif p_to = 'refused' then
    if p_note is null or length(trim(p_note)) = 0 then
      raise exception 'a refusal needs a reason';
    end if;
    update estimate_versions
       set status = p_to, decided_by = p_actor, decided_at = now(), decision_note = p_note
     where id = p_version;

  else
    update estimate_versions set status = p_to where id = p_version;
  end if;
end $$;

-- القوائم: المجموع الحيّ بالربح، كالمجمَّد
create or replace view estimate_version_overview
with (security_invoker = true) as
select
  v.id, v.estimate_id, v.version_no, v.status, v.tax_mode, v.created_at, v.submitted_at, v.decided_at,
  e.ref, e.title, e.project_id,
  p.ref as project_ref, p.name as project_name,
  coalesce(v.total, live.total) as total
from estimate_versions v
join cost_estimates e on e.id = v.estimate_id
join projects p on p.id = e.project_id
cross join lateral (
  select x.sub + round(x.sub * v.indirect_rate / 100, 3) + round(x.sub * v.reserve_rate / 100, 3)
         + estimate_version_margin(v.id, v.margin_rate, v.choice_margin_rate) as total
  from (
    select s.materials + s.labor + s.equipment + s.transport as sub
    from estimate_version_sums(v.id) s
  ) x
) live;

-- إصدار جديد: ينسخ السلعة ونسب الربح أيضاً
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
      version_id, work_category_id, sort, designation, labor_category_id, labor_unit, labor_quantity, labor_rate, supply_rate,
      equipment_rate_id, equipment_label, equipment_quantity, equipment_rate, transport_cost, note
    ) values (
      v_new, r.work_category_id, r.sort, r.designation, r.labor_category_id, r.labor_unit, r.labor_quantity, r.labor_rate, r.supply_rate,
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

-- ── 4. الميزانية: كلفة اللوط تحسب السلعة الجديدة (بلا ربح) ──
create or replace function adopt_project_budget(p_project uuid, p_version uuid, p_actor uuid) returns int
language plpgsql as $$
declare
  v estimate_versions;
  v_factor numeric;
  v_count int;
begin
  select ev.* into v
  from estimate_versions ev
  join cost_estimates e on e.id = ev.estimate_id
  where ev.id = p_version and e.project_id = p_project;
  if not found then
    raise exception 'version not found for this project';
  end if;
  if v.status <> 'validated' then
    raise exception 'only a validated estimate becomes a budget';
  end if;
  if exists (select 1 from project_budgets where project_id = p_project) then
    raise exception 'budget already adopted';
  end if;

  v_factor := case when v.tax_mode = 'HT' then 1 + v.vat_rate / 100 else 1 end;

  insert into project_budgets (project_id, work_category_id, initial_amount, current_amount, source_version_id, created_by)
  select p_project, x.lot, x.amount, x.amount, p_version, p_actor
  from (
    select i.work_category_id as lot,
           round(sum(
             coalesce((select sum(round(m.quantity * (1 + m.waste_rate / 100) * m.unit_price, 3))
                       from estimate_item_materials m where m.item_id = i.id), 0)
             + round(coalesce(i.labor_quantity, 0) * coalesce(i.supply_rate, 0), 3)
             + round(coalesce(i.labor_quantity, 0) * coalesce(i.labor_rate, 0), 3)
             + round(coalesce(i.equipment_quantity, 0) * coalesce(i.equipment_rate, 0), 3)
             + i.transport_cost
           ) * v_factor, 3) as amount
    from estimate_items i
    where i.version_id = p_version
    group by i.work_category_id
  ) x;
  get diagnostics v_count = row_count;

  if coalesce(v.indirect_amount, 0) + coalesce(v.reserve_amount, 0) > 0 then
    insert into project_budgets (project_id, work_category_id, initial_amount, current_amount, source_version_id, created_by)
    values (
      p_project, null,
      round((coalesce(v.indirect_amount, 0) + coalesce(v.reserve_amount, 0)) * v_factor, 3),
      round((coalesce(v.indirect_amount, 0) + coalesce(v.reserve_amount, 0)) * v_factor, 3),
      p_version, p_actor
    );
    v_count := v_count + 1;
  end if;
  return v_count;
end $$;

revoke all on estimate_version_overview from anon, authenticated;
grant select on estimate_version_overview to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
