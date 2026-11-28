-- إشعارات الحضيرة (28/11/2026، صاحب المشروع: «دونك كمل على النوتيفيكاسيون، ديما تجي نوتيفيكاسيون أي حاجة»).
-- الدفعة الأولى من جرد الإشعارات: كلّ حدث في الحضيرة يهمّ واحد آخر يوصلو إشعار في الجرس.
--   1. التقرير رجع للتصحيح ← اللي بعثو وكلّ من كتب فيه سطر، بالسبب.
--   2. التقرير تصادق عليه ← اللي بعثو.
--   3. مهمّة تعطات لواحد (جديدة ولّا تبدّل صاحبها) ← هو، موش كي يعطيها لروحو. المهامّ الجاهزة المحمّلة مع بعضها
--      ← إشعار واحد بعددها.
--   4. مهمّة كملت ← اللي عملها في الأوّل ورؤساء الحضيرة والمشروع، موش اللي كمّلها.
--   5. واحد تزاد لفريق حضيرة ← هو، موش كي يزيد روحو.
--   6. تسبقة فلوس تسجّلت باسم واحد ← هو، موش كي يسجّلها لروحو.
--   7. سلعة الحضيرة تصادق عليها ← اللي يعملو طلبات الشراء (الطريق يتبدّل)، موش اللي صادق.

-- ── 1. الأنواع ──────────────────────────────────────────────
-- القائمة كلّها تُعاد كتابتها مع كلّ نوع جديد (من 20270129090000_mochkel_rapport.sql)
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
    'staff.site_need_approved'
  ));

insert into notification_routes (kind, permission_code) values ('staff.site_need_approved', 'purchases.request')
on conflict (kind) do nothing;

-- ── 2. التقرير: رجع للتصحيح، ولّا تصادق عليه ─────────────────
create or replace function on_site_report_reviewed() returns trigger
language plpgsql as $$
declare
  site text;
  link text := '/admin/chantiers/' || new.project_id || '/rapport/' || to_char(new.report_date, 'YYYY-MM-DD') || '?step=envoi';
begin
  if old.status is distinct from 'submitted' or new.status not in ('draft', 'validated') then
    return new;
  end if;
  select p.name into site from projects p where p.id = new.project_id;

  if new.status = 'draft' then
    -- اللي بعثو، وكلّ من كتب سطر في التقرير: السبب يتقرا في الإشعار
    insert into notifications (user_id, kind, payload, link)
    select distinct x.uid, 'site_report_returned',
           jsonb_build_object('ref', new.ref, 'date', new.report_date, 'site', site, 'note', left(coalesce(new.return_note, ''), 160)),
           link
      from (select old.submitted_by as uid union select e.author_id from site_report_entries e where e.report_id = new.id) x
      join users u on u.id = x.uid and u.status = 'active'
     where x.uid is not null;
  elsif old.submitted_by is not null then
    insert into notifications (user_id, kind, payload, link)
    select old.submitted_by, 'site_report_validated', jsonb_build_object('ref', new.ref, 'date', new.report_date, 'site', site), link
      from users u
     where u.id = old.submitted_by and u.status = 'active';
  end if;
  return new;
end $$;

drop trigger if exists site_reports_reviewed_trg on site_reports;
create trigger site_reports_reviewed_trg after update of status on site_reports
  for each row execute function on_site_report_reviewed();

-- ── 3. المهامّ: تعطات لواحد ─────────────────────────────────
-- جديدة: إشعار واحد لكلّ واحد في كلّ حضيرة، بعدد مهامّو (المهامّ الجاهزة تتحمّل مع بعضها)
create or replace function on_site_tasks_added() returns trigger
language plpgsql as $$
begin
  insert into notifications (user_id, kind, payload, link)
  select t.assigned_to, 'site_task_assigned',
         jsonb_build_object('site', p.name, 'title', (array_agg(t.title order by t.due_date nulls last, t.title))[1], 'count', count(*), 'due', min(t.due_date)),
         '/admin/chantiers/' || t.project_id || '#taches'
    from new_tasks t
    join projects p on p.id = t.project_id
    join users u on u.id = t.assigned_to and u.status = 'active'
   where t.assigned_to is distinct from t.created_by
   group by t.assigned_to, t.project_id, p.name;
  return null;
end $$;

drop trigger if exists site_tasks_added_trg on site_tasks;
create trigger site_tasks_added_trg after insert on site_tasks
  referencing new table as new_tasks
  for each statement execute function on_site_tasks_added();

-- تبدّل صاحبها، ولّا كملت
create or replace function on_site_task_changed() returns trigger
language plpgsql as $$
declare
  site text;
  doer text;
begin
  select p.name into site from projects p where p.id = new.project_id;

  -- تعطات لواحد آخر (موش كي ياخذها هو بروحو وهو يبدّل حالتها)
  if new.assigned_to is not null and new.assigned_to is distinct from old.assigned_to
     and new.status <> 'done' and new.status is not distinct from old.status then
    insert into notifications (user_id, kind, payload, link)
    select new.assigned_to, 'site_task_assigned',
           jsonb_build_object('site', site, 'title', new.title, 'count', 1, 'due', new.due_date),
           '/admin/chantiers/' || new.project_id || '#taches'
      from users u
     where u.id = new.assigned_to and u.status = 'active';
  end if;

  -- كملت: اللي عملها، ورؤساء الحضيرة والمشروع — موش اللي كمّلها
  if new.status = 'done' and old.status is distinct from 'done' then
    select u.full_name into doer from users u where u.id = new.done_by;
    insert into notifications (user_id, kind, payload, link)
    select distinct x.uid, 'site_task_done',
           jsonb_build_object('site', site, 'title', new.title, 'name', doer, 'note', left(coalesce(new.done_note, ''), 160)),
           '/admin/chantiers/' || new.project_id || '#taches'
      from (
        select new.created_by as uid
        union
        select m.user_id from project_members m where m.project_id = new.project_id and m.site_role in ('chef_projet', 'chef_chantier')
      ) x
      join users u on u.id = x.uid and u.status = 'active'
     where x.uid is not null and x.uid is distinct from new.done_by;
  end if;
  return new;
end $$;

drop trigger if exists site_tasks_changed_trg on site_tasks;
create trigger site_tasks_changed_trg after update of assigned_to, status on site_tasks
  for each row execute function on_site_task_changed();

-- ── 4. الفريق: تزاد لحضيرة ──────────────────────────────────
create or replace function on_site_member_added() returns trigger
language plpgsql as $$
begin
  if new.added_by is distinct from new.user_id then
    insert into notifications (user_id, kind, payload, link)
    select new.user_id, 'site_member_added', jsonb_build_object('site', p.name, 'role', new.site_role), '/admin/chantiers/' || new.project_id
      from projects p
      join users u on u.id = new.user_id and u.status = 'active'
     where p.id = new.project_id;
  end if;
  return new;
end $$;

drop trigger if exists project_members_added_trg on project_members;
create trigger project_members_added_trg after insert on project_members
  for each row execute function on_site_member_added();

-- ── 5. تسبقة فلوس باسمو ─────────────────────────────────────
create or replace function on_site_advance_given() returns trigger
language plpgsql as $$
begin
  if new.created_by is distinct from new.user_id then
    insert into notifications (user_id, kind, payload, link)
    select new.user_id, 'site_advance_given', jsonb_build_object('ref', new.ref, 'site', p.name, 'amount', new.amount), '/admin/chantiers/' || new.project_id || '#avances'
      from projects p
      join users u on u.id = new.user_id and u.status = 'active'
     where p.id = new.project_id;
  end if;
  return new;
end $$;

drop trigger if exists site_advances_given_trg on site_advances;
create trigger site_advances_given_trg after insert on site_advances
  for each row execute function on_site_advance_given();

-- ── 6. سلعة الحضيرة تصادق عليها: للّي يشريو ─────────────────
-- نفس دالّة 20270104093000_droits_finances.sql، والفرع الجديد: الموافقة تمشي زادة للّي يعملو طلبات الشراء
create or replace function on_site_need_event() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    perform notify_staff('purchases.needs', 'staff.site_need', jsonb_build_object('ref', new.ref), '/admin/achats#besoins');
  elsif new.status is distinct from old.status and new.status in ('approved', 'refused') then
    insert into notifications (user_id, kind, payload, link)
    values (new.requested_by, 'site_need_decided', jsonb_build_object('ref', new.ref, 'status', new.status), '/admin/chantiers/' || new.project_id);
    if new.status = 'approved' then
      insert into notifications (user_id, kind, payload, link)
      select distinct u.id, 'staff.site_need_approved',
             jsonb_build_object('ref', new.ref, 'site', (select p.name from projects p where p.id = new.project_id)),
             '/admin/achats#besoins'
        from users u
        join user_effective_permissions e on e.user_id = u.id
       where u.kind = 'staff' and u.status = 'active'
         and u.id is distinct from new.decided_by
         and u.id is distinct from new.requested_by
         and e.permission_code = coalesce((select r.permission_code from notification_routes r where r.kind = 'staff.site_need_approved'), 'purchases.request');
    end if;
  end if;
  return new;
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
