-- الإشعارات — المرحلة الثانية من خطّة 21/11/2026 (صاحب المشروع: «زاد … لينا احنا … نخدموا على الميل،
-- ميل لينا احنا وميل للحريف، وفما بوب اب بتاع النوتيفيكاسيون … يحلّ هو البلاتفورم يلقاها»). لا SMS.
--
-- 1. الفريق صار عنده إشعارات داخل المنصّة: كلّ حدث يصل لمن عنده صلاحيته (مطلب جديد ← من يعالج
--    المطالب، جواب على عرض ← من يقرّر، تقرير ورشة ← من يصادق…). الحدث يُكتب هنا بالـtriggers، فلا
--    عملية تنساه مهما كان الطريق الذي جاء منه.
-- 2. لكلّ إشعار رابط (`link`) للصفحة التي يُعالَج فيها، بلا لغة (الشاشة تزيد /ar أو /fr).
-- 3. الإيميل: الحدث يُكتب أيضاً في طابور (`notification_emails`)، والخادم يبعثه بعد الطلب: إيميل
--    للفريق (بريد الفريق)، للحريف (إن ترك إيميله)، وللشريك. كلّ إيميل يحمل ملخّصاً كاملاً.
-- 4. المعماري الذي يختاره الحريف في مطلبه يصله طلب اتّصال بمعطيات المشروع (كطلب الاستشارة).

-- ── 1. الإشعار: رابطه، وأنواع جديدة ─────────────────────────
alter table notifications add column link text check (link is null or link ~ '^/[a-z]');

alter table notifications drop constraint notifications_kind_check;
alter table notifications add constraint notifications_kind_check
  check (kind in (
    'request_status', 'account', 'details_request', 'rfq', 'quote_accepted', 'quote_declined', 'order_sent', 'client_offer',
    'staff.request_new', 'staff.offer_answered', 'staff.complement', 'staff.pro_application', 'staff.ad_request',
    'staff.report_submitted', 'staff.estimate_submitted', 'staff.partner_signup', 'staff.pack_request',
    'partner.lead', 'partner.chosen', 'staff.partner_lead'
  ));
create index notifications_unread_idx on notifications (user_id) where read_at is null;

-- ── 2. طابور الإيميلات ───────────────────────────────────────
create table notification_emails (
  id bigint generated always as identity primary key,
  audience text not null check (audience in ('team', 'citizen', 'partner')),
  kind text not null check (kind ~ '^[a-z_]+$'),
  citizen_id uuid references citizens (id) on delete cascade,
  supplier_id uuid references suppliers (id) on delete cascade,
  payload jsonb not null default '{}',
  link text check (link is null or link ~ '^/[a-z]'),
  created_at timestamptz not null default now(),
  processed_at timestamptz,
  -- sent · skipped · failed · no_address · duplicate
  outcome text,
  check (audience <> 'citizen' or citizen_id is not null),
  check (audience <> 'partner' or supplier_id is not null)
);
create index notification_emails_pending_idx on notification_emails (created_at) where processed_at is null;
alter table notification_emails enable row level security;

-- ── 3. من يُبلَّغ: كلّ موظّف مفعَّل عنده الصلاحية ─────────────────
create function notify_staff(p_permission text, p_kind text, p_payload jsonb, p_link text) returns void
language sql as $$
  insert into notifications (user_id, kind, payload, link)
  select distinct u.id, p_kind, p_payload, p_link
  from users u
  join user_roles ur on ur.user_id = u.id
  join role_permissions rp on rp.role_id = ur.role_id
  where u.kind = 'staff' and u.status = 'active' and rp.permission_code = p_permission
$$;

create function queue_email(
  p_audience text, p_kind text, p_citizen uuid, p_supplier uuid, p_payload jsonb, p_link text
) returns void
language sql as $$
  insert into notification_emails (audience, kind, citizen_id, supplier_id, payload, link)
  values (p_audience, p_kind, p_citizen, p_supplier, coalesce(p_payload, '{}'), p_link)
$$;

-- ملخّص المطلب كما يُكتب في الإيميل: كلّ ما قاله الحريف
create function request_digest(r housing_requests) returns jsonb
language sql stable as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'ref', r.ref, 'work_kind', r.work_kind, 'housing_type', r.housing_type,
    'governorate', r.governorate_code, 'city', r.city, 'area', r.desired_area_m2, 'floors', r.floors,
    'linear_meters', r.linear_meters, 'space_kind', r.space_kind, 'budget', r.budget_amount,
    'has_plan', r.has_plan, 'description', left(r.description, 600),
    'client', c.full_name, 'phone', c.phone,
    'architect', (select s.company_name from suppliers s where s.id = r.architect_id)
  ))
  from citizens c where c.id = r.citizen_id
$$;

-- ── 4. الأحداث ───────────────────────────────────────────────

-- مطلب جديد (من أيّ طريق: «ابدأ مشروعك»، «مشروعي»، المحاكي، أو الفريق)
create function on_request_created() returns trigger
language plpgsql as $$
declare
  v_link text := '/admin/demandes/' || new.id;
begin
  perform notify_staff('citizens.manage', 'staff.request_new', jsonb_build_object('ref', new.ref), v_link);
  perform queue_email('team', 'request_new', null, null, request_digest(new), v_link);
  return new;
end $$;
create trigger housing_requests_notify_trg after insert on housing_requests
  for each row execute function on_request_created();

-- المعماري الذي اختاره الحريف: يصله طلب اتّصال مربوط بالمطلب. لا رقم يُلصق في جملة: معطيات
-- المشروع تُقرأ من المطلب نفسه وتُعرض في فضاء الشريك أرقاماً معزولة.
alter table partner_leads add column request_id uuid references housing_requests (id) on delete set null;
alter table partner_leads drop constraint partner_leads_kind_check;
alter table partner_leads add constraint partner_leads_kind_check check (kind in ('contact', 'consultation', 'financing', 'chosen'));

create function on_request_architect() returns trigger
language plpgsql as $$
declare
  c citizens;
begin
  if new.architect_id is null or (tg_op = 'UPDATE' and new.architect_id is not distinct from old.architect_id) then
    return new;
  end if;
  select * into c from citizens where id = new.citizen_id;
  if not found or c.phone !~ '^[0-9]{8}$' then
    return new;
  end if;
  insert into partner_leads (supplier_id, citizen_id, request_id, kind, full_name, phone, message)
  values (new.architect_id, c.id, new.id, 'chosen', c.full_name, c.phone, left(new.description, 1000));
  return new;
end $$;
create trigger housing_requests_architect_trg after insert or update of architect_id on housing_requests
  for each row execute function on_request_architect();

-- طلب اتّصال لشريك: إشعار في فضائه وإيميل. «يوصل التليفون الحريف للبنكة وللمعماري … المزود لا»
-- (صاحب المشروع، 21/11/2026): للمزوّد بلا تليفون، والفريق يُبلَّغ بالتليفون ويتّصل هو.
create function on_partner_lead() returns trigger
language plpgsql as $$
declare
  s suppliers;
  v_user uuid;
  v_chosen boolean := new.request_id is not null;
  v_direct boolean;
  v_project jsonb := '{}';
begin
  select * into s from suppliers where id = new.supplier_id;
  v_direct := s.trade in ('architecte', 'architecteinterieur', 'banque');
  if v_chosen then
    select jsonb_strip_nulls(jsonb_build_object('work_kind', r.work_kind, 'housing_type', r.housing_type, 'governorate', r.governorate_code,
      'city', r.city, 'area', r.desired_area_m2, 'floors', r.floors, 'has_plan', r.has_plan))
      into v_project from housing_requests r where r.id = new.request_id;
  end if;
  v_user := s.user_id;
  if v_user is not null then
    insert into notifications (user_id, kind, payload, link)
    values (v_user, case when v_chosen then 'partner.chosen' else 'partner.lead' end,
            jsonb_build_object('name', new.full_name), '/fournisseur/contacts');
  end if;
  perform queue_email('partner', case when v_chosen then 'chosen' else 'lead' end, null, new.supplier_id,
    jsonb_strip_nulls(jsonb_build_object('name', new.full_name, 'phone', case when v_direct then new.phone end,
      'via_team', case when v_direct then null else true end, 'message', left(new.message, 1000)) || coalesce(v_project, '{}')),
    '/fournisseur/contacts');
  if not v_direct then
    perform notify_staff('suppliers.manage', 'staff.partner_lead', jsonb_build_object('name', new.full_name, 'company', s.company_name),
      '/admin/fournisseurs/' || s.id);
    perform queue_email('team', 'partner_lead', null, null,
      jsonb_strip_nulls(jsonb_build_object('name', new.full_name, 'phone', new.phone, 'company', s.company_name, 'message', left(new.message, 1000))),
      '/admin/fournisseurs/' || s.id);
  end if;
  return new;
end $$;
create trigger partner_leads_notify_trg after insert on partner_leads
  for each row execute function on_partner_lead();

-- عرض الأشغال: الحريف يُبلَّغ بالإيميل حين يُبعث له، والفريق حين يجاوب
create function on_offer_sent() returns trigger
language plpgsql as $$
declare
  r housing_requests;
begin
  select * into r from housing_requests where id = new.request_id;
  perform queue_email('citizen', 'offer_sent', r.citizen_id, null,
    jsonb_strip_nulls(jsonb_build_object('ref', r.ref, 'offer', new.ref, 'amount', new.amount_ht, 'valid_until', new.valid_until, 'message', new.message)),
    '/citoyen/demandes/' || r.id || '/offre/' || new.id);
  return new;
end $$;
create trigger client_offers_sent_trg after insert on client_offers
  for each row execute function on_offer_sent();

create function on_offer_answered() returns trigger
language plpgsql as $$
declare
  r housing_requests;
  c citizens;
  v_link text;
begin
  if old.status <> 'sent' or new.status not in ('accepted', 'declined') then
    return new;
  end if;
  select * into r from housing_requests where id = new.request_id;
  select * into c from citizens where id = r.citizen_id;
  v_link := '/admin/demandes/' || r.id;
  perform notify_staff('citizens.decide', 'staff.offer_answered',
    jsonb_build_object('ref', r.ref, 'offer', new.ref, 'status', new.status), v_link);
  perform queue_email('team', 'offer_answered', null, null,
    jsonb_strip_nulls(jsonb_build_object('ref', r.ref, 'offer', new.ref, 'status', new.status, 'note', new.response_note,
      'amount', new.amount_ht, 'client', c.full_name, 'phone', c.phone)), v_link);
  return new;
end $$;
create trigger client_offers_answered_trg after update of status on client_offers
  for each row execute function on_offer_answered();

-- تاريخ المطلب: الحريف كمّل معطياته (للفريق)، طُلبت منه تكملة أو تبدّلت حالة مطلبه (للحريف)
create function on_request_history() returns trigger
language plpgsql as $$
declare
  r housing_requests;
begin
  if new.kind not in ('details_submitted', 'details_request', 'status') then
    return new;
  end if;
  select * into r from housing_requests where id = new.request_id;
  if new.kind = 'details_submitted' then
    perform notify_staff('citizens.manage', 'staff.complement', jsonb_build_object('ref', r.ref), '/admin/demandes/' || r.id || '#complement');
    perform queue_email('team', 'complement', null, null, request_digest(r), '/admin/demandes/' || r.id);
  elsif new.kind = 'details_request' then
    perform queue_email('citizen', 'details_request', r.citizen_id, null,
      jsonb_strip_nulls(jsonb_build_object('ref', r.ref, 'note', new.note)), '/citoyen/demandes/' || r.id || '/complement');
  elsif new.to_status is not null and new.to_status <> 'new' then
    perform queue_email('citizen', 'request_status', r.citizen_id, null,
      jsonb_strip_nulls(jsonb_build_object('ref', r.ref, 'status', new.to_status,
        'note', case when new.to_status in ('missing_documents', 'accepted_conditional', 'refused') then new.note end)),
      '/citoyen/demandes/' || r.id);
  end if;
  return new;
end $$;
create trigger application_history_notify_trg after insert on application_history
  for each row execute function on_request_history();

-- مهني يحبّ يخدم، طلب إشهار، شريك جديد، طلب باك
create function on_pro_application() returns trigger
language plpgsql as $$
begin
  perform notify_staff('suppliers.manage', 'staff.pro_application', jsonb_build_object('ref', new.ref, 'name', new.full_name), '/admin/candidatures');
  return new;
end $$;
create trigger pro_applications_notify_trg after insert on pro_applications
  for each row execute function on_pro_application();

create function on_ad_request() returns trigger
language plpgsql as $$
begin
  perform notify_staff('suppliers.manage', 'staff.ad_request', jsonb_build_object('name', new.full_name, 'company', new.company), '/admin/publicite');
  perform queue_email('team', 'ad_request', null, null,
    jsonb_strip_nulls(jsonb_build_object('name', new.full_name, 'company', new.company, 'phone', new.phone,
      'space', new.space_code, 'message', new.message)), '/admin/publicite');
  return new;
end $$;
create trigger ad_requests_notify_trg after insert on ad_requests
  for each row execute function on_ad_request();

create function on_supplier_event() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    perform notify_staff('suppliers.manage', 'staff.partner_signup', jsonb_build_object('ref', new.ref, 'name', new.company_name), '/admin/fournisseurs/' || new.id);
  elsif new.requested_pack is not null and new.requested_pack is distinct from old.requested_pack then
    perform notify_staff('suppliers.manage', 'staff.pack_request', jsonb_build_object('ref', new.ref, 'name', new.company_name, 'pack', new.requested_pack), '/admin/packs');
  end if;
  return new;
end $$;
create trigger suppliers_notify_trg after insert or update of requested_pack on suppliers
  for each row execute function on_supplier_event();

-- الورشة والديفي: ما ينتظر مصادقة المسؤول
create function on_report_submitted() returns trigger
language plpgsql as $$
begin
  if new.status = 'submitted' and old.status is distinct from 'submitted' then
    perform notify_staff('sites.validate', 'staff.report_submitted', jsonb_build_object('ref', new.ref, 'date', new.report_date),
      '/admin/chantiers/' || new.project_id || '/rapport/' || new.id);
  end if;
  return new;
end $$;
create trigger site_reports_notify_trg after update of status on site_reports
  for each row execute function on_report_submitted();

create function on_estimate_submitted() returns trigger
language plpgsql as $$
begin
  if new.status = 'pending_validation' and old.status <> 'pending_validation' then
    perform notify_staff('estimates.validate', 'staff.estimate_submitted',
      jsonb_build_object('ref', (select ref from cost_estimates where id = new.estimate_id), 'version', new.version_no),
      '/admin/devis/' || new.id);
  end if;
  return new;
end $$;
create trigger estimate_versions_notify_trg after update of status on estimate_versions
  for each row execute function on_estimate_submitted();

-- ── 5. إيميل الحريف: خانة اختيارية عند التسجيل (موجودة في الملفّ، تُملأ الآن من التسجيل) ──
alter table citizens add constraint citizens_email_format
  check (email is null or email ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$') not valid;

-- ── 6. أنواع الإيميل الجديدة ─────────────────────────────────
alter table email_outbox drop constraint email_outbox_kind_check;
alter table email_outbox add constraint email_outbox_kind_check check (kind in (
  'partner.welcome', 'partner.activated', 'pack.requested', 'pack.subscribed',
  'pack.ending', 'pack.ended', 'pack.reminder',
  'team.partner_signup', 'team.pack_request', 'team.pro_application', 'team.test',
  'notify.team', 'notify.client', 'notify.partner'
));

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
