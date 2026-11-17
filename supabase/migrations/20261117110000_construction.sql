-- ============================================================
-- المرحلة 2 — البناء والتقدير
-- المشاريع · اللوطات · اليد العاملة والمعدّات · الديفي بإصداراته
-- كرّاس الشروط V1 — §5 (الطريقة اليدوية) · §11.3 (الجداول)
-- ============================================================
-- ثلاث قواعد محروسة هنا، لا في الشفرة وحدها:
-- 1. الكمّيات والأسعار تُكتب باليد في إصدار مفتوح (مسودّة أو قيد التحضير) فقط.
-- 2. الإصدار المصادَق عليه مجمَّد: لا سطر يُزاد ولا يُعدَّل ولا يُمحى (§5.6).
-- 3. مجاميع الإصدار المصادَق عليه تحسبها القاعدة نفسها من سطوره، وتُخزَّن معه.
-- ============================================================

-- ── مستويات التشطيب (§5.2، §6.2) — قرار صاحب المشروع 17/11/2026: تبقى الثلاثة ──
create table finishing_levels (
  code text primary key,
  name_ar text not null,
  name_fr text not null,
  sort smallint not null default 0
);

-- ── أنواع البناء ─────────────────────────────────────────────
create table project_types (
  code text primary key check (code ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name_ar text not null,
  name_fr text not null,
  sort smallint not null default 0,
  is_active boolean not null default true
);

-- ── اللوطات (§5.3) — تُضاف وتُعدَّل وتُحذف من اللوحة ───────────
create table work_categories (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name_ar text not null check (length(trim(name_ar)) >= 2),
  name_fr text not null check (length(trim(name_fr)) >= 2),
  sort int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger work_categories_updated before update on work_categories
  for each row execute function set_updated_at();

-- ── اليد العاملة: الاختصاصات وتعريفاتها ─────────────────────
create table labor_categories (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name_ar text not null check (length(trim(name_ar)) >= 2),
  name_fr text not null check (length(trim(name_fr)) >= 2),
  sort int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- التعريفة لوحدة شغل: يوم، ساعة، أو بالقطعة (م²، م³، متر طولي، قطعة، جملة).
-- تبديلها إصدار جديد: القديمة تبقى، كالأسعار.
create table labor_rates (
  id uuid primary key default gen_random_uuid(),
  labor_category_id uuid not null references labor_categories (id) on delete restrict,
  unit text not null check (unit in ('jour', 'heure', 'm2', 'm3', 'ml', 'u', 'forfait')),
  -- null = كامل البلاد
  governorate_code text references governorates (code),
  amount numeric(14, 3) not null check (amount >= 0),
  is_current boolean not null default true,
  valid_from date not null default current_date,
  valid_to date,
  note text,
  created_by uuid references users (id),
  created_at timestamptz not null default now()
);
create unique index labor_rates_one_current on labor_rates
  (labor_category_id, unit, coalesce(governorate_code, '*')) where is_current;
create index labor_rates_category_idx on labor_rates (labor_category_id, created_at desc);

-- ── المعدّات وتعريفاتها ──────────────────────────────────────
create table equipment_rates (
  id uuid primary key default gen_random_uuid(),
  code text not null check (code ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name_ar text not null check (length(trim(name_ar)) >= 2),
  name_fr text not null check (length(trim(name_fr)) >= 2),
  unit text not null check (unit in ('jour', 'heure', 'mois', 'm2', 'm3', 'u', 'forfait')),
  amount numeric(14, 3) not null check (amount >= 0),
  is_current boolean not null default true,
  valid_from date not null default current_date,
  valid_to date,
  note text,
  created_by uuid references users (id),
  created_at timestamptz not null default now()
);
create unique index equipment_rates_one_current on equipment_rates (code) where is_current;

-- التعريفة لا تُمحى، ورقمها لا يتبدّل بعد كتابته: التبديل إصدار جديد
create function rates_guard() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    raise exception '%: no delete — rate history is kept', tg_table_name;
  end if;
  if new.amount is distinct from old.amount or new.unit is distinct from old.unit then
    raise exception '%: a rate is immutable — create a new version', tg_table_name;
  end if;
  return new;
end $$;
create trigger labor_rates_guard_trg before update or delete on labor_rates
  for each row execute function rates_guard();
create trigger equipment_rates_guard_trg before update or delete on equipment_rates
  for each row execute function rates_guard();

create function set_labor_rate(
  p_category uuid, p_unit text, p_gov text, p_amount numeric, p_note text, p_actor uuid
) returns uuid
language plpgsql as $$
declare
  v_id uuid;
begin
  if not exists (select 1 from labor_categories where id = p_category) then
    raise exception 'labor category not found';
  end if;
  update labor_rates
     set is_current = false, valid_to = greatest(valid_from, current_date)
   where labor_category_id = p_category and unit = p_unit
     and coalesce(governorate_code, '*') = coalesce(p_gov, '*') and is_current;
  insert into labor_rates (labor_category_id, unit, governorate_code, amount, note, created_by)
  values (p_category, p_unit, p_gov, p_amount, p_note, p_actor)
  returning id into v_id;
  return v_id;
end $$;

create function set_equipment_rate(
  p_code text, p_name_ar text, p_name_fr text, p_unit text, p_amount numeric, p_note text, p_actor uuid
) returns uuid
language plpgsql as $$
declare
  v_id uuid;
begin
  update equipment_rates
     set is_current = false, valid_to = greatest(valid_from, current_date)
   where code = p_code and is_current;
  insert into equipment_rates (code, name_ar, name_fr, unit, amount, note, created_by)
  values (p_code, trim(p_name_ar), trim(p_name_fr), p_unit, p_amount, p_note, p_actor)
  returning id into v_id;
  return v_id;
end $$;

-- ── المشاريع (§5.2) ─────────────────────────────────────────
create type project_status as enum ('study', 'active', 'done', 'archived');
create sequence project_ref_seq;

create table projects (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default 'PRJ-' || lpad(nextval('project_ref_seq')::text, 4, '0'),
  name text not null check (length(trim(name)) >= 2),
  project_type_code text not null references project_types (code),
  governorate_code text not null references governorates (code),
  address text,
  built_area_m2 numeric(10, 2) not null check (built_area_m2 > 0 and built_area_m2 <= 1000000),
  -- الأرضي = 1
  floors smallint not null check (floors between 1 and 60),
  dwellings int not null check (dwellings between 1 and 5000),
  finishing_level_code text not null references finishing_levels (code),
  technical_lead_id uuid not null references users (id),
  notes text,
  status project_status not null default 'study',
  created_by uuid references users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index projects_status_idx on projects (status);
create trigger projects_updated before update on projects
  for each row execute function set_updated_at();

-- ── الديفي وإصداراته (§5.6) ─────────────────────────────────
create type estimate_status as enum (
  'draft', 'in_preparation', 'pending_validation', 'validated', 'refused', 'archived'
);
create sequence estimate_ref_seq;

create table cost_estimates (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default 'DEV-' || lpad(nextval('estimate_ref_seq')::text, 5, '0'),
  project_id uuid not null references projects (id) on delete restrict,
  title text not null check (length(trim(title)) >= 2),
  created_by uuid references users (id),
  created_at timestamptz not null default now()
);
create index cost_estimates_project_idx on cost_estimates (project_id);

create table estimate_versions (
  id uuid primary key default gen_random_uuid(),
  estimate_id uuid not null references cost_estimates (id) on delete restrict,
  version_no int not null check (version_no >= 1),
  status estimate_status not null default 'draft',
  -- كلّ أسعار الإصدار بنفس الصيغة: بالأداء أو بلاه
  tax_mode tax_mode not null default 'TTC',
  vat_rate numeric(5, 2) not null default 19 check (vat_rate between 0 and 100),
  -- المصاريف غير المباشرة والاحتياطي: نسبة من مجموع البنود (§5.5)
  indirect_rate numeric(5, 2) not null default 0 check (indirect_rate between 0 and 100),
  reserve_rate numeric(5, 2) not null default 0 check (reserve_rate between 0 and 100),
  notes text,
  -- عند المصادقة: صورة المشروع والمجاميع، محسوبة في القاعدة من السطور
  project_snapshot jsonb,
  total_materials numeric(16, 3),
  total_labor numeric(16, 3),
  total_equipment numeric(16, 3),
  total_transport numeric(16, 3),
  subtotal numeric(16, 3),
  indirect_amount numeric(16, 3),
  reserve_amount numeric(16, 3),
  total numeric(16, 3),
  created_by uuid references users (id),
  created_at timestamptz not null default now(),
  submitted_by uuid references users (id),
  submitted_at timestamptz,
  decided_by uuid references users (id),
  decided_at timestamptz,
  decision_note text,
  unique (estimate_id, version_no)
);
-- إصدار مفتوح واحد لكلّ ديفي
create unique index estimate_versions_one_open on estimate_versions (estimate_id)
  where status in ('draft', 'in_preparation', 'pending_validation');
create index estimate_versions_status_idx on estimate_versions (status);

-- البند (poste): تسمية الشغل، يده العاملة، معدّاته، نقله، وملاحظاته (§5.4)
create table estimate_items (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references estimate_versions (id) on delete cascade,
  work_category_id uuid not null references work_categories (id) on delete restrict,
  sort int not null default 0,
  designation text not null check (length(trim(designation)) >= 2),
  labor_category_id uuid references labor_categories (id) on delete restrict,
  labor_unit text check (labor_unit is null or labor_unit in ('jour', 'heure', 'm2', 'm3', 'ml', 'u', 'forfait')),
  labor_quantity numeric(14, 3) check (labor_quantity is null or labor_quantity >= 0),
  labor_rate numeric(14, 3) check (labor_rate is null or labor_rate >= 0),
  equipment_rate_id uuid references equipment_rates (id) on delete restrict,
  equipment_label text,
  equipment_quantity numeric(14, 3) check (equipment_quantity is null or equipment_quantity >= 0),
  equipment_rate numeric(14, 3) check (equipment_rate is null or equipment_rate >= 0),
  transport_cost numeric(14, 3) not null default 0 check (transport_cost >= 0),
  note text,
  created_at timestamptz not null default now()
);
create index estimate_items_version_idx on estimate_items (version_id, sort);

-- موادّ البند: «Chaque poste peut utiliser plusieurs matériaux» (§11.6)
create table estimate_item_materials (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references estimate_items (id) on delete cascade,
  material_id uuid not null references materials (id) on delete restrict,
  unit_code text not null references material_units (code),
  quantity numeric(14, 3) not null check (quantity > 0),
  waste_rate numeric(5, 2) not null default 0 check (waste_rate between 0 and 100),
  unit_price numeric(14, 3) not null check (unit_price >= 0),
  -- من أين جاء السعر: المرجعي، الاسترشادي، أو كتبه التقني بيده
  price_origin text not null check (price_origin in ('reference', 'indicative', 'manual')),
  price_ref_id uuid references material_prices (id),
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create index estimate_item_materials_item_idx on estimate_item_materials (item_id, sort);

-- ── التجميد (§5.6): «le devis doit conserver une version figée» ──
create function estimate_lines_guard() returns trigger
language plpgsql as $$
declare
  v_version uuid;
  v_status estimate_status;
begin
  if tg_table_name = 'estimate_items' then
    if tg_op = 'DELETE' then
      v_version := old.version_id;
    else
      v_version := new.version_id;
      if tg_op = 'UPDATE' and new.version_id is distinct from old.version_id then
        raise exception 'estimate_items: a line cannot move to another version';
      end if;
    end if;
  else
    if tg_op = 'DELETE' then
      select version_id into v_version from estimate_items where id = old.item_id;
      -- البند نفسه مُحي (حذف متسلسل): فحصه مرّ على البند
      if not found then
        return old;
      end if;
    else
      select version_id into v_version from estimate_items where id = new.item_id;
    end if;
  end if;

  select status into v_status from estimate_versions where id = v_version;
  if v_status is null or v_status not in ('draft', 'in_preparation') then
    raise exception 'estimate is frozen — create a new version to change it';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end $$;
create trigger estimate_items_guard_trg before insert or update or delete on estimate_items
  for each row execute function estimate_lines_guard();
create trigger estimate_item_materials_guard_trg before insert or update or delete on estimate_item_materials
  for each row execute function estimate_lines_guard();

-- الإصدار لا يُمحى. وبعد القرار لا يتبدّل فيه إلّا حالته، نحو الأرشيف.
create function estimate_versions_guard() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'estimate_versions: no delete — versions are kept';
  end if;
  if old.status in ('validated', 'refused', 'archived') then
    if new.status <> 'archived' or old.status = 'archived'
       or (to_jsonb(new) - 'status') is distinct from (to_jsonb(old) - 'status') then
      raise exception 'estimate is frozen — create a new version to change it';
    end if;
  end if;
  return new;
end $$;
create trigger estimate_versions_guard_trg before update or delete on estimate_versions
  for each row execute function estimate_versions_guard();

-- ── المجاميع من السطور (§5.5) — نفس القاعدة في lib/calc.ts ──
-- مادّة: الكمّية × (1 + نسبة الضياع) × السعر، مقرَّبة للملّيم.
-- يد عاملة: كمّية الشغل × التعريفة. معدّات: الكمّية × التعريفة. والنقل مبلغ.
create function estimate_version_sums(p_version uuid)
returns table (materials numeric, labor numeric, equipment numeric, transport numeric)
language sql stable as $$
  select
    coalesce((
      select sum(round(m.quantity * (1 + m.waste_rate / 100) * m.unit_price, 3))
      from estimate_item_materials m
      join estimate_items i on i.id = m.item_id
      where i.version_id = p_version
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

-- ── ديفي جديد: السجلّ وإصداره الأوّل معاً ────────────────────
create function create_estimate(p_project uuid, p_title text, p_actor uuid) returns uuid
language plpgsql as $$
declare
  v_estimate uuid;
  v_version uuid;
begin
  if not exists (select 1 from projects where id = p_project and status <> 'archived') then
    raise exception 'project not found';
  end if;
  insert into cost_estimates (project_id, title, created_by)
  values (p_project, trim(p_title), p_actor)
  returning id into v_estimate;
  insert into estimate_versions (estimate_id, version_no, created_by)
  values (v_estimate, 1, p_actor)
  returning id into v_version;
  return v_version;
end $$;

-- ── إصدار جديد من إصدار سابق: «Toute modification ultérieure doit créer une nouvelle version» ──
create function new_estimate_version(p_from uuid, p_actor uuid) returns uuid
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
      item_id, material_id, unit_code, quantity, waste_rate, unit_price, price_origin, price_ref_id, sort
    )
    select v_item, m.material_id, m.unit_code, m.quantity, m.waste_rate, m.unit_price, m.price_origin, m.price_ref_id, m.sort
    from estimate_item_materials m where m.item_id = r.id;
  end loop;

  return v_new;
end $$;

-- ── حالات الديفي (§5.6) ─────────────────────────────────────
create function set_estimate_status(p_version uuid, p_to estimate_status, p_actor uuid, p_note text)
returns void
language plpgsql as $$
declare
  v estimate_versions;
  s record;
  v_subtotal numeric;
  v_indirect numeric;
  v_reserve numeric;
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
    update estimate_versions
       set status = p_to, decided_by = p_actor, decided_at = now(), decision_note = p_note,
           total_materials = s.materials, total_labor = s.labor,
           total_equipment = s.equipment, total_transport = s.transport,
           subtotal = v_subtotal, indirect_amount = v_indirect, reserve_amount = v_reserve,
           total = v_subtotal + v_indirect + v_reserve,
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

-- ── البيانات المرجعية ───────────────────────────────────────
insert into finishing_levels (code, name_ar, name_fr, sort) values
  ('economique', 'اقتصادي', 'Économique', 1),
  ('standard',   'متوسّط',  'Standard',   2),
  ('superieur',  'رفيع',    'Supérieur',  3)
on conflict (code) do nothing;

insert into project_types (code, name_ar, name_fr, sort) values
  ('maison',     'منزل فردي',        'Maison individuelle',   1),
  ('villa',      'فيلا',             'Villa',                 2),
  ('duplex',     'دوبلكس',           'Duplex',                3),
  ('immeuble',   'عمارة سكنية',      'Immeuble résidentiel',  4),
  ('lotissement','مجموعة مساكن',     'Ensemble de logements', 5),
  ('extension',  'توسعة أو تعلية',   'Extension ou surélévation', 6),
  ('renovation', 'ترميم',            'Rénovation',            7),
  ('autre',      'نوع آخر',          'Autre',                 8)
on conflict (code) do nothing;

insert into work_categories (code, name_ar, name_fr, sort) values
  ('installation',  'تركيز الحضيرة وتحضيرها',     'Installation et préparation du chantier', 10),
  ('terrassement',  'الحفر والتسوية',             'Terrassement',                            20),
  ('fondations',    'الأساسات',                   'Fondations',                              30),
  ('structure',     'الهيكل بالخرسانة المسلّحة',  'Structure en béton armé',                 40),
  ('maconnerie',    'البناء بالآجرّ',             'Maçonnerie',                              50),
  ('etancheite',    'الإحكام والعزل',             'Étanchéité et isolation',                 60),
  ('enduits',       'التلبيس والجبس',             'Enduits et plâtrerie',                    70),
  ('electricite',   'الكهرباء',                   'Électricité',                             80),
  ('plomberie',     'السباكة',                    'Plomberie',                               90),
  ('menuiserie',    'النجارة',                    'Menuiserie',                              100),
  ('revetements',   'التغطية والبلاط',            'Revêtements',                             110),
  ('peinture',      'الدهن',                      'Peinture',                                120),
  ('sanitaires',    'التجهيزات الصحّية',          'Équipements sanitaires',                  130),
  ('exterieurs',    'التهيئة الخارجية',           'Aménagements extérieurs',                 140)
on conflict (code) do nothing;

insert into labor_categories (code, name_ar, name_fr, sort) values
  ('chef-chantier', 'رئيس حضيرة',   'Chef de chantier', 10),
  ('macon',         'بنّاء',         'Maçon',            20),
  ('manoeuvre',     'عامل',          'Manœuvre',         30),
  ('ferrailleur',   'حدّاد تسليح',   'Ferrailleur',      40),
  ('coffreur',      'نجّار قوالب',   'Coffreur',         50),
  ('etancheur',     'مختصّ إحكام',   'Étancheur',        60),
  ('platrier',      'جبّاس',         'Plâtrier',         70),
  ('electricien',   'كهربائي',       'Électricien',      80),
  ('plombier',      'سبّاك',         'Plombier',         90),
  ('menuisier',     'نجّار',         'Menuisier',        100),
  ('carreleur',     'مبلّط',         'Carreleur',        110),
  ('peintre',       'دهّان',         'Peintre',          120)
on conflict (code) do nothing;

-- ── الصلاحيات الجديدة ───────────────────────────────────────
insert into permissions (code, module, label_ar, label_fr) values
  ('projects.read',      'projects',  'الاطّلاع على المشاريع',                    'Consulter les projets'),
  ('projects.manage',    'projects',  'إنشاء المشاريع وإدارة اللوطات',            'Créer les projets et gérer les lots'),
  ('estimates.read',     'estimates', 'الاطّلاع على الديفيات ومبالغها',           'Consulter les devis et leurs montants'),
  ('estimates.manage',   'estimates', 'تحضير الديفي: الكمّيات والأسعار',          'Préparer les devis : quantités et prix'),
  ('estimates.validate', 'estimates', 'المصادقة على الديفي أو رفضه',              'Valider ou refuser un devis'),
  ('rates.manage',       'estimates', 'إدارة تعريفات اليد العاملة والمعدّات',     'Gérer les tarifs de main-d’œuvre et d’équipement')
on conflict (code) do nothing;

insert into role_permissions (role_id, permission_code)
select r.id, p.code
from (values
  ('super_admin', 'projects.read'), ('super_admin', 'projects.manage'),
  ('super_admin', 'estimates.read'), ('super_admin', 'estimates.manage'), ('super_admin', 'estimates.validate'),
  ('super_admin', 'rates.manage'),

  ('admin', 'projects.read'), ('admin', 'projects.manage'),
  ('admin', 'estimates.read'), ('admin', 'estimates.manage'), ('admin', 'estimates.validate'),
  ('admin', 'rates.manage'),

  ('resp_financier', 'projects.read'), ('resp_financier', 'estimates.read'),

  ('resp_technique', 'projects.read'), ('resp_technique', 'projects.manage'),
  ('resp_technique', 'estimates.read'), ('resp_technique', 'estimates.manage'), ('resp_technique', 'estimates.validate'),
  ('resp_technique', 'rates.manage'),

  ('ingenieur', 'projects.read'), ('ingenieur', 'estimates.read'), ('ingenieur', 'estimates.manage'),

  ('resp_achats', 'projects.read'), ('resp_achats', 'estimates.read'),

  ('agent_commercial', 'projects.read')
) as m (role_code, permission_code)
join roles r on r.code = m.role_code
join permissions p on p.code = m.permission_code
on conflict do nothing;

-- ── مغلق على المفتاح العمومي، مفتوح للخادم ──────────────────
alter table finishing_levels enable row level security;
alter table project_types enable row level security;
alter table work_categories enable row level security;
alter table labor_categories enable row level security;
alter table labor_rates enable row level security;
alter table equipment_rates enable row level security;
alter table projects enable row level security;
alter table cost_estimates enable row level security;
alter table estimate_versions enable row level security;
alter table estimate_items enable row level security;
alter table estimate_item_materials enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
