-- «كشف الحساب» للمالية (30/11/2026، صاحب المشروع: «تختار الشخص والحضيرة وتاريخ «إلى غاية»، وتشوف تفاصيل الأيام والتسبقات
-- والدفعات. تنجّم تطبعه وتثبّت الخلاص الفعلي مع التاريخ والمرجع. نفس الدفعة ما تتسجّلش مرّتين.» — وجوابو: الزوز، المالية
-- تخلّص خدّام مباشرة بتحويل ولّا شيك، وتسوّي عهدة الشيف).
--
-- 1. خلاص من المكتب (site_worker_payments.source = 'office'، kind = 'settle'): المالية تخلّص خدّام مباشرة (نقداً، تحويل،
--    شيك) بالمرجع. ما يخرجش من عهدة حدّ؛ ينقص من اللي يتسال للخدّام. خلاص الشيف من العهدة يقعد 'float'.
-- 2. الشيف يرجّع فلوس من عهدتو (site_float_returns): المالية تسجّلها بالتاريخ والطريقة والمرجع. اللي صرف أكثر يتكمّلو
--    بعهدة جديدة (site_advances، كيما ديما).
-- 3. نفس المرجع (تحويل ولّا شيك) ما يتسجّلش مرّتين: فهرس فريد على (الطريقة، المرجع) ما دام موش ملغى.
-- 4. إشعارات للّي يخلّصو الخدّامة في الحضيرة: «المكتب خلّص خدّام» (باش ما يخلّصوش مرّة أخرى)، و«رجّعت فلوس من العهدة».

-- ── 1. خلاص من المكتب ─────────────────────────────────────────
alter table site_worker_payments
  add column if not exists source text not null default 'float' check (source in ('float', 'office')),
  add column if not exists method text check (method is null or method in ('especes', 'virement', 'cheque')),
  add column if not exists reference text check (reference is null or char_length(btrim(reference)) between 2 and 60);

alter table site_worker_payments drop constraint if exists site_worker_payments_kind_check;
alter table site_worker_payments add constraint site_worker_payments_kind_check check (kind in ('advance', 'pay', 'settle'));

-- المكتب: طريقة ديما؛ التحويل والشيك بمرجع. العهدة: خلاص ولّا تسبقة برك، بلا طريقة.
alter table site_worker_payments drop constraint if exists site_worker_payments_source_check2;
alter table site_worker_payments add constraint site_worker_payments_source_check2 check (
  (source = 'float' and kind in ('advance', 'pay') and method is null)
  or (source = 'office' and kind = 'settle' and method is not null and (method = 'especes' or reference is not null))
);

create unique index if not exists site_worker_payments_reference_once
  on site_worker_payments (method, lower(btrim(reference)))
  where reference is not null and cancelled_at is null;

-- ── 2. الشيف يرجّع فلوس من العهدة ─────────────────────────────
create sequence if not exists site_float_return_ref_seq;
create table if not exists site_float_returns (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default 'RTR-' || lpad(nextval('site_float_return_ref_seq')::text, 5, '0'),
  project_id uuid not null references projects (id) on delete restrict,
  user_id uuid not null references users (id) on delete restrict,
  amount numeric(16, 3) not null check (amount > 0 and amount <= 10000000),
  returned_on date not null,
  method text not null default 'especes' check (method in ('especes', 'virement', 'cheque')),
  reference text check (reference is null or char_length(btrim(reference)) between 2 and 60),
  note text check (note is null or char_length(note) <= 300),
  created_by uuid references users (id),
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  cancelled_by uuid references users (id),
  cancel_reason text,
  check (method = 'especes' or reference is not null)
);
create index if not exists site_float_returns_project_idx on site_float_returns (project_id, user_id, returned_on desc);
create unique index if not exists site_float_returns_reference_once
  on site_float_returns (method, lower(btrim(reference)))
  where reference is not null and cancelled_at is null;
alter table site_float_returns enable row level security;
drop trigger if exists site_float_returns_guard_trg on site_float_returns;
create trigger site_float_returns_guard_trg before update or delete on site_float_returns
  for each row execute function money_guard();

-- ── 3. الإشعارات ─────────────────────────────────────────────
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
    'project_lead_assigned',
    'staff.price_proposed', 'price_decided',
    'staff.material_proposed', 'material_decided',
    'staff.article_pending', 'article_decided',
    'staff.banner_pending', 'banner_decided',
    'partner_status', 'partner_verified',
    'pack_subscribed', 'pack_invoice_paid',
    'staff.model_submitted', 'model_decided',
    'mission_documents_shared',
    'request_assigned', 'staff.client_document', 'client_document_added', 'offer_withdrawn',
    'estimate_decided', 'staff.estimate_validated', 'staff.metre_validated',
    'account_rights_changed', 'admin_opened', 'admin_closed',
    'prospect_assigned', 'prospect_signed_up', 'staff.prospect_referred',
    'staff.story_media',
    'client_site_report',
    'staff.site_advance_request', 'site_advance_refused',
    'staff.site_worker_no_rate', 'staff.site_no_report', 'site_pay_day', 'site_worker_rate_changed',
    'site_worker_paid_office', 'site_float_returned'
  ));

-- المكتب خلّص خدّام ← اللي يخلّصو الخدّامة في الحضيرة (باش ما يخلّصوش زادة)
create or replace function on_site_worker_paid_office() returns trigger
language plpgsql as $$
declare
  w site_workers;
  p projects;
begin
  if new.source <> 'office' then
    return new;
  end if;
  select * into w from site_workers where id = new.worker_id;
  select * into p from projects where id = new.project_id;
  insert into notifications (user_id, kind, payload, link)
  select distinct m.user_id, 'site_worker_paid_office',
         jsonb_build_object('ref', new.ref, 'site', p.name, 'name', w.name, 'amount', new.amount),
         '/admin/chantiers/' || new.project_id || '/khlas/' || new.worker_id
    from project_members m
    join users u on u.id = m.user_id and u.status = 'active'
    join user_effective_permissions e on e.user_id = m.user_id and e.permission_code = 'sites.pay'
   where m.project_id = new.project_id
     and m.user_id is distinct from new.paid_by;
  return new;
exception when others then
  return new;
end $$;
drop trigger if exists site_worker_payments_office_trg on site_worker_payments;
create trigger site_worker_payments_office_trg after insert on site_worker_payments
  for each row execute function on_site_worker_paid_office();

-- رجّع فلوس من العهدة ← صاحب العهدة (عهدتو تبدّلت)
create or replace function on_site_float_returned() returns trigger
language plpgsql as $$
begin
  if new.created_by is distinct from new.user_id then
    insert into notifications (user_id, kind, payload, link)
    select new.user_id, 'site_float_returned', jsonb_build_object('ref', new.ref, 'site', p.name, 'amount', new.amount),
           '/admin/chantiers/' || new.project_id || '#ma-caisse'
      from projects p
      join users u on u.id = new.user_id and u.status = 'active'
     where p.id = new.project_id;
  end if;
  return new;
exception when others then
  return new;
end $$;
drop trigger if exists site_float_returns_trg on site_float_returns;
create trigger site_float_returns_trg after insert on site_float_returns
  for each row execute function on_site_float_returned();

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
