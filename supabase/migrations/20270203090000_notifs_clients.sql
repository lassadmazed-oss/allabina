-- إشعارات الحرفاء والديفي — الدفعة الرابعة من «ديما تجي نوتيفيكاسيون أي حاجة» (28/11/2026، صاحب المشروع:
-- «إيه، ابدا»). الإشعار للّي يهمّو، موش للّي عمل الحاجة؛ ولا واحد لفريق الحضيرة (قاعدتو: الإدارة برك).
--   1. مطلب تعطى لواحد من الفريق يتبّعو ← هو (موش كي يعطيه لروحو وهو يعمل المطلب).
--   2. الحريف رفع وثيقة في مطلبو ← اللي يتبّع المطلب، ولّا اللي يسيّرو المطالب إن ما فمّاش.
--   3. الفريق زاد وثيقة في ملفّ الحريف ← الحريف.
--   4. عرض تسحب من الحريف ← الحريف.
--   5. القرار في ديفي (مصادق / مرفوض بالسبب) ← اللي حضّرو؛ تصادق ← اللي يبعثو العروض للحرفاء.
--   6. ميتري تصادق عليه ← اللي يحضّرو الديفيات.

-- ── 1. الأنواع ──────────────────────────────────────────────
-- القائمة كلّها تُعاد كتابتها مع كلّ نوع جديد (من 20270201090000_notifs_partenaires.sql)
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
    'estimate_decided', 'staff.estimate_validated', 'staff.metre_validated'
  ));

insert into notification_routes (kind, permission_code) values
  ('staff.client_document', 'citizens.requests'),
  ('staff.estimate_validated', 'citizens.offer'),
  ('staff.metre_validated', 'estimates.prepare')
on conflict (kind) do nothing;

-- ── 2. المطلب تعطى لواحد يتبّعو ─────────────────────────────
create or replace function on_request_assigned() returns trigger
language plpgsql as $$
begin
  if new.assigned_to is not null
     and ((tg_op = 'INSERT' and new.assigned_to is distinct from new.created_by)
          or (tg_op = 'UPDATE' and new.assigned_to is distinct from old.assigned_to)) then
    insert into notifications (user_id, kind, payload, link)
    select new.assigned_to, 'request_assigned',
           jsonb_build_object('ref', new.ref, 'name', (select c.full_name from citizens c where c.id = new.citizen_id)),
           '/admin/demandes/' || new.id
      from users u
     where u.id = new.assigned_to and u.status = 'active';
  end if;
  return new;
end $$;

drop trigger if exists housing_requests_assigned_trg on housing_requests;
create trigger housing_requests_assigned_trg after insert or update of assigned_to on housing_requests
  for each row execute function on_request_assigned();

-- ── 3. الوثائق: من الحريف للفريق، ومن الفريق للحريف ─────────
create or replace function on_application_document() returns trigger
language plpgsql as $$
declare
  r record;
begin
  select h.id, h.ref, h.assigned_to, c.user_id as client, c.full_name as name
    into r
    from housing_requests h
    join citizens c on c.id = h.citizen_id
   where h.id = new.request_id;
  if not found then
    return new;
  end if;

  if new.uploaded_by is not null and new.uploaded_by is not distinct from r.client then
    -- الحريف رفعها: اللي يتبّع المطلب، ولّا اللي يسيّرو المطالب
    if r.assigned_to is not null then
      insert into notifications (user_id, kind, payload, link)
      select r.assigned_to, 'staff.client_document', jsonb_build_object('ref', r.ref, 'name', r.name, 'title', left(new.title, 120)),
             '/admin/demandes/' || r.id || '#documents'
        from users u
       where u.id = r.assigned_to and u.status = 'active';
    else
      perform notify_staff('citizens.requests', 'staff.client_document',
        jsonb_build_object('ref', r.ref, 'name', r.name, 'title', left(new.title, 120)), '/admin/demandes/' || r.id || '#documents');
    end if;
  elsif r.client is not null then
    -- الفريق زادها: الحريف
    insert into notifications (user_id, kind, payload, link)
    select r.client, 'client_document_added', jsonb_build_object('ref', r.ref, 'title', left(new.title, 120)),
           '/citoyen/demandes/' || r.id || '#documents'
      from users u
     where u.id = r.client and u.status = 'active';
  end if;
  return new;
end $$;

drop trigger if exists application_documents_notify_trg on application_documents;
create trigger application_documents_notify_trg after insert on application_documents
  for each row execute function on_application_document();

-- ── 4. عرض تسحب ─────────────────────────────────────────────
create or replace function on_offer_withdrawn() returns trigger
language plpgsql as $$
begin
  if new.status = 'withdrawn' and old.status is distinct from 'withdrawn' then
    insert into notifications (user_id, kind, payload, link)
    select c.user_id, 'offer_withdrawn', jsonb_build_object('ref', h.ref, 'offer', new.ref), '/citoyen/demandes/' || h.id
      from housing_requests h
      join citizens c on c.id = h.citizen_id
      join users u on u.id = c.user_id and u.status = 'active'
     where h.id = new.request_id;
  end if;
  return new;
end $$;

drop trigger if exists client_offers_withdrawn_trg on client_offers;
create trigger client_offers_withdrawn_trg after update of status on client_offers
  for each row execute function on_offer_withdrawn();

-- ── 5. القرار في الديفي ─────────────────────────────────────
create or replace function on_estimate_decided() returns trigger
language plpgsql as $$
declare
  e record;
  preparer uuid := coalesce(new.submitted_by, new.created_by);
  link text := '/admin/devis/' || new.id;
begin
  if old.status is distinct from 'pending_validation' or new.status not in ('validated', 'refused') then
    return new;
  end if;
  select ce.ref, p.name as site into e
    from cost_estimates ce left join projects p on p.id = ce.project_id
   where ce.id = new.estimate_id;

  -- اللي حضّرو: القرار، والسبب كي يترفض
  insert into notifications (user_id, kind, payload, link)
  select preparer, 'estimate_decided',
         jsonb_build_object('ref', e.ref, 'version', new.version_no, 'site', e.site, 'status', new.status, 'note', left(coalesce(new.decision_note, ''), 160)),
         link
    from users u
   where u.id = preparer and u.status = 'active' and preparer is distinct from new.decided_by;
  -- تصادق: اللي يبعثو العروض للحرفاء
  if new.status = 'validated' then
    perform notify_staff_except('citizens.offer', 'staff.estimate_validated',
      jsonb_build_object('ref', e.ref, 'version', new.version_no, 'site', e.site), link, new.decided_by, preparer);
  end if;
  return new;
end $$;

drop trigger if exists estimate_versions_decided_trg on estimate_versions;
create trigger estimate_versions_decided_trg after update of status on estimate_versions
  for each row execute function on_estimate_decided();

-- ── 6. ميتري تصادق عليه ─────────────────────────────────────
create or replace function on_metre_validated() returns trigger
language plpgsql as $$
begin
  if new.status = 'validated' and old.status is distinct from 'validated' then
    perform notify_staff_except('estimates.prepare', 'staff.metre_validated',
      jsonb_build_object('ref', new.ref, 'title', new.title, 'site', (select p.name from projects p where p.id = new.project_id)),
      '/admin/metres/' || new.id, new.validated_by, null);
  end if;
  return new;
end $$;

drop trigger if exists metres_validated_trg on metres;
create trigger metres_validated_trg after update of status on metres
  for each row execute function on_metre_validated();

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
