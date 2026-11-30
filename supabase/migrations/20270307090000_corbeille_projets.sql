-- المشاريع: سلّة ومسح نهائي (30/11/2026، صاحب المشروع على قائمة المشاريع: «نحب بوطون اللي نحب نفسخو … قد ديجا هما
-- … تجارب»؛ اختار «سلّة + مسح نهائي»، ثمّ: «اي تمسح مع الحظيرة بتاعه … مع الواحد اللي مش يقعد خاطر عندنا مشروع نكون
-- نخدموا فيه بتاع … صالون دو تي … نخليه هذاك ما يتمسش»).
--
-- 1. العلامة projects.delete (المدير العامّ؛ والإدارة تعطيها لشكون تحبّ).
-- 2. السلّة (trash_project): المشروع يتخبّى (deleted_at) ويولّي «مؤرشف» (يخرج من الحضائر والشراءات والقوايم)، وحالتو
--    تتحفظ (trash_status) باش «رجّع» يرجّعها. مشروع «جارٍ» (الأشغال بدات) ما يتحطّش في السلّة: يتبدّل حالتو قبل —
--    هكّا المشروع اللي نخدمو فيه بالحقّ ما يتمسّش بالغلط. المنشورات اللي تستنّى (تقارير، فيديوات، القصّة) تتنحّى،
--    والقصّة المنشورة ترجع مسودّة (رجوع المشروع ما يعاودش ينشرها: تتنشر باليد).
-- 3. المسح النهائي (purge_project) من السلّة برك: المشروع وكلّ ما يتبعو — الحضيرة (تقارير، تصاور، فيديوات، خدّامة،
--    عهدة، خلاص، نقلات، سلعة، مهامّ، فريق، قصّة)، الفلوس والشراءات (مصاريف، طلبيات، استلام، فواتير، خلاص، طلبات
--    شراء، عروض مزوّدين، ميزانية، أقساط)، المعماريين، الوثائق، الديفيات والميترات وعروضها للحريف. المطلب متاع الحريف
--    يقعد بلا مشروع. المزوّدين، الحسابات، والكاتالوج ما يتمسّوش. سجلّ المتابعة (audit_logs) ما يتمسّش.
--    الحراس اللي يمنعو المسح يخلّيوه في وضع «المسح النهائي» برك (labina.purge، داخل الدالّة، كيما purge_citizen).

-- ── 1. العلامة ───────────────────────────────────────────────
insert into permissions (code, module, label_ar, label_fr) values
  ('projects.delete', 'projects',
   'يحذف المشاريع (السلّة) ويمسحهم نهائيًا مع حضيرتهم وفلوسهم',
   'Supprime des projets (corbeille) et les efface définitivement avec leur chantier et leur argent')
on conflict (code) do nothing;

insert into role_permissions (role_id, permission_code)
select r.id, p.code
from (values
  ('super_admin', 'projects.delete')
) as m (role_code, permission_code)
join roles r on r.code = m.role_code
join permissions p on p.code = m.permission_code
on conflict do nothing;

-- ── 2. السلّة ────────────────────────────────────────────────
alter table projects add column if not exists deleted_at timestamptz;
alter table projects add column if not exists deleted_by uuid references users (id);
alter table projects add column if not exists trash_status project_status;
create index if not exists projects_deleted_idx on projects (deleted_at) where deleted_at is not null;

create or replace function trash_project(p_project uuid, p_actor uuid) returns text
language plpgsql as $$
declare
  p projects;
begin
  select * into p from projects where id = p_project for update;
  if not found then
    raise exception 'project not found';
  end if;
  if p.deleted_at is not null then
    return p.ref;
  end if;
  if p.status = 'active' then
    raise exception 'project is active';
  end if;
  update projects set deleted_at = now(), deleted_by = p_actor, trash_status = p.status, status = 'archived' where id = p_project;
  -- اللي يستنّى في «المنشورات» من المشروع هذا يتنحّى، والقصّة المنشورة ترجع مسودّة
  delete from social_posts
   where status in ('pending', 'scheduled')
     and (report_id in (select id from site_reports where project_id = p_project)
          or video_media_id in (select id from site_media where project_id = p_project)
          or story_project_id = p_project);
  update success_stories set status = 'draft', published_at = null where project_id = p_project and status = 'published';
  return p.ref;
end $$;

create or replace function restore_project(p_project uuid) returns text
language plpgsql as $$
declare
  p projects;
begin
  select * into p from projects where id = p_project for update;
  if not found then
    raise exception 'project not found';
  end if;
  if p.deleted_at is null then
    return p.ref;
  end if;
  update projects set deleted_at = null, deleted_by = null, status = coalesce(p.trash_status, 'study'), trash_status = null where id = p_project;
  return p.ref;
end $$;

-- ── 3. الحراس: المسح النهائي يعدّي (labina.purge) ─────────────
-- نفس الأجسام اللي قبل حرفاً بحرف، زايد سطر واحد في الأوّل.
create or replace function money_guard() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' and coalesce(current_setting('labina.purge', true), '') = 'on' then
    return old;
  end if;
  if tg_op = 'DELETE' then
    raise exception '%: no delete — cancel it with a reason', tg_table_name;
  end if;
  if old.cancelled_at is not null then
    raise exception '%: already cancelled', tg_table_name;
  end if;
  if new.cancelled_at is null or new.cancel_reason is null or length(trim(new.cancel_reason)) < 3 then
    raise exception '%: immutable — only a cancellation with a reason is allowed', tg_table_name;
  end if;
  if (to_jsonb(new) - 'cancelled_at' - 'cancelled_by' - 'cancel_reason')
     is distinct from (to_jsonb(old) - 'cancelled_at' - 'cancelled_by' - 'cancel_reason') then
    raise exception '%: immutable — only a cancellation with a reason is allowed', tg_table_name;
  end if;
  return new;
end $$;

create or replace function project_budgets_guard() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' and coalesce(current_setting('labina.purge', true), '') = 'on' then
    return old;
  end if;
  if tg_op = 'DELETE' then
    raise exception 'project_budgets: no delete — a budget line is kept';
  end if;
  if new.initial_amount is distinct from old.initial_amount
     or new.project_id is distinct from old.project_id
     or new.work_category_id is distinct from old.work_category_id then
    raise exception 'project_budgets: the initial budget is immutable — revise the current amount';
  end if;
  new.updated_at := now();
  return new;
end $$;

create or replace function purchase_order_items_guard() returns trigger
language plpgsql as $$
declare
  v_order uuid;
  v_status purchase_order_status;
begin
  if tg_op = 'DELETE' and coalesce(current_setting('labina.purge', true), '') = 'on' then
    return old;
  end if;
  if tg_op = 'DELETE' then
    v_order := old.order_id;
  else
    v_order := new.order_id;
  end if;
  select status into v_status from purchase_orders where id = v_order;
  if v_status is not null and v_status <> 'draft' then
    raise exception 'purchase order is locked — a sent order is not edited';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end $$;

create or replace function purchase_request_lines_guard() returns trigger
language plpgsql as $$
declare
  v_request uuid;
  v_status purchase_request_status;
begin
  if tg_op = 'DELETE' and coalesce(current_setting('labina.purge', true), '') = 'on' then
    return old;
  end if;
  if tg_op = 'DELETE' then
    v_request := old.request_id;
  else
    v_request := new.request_id;
  end if;
  select status into v_status from purchase_requests where id = v_request;
  if v_status is not null and v_status <> 'draft' then
    raise exception 'purchase request is locked — only a draft is edited';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end $$;

create or replace function site_advance_requests_guard() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' and coalesce(current_setting('labina.purge', true), '') = 'on' then
    return old;
  end if;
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

create or replace function site_report_frozen() returns trigger
language plpgsql as $$
declare
  v_status text;
begin
  if tg_op = 'DELETE' and coalesce(current_setting('labina.purge', true), '') = 'on' then
    return old;
  end if;
  if tg_table_name = 'site_reports' then
    if tg_op = 'DELETE' then
      if old.status <> 'draft' then
        raise exception 'site_reports: only a draft can be removed';
      end if;
      return old;
    end if;
    if old.status = 'validated' then
      raise exception 'site_reports: a validated report is frozen';
    end if;
    return new;
  end if;
  select status into v_status from site_reports where id = coalesce(new.report_id, old.report_id);
  if v_status = 'validated' and coalesce(current_setting('labina.report_validation', true), '') <> 'on' then
    raise exception '%: the report is validated', tg_table_name;
  end if;
  return coalesce(new, old);
end $$;

create or replace function site_transport_cost_gone() returns trigger
language plpgsql as $$
begin
  if coalesce(current_setting('labina.purge', true), '') = 'on' then
    return old;
  end if;
  update site_transports set status = 'approved', cost_id = null, done_at = null where cost_id = old.id;
  return old;
end $$;

create or replace function supplier_quote_items_guard() returns trigger
language plpgsql as $$
declare
  v_quote uuid;
  v_status supplier_quote_status;
begin
  if tg_op = 'DELETE' and coalesce(current_setting('labina.purge', true), '') = 'on' then
    return old;
  end if;
  if tg_op = 'DELETE' then
    v_quote := old.quote_id;
  else
    v_quote := new.quote_id;
  end if;
  select status into v_status from supplier_quotes where id = v_quote;
  if v_status is not null and v_status <> 'submitted' then
    raise exception 'quote is decided — its lines are kept';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end $$;

-- ── 4. المسح النهائي ─────────────────────────────────────────
-- المشروع لازم يكون في السلّة. يرجّع شنوّة تمسح، وروابط الملفّات باش الموقع يمسحها من التخزين.
create or replace function purge_project(p_project uuid, p_actor uuid) returns jsonb
language plpgsql as $$
declare
  p projects;
  v_reports uuid[];
  v_orders uuid[];
  v_preqs uuid[];
  v_invoices uuid[];
  v_estimates uuid[];
  v_versions uuid[];
  v_missions uuid[];
  v_docs uuid[];
  v_files text[];
  v_photos text[];
  v_videos text[];
  v_counts jsonb;
begin
  select * into p from projects where id = p_project for update;
  if not found then
    raise exception 'project not found';
  end if;
  if p.deleted_at is null then
    raise exception 'project is not in the trash';
  end if;

  perform set_config('labina.purge', 'on', true);

  select coalesce(array_agg(id), '{}') into v_reports from site_reports where project_id = p_project;
  select coalesce(array_agg(id), '{}') into v_orders from purchase_orders where project_id = p_project;
  select coalesce(array_agg(id), '{}') into v_preqs from purchase_requests where project_id = p_project;
  select coalesce(array_agg(id), '{}') into v_invoices from invoices where order_id = any (v_orders);
  select coalesce(array_agg(id), '{}') into v_estimates from cost_estimates where project_id = p_project;
  select coalesce(array_agg(id), '{}') into v_versions from estimate_versions where estimate_id = any (v_estimates);
  select coalesce(array_agg(id), '{}') into v_missions from architect_missions where project_id = p_project;
  select coalesce(array_agg(id), '{}'), coalesce(array_agg(storage_path) filter (where storage_path is not null), '{}')
    into v_docs, v_files
    from project_documents
   where project_id = p_project or order_id = any (v_orders) or request_id = any (v_preqs) or mission_id = any (v_missions);
  select coalesce(array_agg(storage_path) filter (where storage_path is not null and kind <> 'video'), '{}'),
         coalesce(array_agg(storage_path) filter (where storage_path is not null and kind = 'video'), '{}')
    into v_photos, v_videos
    from site_media where project_id = p_project;

  v_counts := jsonb_build_object(
    'reports', coalesce(array_length(v_reports, 1), 0),
    'versions', coalesce(array_length(v_versions, 1), 0),
    'orders', coalesce(array_length(v_orders, 1), 0),
    'expenses', (select count(*) from actual_expenses where project_id = p_project),
    'workers', (select count(*) from site_workers where project_id = p_project),
    'documents', coalesce(array_length(v_docs, 1), 0),
    'media', (select count(*) from site_media where project_id = p_project)
  );

  update projects set contract_offer_id = null where id = p_project;

  -- الحضيرة
  delete from architect_mission_documents where mission_id = any (v_missions) or document_id = any (v_docs);
  delete from site_report_costs where report_id = any (v_reports);
  delete from site_reports where id = any (v_reports);
  delete from site_advance_requests where project_id = p_project;
  delete from site_worker_payments where project_id = p_project;
  delete from site_float_returns where project_id = p_project;
  delete from site_advances where project_id = p_project;
  delete from site_workers where project_id = p_project;
  delete from site_transports where project_id = p_project;
  delete from site_needs where project_id = p_project;
  delete from success_stories where project_id = p_project;
  delete from site_media where project_id = p_project;

  -- الوثائق
  delete from project_documents where id = any (v_docs);

  -- الفلوس والشراءات
  delete from actual_expenses where project_id = p_project or payment_id in (select id from payments where invoice_id = any (v_invoices));
  delete from payments where invoice_id = any (v_invoices);
  delete from invoice_items where invoice_id = any (v_invoices);
  delete from invoices where id = any (v_invoices);
  delete from delivery_items where delivery_id in (select id from deliveries where order_id = any (v_orders));
  delete from deliveries where order_id = any (v_orders);
  delete from purchase_order_items where order_id = any (v_orders);
  delete from purchase_orders where id = any (v_orders);
  delete from supplier_quotes where request_id = any (v_preqs);
  delete from purchase_requests where id = any (v_preqs);
  delete from project_installments where project_id = p_project;
  delete from project_budget_revisions where budget_id in (select id from project_budgets where project_id = p_project);
  delete from project_budgets where project_id = p_project;
  delete from architect_missions where id = any (v_missions);

  -- الدراسة: عروض الحريف على ديفيات المشروع، الميترات، الديفيات
  delete from client_offers where version_id = any (v_versions);
  update client_projects set estimate_id = null where estimate_id = any (v_estimates);
  delete from metres where project_id = p_project;
  delete from estimate_versions where id = any (v_versions);
  delete from cost_estimates where id = any (v_estimates);

  -- المطلب يقعد بلا مشروع؛ الإشعارات اللي روابطها للمشروع تتعلّم مقروءة
  update housing_requests set project_id = null where project_id = p_project;
  update notifications set read_at = now(), seen_at = coalesce(seen_at, now())
   where read_at is null
     and (link like '/admin/chantiers/' || p_project::text || '%' or link like '/admin/projets/' || p_project::text || '%');

  delete from projects where id = p_project;

  return jsonb_build_object(
    'ref', p.ref,
    'name', p.name,
    'counts', v_counts,
    'project_files', to_jsonb(v_files),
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
