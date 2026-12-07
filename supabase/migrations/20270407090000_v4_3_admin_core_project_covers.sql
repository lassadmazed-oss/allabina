-- V4, agent 3 (admin core), 07/12/2026: the photo on each project card of the admin list.
-- One row per project: its latest worksite photo (a photo chosen for the success story first). Additive: a view only.
-- Read by the server (service_role) only, like estimate_version_overview; the photo itself still goes through
-- /api/files/site/<id>, which checks who may see it.
create or replace view project_covers
with (security_invoker = true) as
select distinct on (m.project_id)
  m.project_id,
  m.id as media_id
from site_media m
where m.kind = 'photo'
  and m.storage_path is not null
  and m.discarded_at is null
order by m.project_id, m.in_story desc, m.created_at desc;

revoke all on project_covers from anon, authenticated;
grant select on project_covers to service_role;
