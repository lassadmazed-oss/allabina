-- ============================================================
-- المرحلة 4 — الشطر 2: المزوّد يجيب عن طلبات الأسعار
-- كرّاس الشروط V1 — §2.3 · §4.2 · §4.3 · §8.2 · §12.3
-- ============================================================
-- «Réception des demandes de prix · Transmission de devis · Suivi des
-- commandes · Historique des offres commerciales».
--
-- 1. طلب السعر هو مطلب الشراء نفسه، يراه المزوّد المستشار فيه بعد إرساله —
--    لا قبله. يرى الموادّ والكمّيات وولاية التسليم؛ لا اسم المشروع، ولا
--    الميزانية، ولا من استُشير غيره، ولا عرض غيره (§10.3).
-- 2. عرضٌ واحد لكلّ مزوّد على كلّ مطلب، يعدّله ما دام المطلب مفتوحاً.
--    أسعاره **بالأداء وشاملة التسليم** في ولاية المشروع: هكذا تُقارَن العروض
--    على رقم واحد، والطلبية والميزانية بالأداء أصلاً.
-- 3. الطلبية تأخذ أسعار العرض. المزوّد المختار يُبلَّغ، والباقون يُبلَّغون
--    أنّ عرضهم لم يُختر. «Le prix le plus bas ne doit pas automatiquement
--    être considéré comme la meilleure offre» (§4.3): لا اختيار آلي.
-- ============================================================

create type supplier_quote_status as enum ('submitted', 'accepted', 'declined');
create sequence supplier_quote_ref_seq;

create table supplier_quotes (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default 'OF-' || lpad(nextval('supplier_quote_ref_seq')::text, 5, '0'),
  request_id uuid not null references purchase_requests (id) on delete restrict,
  supplier_id uuid not null references suppliers (id) on delete restrict,
  -- أجل التسليم بالأيّام من تاريخ الطلبية
  delivery_days smallint check (delivery_days is null or delivery_days between 0 and 365),
  valid_until date,
  payment_terms text,
  note text,
  status supplier_quote_status not null default 'submitted',
  submitted_by uuid references users (id),
  submitted_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  decided_at timestamptz,
  unique (request_id, supplier_id)
);
create index supplier_quotes_supplier_idx on supplier_quotes (supplier_id, submitted_at desc);

create table supplier_quote_items (
  id uuid primary key default gen_random_uuid(),
  quote_id uuid not null references supplier_quotes (id) on delete cascade,
  request_item_id uuid not null references purchase_request_items (id) on delete cascade,
  -- بالأداء، شاملاً التسليم
  unit_price numeric(14, 3) not null check (unit_price > 0),
  unique (quote_id, request_item_id)
);

-- ── الإشعارات: للمزوّد أيضاً ────────────────────────────────
alter table notifications drop constraint notifications_kind_check;
alter table notifications add constraint notifications_kind_check
  check (kind in ('request_status', 'account', 'details_request', 'rfq', 'quote_accepted', 'quote_declined', 'order_sent'));

-- ── المزوّد يرسل عرضه (أو يعدّله) ───────────────────────────
-- p_lines: [{"item": uuid, "price": number}, …] — سطرٌ بلا سعر = مادّة لا يعرضها
create function submit_supplier_quote(
  p_request uuid, p_supplier uuid, p_delivery_days smallint, p_valid_until date,
  p_payment_terms text, p_note text, p_lines jsonb, p_actor uuid
) returns uuid
language plpgsql as $$
declare
  r purchase_requests;
  s suppliers;
  q supplier_quotes;
  v_quote uuid;
  v_count int;
begin
  select * into r from purchase_requests where id = p_request for update;
  if not found then
    raise exception 'request not found';
  end if;
  -- المستشار وحده يعرض؛ وغير المستشار «غير موجود» عنده
  if not exists (select 1 from purchase_request_suppliers where request_id = p_request and supplier_id = p_supplier) then
    raise exception 'request not found';
  end if;
  if r.status not in ('submitted', 'validated') then
    raise exception 'request is closed';
  end if;
  select * into s from suppliers where id = p_supplier;
  if not found or s.status <> 'active' then
    raise exception 'supplier is not active';
  end if;

  select * into q from supplier_quotes where request_id = p_request and supplier_id = p_supplier for update;
  if found then
    if q.status <> 'submitted' then
      raise exception 'quote is decided';
    end if;
    update supplier_quotes
       set delivery_days = p_delivery_days, valid_until = p_valid_until,
           payment_terms = nullif(trim(coalesce(p_payment_terms, '')), ''),
           note = nullif(trim(coalesce(p_note, '')), ''),
           submitted_by = p_actor, updated_at = now()
     where id = q.id;
    v_quote := q.id;
    delete from supplier_quote_items where quote_id = v_quote;
  else
    insert into supplier_quotes (request_id, supplier_id, delivery_days, valid_until, payment_terms, note, submitted_by)
    values (p_request, p_supplier, p_delivery_days, p_valid_until,
            nullif(trim(coalesce(p_payment_terms, '')), ''), nullif(trim(coalesce(p_note, '')), ''), p_actor)
    returning id into v_quote;
  end if;

  -- سطور المطلب نفسه فقط: سطرٌ من مطلب آخر يُهمَل
  insert into supplier_quote_items (quote_id, request_item_id, unit_price)
  select v_quote, i.id, (x->>'price')::numeric
  from jsonb_array_elements(p_lines) x
  join purchase_request_items i on i.id = (x->>'item')::uuid and i.request_id = p_request
  where (x->>'price')::numeric > 0;

  get diagnostics v_count = row_count;
  if v_count = 0 then
    raise exception 'quote is empty';
  end if;
  return v_quote;
end $$;

-- ── الطلبية تأخذ أسعار عرض المزوّد المختار ──────────────────
create or replace function create_purchase_order(p_request uuid, p_supplier uuid, p_actor uuid) returns uuid
language plpgsql as $$
declare
  r purchase_requests;
  s suppliers;
  q supplier_quotes;
  v_order uuid;
  v_user uuid;
  v_ref text;
  o record;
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

  -- عرضه على هذا المطلب، إن أرسل واحداً
  select * into q from supplier_quotes where request_id = p_request and supplier_id = p_supplier and status = 'submitted';

  insert into purchase_orders (request_id, project_id, work_category_id, supplier_id, expected_date, payment_terms, created_by)
  values (p_request, r.project_id, r.work_category_id, p_supplier, r.needed_by, coalesce(q.payment_terms, s.payment_terms), p_actor)
  returning id, ref into v_order, v_ref;

  -- السعر: من عرضه على المطلب، وإلّا من سعره المصادَق عليه في الكاتالوج، وإلّا يُكتب باليد
  insert into purchase_order_items (order_id, material_id, unit_code, quantity, unit_price, price_ref_id)
  select v_order, i.material_id, i.unit_code, i.quantity,
         coalesce(qi.unit_price, c.amount, 0),
         case when qi.unit_price is null then c.id end
  from purchase_request_items i
  left join supplier_quote_items qi on qi.quote_id = q.id and qi.request_item_id = i.id
  left join lateral (
    select p.id, p.amount
    from material_prices p
    where p.supplier_id = p_supplier and p.material_id = i.material_id
      and p.price_type = 'fournisseur' and p.status = 'validated'
      and p.unit_code = i.unit_code and p.tax_mode = 'TTC'
    order by p.proposed_at desc
    limit 1
  ) c on true
  where i.request_id = p_request
  order by i.created_at;

  update purchase_requests set status = 'ordered' where id = p_request;

  -- العرض المختار يُقبل، والباقي يُغلق — وكلٌّ يُبلَّغ في فضائه
  for o in
    select sq.id, sq.ref, sq.supplier_id, su.user_id
    from supplier_quotes sq join suppliers su on su.id = sq.supplier_id
    where sq.request_id = p_request and sq.status = 'submitted'
  loop
    update supplier_quotes
       set status = case when o.supplier_id = p_supplier then 'accepted' else 'declined' end::supplier_quote_status,
           decided_at = now()
     where id = o.id;
    if o.user_id is not null then
      insert into notifications (user_id, kind, payload)
      values (o.user_id,
              case when o.supplier_id = p_supplier then 'quote_accepted' else 'quote_declined' end,
              jsonb_build_object('ref', o.ref, 'request', p_request, 'request_ref', r.ref));
    end if;
  end loop;

  return v_order;
end $$;

-- ── مطلب أُرسل: المستشارون يُبلَّغون. رُفض أو أُلغي: عروضهم تُغلق ──
create function purchase_request_status_notify() returns trigger
language plpgsql as $$
begin
  if new.status = 'submitted' and old.status = 'draft' then
    insert into notifications (user_id, kind, payload)
    select su.user_id, 'rfq', jsonb_build_object('ref', new.ref, 'request', new.id)
    from purchase_request_suppliers ps
    join suppliers su on su.id = ps.supplier_id
    where ps.request_id = new.id and su.user_id is not null and su.status = 'active';
  elsif new.status in ('refused', 'cancelled') then
    insert into notifications (user_id, kind, payload)
    select su.user_id, 'quote_declined', jsonb_build_object('ref', sq.ref, 'request', new.id, 'request_ref', new.ref)
    from supplier_quotes sq join suppliers su on su.id = sq.supplier_id
    where sq.request_id = new.id and sq.status = 'submitted' and su.user_id is not null;
    update supplier_quotes set status = 'declined', decided_at = now()
     where request_id = new.id and status = 'submitted';
  end if;
  return new;
end $$;
create trigger purchase_request_status_notify_trg after update of status on purchase_requests
  for each row when (new.status is distinct from old.status)
  execute function purchase_request_status_notify();

-- ── طلبية أُرسلت: مزوّدها يُبلَّغ ────────────────────────────
create function purchase_order_status_notify() returns trigger
language plpgsql as $$
declare
  v_user uuid;
begin
  if new.status = 'sent' and old.status = 'draft' then
    select user_id into v_user from suppliers where id = new.supplier_id;
    if v_user is not null then
      insert into notifications (user_id, kind, payload)
      values (v_user, 'order_sent', jsonb_build_object('ref', new.ref, 'order', new.id));
    end if;
  end if;
  return new;
end $$;
create trigger purchase_order_status_notify_trg after update of status on purchase_orders
  for each row when (new.status is distinct from old.status)
  execute function purchase_order_status_notify();

-- العرض المقرَّر فيه لا تتبدّل سطوره
create function supplier_quote_items_guard() returns trigger
language plpgsql as $$
declare
  v_quote uuid;
  v_status supplier_quote_status;
begin
  if tg_op = 'DELETE' then
    v_quote := old.quote_id;
  else
    v_quote := new.quote_id;
  end if;
  select status into v_status from supplier_quotes where id = v_quote;
  if v_status is not null and v_status <> 'submitted' then
    raise exception 'quote is decided — its lines are kept';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end $$;
create trigger supplier_quote_items_guard_trg before insert or update or delete on supplier_quote_items
  for each row execute function supplier_quote_items_guard();

-- ── مغلق على المفتاح العمومي، مفتوح للخادم ──────────────────
alter table supplier_quotes enable row level security;
alter table supplier_quote_items enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
