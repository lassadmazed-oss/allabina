-- الإشعارات ما تقعدش تطلع (29/11/2026، سيف: «شفت النوتيفيكاسيون هذه ديما تقعد تطلع حتى كان تجي وتشوف وتصادق …
-- ديما تقعد ديما تطلع. كي ننزل عليها تطلع لي … كلشي تتخبّى»).
--   1. seen_at: النافذة تطلع وحدها مرّة وحدة لكلّ إشعار (components/NotificationCenter.tsx). القديم الكلّ يتحسب شافو.
--   2. الحاجة كي تتقضّى (التقرير تصادق ولّا رجع، الديفي تقرّر، المطلب تحرّك، الشراء تقرّر…) إشعاراتها «للعمل»
--      تتعلّم مقروءة عند الكلّ اللي وصلهم — موش كان عند اللي قضاها.
--   3. مرّة وحدة: اللي تقضّى قبل اليوم وإشعارو مازال ما تقراش، يتعلّم مقروء.
-- الإشعار يتعلّم مقروء برك (read_at)، ما يتمسحش. وكلّ مشغّل محروس: مشكل فيه ما يوقفش العملية نفسها.

-- ── 1. طلع في النافذة ─────────────────────────────────────────
alter table notifications add column if not exists seen_at timestamptz;
update notifications set seen_at = coalesce(read_at, created_at) where seen_at is null;

-- إشعارات «للعمل» اللي مازالت مفتوحة، بنوعها ومرجعها
create index if not exists notifications_open_ref_idx on notifications (kind, (payload->>'ref')) where read_at is null;

-- ── 2. المساعد: إشعارات نوع + مرجع (+ مفاتيح أخرى) ← مقروءة ─────────
create or replace function resolve_notifications(p_kinds text[], p_ref text, p_match jsonb default '{}'::jsonb) returns void
language plpgsql as $$
begin
  if p_ref is null then
    return;
  end if;
  update notifications
     set read_at = now(), seen_at = coalesce(seen_at, now())
   where read_at is null
     and kind = any (p_kinds)
     and payload->>'ref' = p_ref
     and payload @> coalesce(p_match, '{}'::jsonb);
exception when others then
  -- الإشعار ما يكسرش العملية
  null;
end $$;

-- ── 3. المشغّلات ─────────────────────────────────────────────
-- تقرير الحضيرة: تصادق ولّا رجع للتصحيح
create or replace function resolve_on_site_report() returns trigger
language plpgsql as $$
begin
  if old.status = 'submitted' and new.status <> 'submitted' then
    perform resolve_notifications(array['staff.report_submitted'], new.ref);
  end if;
  return new;
exception when others then
  return new;
end $$;
drop trigger if exists site_reports_resolve_trg on site_reports;
create trigger site_reports_resolve_trg after update of status on site_reports
  for each row execute function resolve_on_site_report();

-- الديفي: النسخة تقرّرت (مصادقة، رفض، رجعت للتحضير)؛ والمصادق عليها تأرشفت
create or replace function resolve_on_estimate_version() returns trigger
language plpgsql as $$
declare
  v_ref text;
begin
  select e.ref into v_ref from cost_estimates e where e.id = new.estimate_id;
  if old.status = 'pending_validation' and new.status <> 'pending_validation' then
    perform resolve_notifications(array['staff.estimate_submitted'], v_ref, jsonb_build_object('version', new.version_no));
  end if;
  if old.status = 'validated' and new.status <> 'validated' then
    perform resolve_notifications(array['staff.estimate_validated'], v_ref, jsonb_build_object('version', new.version_no));
  end if;
  return new;
exception when others then
  return new;
end $$;
drop trigger if exists estimate_versions_resolve_trg on estimate_versions;
create trigger estimate_versions_resolve_trg after update of status on estimate_versions
  for each row execute function resolve_on_estimate_version();

-- الديفي المصادق عليه تبعث للحريف عرض
create or replace function resolve_on_client_offer() returns trigger
language plpgsql as $$
declare
  v_ref text;
  v_no int;
begin
  select e.ref, v.version_no into v_ref, v_no
    from estimate_versions v join cost_estimates e on e.id = v.estimate_id
   where v.id = new.version_id;
  perform resolve_notifications(array['staff.estimate_validated'], v_ref, jsonb_build_object('version', v_no));
  return new;
exception when others then
  return new;
end $$;
drop trigger if exists client_offers_resolve_trg on client_offers;
create trigger client_offers_resolve_trg after insert on client_offers
  for each row execute function resolve_on_client_offer();

-- المطلب: خرج من «جديد»، تحرّك بعد التكملة، ولّا تحطّ في السلّة
create or replace function resolve_on_housing_request() returns trigger
language plpgsql as $$
begin
  if old.status = 'new' and new.status <> 'new' then
    perform resolve_notifications(array['staff.request_new'], new.ref);
  end if;
  if old.status is distinct from new.status then
    perform resolve_notifications(array['staff.complement'], new.ref);
  end if;
  if old.deleted_at is null and new.deleted_at is not null then
    perform resolve_notifications(array['staff.request_new', 'staff.complement', 'staff.client_document', 'staff.offer_answered'], new.ref);
  end if;
  return new;
exception when others then
  return new;
end $$;
drop trigger if exists housing_requests_resolve_trg on housing_requests;
create trigger housing_requests_resolve_trg after update of status, deleted_at on housing_requests
  for each row execute function resolve_on_housing_request();

-- الحريف تحطّ في السلّة
create or replace function resolve_on_citizen() returns trigger
language plpgsql as $$
begin
  if old.deleted_at is null and new.deleted_at is not null then
    perform resolve_notifications(array['staff.citizen_new'], new.ref);
  end if;
  return new;
exception when others then
  return new;
end $$;
drop trigger if exists citizens_resolve_trg on citizens;
create trigger citizens_resolve_trg after update of deleted_at on citizens
  for each row execute function resolve_on_citizen();

-- طلب الشراء: تقرّر؛ والمصادق عليه تعمل بيه بون كوموند ولّا تبطّل
create or replace function resolve_on_purchase_request() returns trigger
language plpgsql as $$
begin
  if old.status = 'submitted' and new.status <> 'submitted' then
    perform resolve_notifications(array['staff.purchase_submitted'], new.ref);
  end if;
  if old.status = 'validated' and new.status in ('ordered', 'cancelled') then
    perform resolve_notifications(array['staff.purchase_validated'], new.ref);
  end if;
  return new;
exception when others then
  return new;
end $$;
drop trigger if exists purchase_requests_resolve_trg on purchase_requests;
create trigger purchase_requests_resolve_trg after update of status on purchase_requests
  for each row execute function resolve_on_purchase_request();

-- سلعة الحضيرة ونقلتها: تقرّرت
create or replace function resolve_on_site_need() returns trigger
language plpgsql as $$
begin
  if old.status = 'sent' and new.status <> 'sent' then
    perform resolve_notifications(array['staff.site_need'], new.ref);
  end if;
  return new;
exception when others then
  return new;
end $$;
drop trigger if exists site_needs_resolve_trg on site_needs;
create trigger site_needs_resolve_trg after update of status on site_needs
  for each row execute function resolve_on_site_need();

create or replace function resolve_on_site_transport() returns trigger
language plpgsql as $$
begin
  if old.status = 'sent' and new.status <> 'sent' then
    perform resolve_notifications(array['staff.site_transport'], new.ref);
  end if;
  return new;
exception when others then
  return new;
end $$;
drop trigger if exists site_transports_resolve_trg on site_transports;
create trigger site_transports_resolve_trg after update of status on site_transports
  for each row execute function resolve_on_site_transport();

-- سوم مقترح من شريك: كي ما يقعد حتّى سوم يستنّى على نفس المادّة (المرجع متاع المادّة، موش السوم)
create or replace function resolve_on_material_price() returns trigger
language plpgsql as $$
declare
  v_ref text;
begin
  if old.status = 'pending' and new.status <> 'pending'
     and not exists (select 1 from material_prices p where p.material_id = new.material_id and p.status = 'pending') then
    select m.ref into v_ref from materials m where m.id = new.material_id;
    perform resolve_notifications(array['staff.price_proposed'], v_ref);
  end if;
  return new;
exception when others then
  return new;
end $$;
drop trigger if exists material_prices_resolve_trg on material_prices;
create trigger material_prices_resolve_trg after update of status on material_prices
  for each row execute function resolve_on_material_price();

-- مادّة مقترحة، قطعة الاختيارات، بنّار، باك، نموذج، مطلب محترف
create or replace function resolve_on_material() returns trigger
language plpgsql as $$
begin
  if old.status = 'pending' and new.status <> 'pending' then
    perform resolve_notifications(array['staff.material_proposed'], new.ref);
  end if;
  return new;
exception when others then
  return new;
end $$;
drop trigger if exists materials_resolve_trg on materials;
create trigger materials_resolve_trg after update of status on materials
  for each row execute function resolve_on_material();

create or replace function resolve_on_partner_article() returns trigger
language plpgsql as $$
begin
  if old.status = 'pending' and new.status <> 'pending' then
    perform resolve_notifications(array['staff.article_pending'], new.ref);
  end if;
  return new;
exception when others then
  return new;
end $$;
drop trigger if exists partner_articles_resolve_trg on partner_articles;
create trigger partner_articles_resolve_trg after update of status on partner_articles
  for each row execute function resolve_on_partner_article();

create or replace function resolve_on_supplier() returns trigger
language plpgsql as $$
begin
  if old.banner_status = 'pending' and new.banner_status is distinct from 'pending' then
    perform resolve_notifications(array['staff.banner_pending'], new.ref);
  end if;
  if old.requested_pack is not null and new.requested_pack is null then
    perform resolve_notifications(array['staff.pack_request'], new.ref);
  end if;
  return new;
exception when others then
  return new;
end $$;
drop trigger if exists suppliers_resolve_trg on suppliers;
create trigger suppliers_resolve_trg after update of banner_status, requested_pack on suppliers
  for each row execute function resolve_on_supplier();

create or replace function resolve_on_house_model() returns trigger
language plpgsql as $$
begin
  if old.submitted_at is not null and (new.submitted_at is null or (old.status = 'draft' and new.status <> 'draft')) then
    perform resolve_notifications(array['staff.model_submitted'], new.ref);
  end if;
  return new;
exception when others then
  return new;
end $$;
drop trigger if exists house_models_resolve_trg on house_models;
create trigger house_models_resolve_trg after update of status, submitted_at on house_models
  for each row execute function resolve_on_house_model();

create or replace function resolve_on_pro_application() returns trigger
language plpgsql as $$
begin
  if old.status = 'new' and new.status <> 'new' then
    perform resolve_notifications(array['staff.pro_application'], new.ref);
  end if;
  return new;
exception when others then
  return new;
end $$;
drop trigger if exists pro_applications_resolve_trg on pro_applications;
create trigger pro_applications_resolve_trg after update of status on pro_applications
  for each row execute function resolve_on_pro_application();

-- طلب إشهار: ما عندوش مرجع — نفس لحظة الكتابة (created_at) ونفس الاسم
create or replace function resolve_on_ad_request() returns trigger
language plpgsql as $$
begin
  if old.status = 'new' and new.status <> 'new' then
    update notifications
       set read_at = now(), seen_at = coalesce(seen_at, now())
     where read_at is null
       and kind = 'staff.ad_request'
       and created_at = new.created_at
       and payload->>'name' is not distinct from new.full_name;
  end if;
  return new;
exception when others then
  return new;
end $$;
drop trigger if exists ad_requests_resolve_trg on ad_requests;
create trigger ad_requests_resolve_trg after update of status on ad_requests
  for each row execute function resolve_on_ad_request();

-- الميتري المصادق عليه: خرج منو الديفي، ولّا تأرشف
create or replace function resolve_on_metre() returns trigger
language plpgsql as $$
begin
  if (old.estimate_id is null and new.estimate_id is not null) or (new.status = 'archived' and old.status is distinct from 'archived') then
    perform resolve_notifications(array['staff.metre_validated'], new.ref);
  end if;
  return new;
exception when others then
  return new;
end $$;
drop trigger if exists metres_resolve_trg on metres;
create trigger metres_resolve_trg after update of status, estimate_id on metres
  for each row execute function resolve_on_metre();

-- مهمّة معماري: العرض تقرّر، والخدمة المسلّمة تقبلت ولّا رجعت
create or replace function resolve_on_architect_mission() returns trigger
language plpgsql as $$
begin
  if old.status = 'offered' and new.status in ('accepted', 'refused', 'cancelled', 'declined') then
    perform resolve_notifications(array['staff.mission'], new.ref, '{"event": "offer"}'::jsonb);
  end if;
  if old.status = 'delivered' and new.status in ('done', 'accepted') then
    perform resolve_notifications(array['staff.mission'], new.ref, '{"event": "delivered"}'::jsonb);
  end if;
  return new;
exception when others then
  return new;
end $$;
drop trigger if exists architect_missions_resolve_trg on architect_missions;
create trigger architect_missions_resolve_trg after update of status on architect_missions
  for each row execute function resolve_on_architect_mission();

-- كلمة سرّ منسية: ما بقى حتّى طلب يستنّى لنفس الحريف (الرابط فيه معرّفو)
create or replace function resolve_on_password_reset() returns trigger
language plpgsql as $$
begin
  if old.status = 'pending' and new.status <> 'pending'
     and not exists (select 1 from password_reset_requests r where r.citizen_id = new.citizen_id and r.status = 'pending') then
    update notifications
       set read_at = now(), seen_at = coalesce(seen_at, now())
     where read_at is null
       and kind = 'staff.password_reset'
       and link = '/admin/citoyens/' || new.citizen_id || '#account';
  end if;
  return new;
exception when others then
  return new;
end $$;
drop trigger if exists password_reset_requests_resolve_trg on password_reset_requests;
create trigger password_reset_requests_resolve_trg after update of status on password_reset_requests
  for each row execute function resolve_on_password_reset();

-- ── 4. مرّة وحدة: اللي تقضّى قبل اليوم ──────────────────────────
update notifications n set read_at = now()
 where n.read_at is null and n.kind = 'staff.report_submitted'
   and exists (select 1 from site_reports r where r.ref = n.payload->>'ref' and r.status <> 'submitted');

update notifications n set read_at = now()
 where n.read_at is null and n.kind = 'staff.estimate_submitted'
   and exists (select 1 from estimate_versions v join cost_estimates e on e.id = v.estimate_id
                where e.ref = n.payload->>'ref' and v.version_no::text = n.payload->>'version' and v.status <> 'pending_validation');

update notifications n set read_at = now()
 where n.read_at is null and n.kind = 'staff.estimate_validated'
   and exists (select 1 from estimate_versions v join cost_estimates e on e.id = v.estimate_id
                where e.ref = n.payload->>'ref' and v.version_no::text = n.payload->>'version'
                  and (v.status <> 'validated' or exists (select 1 from client_offers o where o.version_id = v.id)));

update notifications n set read_at = now()
 where n.read_at is null and n.kind = 'staff.request_new'
   and exists (select 1 from housing_requests r where r.ref = n.payload->>'ref' and (r.status <> 'new' or r.deleted_at is not null));

update notifications n set read_at = now()
 where n.read_at is null and n.kind in ('staff.complement', 'staff.client_document', 'staff.offer_answered')
   and exists (select 1 from housing_requests r where r.ref = n.payload->>'ref' and r.deleted_at is not null);

update notifications n set read_at = now()
 where n.read_at is null and n.kind = 'staff.citizen_new'
   and exists (select 1 from citizens c where c.ref = n.payload->>'ref' and c.deleted_at is not null);

update notifications n set read_at = now()
 where n.read_at is null and n.kind = 'staff.purchase_submitted'
   and exists (select 1 from purchase_requests p where p.ref = n.payload->>'ref' and p.status <> 'submitted');

update notifications n set read_at = now()
 where n.read_at is null and n.kind = 'staff.purchase_validated'
   and exists (select 1 from purchase_requests p where p.ref = n.payload->>'ref' and p.status in ('ordered', 'cancelled'));

update notifications n set read_at = now()
 where n.read_at is null and n.kind = 'staff.site_need'
   and exists (select 1 from site_needs s where s.ref = n.payload->>'ref' and s.status <> 'sent');

update notifications n set read_at = now()
 where n.read_at is null and n.kind = 'staff.site_transport'
   and exists (select 1 from site_transports s where s.ref = n.payload->>'ref' and s.status <> 'sent');

update notifications n set read_at = now()
 where n.read_at is null and n.kind = 'staff.price_proposed'
   and exists (select 1 from materials m where m.ref = n.payload->>'ref'
                 and not exists (select 1 from material_prices p where p.material_id = m.id and p.status = 'pending'));

update notifications n set read_at = now()
 where n.read_at is null and n.kind = 'staff.material_proposed'
   and exists (select 1 from materials m where m.ref = n.payload->>'ref' and m.status <> 'pending');

update notifications n set read_at = now()
 where n.read_at is null and n.kind = 'staff.article_pending'
   and exists (select 1 from partner_articles a where a.ref = n.payload->>'ref' and a.status <> 'pending');

update notifications n set read_at = now()
 where n.read_at is null and n.kind = 'staff.banner_pending'
   and exists (select 1 from suppliers s where s.ref = n.payload->>'ref' and s.banner_status is distinct from 'pending');

update notifications n set read_at = now()
 where n.read_at is null and n.kind = 'staff.pack_request'
   and exists (select 1 from suppliers s where s.ref = n.payload->>'ref' and s.requested_pack is null);

update notifications n set read_at = now()
 where n.read_at is null and n.kind = 'staff.model_submitted'
   and exists (select 1 from house_models h where h.ref = n.payload->>'ref' and (h.submitted_at is null or h.status <> 'draft'));

update notifications n set read_at = now()
 where n.read_at is null and n.kind = 'staff.pro_application'
   and exists (select 1 from pro_applications a where a.ref = n.payload->>'ref' and a.status <> 'new');

update notifications n set read_at = now()
 where n.read_at is null and n.kind = 'staff.ad_request'
   and exists (select 1 from ad_requests a where a.created_at = n.created_at and a.full_name is not distinct from n.payload->>'name' and a.status <> 'new');

update notifications n set read_at = now()
 where n.read_at is null and n.kind = 'staff.metre_validated'
   and exists (select 1 from metres m where m.ref = n.payload->>'ref' and (m.estimate_id is not null or m.status = 'archived'));

update notifications n set read_at = now()
 where n.read_at is null and n.kind = 'staff.mission'
   and exists (select 1 from architect_missions a where a.ref = n.payload->>'ref'
                 and ((n.payload->>'event' = 'offer' and a.status <> 'offered') or (n.payload->>'event' = 'delivered' and a.status <> 'delivered')));

update notifications n set read_at = now()
 where n.read_at is null and n.kind = 'staff.password_reset'
   and not exists (select 1 from password_reset_requests r
                    where r.status = 'pending' and n.link = '/admin/citoyens/' || r.citizen_id || '#account');

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
