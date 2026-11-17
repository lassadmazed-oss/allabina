-- ============================================================
-- المرحلة 3 — التصرّف الإداري (الشطر 1)
-- متابعة المشروع · الميزانيات · الشراءات · المصاريف الحقيقية
-- كرّاس الشروط V1 — §7 · §8 · §11.4
-- ============================================================
-- القواعد المحروسة هنا:
-- 1. المال لا يُمحى: دفعٌ أو مصروف يُلغى بسببٍ مكتوب، ولا يُحذف ولا يُعدَّل مبلغه.
-- 2. الميزانية الأصلية لا تتبدّل؛ كلّ تحيين سطرٌ في سجلّ التحيينات بسببه.
-- 3. طلبية أُرسلت لا تُعدَّل سطورها؛ والاستلام والفاتورة يُضافان ولا يُعدَّلان.
-- 4. كلّ المبالغ هنا بالأداء (TTC): ما يخرج فعلاً من الصندوق.
-- ============================================================

-- ── المشروع: الأرض والرزنامة (§7.1) ─────────────────────────
alter table projects
  add column land_reference text,
  add column planned_start date,
  add column planned_end date,
  add constraint projects_calendar check (planned_start is null or planned_end is null or planned_end >= planned_start);

-- ── مراحل المتابعة (§7.2) ───────────────────────────────────
create table project_phases (
  code text primary key,
  name_ar text not null,
  name_fr text not null,
  sort smallint not null default 0
);

create table project_phase_progress (
  project_id uuid not null references projects (id) on delete cascade,
  phase_code text not null references project_phases (code),
  planned_date date,
  actual_date date,
  responsible_id uuid references users (id),
  progress smallint not null default 0 check (progress between 0 and 100),
  note text,
  updated_by uuid references users (id),
  updated_at timestamptz not null default now(),
  primary key (project_id, phase_code)
);

-- ── الميزانية (§7.3): سطر لكلّ لوط، وسطر «عامّ» بلا لوط ─────
create table project_budgets (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects (id) on delete restrict,
  -- null = عامّ: المصاريف غير المباشرة والاحتياطي وما لا يُنسب للوط
  work_category_id uuid references work_categories (id) on delete restrict,
  initial_amount numeric(16, 3) not null check (initial_amount >= 0),
  current_amount numeric(16, 3) not null check (current_amount >= 0),
  source_version_id uuid references estimate_versions (id),
  created_by uuid references users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index project_budgets_one on project_budgets
  (project_id, coalesce(work_category_id, '00000000-0000-0000-0000-000000000000'::uuid));

create table project_budget_revisions (
  id bigint generated always as identity primary key,
  budget_id uuid not null references project_budgets (id) on delete restrict,
  previous_amount numeric(16, 3) not null,
  new_amount numeric(16, 3) not null check (new_amount >= 0),
  reason text not null check (length(trim(reason)) >= 3),
  created_by uuid references users (id),
  created_at timestamptz not null default now()
);
create index project_budget_revisions_budget_idx on project_budget_revisions (budget_id, created_at desc);

create function project_budgets_guard() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'project_budgets: no delete — a budget line is kept';
  end if;
  if new.initial_amount is distinct from old.initial_amount
     or new.project_id is distinct from old.project_id
     or new.work_category_id is distinct from old.work_category_id then
    raise exception 'project_budgets: the initial budget is immutable — revise the current amount';
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger project_budgets_guard_trg before update or delete on project_budgets
  for each row execute function project_budgets_guard();

-- سجلٌّ يُكتب ولا يُعدَّل: تحيينات الميزانية، الاستلامات، الفواتير
create function append_only_guard() returns trigger
language plpgsql as $$
begin
  raise exception '%: append-only — no update, no delete', tg_table_name;
end $$;
create trigger project_budget_revisions_guard_trg before update or delete on project_budget_revisions
  for each row execute function append_only_guard();

-- ── الميزانية الأصلية من ديفي مصادَق عليه ───────────────────
-- لكلّ لوط مجموع بنوده؛ والسطر العامّ = المصاريف غير المباشرة + الاحتياطي.
-- ديفي بلا أداء يُحوَّل بنسبة أدائه: الميزانية بالأداء دائماً.
create function adopt_project_budget(p_project uuid, p_version uuid, p_actor uuid) returns int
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

-- ── تحيين سطر ميزانية: بسببٍ يُسجَّل. لوطٌ بلا سطر يُفتح له سطر أصله صفر. ──
create function revise_project_budget(p_project uuid, p_lot uuid, p_amount numeric, p_reason text, p_actor uuid)
returns uuid
language plpgsql as $$
declare
  b project_budgets;
begin
  if p_amount is null or p_amount < 0 then
    raise exception 'invalid amount';
  end if;
  if p_reason is null or length(trim(p_reason)) < 3 then
    raise exception 'a revision needs a reason';
  end if;

  select * into b from project_budgets
  where project_id = p_project and work_category_id is not distinct from p_lot
  for update;
  if not found then
    insert into project_budgets (project_id, work_category_id, initial_amount, current_amount, created_by)
    values (p_project, p_lot, 0, 0, p_actor)
    returning * into b;
  end if;

  if b.current_amount = p_amount then
    return b.id;
  end if;
  insert into project_budget_revisions (budget_id, previous_amount, new_amount, reason, created_by)
  values (b.id, b.current_amount, p_amount, trim(p_reason), p_actor);
  update project_budgets set current_amount = p_amount where id = b.id;
  return b.id;
end $$;

-- ── مطالب الشراء (§8.1) ─────────────────────────────────────
create type purchase_request_status as enum ('draft', 'submitted', 'validated', 'refused', 'ordered', 'cancelled');
create sequence purchase_request_ref_seq;

create table purchase_requests (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default 'DA-' || lpad(nextval('purchase_request_ref_seq')::text, 5, '0'),
  project_id uuid not null references projects (id) on delete restrict,
  work_category_id uuid references work_categories (id) on delete restrict,
  needed_by date,
  reason text not null check (length(trim(reason)) >= 3),
  status purchase_request_status not null default 'draft',
  -- الكلفة التقديرية بالأسعار المرجعية يوم الإرسال — لفحص الميزانية (§8.2)
  estimated_amount numeric(16, 3),
  created_by uuid references users (id),
  created_at timestamptz not null default now(),
  submitted_at timestamptz,
  decided_by uuid references users (id),
  decided_at timestamptz,
  decision_note text
);
create index purchase_requests_project_idx on purchase_requests (project_id, created_at desc);
create index purchase_requests_status_idx on purchase_requests (status);

create table purchase_request_items (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references purchase_requests (id) on delete cascade,
  material_id uuid not null references materials (id) on delete restrict,
  unit_code text not null references material_units (code),
  quantity numeric(14, 3) not null check (quantity > 0),
  note text,
  created_at timestamptz not null default now()
);
create index purchase_request_items_request_idx on purchase_request_items (request_id);

-- «Fournisseurs consultés»
create table purchase_request_suppliers (
  request_id uuid not null references purchase_requests (id) on delete cascade,
  supplier_id uuid not null references suppliers (id) on delete restrict,
  primary key (request_id, supplier_id)
);

-- سطور المطلب ومزوّدوه تُكتب في المسودّة فقط
create function purchase_request_lines_guard() returns trigger
language plpgsql as $$
declare
  v_request uuid;
  v_status purchase_request_status;
begin
  if tg_op = 'DELETE' then
    v_request := old.request_id;
  else
    v_request := new.request_id;
  end if;
  select status into v_status from purchase_requests where id = v_request;
  if v_status is not null and v_status <> 'draft' then
    raise exception 'purchase request is locked — only a draft is edited';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end $$;
create trigger purchase_request_items_guard_trg before insert or update or delete on purchase_request_items
  for each row execute function purchase_request_lines_guard();
create trigger purchase_request_suppliers_guard_trg before insert or update or delete on purchase_request_suppliers
  for each row execute function purchase_request_lines_guard();

-- ── الطلبيات (bons de commande) ─────────────────────────────
create type purchase_order_status as enum ('draft', 'sent', 'partially_received', 'received', 'cancelled');
create sequence purchase_order_ref_seq;

create table purchase_orders (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default 'BC-' || lpad(nextval('purchase_order_ref_seq')::text, 5, '0'),
  request_id uuid unique references purchase_requests (id) on delete restrict,
  project_id uuid not null references projects (id) on delete restrict,
  work_category_id uuid references work_categories (id) on delete restrict,
  supplier_id uuid not null references suppliers (id) on delete restrict,
  tax_mode tax_mode not null default 'TTC',
  vat_rate numeric(5, 2) not null default 19 check (vat_rate between 0 and 100),
  currency char(3) not null default 'TND',
  expected_date date,
  payment_terms text,
  notes text,
  status purchase_order_status not null default 'draft',
  created_by uuid references users (id),
  created_at timestamptz not null default now(),
  sent_by uuid references users (id),
  sent_at timestamptz
);
create index purchase_orders_project_idx on purchase_orders (project_id, created_at desc);
create index purchase_orders_supplier_idx on purchase_orders (supplier_id);

create table purchase_order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references purchase_orders (id) on delete cascade,
  material_id uuid not null references materials (id) on delete restrict,
  unit_code text not null references material_units (code),
  quantity numeric(14, 3) not null check (quantity > 0),
  unit_price numeric(14, 3) not null default 0 check (unit_price >= 0),
  -- من أين جاء السعر: عرض المزوّد المصادَق عليه، أو كُتب باليد
  price_ref_id uuid references material_prices (id),
  created_at timestamptz not null default now()
);
create index purchase_order_items_order_idx on purchase_order_items (order_id);

create function purchase_order_items_guard() returns trigger
language plpgsql as $$
declare
  v_order uuid;
  v_status purchase_order_status;
begin
  if tg_op = 'DELETE' then
    v_order := old.order_id;
  else
    v_order := new.order_id;
  end if;
  select status into v_status from purchase_orders where id = v_order;
  if v_status is not null and v_status <> 'draft' then
    raise exception 'purchase order is locked — a sent order is not edited';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end $$;
create trigger purchase_order_items_guard_trg before insert or update or delete on purchase_order_items
  for each row execute function purchase_order_items_guard();

-- مجموع طلبية: الكمّية × السعر لكلّ سطر (مقرَّبة للملّيم)، ثمّ الأداء
create function purchase_order_totals(p_order uuid)
returns table (total_ht numeric, total_ttc numeric)
language sql stable as $$
  select
    case when o.tax_mode = 'HT' then s.lines else round(s.lines / (1 + o.vat_rate / 100), 3) end,
    case when o.tax_mode = 'HT' then s.lines + round(s.lines * o.vat_rate / 100, 3) else s.lines end
  from purchase_orders o
  cross join lateral (
    select coalesce(sum(round(i.quantity * i.unit_price, 3)), 0) as lines
    from purchase_order_items i where i.order_id = o.id
  ) s
  where o.id = p_order
$$;

-- ── الاستلام (bons de réception / livraison) ────────────────
create sequence delivery_ref_seq;

create table deliveries (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default 'BR-' || lpad(nextval('delivery_ref_seq')::text, 5, '0'),
  order_id uuid not null references purchase_orders (id) on delete restrict,
  received_on date not null default current_date,
  -- رقم وصل التسليم عند المزوّد
  delivery_note_no text,
  note text,
  received_by uuid references users (id),
  created_at timestamptz not null default now()
);
create index deliveries_order_idx on deliveries (order_id);

create table delivery_items (
  id uuid primary key default gen_random_uuid(),
  delivery_id uuid not null references deliveries (id) on delete restrict,
  order_item_id uuid not null references purchase_order_items (id) on delete restrict,
  quantity numeric(14, 3) not null check (quantity > 0)
);
create index delivery_items_item_idx on delivery_items (order_item_id);

-- ── الفواتير ────────────────────────────────────────────────
create table invoices (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references purchase_orders (id) on delete restrict,
  supplier_invoice_no text not null check (length(trim(supplier_invoice_no)) >= 1),
  invoice_date date not null,
  due_date date,
  amount_ht numeric(16, 3) check (amount_ht is null or amount_ht >= 0),
  amount_ttc numeric(16, 3) not null check (amount_ttc > 0),
  currency char(3) not null default 'TND',
  note text,
  created_by uuid references users (id),
  created_at timestamptz not null default now(),
  unique (order_id, supplier_invoice_no)
);
create index invoices_order_idx on invoices (order_id);

create table invoice_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references invoices (id) on delete restrict,
  order_item_id uuid not null references purchase_order_items (id) on delete restrict,
  quantity numeric(14, 3) not null check (quantity > 0)
);
create index invoice_items_item_idx on invoice_items (order_item_id);

create trigger deliveries_guard_trg before update or delete on deliveries
  for each row execute function append_only_guard();
create trigger delivery_items_guard_trg before update or delete on delivery_items
  for each row execute function append_only_guard();
create trigger invoices_guard_trg before update or delete on invoices
  for each row execute function append_only_guard();
create trigger invoice_items_guard_trg before update or delete on invoice_items
  for each row execute function append_only_guard();

-- ── الدفوعات والمصاريف الحقيقية ─────────────────────────────
create table payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references invoices (id) on delete restrict,
  paid_on date not null,
  amount numeric(16, 3) not null check (amount > 0),
  currency char(3) not null default 'TND',
  method text not null check (method in ('virement', 'cheque', 'especes', 'traite', 'autre')),
  reference text,
  note text,
  created_by uuid references users (id),
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  cancelled_by uuid references users (id),
  cancel_reason text
);
create index payments_invoice_idx on payments (invoice_id);

-- «Dépenses réelles»: الدفتر الوحيد لما خرج فعلاً. كلّ دفعة فاتورة تُدرج
-- هنا آلياً (payment_id)، والمصروف المباشر (أجور، رخص…) يُكتب هنا رأساً.
create sequence expense_ref_seq;

create table actual_expenses (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default 'DEP-' || lpad(nextval('expense_ref_seq')::text, 5, '0'),
  project_id uuid not null references projects (id) on delete restrict,
  work_category_id uuid references work_categories (id) on delete restrict,
  kind text not null check (kind in ('materials', 'labor', 'equipment', 'transport', 'services', 'fees', 'other')),
  label text not null check (length(trim(label)) >= 2),
  amount numeric(16, 3) not null check (amount > 0),
  currency char(3) not null default 'TND',
  expense_date date not null,
  supplier_id uuid references suppliers (id) on delete restrict,
  payee text,
  -- مرجع الوثيقة المثبِتة: رقم وصل، فاتورة، كشف…
  source text,
  payment_id uuid unique references payments (id) on delete restrict,
  note text,
  created_by uuid references users (id),
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  cancelled_by uuid references users (id),
  cancel_reason text
);
create index actual_expenses_project_idx on actual_expenses (project_id, expense_date desc);

-- المال لا يُمحى ولا يُعدَّل: يُلغى بسبب، مرّة واحدة
create function money_guard() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    raise exception '%: no delete — cancel it with a reason', tg_table_name;
  end if;
  if old.cancelled_at is not null then
    raise exception '%: already cancelled', tg_table_name;
  end if;
  if new.cancelled_at is null or new.cancel_reason is null or length(trim(new.cancel_reason)) < 3 then
    raise exception '%: immutable — only a cancellation with a reason is allowed', tg_table_name;
  end if;
  if (to_jsonb(new) - 'cancelled_at' - 'cancelled_by' - 'cancel_reason')
     is distinct from (to_jsonb(old) - 'cancelled_at' - 'cancelled_by' - 'cancel_reason') then
    raise exception '%: immutable — only a cancellation with a reason is allowed', tg_table_name;
  end if;
  return new;
end $$;
create trigger payments_guard_trg before update or delete on payments
  for each row execute function money_guard();
create trigger actual_expenses_guard_trg before update or delete on actual_expenses
  for each row execute function money_guard();

-- ── وثائق المشروع وعملياته (§8.3) ───────────────────────────
create table project_documents (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects (id) on delete restrict,
  kind text not null check (kind in ('plan', 'devis_fournisseur', 'bon_commande', 'bon_livraison', 'facture', 'justificatif_paiement', 'autre')),
  request_id uuid references purchase_requests (id) on delete restrict,
  order_id uuid references purchase_orders (id) on delete restrict,
  expense_id uuid references actual_expenses (id) on delete restrict,
  title text not null check (length(trim(title)) >= 1),
  storage_path text not null unique,
  mime text not null,
  size_bytes int not null check (size_bytes > 0),
  uploaded_by uuid references users (id),
  created_at timestamptz not null default now()
);
create index project_documents_project_idx on project_documents (project_id, created_at desc);
create trigger project_documents_guard_trg before update or delete on project_documents
  for each row execute function append_only_guard();

-- ── طلبية من مطلب مصادَق عليه ───────────────────────────────
-- سطورها سطور المطلب؛ السعر عرضُ هذا المزوّد المصادَق عليه إن وُجد بنفس
-- الوحدة، وإلّا صفر يُكتب باليد قبل الإرسال.
create function create_purchase_order(p_request uuid, p_supplier uuid, p_actor uuid) returns uuid
language plpgsql as $$
declare
  r purchase_requests;
  s suppliers;
  v_order uuid;
begin
  select * into r from purchase_requests where id = p_request for update;
  if not found then
    raise exception 'request not found';
  end if;
  if r.status <> 'validated' then
    raise exception 'only a validated request becomes an order';
  end if;
  select * into s from suppliers where id = p_supplier;
  if not found or s.status <> 'active' then
    raise exception 'supplier is not active';
  end if;

  insert into purchase_orders (request_id, project_id, work_category_id, supplier_id, expected_date, payment_terms, created_by)
  values (p_request, r.project_id, r.work_category_id, p_supplier, r.needed_by, s.payment_terms, p_actor)
  returning id into v_order;

  insert into purchase_order_items (order_id, material_id, unit_code, quantity, unit_price, price_ref_id)
  select v_order, i.material_id, i.unit_code, i.quantity, coalesce(o.amount, 0), o.id
  from purchase_request_items i
  left join lateral (
    select p.id, p.amount
    from material_prices p
    where p.supplier_id = p_supplier and p.material_id = i.material_id
      and p.price_type = 'fournisseur' and p.status = 'validated'
      and p.unit_code = i.unit_code and p.tax_mode = 'TTC'
    order by p.proposed_at desc
    limit 1
  ) o on true
  where i.request_id = p_request
  order by i.created_at;

  update purchase_requests set status = 'ordered' where id = p_request;
  return v_order;
end $$;

-- ── استلام: كمّيات لكلّ سطر، وحالة الطلبية تتبع ─────────────
-- p_lines: [{"item": uuid, "quantity": number}, …]
create function record_delivery(
  p_order uuid, p_received_on date, p_note_no text, p_note text, p_lines jsonb, p_actor uuid
) returns uuid
language plpgsql as $$
declare
  o purchase_orders;
  v_delivery uuid;
  l record;
  v_ordered numeric;
  v_received numeric;
  v_any boolean := false;
begin
  select * into o from purchase_orders where id = p_order for update;
  if not found then
    raise exception 'order not found';
  end if;
  if o.status not in ('sent', 'partially_received') then
    raise exception 'order is not awaiting delivery';
  end if;

  insert into deliveries (order_id, received_on, delivery_note_no, note, received_by)
  values (p_order, coalesce(p_received_on, current_date), p_note_no, p_note, p_actor)
  returning id into v_delivery;

  for l in select (x->>'item')::uuid as item, (x->>'quantity')::numeric as quantity from jsonb_array_elements(p_lines) x loop
    if l.quantity is null or l.quantity <= 0 then
      continue;
    end if;
    select quantity into v_ordered from purchase_order_items where id = l.item and order_id = p_order;
    if not found then
      raise exception 'line does not belong to this order';
    end if;
    select coalesce(sum(quantity), 0) into v_received from delivery_items where order_item_id = l.item;
    if v_received + l.quantity > v_ordered then
      raise exception 'received quantity exceeds the ordered quantity';
    end if;
    insert into delivery_items (delivery_id, order_item_id, quantity) values (v_delivery, l.item, l.quantity);
    v_any := true;
  end loop;

  if not v_any then
    raise exception 'delivery is empty';
  end if;

  update purchase_orders
     set status = case
       when not exists (
         select 1 from purchase_order_items i
         where i.order_id = p_order
           and i.quantity > (select coalesce(sum(d.quantity), 0) from delivery_items d where d.order_item_id = i.id)
       ) then 'received'::purchase_order_status
       else 'partially_received'::purchase_order_status
     end
   where id = p_order;
  return v_delivery;
end $$;

-- ── فاتورة: مبلغها وكمّياتها المفوترة ───────────────────────
create function record_invoice(
  p_order uuid, p_no text, p_date date, p_due date, p_amount_ht numeric, p_amount_ttc numeric,
  p_note text, p_lines jsonb, p_actor uuid
) returns uuid
language plpgsql as $$
declare
  o purchase_orders;
  v_invoice uuid;
  l record;
  v_ordered numeric;
  v_invoiced numeric;
begin
  select * into o from purchase_orders where id = p_order for update;
  if not found then
    raise exception 'order not found';
  end if;
  if o.status in ('draft', 'cancelled') then
    raise exception 'order is not invoiceable';
  end if;

  insert into invoices (order_id, supplier_invoice_no, invoice_date, due_date, amount_ht, amount_ttc, note, created_by)
  values (p_order, trim(p_no), p_date, p_due, p_amount_ht, p_amount_ttc, p_note, p_actor)
  returning id into v_invoice;

  for l in select (x->>'item')::uuid as item, (x->>'quantity')::numeric as quantity from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) x loop
    if l.quantity is null or l.quantity <= 0 then
      continue;
    end if;
    select quantity into v_ordered from purchase_order_items where id = l.item and order_id = p_order;
    if not found then
      raise exception 'line does not belong to this order';
    end if;
    select coalesce(sum(quantity), 0) into v_invoiced from invoice_items where order_item_id = l.item;
    if v_invoiced + l.quantity > v_ordered then
      raise exception 'invoiced quantity exceeds the ordered quantity';
    end if;
    insert into invoice_items (invoice_id, order_item_id, quantity) values (v_invoice, l.item, l.quantity);
  end loop;
  return v_invoice;
end $$;

-- ── دفعة على فاتورة: تُدرج آلياً في دفتر المصاريف الحقيقية ──
create function record_payment(
  p_invoice uuid, p_paid_on date, p_amount numeric, p_method text, p_reference text, p_note text, p_actor uuid
) returns uuid
language plpgsql as $$
declare
  inv invoices;
  o purchase_orders;
  v_paid numeric;
  v_payment uuid;
  v_supplier text;
begin
  select * into inv from invoices where id = p_invoice for update;
  if not found then
    raise exception 'invoice not found';
  end if;
  select coalesce(sum(amount), 0) into v_paid from payments where invoice_id = p_invoice and cancelled_at is null;
  if v_paid + p_amount > inv.amount_ttc then
    raise exception 'payment exceeds the invoice amount';
  end if;
  select * into o from purchase_orders where id = inv.order_id;
  select company_name into v_supplier from suppliers where id = o.supplier_id;

  insert into payments (invoice_id, paid_on, amount, method, reference, note, created_by)
  values (p_invoice, p_paid_on, p_amount, p_method, p_reference, p_note, p_actor)
  returning id into v_payment;

  insert into actual_expenses (
    project_id, work_category_id, kind, label, amount, expense_date, supplier_id, payee, source, payment_id, created_by
  ) values (
    o.project_id, o.work_category_id, 'materials',
    o.ref || ' · ' || inv.supplier_invoice_no, p_amount, p_paid_on, o.supplier_id, v_supplier,
    inv.supplier_invoice_no, v_payment, p_actor
  );
  return v_payment;
end $$;

-- إلغاء دفعة يلغي سطرها في دفتر المصاريف معها
create function cancel_payment(p_payment uuid, p_reason text, p_actor uuid) returns void
language plpgsql as $$
begin
  if p_reason is null or length(trim(p_reason)) < 3 then
    raise exception 'a cancellation needs a reason';
  end if;
  update payments set cancelled_at = now(), cancelled_by = p_actor, cancel_reason = trim(p_reason)
   where id = p_payment and cancelled_at is null;
  if not found then
    raise exception 'payment not found or already cancelled';
  end if;
  update actual_expenses set cancelled_at = now(), cancelled_by = p_actor, cancel_reason = trim(p_reason)
   where payment_id = p_payment and cancelled_at is null;
end $$;

-- ── نظرات القراءة ───────────────────────────────────────────
-- الملتزَم به = الطلبيات المرسَلة (بالأداء) + المصاريف المباشرة.
-- المدفوع = كلّ ما في دفتر المصاريف الحقيقية غير الملغى.
create view project_budget_overview
with (security_invoker = true) as
with keys as (
  select project_id, work_category_id from project_budgets
  union
  select project_id, work_category_id from purchase_orders where status in ('sent', 'partially_received', 'received')
  union
  select project_id, work_category_id from actual_expenses where cancelled_at is null
)
select
  k.project_id, k.work_category_id,
  b.id as budget_id,
  coalesce(b.initial_amount, 0) as initial_amount,
  coalesce(b.current_amount, 0) as current_amount,
  coalesce(po.amount, 0) + coalesce(dx.amount, 0) as committed,
  coalesce(px.amount, 0) as paid
from keys k
left join project_budgets b
  on b.project_id = k.project_id and b.work_category_id is not distinct from k.work_category_id
left join lateral (
  select sum(t.total_ttc) as amount
  from purchase_orders o
  cross join lateral purchase_order_totals(o.id) t
  where o.project_id = k.project_id and o.work_category_id is not distinct from k.work_category_id
    and o.status in ('sent', 'partially_received', 'received')
) po on true
left join lateral (
  select sum(e.amount) as amount
  from actual_expenses e
  where e.project_id = k.project_id and e.work_category_id is not distinct from k.work_category_id
    and e.cancelled_at is null and e.payment_id is null
) dx on true
left join lateral (
  select sum(e.amount) as amount
  from actual_expenses e
  where e.project_id = k.project_id and e.work_category_id is not distinct from k.work_category_id
    and e.cancelled_at is null
) px on true;

create view purchase_order_overview
with (security_invoker = true) as
select
  o.id, o.ref, o.request_id, o.project_id, o.work_category_id, o.supplier_id, o.status,
  o.tax_mode, o.vat_rate, o.expected_date, o.created_at, o.sent_at,
  s.company_name as supplier_name,
  p.ref as project_ref, p.name as project_name,
  t.total_ht, t.total_ttc,
  coalesce(inv.amount, 0) as invoiced_ttc,
  coalesce(pay.amount, 0) as paid
from purchase_orders o
join suppliers s on s.id = o.supplier_id
join projects p on p.id = o.project_id
cross join lateral purchase_order_totals(o.id) t
left join lateral (select sum(i.amount_ttc) as amount from invoices i where i.order_id = o.id) inv on true
left join lateral (
  select sum(pm.amount) as amount
  from payments pm join invoices i on i.id = pm.invoice_id
  where i.order_id = o.id and pm.cancelled_at is null
) pay on true;

-- ── البيانات المرجعية والصلاحيات ────────────────────────────
insert into project_phases (code, name_ar, name_fr, sort) values
  ('etudes',        'الدراسات',        'Études',        1),
  ('autorisations', 'الرخص',           'Autorisations', 2),
  ('preparation',   'التحضير',         'Préparation',   3),
  ('fondations',    'الأساسات',        'Fondations',    4),
  ('gros-oeuvre',   'الأشغال الكبرى',  'Gros œuvre',    5),
  ('second-oeuvre', 'الأشغال الثانوية','Second œuvre',  6),
  ('finitions',     'التشطيبات',       'Finitions',     7),
  ('reception',     'الاستلام',        'Réception',     8)
on conflict (code) do nothing;

insert into permissions (code, module, label_ar, label_fr) values
  ('budgets.read',       'budgets',   'الاطّلاع على الميزانيات والمصاريف',          'Consulter les budgets et les dépenses'),
  ('budgets.manage',     'budgets',   'اعتماد الميزانية وتحيينها',                  'Adopter et actualiser les budgets'),
  ('purchases.read',     'purchases', 'الاطّلاع على مطالب الشراء والطلبيات',        'Consulter les demandes d’achat et les commandes'),
  ('purchases.manage',   'purchases', 'إعداد مطالب الشراء والطلبيات والاستلام',     'Préparer demandes d’achat, commandes et réceptions'),
  ('purchases.validate', 'purchases', 'المصادقة على مطالب الشراء',                  'Valider les demandes d’achat'),
  ('expenses.manage',    'budgets',   'تسجيل الفواتير والدفوعات والمصاريف',         'Enregistrer factures, paiements et dépenses')
on conflict (code) do nothing;

insert into role_permissions (role_id, permission_code)
select r.id, p.code
from (values
  ('super_admin', 'budgets.read'), ('super_admin', 'budgets.manage'),
  ('super_admin', 'purchases.read'), ('super_admin', 'purchases.manage'), ('super_admin', 'purchases.validate'),
  ('super_admin', 'expenses.manage'),

  ('admin', 'budgets.read'), ('admin', 'budgets.manage'),
  ('admin', 'purchases.read'), ('admin', 'purchases.manage'), ('admin', 'purchases.validate'),
  ('admin', 'expenses.manage'),

  ('resp_financier', 'budgets.read'), ('resp_financier', 'budgets.manage'),
  ('resp_financier', 'purchases.read'), ('resp_financier', 'purchases.validate'),
  ('resp_financier', 'expenses.manage'),

  ('resp_technique', 'budgets.read'), ('resp_technique', 'purchases.read'), ('resp_technique', 'purchases.manage'),

  ('ingenieur', 'budgets.read'), ('ingenieur', 'purchases.read'), ('ingenieur', 'purchases.manage'),

  ('resp_achats', 'budgets.read'), ('resp_achats', 'purchases.read'), ('resp_achats', 'purchases.manage')
) as m (role_code, permission_code)
join roles r on r.code = m.role_code
join permissions p on p.code = m.permission_code
on conflict do nothing;

-- ── مغلق على المفتاح العمومي، مفتوح للخادم ──────────────────
alter table project_phases enable row level security;
alter table project_phase_progress enable row level security;
alter table project_budgets enable row level security;
alter table project_budget_revisions enable row level security;
alter table purchase_requests enable row level security;
alter table purchase_request_items enable row level security;
alter table purchase_request_suppliers enable row level security;
alter table purchase_orders enable row level security;
alter table purchase_order_items enable row level security;
alter table deliveries enable row level security;
alter table delivery_items enable row level security;
alter table invoices enable row level security;
alter table invoice_items enable row level security;
alter table payments enable row level security;
alter table actual_expenses enable row level security;
alter table project_documents enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
