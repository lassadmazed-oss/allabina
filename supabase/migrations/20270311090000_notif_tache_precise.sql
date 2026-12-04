-- إشعار المهمّة يحلّ المهمّة بالضبط (04/12/2026، «باهي اعمل إشعار المهمّة يحلّ المهمّة بالضبط»).
-- قبل: «تعطاتك مهمّة» و«كملت مهمّة» يحلّو صفحة الحضيرة عند #taches، وتلوّج على المهمّة في الليستة.
-- توّا: مهمّة وحدة → شاشتها `/admin/chantiers/<الحضيرة>/taches/<المهمّة>`، ومعرّفها في الـpayload (task_id).
-- برشا مهامّ مع بعضها (مهامّ المرحلة الجاهزة) → يقعد إشعار واحد بعددها، يحلّ ليستة المهامّ في الحضيرة كيما قبل.
-- الزنادات نفسها (20270130090000_notifs_chantier.sql)؛ تتبدّل الدوال برك. والإشعارات القديمة تتصلّح كي عنوانها يدلّ على مهمّة وحدة.

-- ── 1. مهامّ جديدة ─────────────────────────────────────────
create or replace function on_site_tasks_added() returns trigger
language plpgsql as $$
begin
  insert into notifications (user_id, kind, payload, link)
  select g.assigned_to, 'site_task_assigned',
         jsonb_build_object('site', g.site, 'title', g.title, 'count', g.n, 'due', g.due)
           || case when g.n = 1 then jsonb_build_object('task_id', g.task_id) else '{}'::jsonb end,
         '/admin/chantiers/' || g.project_id || case when g.n = 1 then '/taches/' || g.task_id else '#taches' end
    from (
      select t.assigned_to, t.project_id, p.name as site,
             (array_agg(t.title order by t.due_date nulls last, t.title))[1] as title,
             (array_agg(t.id order by t.due_date nulls last, t.title))[1] as task_id,
             count(*) as n,
             min(t.due_date) as due
        from new_tasks t
        join projects p on p.id = t.project_id
        join users u on u.id = t.assigned_to and u.status = 'active'
       where t.assigned_to is distinct from t.created_by
       group by t.assigned_to, t.project_id, p.name
    ) g;
  return null;
end $$;

-- ── 2. تبدّل صاحبها، ولّا كملت ───────────────────────────────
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
           jsonb_build_object('site', site, 'title', new.title, 'count', 1, 'due', new.due_date, 'task_id', new.id),
           '/admin/chantiers/' || new.project_id || '/taches/' || new.id
      from users u
     where u.id = new.assigned_to and u.status = 'active';
  end if;

  -- كملت: اللي عملها، ورؤساء الحضيرة والمشروع — موش اللي كمّلها
  if new.status = 'done' and old.status is distinct from 'done' then
    select u.full_name into doer from users u where u.id = new.done_by;
    insert into notifications (user_id, kind, payload, link)
    select distinct x.uid, 'site_task_done',
           jsonb_build_object('site', site, 'title', new.title, 'name', doer, 'note', left(coalesce(new.done_note, ''), 160), 'task_id', new.id),
           '/admin/chantiers/' || new.project_id || '/taches/' || new.id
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

-- ── 3. الإشعارات القديمة ─────────────────────────────────────
-- إشعار على مهمّة وحدة، وعنوانها ما يتعاودش في حضيرتها → يحلّ المهمّة هذيكا. غيرو يقعد كيما هو (ليستة المهامّ).
with old as (
  select n.id,
         substring(n.link from '^/admin/chantiers/([0-9a-f-]{36})#taches$')::uuid as project_id,
         n.payload ->> 'title' as title
    from notifications n
   where n.kind in ('site_task_assigned', 'site_task_done')
     and n.link ~ '^/admin/chantiers/[0-9a-f-]{36}#taches$'
     and coalesce(n.payload ->> 'count', '1') = '1'
     and coalesce(n.payload ->> 'title', '') <> ''
), found as (
  select o.id, o.project_id, (array_agg(s.id))[1] as task_id
    from old o
    join site_tasks s on s.project_id = o.project_id and s.title = o.title
   group by o.id, o.project_id
  having count(*) = 1
)
update notifications n
   set link = '/admin/chantiers/' || f.project_id || '/taches/' || f.task_id,
       payload = n.payload || jsonb_build_object('task_id', f.task_id)
  from found f
 where n.id = f.id;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
