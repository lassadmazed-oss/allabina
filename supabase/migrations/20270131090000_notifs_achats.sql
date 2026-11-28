-- إشعارات الشراءات والفلوس — الدفعة الثانية من «ديما تجي نوتيفيكاسيون أي حاجة» (28/11/2026، صاحب المشروع:
-- «إيه، ابدا»). الإشعار للّي يهمّو، موش للّي عمل الحاجة.
--   1. طلب شراء تبعث للمصادقة ← اللي يصادقو على الشراءات (purchases.validate)، موش اللي عملو.
--   2. القرار فيه (مصادق / مرفوض بالسبب) ← اللي عملو.
--   3. تصادق عليه ← اللي يعملو الطلبيات (purchases.order)، موش اللي صادق ولا اللي عملو.
--   4. أوّل عرض سوم من مزوّد على الطلب ← اللي عمل الطلب.
--   5. طلبية وصلت للمزوّد وتلغات ← المزوّد.
--   6. فاتورة مزوّد تسجّلت ← اللي يخلّصو (expenses.pay)، موش اللي سجّلها.
--   7. خلاص تسجّل على فاتورة ← المزوّد.
--   8. المسؤول التقني متاع مشروع تبدّل (ولّا مشروع جديد بمسؤول آخر) ← المسؤول الجديد.
-- الشراءات اللي تبعث للمزوّدين (rfq، quote_*، order_sent) تبقى في دوالّها (20261119110000_offres_fournisseurs.sql).

-- ── 1. الأنواع ──────────────────────────────────────────────
-- القائمة كلّها تُعاد كتابتها مع كلّ نوع جديد (من 20270130090000_notifs_chantier.sql)
alter table notifications drop constraint if exists notifications_kind_check;
alter table notifications add constraint notifications_kind_check
  check (kind in (
    'request_status', 'account', 'details_request', 'rfq', 'quote_accepted', 'quote_declined', 'order_sent', 'client_offer',
    'staff.request_new', 'staff.offer_answered', 'staff.complement', 'staff.pro_application', 'staff.ad_request',
    'staff.report_submitted', 'staff.estimate_submitted', 'staff.partner_signup', 'staff.pack_request',
    'partner.lead', 'partner.chosen', 'staff.partner_lead',
    'staff.password_reset', 'staff.citizen_new',
    'staff.site_need', 'site_need_decided',
    'story_mission',
    'staff.site_delivery',
    'partner.mission', 'staff.mission',
    'staff.site_transport', 'site_transport_decided',
    'staff.report_issue',
    'site_report_returned', 'site_report_validated',
    'site_task_assigned', 'site_task_done',
    'site_member_added', 'site_advance_given',
    'staff.site_need_approved',
    'staff.purchase_submitted', 'purchase_decided', 'staff.purchase_validated', 'purchase_quote_received',
    'order_cancelled', 'staff.invoice_recorded', 'invoice_paid',
    'project_lead_assigned'
  ));

insert into notification_routes (kind, permission_code) values
  ('staff.purchase_submitted', 'purchases.validate'),
  ('staff.purchase_validated', 'purchases.order'),
  ('staff.invoice_recorded', 'expenses.pay')
on conflict (kind) do nothing;

-- لمن عندو صلاحية النوع الفعلية (كيما notify_staff)، بلا شخص ولّا زوز (اللي عمل الحاجة)
create or replace function notify_staff_except(p_permission text, p_kind text, p_payload jsonb, p_link text, p_skip1 uuid, p_skip2 uuid) returns void
language sql as $$
  insert into notifications (user_id, kind, payload, link)
  select distinct u.id, p_kind, p_payload, p_link
  from users u
  join user_effective_permissions e on e.user_id = u.id
  where u.kind = 'staff' and u.status = 'active'
    and u.id is distinct from p_skip1
    and u.id is distinct from p_skip2
    and e.permission_code = coalesce((select r.permission_code from notification_routes r where r.kind = p_kind), p_permission)
$$;

-- ── 2. طلب الشراء: تبعث، تقرّر فيه ───────────────────────────
create or replace function on_purchase_request_team() returns trigger
language plpgsql as $$
declare
  site text;
  link text := '/admin/achats/' || new.id;
begin
  select p.name into site from projects p where p.id = new.project_id;

  if new.status = 'submitted' and old.status = 'draft' then
    perform notify_staff_except('purchases.validate', 'staff.purchase_submitted',
      jsonb_build_object('ref', new.ref, 'site', site, 'amount', new.estimated_amount), link, new.created_by, null);

  elsif old.status = 'submitted' and new.status in ('validated', 'refused') then
    -- اللي عمل الطلب: القرار، والسبب كي يترفض
    insert into notifications (user_id, kind, payload, link)
    select new.created_by, 'purchase_decided',
           jsonb_build_object('ref', new.ref, 'site', site, 'status', new.status, 'note', left(coalesce(new.decision_note, ''), 160)), link
      from users u
     where u.id = new.created_by and u.status = 'active' and new.created_by is distinct from new.decided_by;
    -- تصادق عليه: اللي يعملو الطلبيات
    if new.status = 'validated' then
      perform notify_staff_except('purchases.order', 'staff.purchase_validated',
        jsonb_build_object('ref', new.ref, 'site', site), link, new.decided_by, new.created_by);
    end if;
  end if;
  return new;
end $$;

drop trigger if exists purchase_requests_team_trg on purchase_requests;
create trigger purchase_requests_team_trg after update of status on purchase_requests
  for each row when (new.status is distinct from old.status)
  execute function on_purchase_request_team();

-- ── 3. أوّل عرض سوم من مزوّد ────────────────────────────────
create or replace function on_supplier_quote_received() returns trigger
language plpgsql as $$
begin
  insert into notifications (user_id, kind, payload, link)
  select r.created_by, 'purchase_quote_received',
         jsonb_build_object('ref', new.ref, 'request_ref', r.ref, 'company', s.company_name, 'site', p.name),
         '/admin/achats/' || r.id
    from purchase_requests r
    join suppliers s on s.id = new.supplier_id
    join projects p on p.id = r.project_id
    join users u on u.id = r.created_by and u.status = 'active'
   where r.id = new.request_id;
  return new;
end $$;

drop trigger if exists supplier_quotes_received_trg on supplier_quotes;
create trigger supplier_quotes_received_trg after insert on supplier_quotes
  for each row execute function on_supplier_quote_received();

-- ── 4. طلبية وصلت للمزوّد وتلغات ────────────────────────────
create or replace function on_purchase_order_cancelled() returns trigger
language plpgsql as $$
begin
  if new.status = 'cancelled' and old.status in ('sent', 'partially_received') then
    insert into notifications (user_id, kind, payload, link)
    select su.user_id, 'order_cancelled', jsonb_build_object('ref', new.ref, 'order', new.id), '/fournisseur/commandes/' || new.id
      from suppliers su
     where su.id = new.supplier_id and su.user_id is not null;
  end if;
  return new;
end $$;

drop trigger if exists purchase_orders_cancelled_trg on purchase_orders;
create trigger purchase_orders_cancelled_trg after update of status on purchase_orders
  for each row when (new.status is distinct from old.status)
  execute function on_purchase_order_cancelled();

-- ── 5. فاتورة مزوّد تسجّلت: للّي يخلّصو ─────────────────────
create or replace function on_invoice_recorded() returns trigger
language plpgsql as $$
declare
  o record;
begin
  select po.ref, s.company_name as company, p.name as site
    into o
    from purchase_orders po
    join suppliers s on s.id = po.supplier_id
    join projects p on p.id = po.project_id
   where po.id = new.order_id;
  perform notify_staff_except('expenses.pay', 'staff.invoice_recorded',
    jsonb_build_object('ref', o.ref, 'company', o.company, 'site', o.site, 'invoice', new.supplier_invoice_no, 'amount', new.amount_ttc, 'due', new.due_date),
    '/admin/commandes/' || new.order_id, new.created_by, null);
  return new;
end $$;

drop trigger if exists invoices_recorded_trg on invoices;
create trigger invoices_recorded_trg after insert on invoices
  for each row execute function on_invoice_recorded();

-- ── 6. خلاص على فاتورة: للمزوّد ──────────────────────────────
create or replace function on_payment_recorded() returns trigger
language plpgsql as $$
begin
  insert into notifications (user_id, kind, payload, link)
  select su.user_id, 'invoice_paid',
         jsonb_build_object('ref', po.ref, 'order', po.id, 'invoice', i.supplier_invoice_no, 'amount', new.amount, 'paid_on', new.paid_on),
         '/fournisseur/commandes/' || po.id
    from invoices i
    join purchase_orders po on po.id = i.order_id
    join suppliers su on su.id = po.supplier_id
   where i.id = new.invoice_id and su.user_id is not null;
  return new;
end $$;

drop trigger if exists payments_recorded_trg on payments;
create trigger payments_recorded_trg after insert on payments
  for each row execute function on_payment_recorded();

-- ── 7. المسؤول التقني متاع مشروع ────────────────────────────
create or replace function on_project_lead_assigned() returns trigger
language plpgsql as $$
begin
  if (tg_op = 'INSERT' and new.technical_lead_id is distinct from new.created_by)
     or (tg_op = 'UPDATE' and new.technical_lead_id is distinct from old.technical_lead_id) then
    insert into notifications (user_id, kind, payload, link)
    select new.technical_lead_id, 'project_lead_assigned', jsonb_build_object('ref', new.ref, 'site', new.name), '/admin/projets/' || new.id
      from users u
     where u.id = new.technical_lead_id and u.status = 'active';
  end if;
  return new;
end $$;

drop trigger if exists projects_lead_assigned_trg on projects;
create trigger projects_lead_assigned_trg after insert or update of technical_lead_id on projects
  for each row execute function on_project_lead_assigned();

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
