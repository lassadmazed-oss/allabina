-- «اطلب ديفي» من طلب الشيف — القطعة 2 من الشراءات من الحضيرة (11/12/2026، Saif: «اي ابنيها بالاقتراحات هذي»).
--
-- 1. مطلب الشراء (DA) والطلبية (BC) يقبلو سطر مكتوب باليد: «coude pvc d 125/45» يتبعث للشركات كيما كتبو الشيف،
--    وهي تحطّ عليه سومها. السطر يا عندو سلعة من الكاتالوج (material_id) يا عندو اسم (label)، والزوز يجوزو.
-- 2. المطلب يتربط بطلب الشيف (need_id): صفحة الطلب تقول «ديفي DA-… بعثناه لـ3 شركات · ردّت وحدة».
-- 3. create_purchase_order ينقل الاسم للطلبية، كي يتختار عرض على مطلب فيه سطر مكتوب باليد.
--
-- بلا أنواع إشعارات جديدة: الشركات يجيها «rfq» اللي موجود (purchase_request_status_notify).
-- الرجوع: الأعمدة تتنحّى، وmaterial_id يرجع not null كان ما فمّاش سطر مكتوب باليد.

-- ── 1. السطر المكتوب باليد ─────────────────────────────────
alter table purchase_request_items alter column material_id drop not null;
alter table purchase_request_items add column if not exists label text;
alter table purchase_request_items drop constraint if exists purchase_request_items_label_check;
alter table purchase_request_items add constraint purchase_request_items_label_check
  check ((label is null or char_length(trim(label)) between 1 and 200) and (material_id is not null or label is not null));

alter table purchase_order_items alter column material_id drop not null;
alter table purchase_order_items add column if not exists label text;
alter table purchase_order_items drop constraint if exists purchase_order_items_label_check;
alter table purchase_order_items add constraint purchase_order_items_label_check
  check ((label is null or char_length(trim(label)) between 1 and 200) and (material_id is not null or label is not null));

-- ── 2. المطلب ← طلب الشيف ──────────────────────────────────
alter table purchase_requests add column if not exists need_id uuid references site_needs (id) on delete set null;
create index if not exists purchase_requests_need_idx on purchase_requests (need_id, created_at desc) where need_id is not null;

-- ── 3. الطلبية تاخذ الاسم زادة ─────────────────────────────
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

  -- السعر: من عرضه على المطلب، وإلّا من سعره المصادَق عليه في الكاتالوج، وإلّا يُكتب باليد.
  -- السطر المكتوب باليد (بلا سلعة) ياخذ اسمو، وسومو من العرض برك.
  insert into purchase_order_items (order_id, material_id, label, unit_code, quantity, unit_price, price_ref_id)
  select v_order, i.material_id, i.label, i.unit_code, i.quantity,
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

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
