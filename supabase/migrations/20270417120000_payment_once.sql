-- One payment per form (manager 10/12/2026). A double click, a retry or a re-sent form recorded the same payment twice,
-- and so sent «وصلنا خلاصك» / «دفعنالك» twice. Each payment form now carries a one-time key, a uuid made when the page is
-- drawn; the payment keeps it, and a second use of the same key records nothing (the page says «recorded» once).
-- Forms without a key (a tab opened before this change) work as before.

-- ── the client's payment on his project (lib/actions/projects.ts addClientPaymentAction: a plain insert) ──
alter table client_payments add column if not exists request_key uuid;
create unique index if not exists client_payments_request_key_idx on client_payments (request_key) where request_key is not null;

-- ── AL LABINA's payment on a partner's invoice (lib/actions/expenses.ts recordPaymentAction, through record_payment) ──
alter table payments add column if not exists request_key uuid;
create unique index if not exists payments_request_key_idx on payments (request_key) where request_key is not null;

-- record_payment as in 20261118090000_gestion.sql, plus p_request. The key is checked once the invoice is locked, so the
-- second of two calls at once waits for the first and finds its payment; and before «exceeds», so a double click on
-- «pay the rest» says «already recorded», not «more than the invoice».
drop function if exists record_payment(uuid, date, numeric, text, text, text, uuid);
create function record_payment(
  p_invoice uuid, p_paid_on date, p_amount numeric, p_method text, p_reference text, p_note text, p_actor uuid,
  p_request uuid default null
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
  if p_request is not null and exists (select 1 from payments where request_key = p_request) then
    raise exception 'payment already recorded';
  end if;
  select coalesce(sum(amount), 0) into v_paid from payments where invoice_id = p_invoice and cancelled_at is null;
  if v_paid + p_amount > inv.amount_ttc then
    raise exception 'payment exceeds the invoice amount';
  end if;
  select * into o from purchase_orders where id = inv.order_id;
  select company_name into v_supplier from suppliers where id = o.supplier_id;

  insert into payments (invoice_id, paid_on, amount, method, reference, note, created_by, request_key)
  values (p_invoice, p_paid_on, p_amount, p_method, p_reference, p_note, p_actor, p_request)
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

-- the same rights as before: the server only (as every migration with a function, tests/guards.test.ts)
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
