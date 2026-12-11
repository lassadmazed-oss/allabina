-- الشراءات، القطعة 3ب-1: «أخذت السلعة وخلّصت من عهدتي» (Saif، 11/12/2026: «ابدا بالقطعة 3ب متاع الشراءات»، ثمّ
-- «اي ابنيها بالاقتراحات هذي»: التصويرة لازمة، ما يفوتش اللي في عهدتو، يتحسب طول والمكتب ينجم يلغيه، وبلا SMS).
--
-- الطلبية اللي تختارت «من عهدة الشيف» (20270429090000_achats_khlas.sql): الشيف يمشي ياخو السلعة ويخلّص الشركة
-- كاش. ضربة وحدة تسجّل:
--   1. الاستلام (record_delivery، كيما «السلعة الجاية»)؛
--   2. فاتورة الشركة على الطلبية (record_invoice): نمرة البون، ولّا مرجع الاستلام كي ما فمّاش؛
--   3. الخلاص كاش «من عهدة» اللي خلّص (payments.float_user_id) ← يدخل لدفتر المصاريف كيما أيّ خلاص (actual_expenses)؛
--   4. تصويرة الفاتورة ولّا البون في وثائق المشروع، على الطلبية والمصروف؛
--   5. إشعار «وصلت السلعة» (staff.site_delivery، نفس النوع) للي يحرّر الطلبيات وللي يخلّص، فيه المبلغ واسم اللي خلّص.
-- الكلّ في نفس المعاملة: يا يتسجّل الكلّ، يا ما يتسجّل شيء.
--
-- العهدة تنقص بالخلاص هذا (lib/site-day-queries.ts getFloats / getFloatLedger)، والمكتب يلغيه بسبب كيما أيّ خلاص
-- (cancel_payment): كي يتلغى، يرجع للعهدة. بلا نوع إشعار جديد (القائمة متاع الجلسات الأخرى ما تتمسّش).
-- record_payment ما تتبدّلش: الخلاص هنا يتكتب بنفس القواعد متاعها (المفتاح مرّة وحدة، ما يفوتش الفاتورة).

alter table payments add column if not exists float_user_id uuid references users (id) on delete restrict;
create index if not exists payments_float_user_idx on payments (float_user_id) where float_user_id is not null;
comment on column payments.float_user_id is
  'خلاص من عهدة شخص على الحضيرة (الشراءات 3ب-1): العهدة متاعو تنقص بيه. فارغ = خلاص المكتب';

create or replace function record_float_pickup(
  p_project uuid, p_order uuid, p_received_on date, p_no text, p_amount numeric, p_lines jsonb,
  p_doc_path text, p_doc_mime text, p_doc_size int, p_actor uuid, p_request uuid default null
) returns jsonb
language plpgsql as $$
declare
  o purchase_orders;
  v_on date := coalesce(p_received_on, current_date);
  v_no text := nullif(trim(coalesce(p_no, '')), '');
  v_delivery uuid;
  v_delivery_ref text;
  v_invoice uuid;
  v_invoice_no text;
  v_payment uuid;
  v_expense uuid;
  v_document uuid;
  v_status purchase_order_status;
  v_supplier text;
  v_by text;
begin
  select * into o from purchase_orders where id = p_order for update;
  if not found or o.project_id is distinct from p_project then
    raise exception 'order is not for this site';
  end if;
  if o.payment_way is distinct from 'ahda' then
    raise exception 'order is not paid from a float';
  end if;
  if p_request is not null and exists (select 1 from payments where request_key = p_request) then
    raise exception 'payment already recorded';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'payment amount must be positive';
  end if;
  if p_doc_path is null or p_doc_mime is null or coalesce(p_doc_size, 0) <= 0 then
    raise exception 'receipt photo is required';
  end if;

  -- 1. الاستلام: record_delivery تفحص الكمّيات (ما تفوتش المطلوب) وتبدّل حالة الطلبية
  v_delivery := record_delivery(p_order, v_on, v_no, null, p_lines, p_actor);
  select ref into v_delivery_ref from deliveries where id = v_delivery;

  -- 2. الفاتورة: نفس الكمّيات اللي خذاها، بالمبلغ اللي خلّصو
  v_invoice_no := coalesce(v_no, v_delivery_ref);
  v_invoice := record_invoice(p_order, v_invoice_no, v_on, null, null, p_amount, null, p_lines, p_actor);

  -- 3. الخلاص كاش من عهدة اللي خلّص، ومصروفو في الدفتر (كيما record_payment)
  select company_name into v_supplier from suppliers where id = o.supplier_id;
  insert into payments (invoice_id, paid_on, amount, method, reference, note, created_by, request_key, float_user_id)
  values (v_invoice, v_on, p_amount, 'especes', v_no, null, p_actor, p_request, p_actor)
  returning id into v_payment;
  insert into actual_expenses (
    project_id, work_category_id, kind, label, amount, expense_date, supplier_id, payee, source, payment_id, created_by
  ) values (
    o.project_id, o.work_category_id, 'materials', o.ref || ' · ' || v_invoice_no, p_amount, v_on, o.supplier_id, v_supplier,
    v_invoice_no, v_payment, p_actor
  ) returning id into v_expense;

  -- 4. التصويرة: وثيقة «فاتورة» على الطلبية وعلى المصروف
  insert into project_documents (project_id, kind, order_id, expense_id, title, storage_path, mime, size_bytes, uploaded_by)
  values (o.project_id, 'facture', p_order, v_expense, v_invoice_no, p_doc_path, p_doc_mime, p_doc_size, p_actor)
  returning id into v_document;

  -- 5. الإشعار: «وصلت السلعة» بالمبلغ واسم اللي خلّص، للي يحرّر الطلبيات وللي يخلّص (موش للي سجّل)
  select status into v_status from purchase_orders where id = p_order;
  select full_name into v_by from users where id = p_actor;
  insert into notifications (user_id, kind, payload, link)
  select distinct u.id, 'staff.site_delivery',
    jsonb_build_object('ref', o.ref, 'delivery', v_delivery_ref, 'status', v_status, 'paid', p_amount, 'by', coalesce(v_by, ''), 'supplier', coalesce(v_supplier, '')),
    '/admin/commandes/' || p_order
  from users u
  join user_effective_permissions e on e.user_id = u.id
  where u.kind = 'staff' and u.status = 'active' and e.permission_code in ('purchases.order', 'expenses.pay')
    and u.id is distinct from p_actor;

  return jsonb_build_object(
    'delivery', v_delivery, 'delivery_ref', v_delivery_ref, 'invoice', v_invoice, 'payment', v_payment,
    'expense', v_expense, 'document', v_document
  );
end $$;

-- the server only, like every function (tests/guards.test.ts)
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
