-- الحرفاء والمطالب: سلّة ومسح نهائي (29/11/2026، صاحب المشروع: «الكليونات اللي موجودين معناها المطالب الموجودين، دونك نحب
-- أكسي أنا باش نفسخ حاجة … نفسخهم نعاود نرجعهم … حتى الكليون بحد ذاته تعطيني لاكسي لي أني سيبريميه … خاطر توا صراحة
-- كله تجارب»؛ واختار: «سلّة + مسح نهائي» و«كل شيء متاعو»).
--
-- 1. العلامة citizens.delete (المدير العامّ؛ والإدارة تعطيها لشكون تحبّ من بطاقتو).
-- 2. السلّة: الحريف ولّا المطلب يتخبّى من القوائم (deleted_at) ويرجع بضغطة.
-- 3. المسح النهائي من السلّة (purge_citizen): الحريف، مطالبو ووثائقها وتاريخها، «مشروعي» واختياراتو، العروض، وكلّ
--    مشروع مربوط بيه وحدو وما فيهوش حضيرة (الديفيات والميترات ووثائقو). مشروع فيه حضيرة (تقارير، شراءات، مصاريف،
--    تسبقات، نقلات…) ما يتمسحش من هنا: يقعد ويتقال. سجلّ المتابعة (audit_logs) ما يتمسّش.
--    الحراس اللي يمنعو المسح يخلّيوه في وضع «المسح النهائي» برك (labina.purge، داخل الدالّة).

-- ── 1. العلامة ───────────────────────────────────────────────
insert into permissions (code, module, label_ar, label_fr) values
  ('citizens.delete', 'citizens',
   'يحذف الحرفاء والمطالب (السلّة) ويمسحهم نهائيًا مع كلّ ما يتبعهم',
   'Supprime clients et demandes (corbeille) et les efface définitivement avec tout ce qui en dépend')
on conflict (code) do nothing;

insert into role_permissions (role_id, permission_code)
select r.id, p.code
from (values
  ('super_admin', 'citizens.delete')
) as m (role_code, permission_code)
join roles r on r.code = m.role_code
join permissions p on p.code = m.permission_code
on conflict do nothing;

-- ── 2. السلّة ────────────────────────────────────────────────
alter table citizens add column if not exists deleted_at timestamptz;
alter table citizens add column if not exists deleted_by uuid references users (id);
alter table housing_requests add column if not exists deleted_at timestamptz;
alter table housing_requests add column if not exists deleted_by uuid references users (id);
create index if not exists citizens_deleted_idx on citizens (deleted_at) where deleted_at is not null;
create index if not exists housing_requests_deleted_idx on housing_requests (deleted_at) where deleted_at is not null;

-- ── 3. الحراس: المسح يتعدّى في وضع المسح النهائي برك ──────────
create or replace function append_only_guard() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' and coalesce(current_setting('labina.purge', true), '') = 'on' then
    return old;
  end if;
  raise exception '%: append-only — no update, no delete', tg_table_name;
end $$;

create or replace function client_offers_guard() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    if coalesce(current_setting('labina.purge', true), '') = 'on' then
      return old;
    end if;
    raise exception 'client_offers: no delete — offers are kept';
  end if;
  if coalesce(current_setting('labina.offer_change', true), '') <> 'on' then
    raise exception 'client_offers: changes go through the offer functions';
  end if;
  if old.status <> 'sent' then
    raise exception 'client_offers: this offer is closed';
  end if;
  if (to_jsonb(new) - 'status' - 'responded_by' - 'responded_at' - 'response_note' - 'closed_by' - 'closed_at')
     is distinct from (to_jsonb(old) - 'status' - 'responded_by' - 'responded_at' - 'response_note' - 'closed_by' - 'closed_at') then
    raise exception 'client_offers: an offer is frozen once sent';
  end if;
  return new;
end $$;

create or replace function client_project_frozen() returns trigger
language plpgsql as $$
declare
  v_status text;
begin
  if tg_op = 'DELETE' and coalesce(current_setting('labina.purge', true), '') = 'on' then
    return old;
  end if;
  if tg_table_name = 'client_projects' then
    if old.status = 'sent' and (
      new.housing_type is distinct from old.housing_type or new.area_m2 is distinct from old.area_m2
      or new.floors is distinct from old.floors or new.model_id is distinct from old.model_id
      or new.architect_id is distinct from old.architect_id or new.status is distinct from old.status
      or new.sent_snapshot is distinct from old.sent_snapshot or new.citizen_id is distinct from old.citizen_id
    ) then
      raise exception 'client_projects: a sent project is frozen';
    end if;
    return new;
  end if;
  select status into v_status from client_projects where id = coalesce(new.project_id, old.project_id);
  if v_status = 'sent' then
    raise exception 'client_project_choices: a sent project is frozen';
  end if;
  return coalesce(new, old);
end $$;

create or replace function estimate_lines_guard() returns trigger
language plpgsql as $$
declare
  v_version uuid;
  v_status estimate_status;
begin
  if tg_op = 'DELETE' and coalesce(current_setting('labina.purge', true), '') = 'on' then
    return old;
  end if;
  if tg_table_name = 'estimate_items' then
    if tg_op = 'DELETE' then
      v_version := old.version_id;
    else
      v_version := new.version_id;
      if tg_op = 'UPDATE' and new.version_id is distinct from old.version_id then
        raise exception 'estimate_items: a line cannot move to another version';
      end if;
    end if;
  else
    if tg_op = 'DELETE' then
      select version_id into v_version from estimate_items where id = old.item_id;
      -- البند نفسه مُحي (حذف متسلسل): فحصه مرّ على البند
      if not found then
        return old;
      end if;
    else
      select version_id into v_version from estimate_items where id = new.item_id;
    end if;
  end if;

  select status into v_status from estimate_versions where id = v_version;
  if v_status is null or v_status not in ('draft', 'in_preparation') then
    raise exception 'estimate is frozen — create a new version to change it';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end $$;

create or replace function estimate_versions_guard() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    if coalesce(current_setting('labina.purge', true), '') = 'on' then
      return old;
    end if;
    raise exception 'estimate_versions: no delete — versions are kept';
  end if;
  if old.status in ('validated', 'refused', 'archived') then
    if new.status <> 'archived' or old.status = 'archived'
       or (to_jsonb(new) - 'status') is distinct from (to_jsonb(old) - 'status') then
      raise exception 'estimate is frozen — create a new version to change it';
    end if;
  end if;
  return new;
end $$;

create or replace function housing_requests_guard() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    if coalesce(current_setting('labina.purge', true), '') = 'on' then
      return old;
    end if;
    raise exception 'housing_requests: no delete — a request is kept';
  end if;
  if (new.status is distinct from old.status
      or new.decided_by is distinct from old.decided_by
      or new.decided_at is distinct from old.decided_at
      or new.decision_note is distinct from old.decision_note)
     and coalesce(current_setting('labina.status_change', true), '') <> 'on' then
    raise exception 'housing_requests: status changes go through set_housing_request_status';
  end if;
  return new;
end $$;

create or replace function metre_lines_guard() returns trigger
language plpgsql as $$
declare
  v_status text;
begin
  if tg_op = 'DELETE' and coalesce(current_setting('labina.purge', true), '') = 'on' then
    return old;
  end if;
  select status into v_status from metres where id = coalesce(new.metre_id, old.metre_id);
  if v_status is distinct from 'draft' then
    raise exception 'metre is frozen';
  end if;
  if tg_op = 'UPDATE' and new.metre_id is distinct from old.metre_id then
    raise exception 'a metre line cannot move';
  end if;
  return coalesce(new, old);
end $$;

create or replace function metres_guard() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    if old.status <> 'draft' and coalesce(current_setting('labina.purge', true), '') <> 'on' then
      raise exception 'metre is frozen';
    end if;
    return old;
  end if;
  if old.status = 'draft' then
    return new;
  end if;
  if (to_jsonb(new) - 'status' - 'estimate_id' - 'updated_at') is distinct from (to_jsonb(old) - 'status' - 'estimate_id' - 'updated_at')
     or (old.estimate_id is not null and new.estimate_id is distinct from old.estimate_id)
     or (new.status <> old.status and not (old.status = 'validated' and new.status = 'archived')) then
    raise exception 'metre is frozen';
  end if;
  return new;
end $$;

-- ── 4. المشروع فيه حضيرة؟ (ما يتمسحش من السلّة) ───────────────
create or replace function project_has_site_activity(p_project uuid) returns boolean
language sql stable as $$
  select exists (select 1 from site_reports where project_id = p_project)
      or exists (select 1 from purchase_requests where project_id = p_project)
      or exists (select 1 from purchase_orders where project_id = p_project)
      or exists (select 1 from actual_expenses where project_id = p_project)
      or exists (select 1 from site_advances where project_id = p_project)
      or exists (select 1 from site_needs where project_id = p_project)
      or exists (select 1 from site_transports where project_id = p_project)
      or exists (select 1 from architect_missions where project_id = p_project)
      or exists (select 1 from project_installments where project_id = p_project)
      or exists (select 1 from project_budgets where project_id = p_project)
$$;

-- ── 5. المسح النهائي ─────────────────────────────────────────
-- الحريف لازم يكون في السلّة. يرجّع شنوّة تمسح وشنوّة قعد، وروابط الملفّات باش الموقع يمسحها من التخزين.
create or replace function purge_citizen(p_citizen uuid, p_actor uuid) returns jsonb
language plpgsql as $$
declare
  c citizens;
  v_requests uuid[];
  v_request_refs text[];
  v_projects uuid[];
  v_project uuid;
  v_ref text;
  v_deleted text[] := '{}';
  v_kept text[] := '{}';
  v_citizen_files text[];
  v_project_files text[] := '{}';
  v_photos text[] := '{}';
  v_videos text[] := '{}';
  v_offers int;
  v_versions int := 0;
begin
  select * into c from citizens where id = p_citizen for update;
  if not found then
    raise exception 'citizen not found';
  end if;
  if c.deleted_at is null then
    raise exception 'citizen is not in the trash';
  end if;

  perform set_config('labina.purge', 'on', true);

  select coalesce(array_agg(id), '{}'), coalesce(array_agg(ref order by created_at), '{}')
    into v_requests, v_request_refs
    from housing_requests where citizen_id = p_citizen;

  -- المشاريع المربوطة بيه وحدو
  select coalesce(array_agg(distinct r.project_id), '{}') into v_projects
    from housing_requests r
   where r.citizen_id = p_citizen and r.project_id is not null
     and not exists (select 1 from housing_requests o where o.project_id = r.project_id and o.citizen_id <> p_citizen);

  select coalesce(array_agg(storage_path), '{}') into v_citizen_files
    from application_documents where request_id = any (v_requests);

  select count(*) into v_offers from client_offers where request_id = any (v_requests);
  delete from client_offers where request_id = any (v_requests);

  foreach v_project in array v_projects loop
    select ref into v_ref from projects where id = v_project;
    if project_has_site_activity(v_project) then
      v_kept := v_kept || v_ref;
      continue;
    end if;
    v_project_files := v_project_files || coalesce((select array_agg(storage_path) from project_documents where project_id = v_project), '{}');
    v_photos := v_photos || coalesce((select array_agg(storage_path) from site_media where project_id = v_project and storage_path is not null and kind <> 'video'), '{}');
    v_videos := v_videos || coalesce((select array_agg(storage_path) from site_media where project_id = v_project and storage_path is not null and kind = 'video'), '{}');
    -- عروض لمطالب أخرى على ديفيات المشروع (ما يلزمش يصير، لكن ما نخلّيوش حاجة معلّقة)
    delete from client_offers where version_id in (select v.id from estimate_versions v join cost_estimates e on e.id = v.estimate_id where e.project_id = v_project);
    update client_projects set estimate_id = null where estimate_id in (select id from cost_estimates where project_id = v_project);
    delete from metres where project_id = v_project;
    select v_versions + count(*) into v_versions from estimate_versions v join cost_estimates e on e.id = v.estimate_id where e.project_id = v_project;
    delete from estimate_versions where estimate_id in (select id from cost_estimates where project_id = v_project);
    delete from cost_estimates where project_id = v_project;
    delete from project_documents where project_id = v_project;
    update housing_requests set project_id = null where project_id = v_project;
    delete from projects where id = v_project;
    v_deleted := v_deleted || v_ref;
  end loop;

  delete from application_documents where request_id = any (v_requests);
  delete from application_history where request_id = any (v_requests);
  delete from client_projects where citizen_id = p_citizen or request_id = any (v_requests);
  delete from housing_requests where id = any (v_requests);
  delete from citizens where id = p_citizen;

  return jsonb_build_object(
    'citizen', c.ref,
    'user_id', c.user_id,
    'requests', to_jsonb(v_request_refs),
    'offers', v_offers,
    'versions', v_versions,
    'projects_deleted', to_jsonb(v_deleted),
    'projects_kept', to_jsonb(v_kept),
    'citizen_files', to_jsonb(v_citizen_files),
    'project_files', to_jsonb(v_project_files),
    'photos', to_jsonb(v_photos),
    'videos', to_jsonb(v_videos)
  );
end $$;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
