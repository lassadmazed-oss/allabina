-- خدّامة الحضيرة، الحضور، وخلاص السبت من العهدة (30/11/2026، صاحب المشروع: «الشيف هو اللي يزيد الخدامة»، «الشيف
-- يشوف أجرة الخدامة ويسجل الحضور»، «كلّ السبت … يخلّص الخدّام آخر الجمعة: الشيف من العهدة»، «الأجرة: الشيف يكتبها كي
-- يزيد الخدّام، والإدارة تنجّم تصلّحها»، «الخدام … يخدم عنا بالنهار … خدمة نتاع 3 أيام، خدمة نتاع جمعة … تنقصته من
-- العهدة مش من شهريته»).
--
-- 1. site_workers: خدّامة كلّ حضيرة (الاسم، التليفون، الاختصاص، الأجرة). الشيف يزيدهم؛ الإدارة تصلّح الأجرة. أوّل
--    قائمة من الأسامي اللي تكتبت قبل في تقارير الحضيرة (آخر اختصاص وآخر أجرة).
-- 2. الحضور: سطر اليد العاملة في التقرير يتربط بالخدّام (site_report_costs.worker_id). سطر الحضور يحسب قدّاش يستحقّ
--    الخدّام وما ينقصش من العهدة؛ العهدة تنقص كي يتخلّص (السبت) ولّا ياخذ تسبقة. السطور القدم (بلا خدّام) تقعد
--    كيما كانت: تخلّصت نهارها من العهدة. الدفتر (actual_expenses) كيما ديما: الحضور يدخل كي يتصادق التقرير.
-- 3. site_worker_payments: تسبقة ولّا خلاص، من عهدة اللي خلّص (paid_by)، لأسبوع ينتهي نهار سبت. خلاص واحد لكلّ
--    خدّام في كلّ أسبوع؛ ما يتمسحش، يتلغى بسبب (money_guard).
-- 4. تنبيهات: خدّام خدم وأجرتو 0 ← الإدارة؛ نهار فات بلا تقرير في حضيرة جارية ← الإدارة؛ السبت ← اللي يخلّص
--    الخدّامة في الحضيرة؛ الإدارة صلّحت أجرة ← اللي يخلّص الخدّامة.

-- ── 1. خدّامة الحضيرة ───────────────────────────────────────
create table if not exists site_workers (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects (id) on delete restrict,
  name text not null check (char_length(btrim(name)) between 2 and 80),
  name_key text generated always as (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))) stored,
  phone text check (phone is null or phone ~ '^[0-9 +]{8,20}$'),
  labor_category_id uuid references labor_categories (id) on delete restrict,
  unit text not null default 'jour' check (unit in ('jour', 'm2')),
  day_rate numeric(14, 3) not null default 0 check (day_rate >= 0 and day_rate <= 100000),
  active boolean not null default true,
  created_by uuid references users (id),
  created_at timestamptz not null default now(),
  rate_set_by uuid references users (id),
  rate_set_at timestamptz
);
create unique index if not exists site_workers_name_idx on site_workers (project_id, name_key);
create index if not exists site_workers_project_idx on site_workers (project_id, active, name);
alter table site_workers enable row level security;

-- أوّل قائمة: من كتب الشيف قبل في تقارير كلّ حضيرة، بآخر اختصاص وآخر أجرة
insert into site_workers (project_id, name, labor_category_id, unit, day_rate, created_by, created_at)
select distinct on (r.project_id, lower(regexp_replace(btrim(c.payee), '\s+', ' ', 'g')))
       r.project_id, regexp_replace(btrim(c.payee), '\s+', ' ', 'g'), c.labor_category_id,
       case when c.unit = 'm2' then 'm2' else 'jour' end, least(c.unit_amount, 100000), c.created_by, c.created_at
  from site_report_costs c
  join site_reports r on r.id = c.report_id
 where c.kind = 'labor' and c.payee is not null and char_length(btrim(c.payee)) >= 2
 order by r.project_id, lower(regexp_replace(btrim(c.payee), '\s+', ' ', 'g')), r.report_date desc, c.created_at desc
on conflict (project_id, name_key) do nothing;

-- ── 2. الحضور ────────────────────────────────────────────────
alter table site_report_costs add column if not exists worker_id uuid references site_workers (id) on delete restrict;
create index if not exists site_report_costs_worker_idx on site_report_costs (worker_id) where worker_id is not null;
-- نفس الخدّام مرّة وحدة في نفس التقرير
create unique index if not exists site_report_costs_worker_once on site_report_costs (report_id, worker_id) where worker_id is not null;

-- ── 3. التسبقة والخلاص ───────────────────────────────────────
-- السبت اللي يسكّر الأسبوع متاع نهار (السبت نفسو يرجّع روحو)
create or replace function site_week_end(p_day date) returns date
language sql immutable as $$
  select p_day + ((6 - extract(isodow from p_day)::int + 7) % 7)
$$;

create sequence if not exists site_worker_payment_ref_seq;
create table if not exists site_worker_payments (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default 'KHL-' || lpad(nextval('site_worker_payment_ref_seq')::text, 5, '0'),
  project_id uuid not null references projects (id) on delete restrict,
  worker_id uuid not null references site_workers (id) on delete restrict,
  kind text not null check (kind in ('advance', 'pay')),
  amount numeric(16, 3) not null check (amount > 0 and amount <= 1000000),
  paid_on date not null,
  week_end date not null check (extract(isodow from week_end) = 6),
  note text check (note is null or char_length(note) <= 300),
  -- العهدة اللي خرجت منها الفلوس
  paid_by uuid not null references users (id),
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  cancelled_by uuid references users (id),
  cancel_reason text
);
create index if not exists site_worker_payments_worker_idx on site_worker_payments (worker_id, week_end desc);
create index if not exists site_worker_payments_project_idx on site_worker_payments (project_id, paid_by);
-- خلاص واحد لكلّ خدّام في كلّ أسبوع (الضغطتين، ولّا زوز من الفريق)
create unique index if not exists site_worker_payments_week_once on site_worker_payments (worker_id, week_end) where kind = 'pay' and cancelled_at is null;
alter table site_worker_payments enable row level security;
drop trigger if exists site_worker_payments_guard_trg on site_worker_payments;
create trigger site_worker_payments_guard_trg before update or delete on site_worker_payments
  for each row execute function money_guard();

-- الخدّام والحضيرة يمشيو مع بعضهم
create or replace function site_worker_payments_check() returns trigger
language plpgsql as $$
begin
  if not exists (select 1 from site_workers w where w.id = new.worker_id and w.project_id = new.project_id) then
    raise exception 'worker not on this site';
  end if;
  return new;
end $$;
drop trigger if exists site_worker_payments_check_trg on site_worker_payments;
create trigger site_worker_payments_check_trg before insert on site_worker_payments
  for each row execute function site_worker_payments_check();

-- ── 4. التنبيهات ─────────────────────────────────────────────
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
    'staff.site_worker_no_rate', 'staff.site_no_report', 'site_pay_day', 'site_worker_rate_changed'
  ));

insert into notification_routes (kind, permission_code) values ('staff.site_worker_no_rate', 'sites.validate')
on conflict (kind) do nothing;
insert into notification_routes (kind, permission_code) values ('staff.site_no_report', 'sites.validate')
on conflict (kind) do nothing;

-- الإدارة: نفس اختيار notify_staff (الصلاحية الفعلية والطريق)
create or replace function notify_site_office(p_kind text, p_default text, p_payload jsonb, p_link text) returns void
language sql as $$
  insert into notifications (user_id, kind, payload, link)
  select distinct u.id, p_kind, p_payload, p_link
    from users u
    join user_effective_permissions e on e.user_id = u.id
   where u.kind = 'staff' and u.status = 'active'
     and e.permission_code = coalesce((select r.permission_code from notification_routes r where r.kind = p_kind), p_default)
$$;

-- خدّام خدم وأجرتو 0 ← الإدارة، مرّة وحدة ما دام ما تصلّحتش
create or replace function on_site_worker_no_rate() returns trigger
language plpgsql as $$
declare
  w site_workers;
  p projects;
begin
  if new.kind <> 'labor' or new.worker_id is null or new.unit_amount > 0 then
    return new;
  end if;
  select * into w from site_workers where id = new.worker_id;
  select * into p from projects where id = w.project_id;
  if exists (select 1 from notifications n where n.kind = 'staff.site_worker_no_rate' and n.read_at is null and n.payload->>'worker' = w.id::text) then
    return new;
  end if;
  perform notify_site_office('staff.site_worker_no_rate', 'sites.validate',
    jsonb_build_object('ref', p.ref, 'site', p.name, 'name', w.name, 'worker', w.id),
    '/admin/chantiers/' || w.project_id || '/khlas/' || w.id);
  return new;
exception when others then
  return new;
end $$;
drop trigger if exists site_report_costs_no_rate_trg on site_report_costs;
create trigger site_report_costs_no_rate_trg after insert on site_report_costs
  for each row execute function on_site_worker_no_rate();

-- الأجرة تبدّلت: «ناقصة» تتقضّى، واللي يخلّصو الخدّامة في الحضيرة يعرفو (موش اللي بدّلها)
create or replace function on_site_worker_rate() returns trigger
language plpgsql as $$
declare
  p projects;
begin
  if new.day_rate is not distinct from old.day_rate then
    return new;
  end if;
  if new.day_rate > 0 then
    update notifications set read_at = now(), seen_at = coalesce(seen_at, now())
     where kind = 'staff.site_worker_no_rate' and read_at is null and payload->>'worker' = new.id::text;
  end if;
  select * into p from projects where id = new.project_id;
  insert into notifications (user_id, kind, payload, link)
  select distinct m.user_id, 'site_worker_rate_changed',
         jsonb_build_object('ref', p.ref, 'site', p.name, 'name', new.name, 'rate', new.day_rate),
         '/admin/chantiers/' || new.project_id || '/khlas/' || new.id
    from project_members m
    join users u on u.id = m.user_id and u.status = 'active'
    join user_effective_permissions e on e.user_id = m.user_id and e.permission_code = 'sites.pay'
   where m.project_id = new.project_id
     and m.user_id is distinct from new.rate_set_by;
  return new;
exception when others then
  return new;
end $$;
drop trigger if exists site_workers_rate_trg on site_workers;
create trigger site_workers_rate_trg after update of day_rate on site_workers
  for each row execute function on_site_worker_rate();

-- نهار فات بلا تقرير في حضيرة جارية (فيها فريق) ← الإدارة. الأحد موش نهار خدمة. مرّة وحدة لكلّ حضيرة ونهار.
-- يناديها الكرون كلّ صباح (app/api/cron/emails) على البارح.
create or replace function notify_missing_site_reports(p_day date) returns int
language plpgsql as $$
declare
  p record;
  n int := 0;
begin
  if p_day is null or extract(isodow from p_day) = 7 then
    return 0;
  end if;
  for p in
    select pr.id, pr.ref, pr.name
      from projects pr
     where pr.status = 'active'
       and exists (select 1 from project_members m where m.project_id = pr.id)
       and not exists (select 1 from site_reports r where r.project_id = pr.id and r.report_date = p_day)
       and not exists (select 1 from notifications x where x.kind = 'staff.site_no_report' and x.payload->>'ref' = pr.ref and x.payload->>'date' = p_day::text)
  loop
    perform notify_site_office('staff.site_no_report', 'sites.validate',
      jsonb_build_object('ref', p.ref, 'site', p.name, 'date', p_day::text),
      '/admin/chantiers/' || p.id);
    n := n + 1;
  end loop;
  return n;
end $$;

-- التقرير تكتب (ولو متأخّر): التنبيه متاع نهارو يتقضّى
create or replace function on_site_report_written() returns trigger
language plpgsql as $$
declare
  v_ref text;
begin
  select ref into v_ref from projects where id = new.project_id;
  perform resolve_notifications(array['staff.site_no_report'], v_ref, jsonb_build_object('date', new.report_date::text));
  return new;
exception when others then
  return new;
end $$;
drop trigger if exists site_reports_written_trg on site_reports;
create trigger site_reports_written_trg after insert on site_reports
  for each row execute function on_site_report_written();

-- السبت: حضيرة فيها خدّام خدم الأسبوع هذا وما تخلّصش ← اللي يخلّصو الخدّامة فيها (فريقها، sites.pay)
create or replace function notify_site_pay_day(p_day date) returns int
language plpgsql as $$
declare
  p record;
  n int := 0;
begin
  if p_day is null or extract(isodow from p_day) <> 6 then
    return 0;
  end if;
  for p in
    select distinct pr.id, pr.ref, pr.name
      from projects pr
      join site_reports r on r.project_id = pr.id and r.report_date between p_day - 6 and p_day
      join site_report_costs c on c.report_id = r.id and c.worker_id is not null
     where pr.status <> 'archived'
       and not exists (select 1 from site_worker_payments s where s.worker_id = c.worker_id and s.kind = 'pay' and s.week_end = p_day and s.cancelled_at is null)
       and not exists (select 1 from notifications x where x.kind = 'site_pay_day' and x.payload->>'ref' = pr.ref and x.payload->>'date' = p_day::text)
  loop
    insert into notifications (user_id, kind, payload, link)
    select distinct m.user_id, 'site_pay_day', jsonb_build_object('ref', p.ref, 'site', p.name, 'date', p_day::text),
           '/admin/chantiers/' || p.id || '/khlas'
      from project_members m
      join users u on u.id = m.user_id and u.status = 'active'
      join user_effective_permissions e on e.user_id = m.user_id and e.permission_code = 'sites.pay'
     where m.project_id = p.id;
    n := n + 1;
  end loop;
  return n;
end $$;

-- فريق الحضيرة: التنبيهات اللي تطلب الإدارة (المصادقة، الأجرة الناقصة، النهار بلا تقرير) ما توصلش لفريق حضيرتها
create or replace function notifications_site_team_guard() returns trigger
language plpgsql as $$
declare
  site text;
  team_on boolean;
begin
  team_on := coalesce((select s.site_team from notification_settings s where s.id), false);
  -- uuid كامل برك: رابط آخر ما يتمسّش، والتحويل ما يطيّحش الإشعار
  site := substring(coalesce(new.link, '') from '^/admin/chantiers/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})');
  if site is null or not exists (select 1 from project_members m where m.project_id = site::uuid and m.user_id = new.user_id) then
    return new;
  end if;
  -- المفتاح مسكّر: الفريق ما يوصلو شيء على حضيرتو (قاعدة 28/11)
  if not team_on then
    return null;
  end if;
  -- المفتاح محلول: كلّ شيء، إلّا اللي يطلب الإدارة على حضيرتو
  if new.kind in ('staff.report_submitted', 'staff.report_issue', 'staff.site_worker_no_rate', 'staff.site_no_report') then
    return null;
  end if;
  return new;
end $$;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
