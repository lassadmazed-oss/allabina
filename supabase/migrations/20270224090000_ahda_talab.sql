-- العهدة وطلب التسبقة، وفريق الحضيرة ترجعلو الإشعارات (30/11/2026، صاحب المشروع: «حتى اللي عنده عهدة … يبدا
-- عنده كونت ويبدا من الفوق قداش عنده فيها فلوس وكيف يصرف حاجة منها تنقص … عنده 500 دينار خرج منها 20 دينار يولي
-- عنده 480 دينار في الكاس نتاعو»، «أي عهدة عند الشيف»، ثمّ «فريق الحضيرة تجيه إشعارات»).
--
-- 1. طلب تسبقة (site_advance_requests): اللي يسيّر الحضيرة يطلب فلوس للعهدة؛ اللي يسجّل العهدة (expenses.advance) يعطي
--    ولّا يرفض بسبب. «اعطي» يكتب العهدة (site_advances، نفس السطر اللي يتسجّل باليد) والطلب في نفس الترانزاكسيون:
--    give_site_advance_request. طلب واحد في الانتظار لكلّ شخص في كلّ حضيرة.
-- 2. إشعارات: الطلب ← اللي يعطي العهدة (طريق 'staff.site_advance_request')؛ الرفض ← صاحب الطلب بالسبب؛ العطاء ←
--    'site_advance_given' اللي موجود (رابطو ولّا #ma-caisse، الكارطة الجديدة في أوّل صفحة الحضيرة).
-- 3. فريق الحضيرة: مفتاح notification_settings.site_team يتحلّ. الفريق يوصلو كلّ شيء على حضيرتو، إلّا اللي يطلب
--    مصادقة الإدارة ('staff.report_submitted'، 'staff.report_issue'): المصادقة للإدارة برك (lib/sites.ts accessOf) وما
--    يلزمش الشيف يجيه «صادق» على تقريرو (كلامو يوم 28/11). المفتاح يقعد: كي يتسكّر، الفريق ما يوصلو شيء كيما 28/11.

-- ── 1. طلب التسبقة ───────────────────────────────────────────
create sequence if not exists site_advance_request_ref_seq;

create table if not exists site_advance_requests (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default 'TAS-' || lpad(nextval('site_advance_request_ref_seq')::text, 5, '0'),
  project_id uuid not null references projects (id) on delete restrict,
  user_id uuid not null references users (id) on delete restrict,
  amount numeric(16, 3) not null check (amount > 0 and amount <= 10000000),
  reason text check (reason is null or char_length(reason) <= 300),
  status text not null default 'pending' check (status in ('pending', 'given', 'refused', 'cancelled')),
  advance_id uuid references site_advances (id) on delete restrict,
  decided_by uuid references users (id),
  decided_at timestamptz,
  decision_note text check (decision_note is null or char_length(decision_note) <= 300),
  created_at timestamptz not null default now(),
  check ((status = 'given') = (advance_id is not null)),
  check (status <> 'refused' or char_length(coalesce(decision_note, '')) >= 3)
);
create index if not exists site_advance_requests_project_idx on site_advance_requests (project_id, created_at desc);
-- زوز ضغطات على «ابعث»: طلب واحد يستنّى
create unique index if not exists site_advance_requests_one_pending on site_advance_requests (project_id, user_id) where status = 'pending';
alter table site_advance_requests enable row level security;

-- القرار مرّة وحدة: طلب تقرّر ما يرجعش
create or replace function site_advance_requests_guard() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'site advance requests are never deleted';
  end if;
  if old.status <> 'pending' then
    raise exception 'site advance request already decided';
  end if;
  if new.project_id <> old.project_id or new.user_id <> old.user_id or new.amount <> old.amount or new.ref <> old.ref then
    raise exception 'site advance request is frozen';
  end if;
  return new;
end $$;

drop trigger if exists site_advance_requests_guard_trg on site_advance_requests;
create trigger site_advance_requests_guard_trg before update or delete on site_advance_requests
  for each row execute function site_advance_requests_guard();

-- «اعطي»: العهدة والطلب مع بعضهم. المبلغ ينجّم يكون أقلّ من المطلوب (موش أكثر)، ولعضو مازال في فريق الحضيرة برك.
create or replace function give_site_advance_request(
  p_request uuid, p_amount numeric, p_given_on date, p_method text, p_note text, p_actor uuid
) returns text
language plpgsql as $$
declare
  req site_advance_requests%rowtype;
  adv_id uuid;
  adv_ref text;
begin
  select * into req from site_advance_requests where id = p_request for update;
  if not found then
    raise exception 'request not found';
  end if;
  if req.status <> 'pending' then
    raise exception 'site advance request already decided';
  end if;
  if p_amount is null or p_amount <= 0 or p_amount > req.amount then
    raise exception 'amount invalid';
  end if;
  if not exists (select 1 from project_members m where m.project_id = req.project_id and m.user_id = req.user_id) then
    raise exception 'member invalid';
  end if;
  if exists (select 1 from projects p where p.id = req.project_id and p.status = 'archived') then
    raise exception 'project archived';
  end if;

  insert into site_advances (project_id, user_id, amount, given_on, method, note, created_by)
  values (req.project_id, req.user_id, round(p_amount, 3), p_given_on, p_method,
          left(coalesce(nullif(trim(p_note), ''), req.ref), 300), p_actor)
  returning id, ref into adv_id, adv_ref;

  update site_advance_requests
     set status = 'given', advance_id = adv_id, decided_by = p_actor, decided_at = now(),
         decision_note = left(nullif(trim(p_note), ''), 300)
   where id = req.id;
  return adv_ref;
end $$;

-- ── 2. الإشعارات ─────────────────────────────────────────────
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
    'staff.site_advance_request', 'site_advance_refused'
  ));

insert into notification_routes (kind, permission_code) values ('staff.site_advance_request', 'expenses.advance')
on conflict (kind) do nothing;

-- طلب جديد ← اللي يعطي العهدة (موش صاحب الطلب)، والرابط شاشة القرار
create or replace function on_site_advance_request() returns trigger
language plpgsql as $$
begin
  insert into notifications (user_id, kind, payload, link)
  select distinct u.id, 'staff.site_advance_request',
         jsonb_build_object('ref', new.ref, 'site', p.name, 'amount', new.amount, 'name', who.full_name),
         '/admin/projets/' || new.project_id || '/budget/ahda/' || new.id
    from users u
    join user_effective_permissions e on e.user_id = u.id
    join projects p on p.id = new.project_id
    left join users who on who.id = new.user_id
   where u.kind = 'staff' and u.status = 'active'
     and u.id <> new.user_id
     and e.permission_code = coalesce((select r.permission_code from notification_routes r where r.kind = 'staff.site_advance_request'), 'expenses.advance');
  return new;
exception when others then
  -- الإشعار ما يكسرش الطلب
  return new;
end $$;

drop trigger if exists site_advance_requests_new_trg on site_advance_requests;
create trigger site_advance_requests_new_trg after insert on site_advance_requests
  for each row execute function on_site_advance_request();

-- الطلب تقرّر (ولّا تلغى): إشعاراتو عند الكلّ مقروءة؛ الرفض ← صاحب الطلب بالسبب
create or replace function on_site_advance_request_decided() returns trigger
language plpgsql as $$
begin
  if old.status = 'pending' and new.status <> 'pending' then
    perform resolve_notifications(array['staff.site_advance_request'], new.ref);
    if new.status = 'refused' and new.decided_by is distinct from new.user_id then
      insert into notifications (user_id, kind, payload, link)
      select new.user_id, 'site_advance_refused',
             jsonb_build_object('ref', new.ref, 'site', p.name, 'amount', new.amount, 'note', left(coalesce(new.decision_note, ''), 160)),
             '/admin/chantiers/' || new.project_id || '/ahda'
        from projects p
        join users u on u.id = new.user_id and u.status = 'active'
       where p.id = new.project_id;
    end if;
  end if;
  return new;
exception when others then
  return new;
end $$;

drop trigger if exists site_advance_requests_decided_trg on site_advance_requests;
create trigger site_advance_requests_decided_trg after update on site_advance_requests
  for each row execute function on_site_advance_request_decided();

-- العهدة تسجّلت ← صاحبها، والرابط الكارطة اللي في أوّل صفحة الحضيرة
create or replace function on_site_advance_given() returns trigger
language plpgsql as $$
begin
  if new.created_by is distinct from new.user_id then
    insert into notifications (user_id, kind, payload, link)
    select new.user_id, 'site_advance_given', jsonb_build_object('ref', new.ref, 'site', p.name, 'amount', new.amount), '/admin/chantiers/' || new.project_id || '#ma-caisse'
      from projects p
      join users u on u.id = new.user_id and u.status = 'active'
     where p.id = new.project_id;
  end if;
  return new;
end $$;

-- ── 3. فريق الحضيرة ترجعلو الإشعارات ───────────────────────────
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
  -- المفتاح محلول: كلّ شيء، إلّا اللي يطلب مصادقة الإدارة على تقرير حضيرتو
  if new.kind in ('staff.report_submitted', 'staff.report_issue') then
    return null;
  end if;
  return new;
end $$;

update notification_settings set site_team = true, updated_at = now() where id;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
