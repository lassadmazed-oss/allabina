-- المسح النهائي للمشروع ما عادش يطيح كي فيه نقلة «تمّت» (09/12/2026، تنظيف تجربة compact، المدير):
-- «امسح نهائيًا» من السلّة كان يرجّع «تعذّرت العملية» لكلّ مشروع فيه نقلة تمّت وتسجّل ثمنها في تقرير الحضيرة.
-- الدالّة تمسح مصاريف التقارير (site_report_costs) قبل النقلات؛ site_transports.cost_id «on delete set null»، والقاعدة
-- تفرض site_transports_check2: (status = 'done') = (cost_id is not null) — النقلة التمّت تولّي بلا مصروف وتطيح.
-- نفس الدالّة (20270414150000_purge_project_payments.sql)، والنقلات تتمسح قبل مصاريف التقارير. tests/corbeille-projets.test.ts يحرس.
-- وزادة: إشعارات المونتاج (/admin/montage/<المشروع>، «staff.story_media») تتعلّم مقروّة كيما إشعارات الحضيرة والمشروع،
-- وزادة إشعارات حوايج المشروع اللي تتمسح معاه: /admin/metres/<متري>، /admin/devis/<نسخة ولّا ديفي>، /admin/achats/<طلب
-- شراء>، /admin/commandes/<كوموند> — بالمعرّفات اللي الدالّة تلمّهم (والمتريات زادة، قبل ما تتمسح).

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
  v_metres uuid[];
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
  select coalesce(array_agg(id), '{}') into v_metres from metres where project_id = p_project;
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
  -- النقلات قبل مصاريف التقارير: نقلة «تمّت» لازمها مصروفها (site_transports_check2)، ومسح المصروف يفرّغ cost_id
  delete from site_transports where project_id = p_project;
  delete from site_report_costs where report_id = any (v_reports);
  delete from site_reports where id = any (v_reports);
  delete from site_advance_requests where project_id = p_project;
  delete from site_worker_payments where project_id = p_project;
  delete from site_float_returns where project_id = p_project;
  delete from site_advances where project_id = p_project;
  delete from site_workers where project_id = p_project;
  delete from site_needs where project_id = p_project;
  delete from site_handovers where project_id = p_project;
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
  delete from client_payments where project_id = p_project;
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
     and (link like '/admin/chantiers/' || p_project::text || '%' or link like '/admin/projets/' || p_project::text || '%'
          or link like '/admin/montage/' || p_project::text || '%'
          -- وروابط حوايجو: المتري، الديفي (النسخة ولّا الديفي)، طلب الشراء والكوموند (/admin/<صفحة>/<المعرّف>…)
          or (split_part(link, '/', 3) = 'metres' and left(split_part(link, '/', 4), 36) = any (v_metres::text[]))
          or (split_part(link, '/', 3) = 'devis' and left(split_part(link, '/', 4), 36) = any ((v_versions || v_estimates)::text[]))
          or (split_part(link, '/', 3) = 'achats' and left(split_part(link, '/', 4), 36) = any (v_preqs::text[]))
          or (split_part(link, '/', 3) = 'commandes' and left(split_part(link, '/', 4), 36) = any (v_orders::text[])));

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

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
