-- النقلة كطلب وحدها — صاحب المشروع، 25/11/2026: «باهي كمّل النقلة كطلب وحدها».
-- وقبلها (24/11/2026): النقلة «يطلب نقلة وتسجيل مصروف».
--
-- ما كان: النقلة سطر مصروف في تقرير اليوم («لشكون خلّصت؟» = الناقل)، بلا طلب قبلها ولا قرار من المكتب.
--
-- 1. طلب نقلة (NQL-…) من صفحة الحضيرة: شنوّا يتنقل، من وين، لوين (عنوان الحضيرة معمَّر)، وقتاش، الناقل إن
--    عرفه، والسوم المتّفق عليه إن ثمّ. يقرّر فيه المكتب: يوافق، أو يرفض بسبب.
-- 2. النقلة الموافَق عليها تُسجَّل في مصاريف اليوم بضغطة (record_site_transport): سطر «نقل» بالناقل والمبلغ،
--    يدخل دفتر المال كأيّ مصروف يوم تُصادَق التقرير. سطرٌ نُحّي من المسودّة يرجّع النقلة «موافَق عليها».
-- 3. علامتان جديدتان للشخص: من يطلب النقلة، ومن يقرّر فيها.

-- ── 1. الطلب ────────────────────────────────────────────────
create sequence if not exists site_transport_ref_seq;
create table if not exists site_transports (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default 'NQL-' || lpad(nextval('site_transport_ref_seq')::text, 5, '0'),
  project_id uuid not null references projects (id) on delete restrict,
  load text not null check (char_length(trim(load)) between 3 and 600),
  pickup text not null check (char_length(trim(pickup)) between 2 and 300),
  dropoff text check (dropoff is null or char_length(dropoff) <= 300),
  needed_on date,
  carrier text check (carrier is null or char_length(trim(carrier)) between 2 and 80),
  price numeric(14, 3) check (price is null or (price >= 0 and price <= 10000000)),
  status text not null default 'sent' check (status in ('sent', 'approved', 'refused', 'done')),
  requested_by uuid not null references users (id),
  created_at timestamptz not null default now(),
  decided_by uuid references users (id),
  decided_at timestamptz,
  decision_note text check (decision_note is null or char_length(decision_note) <= 400),
  cost_id uuid references site_report_costs (id) on delete set null,
  done_at timestamptz,
  check ((status = 'sent') = (decided_at is null)),
  check (status <> 'refused' or char_length(trim(coalesce(decision_note, ''))) >= 3),
  check ((status = 'done') = (cost_id is not null))
);
create index if not exists site_transports_project_idx on site_transports (project_id, created_at desc);
create index if not exists site_transports_status_idx on site_transports (status, created_at);
alter table site_transports enable row level security;

-- ── 2. العلامتان ────────────────────────────────────────────
insert into permissions (code, module, label_ar, label_fr) values
  ('sites.transport', 'sites', 'يطلب نقلة لحضيرته: شنوّا يتنقل، من وين لوين، ووقتاش', 'Demander un transport pour son chantier : quoi, d’où, vers où et quand'),
  ('purchases.transport', 'purchases', 'يقرّر في طلبات النقلة من الحضائر', 'Décider des demandes de transport des chantiers')
on conflict (code) do nothing;

-- من يطلب السلعة لحضيرته يطلب النقلة؛ ومن يقرّر في طلبات السلعة يقرّر في النقلة
insert into role_permissions (role_id, permission_code)
select r.id, p.code
from (values
  ('super_admin', 'sites.transport'),
  ('admin', 'sites.transport'),
  ('resp_technique', 'sites.transport'),
  ('chef_projet', 'sites.transport'),
  ('super_admin', 'purchases.transport'),
  ('admin', 'purchases.transport'),
  ('resp_financier', 'purchases.transport')
) as m (role_code, permission_code)
join roles r on r.code = m.role_code
join permissions p on p.code = m.permission_code
on conflict do nothing;

-- ── 3. الإشعارات ────────────────────────────────────────────
-- القائمة كلّها تُعاد كتابتها مع كلّ نوع جديد (كما في 20270106090000_reception_chantier.sql). ومعها نوعا
-- «مهامّ المعماريين» (20270112090000_missions_architectes.sql، يُبنى في نفس الوقت): أيّ الترحيلين جاء بعد الآخر،
-- لا يُسقط أنواع صاحبه.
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
    'staff.site_transport', 'site_transport_decided'
  ));

insert into notification_routes (kind, permission_code) values ('staff.site_transport', 'purchases.transport')
on conflict (kind) do nothing;

-- طلب نقلة جديد ← من يقرّر في النقلة. القرار ← صاحب الطلب.
create or replace function on_site_transport_event() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    perform notify_staff('purchases.transport', 'staff.site_transport', jsonb_build_object('ref', new.ref), '/admin/achats#transports');
  elsif new.status is distinct from old.status and new.status in ('approved', 'refused') and old.status = 'sent' then
    insert into notifications (user_id, kind, payload, link)
    values (new.requested_by, 'site_transport_decided', jsonb_build_object('ref', new.ref, 'status', new.status), '/admin/chantiers/' || new.project_id || '#transports');
  end if;
  return new;
end $$;
drop trigger if exists site_transports_notify_trg on site_transports;
create trigger site_transports_notify_trg after insert or update of status on site_transports
  for each row execute function on_site_transport_event();

-- ── 4. النقلة في مصاريف اليوم ───────────────────────────────
-- نقلة موافَق عليها ← سطر «نقل» في مسودّة تقرير يوم من نفس الحضيرة، بالناقل والمبلغ المدفوع. في معاملة واحدة:
-- السطر يُكتب والنقلة تصير «تمّت». الأقفال هنا: النقلة لهذه الحضيرة، موافَق عليها، والتقرير مسودّة.
create or replace function record_site_transport(p_transport uuid, p_report uuid, p_amount numeric, p_actor uuid) returns uuid
language plpgsql as $$
declare
  tr site_transports;
  rp site_reports;
  v_cost uuid;
begin
  select * into tr from site_transports where id = p_transport for update;
  if not found then
    raise exception 'transport not found';
  end if;
  if tr.status <> 'approved' then
    raise exception 'transport not approved';
  end if;
  select * into rp from site_reports where id = p_report;
  if not found or rp.project_id is distinct from tr.project_id then
    raise exception 'report is not for this site';
  end if;
  if rp.status <> 'draft' then
    raise exception 'report locked';
  end if;
  if p_amount is null or p_amount < 0 or p_amount > 10000000 then
    raise exception 'amount invalid';
  end if;

  insert into site_report_costs (report_id, kind, label, unit, quantity, unit_amount, payee, created_by)
  values (p_report, 'transport', left(tr.ref || ' · ' || regexp_replace(trim(tr.load), '\s+', ' ', 'g'), 160), 'forfait', 1, round(p_amount, 3), tr.carrier, p_actor)
  returning id into v_cost;

  update site_transports set status = 'done', cost_id = v_cost, done_at = now() where id = p_transport;
  return v_cost;
end $$;

-- سطر النقلة نُحّي من المسودّة: النقلة ترجع «موافَق عليها» وتُسجَّل من جديد في يومها الصحيح
create or replace function site_transport_cost_gone() returns trigger
language plpgsql as $$
begin
  update site_transports set status = 'approved', cost_id = null, done_at = null where cost_id = old.id;
  return old;
end $$;
drop trigger if exists site_report_costs_transport_trg on site_report_costs;
create trigger site_report_costs_transport_trg before delete on site_report_costs
  for each row execute function site_transport_cost_gone();

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
