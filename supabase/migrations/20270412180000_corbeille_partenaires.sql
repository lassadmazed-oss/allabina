-- الشركاء: سلّة ومسح نهائي (09/12/2026، Saif: «نحب accès باش نفسخ الشركاء … فما حوايج دي تيست … عطينا … باش نفسخو
-- لي كونت»). نفس الطريقة متاع الحرفاء (29/11) والمشاريع (30/11): «سلّة + مسح نهائي».
--
-- 1. العلامة suppliers.delete (المدير العامّ؛ والإدارة تعطيها لشكون تحبّ).
-- 2. السلّة (trash_supplier): الشريك يتخبّى من لوحة الشركاء ومن الموقع (الحالة «موقوف»، والحالة القديمة تتحفظ في
--    trash_status باش «رجّع» يرجّعها). بلا إشعار للشريك وبلا منشور جديد (labina.quiet).
-- 3. المسح النهائي (purge_supplier) من السلّة برك: الشركة وكلّ ما يتبعها — المنتوجات والتصاور والكاتالوجات والفروع،
--    الاشتراكات وفواتير الباكات، الأسوام اللي اقترحها، الطلبات والمتابعة والمنشورات. حساب الدخول يتعالج في الموقع
--    (lib/actions/corbeille.ts). بطاقة المتابعة (CRM) تقعد بلا حساب؛ الموديلات تقعد في المعرض بلا اسم المعماري.
--    ما يتمسحش (القاعدة ترفض): شريك مربوط بشراءات مشروع، ولّا منتوجاتو ولّا أسوامو في ديفي ولّا ميتري، ولّا مختار في
--    مشروع حريف مبعوث، ولّا معماري مشروع. سجلّ المتابعة (audit_logs) ما يتمسّش.
-- 4. الحراس: pack_invoices_guard و material_prices_guard يخلّيو المسح يعدّي في وضع المسح النهائي برك (labina.purge).
--    on_supplier_partner_event و social_post_from_supplier يسكتو في وضع labina.quiet (السلّة والرجوع).
--    الأجسام هي نفسها متاع الإنتاج (md5 تثبّت 09/12) مع السطر الجديد برك.

-- ── 1. العلامة ───────────────────────────────────────────────
insert into permissions (code, module, label_ar, label_fr) values
  ('suppliers.delete', 'suppliers',
   'يحذف الشركاء (السلّة) ويمسحهم نهائيًا مع كلّ ما يتبعهم',
   'Supprime des partenaires (corbeille) et les efface définitivement avec tout ce qui en dépend')
on conflict (code) do nothing;

insert into role_permissions (role_id, permission_code)
select r.id, p.code
from (values
  ('super_admin', 'suppliers.delete')
) as m (role_code, permission_code)
join roles r on r.code = m.role_code
join permissions p on p.code = m.permission_code
on conflict do nothing;

-- ── 2. السلّة ────────────────────────────────────────────────
alter table suppliers add column if not exists deleted_at timestamptz;
alter table suppliers add column if not exists deleted_by uuid references users (id);
alter table suppliers add column if not exists trash_status supplier_status;
create index if not exists suppliers_deleted_idx on suppliers (deleted_at) where deleted_at is not null;

-- ── 4. الحراس ────────────────────────────────────────────────
create or replace function pack_invoices_guard() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    if coalesce(current_setting('labina.purge', true), '') = 'on' then
      return old;
    end if;
    raise exception 'pack_invoices: no delete — cancel it with a reason';
  end if;
  if new.ref is distinct from old.ref or new.subscription_id is distinct from old.subscription_id
     or new.supplier_id is distinct from old.supplier_id or new.issued_on is distinct from old.issued_on
     or new.months is distinct from old.months or new.monthly_price is distinct from old.monthly_price
     or new.discount_amount is distinct from old.discount_amount or new.amount_ht is distinct from old.amount_ht
     or new.vat_rate is distinct from old.vat_rate or new.amount_vat is distinct from old.amount_vat
     or new.amount_ttc is distinct from old.amount_ttc
     or new.extra_branches is distinct from old.extra_branches or new.branch_monthly_price is distinct from old.branch_monthly_price
     or new.branches_amount is distinct from old.branches_amount then
    raise exception 'pack_invoices: an issued invoice keeps its figures';
  end if;
  if old.status = 'cancelled' then
    raise exception 'pack_invoices: already cancelled';
  end if;
  return new;
end $$;

create or replace function material_prices_guard() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    if coalesce(current_setting('labina.purge', true), '') = 'on' then
      return old;
    end if;
    raise exception 'material_prices: no delete — price history is kept';
  end if;
  if old.status <> 'pending' and (
    new.material_id, new.price_type, new.supplier_id, new.governorate_code, new.unit_code,
    new.amount, new.amount_min, new.amount_max, new.currency, new.tax_mode,
    new.transport_included, new.transport_cost, new.valid_from
  ) is distinct from (
    old.material_id, old.price_type, old.supplier_id, old.governorate_code, old.unit_code,
    old.amount, old.amount_min, old.amount_max, old.currency, old.tax_mode,
    old.transport_included, old.transport_cost, old.valid_from
  ) then
    raise exception 'material_prices: a decided price is immutable — create a new version';
  end if;
  return new;
end $$;

create or replace function on_supplier_partner_event() returns trigger
language plpgsql as $$
begin
  -- الشعار يستنّى المراجعة، ولّا تقرّر فيه
  if new.banner_status is distinct from old.banner_status then
    if new.banner_status = 'pending' then
      perform notify_staff('suppliers.content', 'staff.banner_pending',
        jsonb_build_object('ref', new.ref, 'name', new.company_name, 'text', left(coalesce(new.banner_text, ''), 120)), '/admin/packs');
    elsif old.banner_status = 'pending' and new.banner_status in ('published', 'refused') then
      perform notify_partner(new.id, 'banner_decided',
        jsonb_build_object('ref', new.ref, 'status', new.banner_status, 'note', left(coalesce(new.banner_refuse_reason, ''), 160)), '/fournisseur/vitrine');
    end if;
  end if;
  -- الحساب تفعّل ولّا توقّف (السلّة والرجوع منها ساكتين: labina.quiet)
  if new.status is distinct from old.status and new.status in ('active', 'suspended')
     and coalesce(current_setting('labina.quiet', true), '') <> 'on' then
    perform notify_partner(new.id, 'partner_status', jsonb_build_object('ref', new.ref, 'status', new.status), '/fournisseur');
  end if;
  -- معطياتو تثبّتت
  if old.coordinates_verified_at is null and new.coordinates_verified_at is not null then
    perform notify_partner(new.id, 'partner_verified', jsonb_build_object('ref', new.ref), '/fournisseur');
  end if;
  return new;
end $$;

create or replace function social_post_from_supplier() returns trigger
language plpgsql as $$
begin
  -- الرجوع من السلّة (labina.quiet) ما يعاودش يحضّر منشور «شريك جديد»
  if new.status = 'active' and (tg_op = 'INSERT' or old.status is distinct from 'active')
     and new.company_name not like '%(مثال)'
     and coalesce(current_setting('labina.quiet', true), '') <> 'on' then
    insert into social_posts (source_kind, supplier_id) values ('partner', new.id) on conflict do nothing;
  elsif tg_op = 'UPDATE' and old.status = 'active' and new.status <> 'active' then
    delete from social_posts where supplier_id = new.id and status in ('pending', 'scheduled');
  end if;
  return new;
exception when others then
  raise warning 'social_post_from_supplier: %', sqlerrm;
  return new;
end $$;

-- ── 2. السلّة والرجوع ─────────────────────────────────────────
create or replace function trash_supplier(p_supplier uuid, p_actor uuid) returns text
language plpgsql as $$
declare
  s suppliers;
begin
  select * into s from suppliers where id = p_supplier for update;
  if not found then
    raise exception 'supplier not found';
  end if;
  if s.deleted_at is not null then
    return s.ref;
  end if;
  perform set_config('labina.quiet', 'on', true);
  update suppliers
     set deleted_at = now(), deleted_by = p_actor, trash_status = s.status,
         status = case when s.status = 'rejected' then s.status else 'suspended' end
   where id = p_supplier;
  -- اللي يستنّى في «المنشورات» من الشريك هذا يتنحّى
  delete from social_posts where supplier_id = p_supplier and status in ('pending', 'scheduled');
  -- إشعارات الفريق عليه (تسجيل، طلب باك، شعار) تتقرا
  perform resolve_notifications(array['staff.partner_signup', 'staff.pack_request', 'staff.banner_pending'], s.ref);
  perform set_config('labina.quiet', 'off', true);
  return s.ref;
end $$;

create or replace function restore_supplier(p_supplier uuid) returns text
language plpgsql as $$
declare
  s suppliers;
begin
  select * into s from suppliers where id = p_supplier for update;
  if not found then
    raise exception 'supplier not found';
  end if;
  if s.deleted_at is null then
    return s.ref;
  end if;
  perform set_config('labina.quiet', 'on', true);
  update suppliers
     set deleted_at = null, deleted_by = null, status = coalesce(s.trash_status, s.status), trash_status = null
   where id = p_supplier;
  perform set_config('labina.quiet', 'off', true);
  return s.ref;
end $$;

-- ── 3. شنوّة مربوط بكلّ شريك (للشاشات، وللمسح) ─────────────────
-- counts: اللي يتمسح معاه؛ blockers: اللي يمنع المسح النهائي (حاجة متاع حريف ولّا مشروع).
create or replace function partner_footprint(p_suppliers uuid[]) returns jsonb
language sql stable as $$
  select coalesce(jsonb_object_agg(s.id::text, jsonb_build_object(
    'counts', jsonb_build_object(
      'articles', (select count(*) from partner_articles where supplier_id = s.id),
      'photos', (select count(*) from partner_media where supplier_id = s.id),
      'catalogs', (select count(*) from supplier_catalogs where supplier_id = s.id),
      'branches', (select count(*) from partner_branches where supplier_id = s.id),
      'works', (select count(*) from partner_projects where supplier_id = s.id),
      'products', (select count(*) from supplier_products where supplier_id = s.id),
      'prices', (select count(*) from material_prices where supplier_id = s.id),
      'subscriptions', (select count(*) from partner_subscriptions where supplier_id = s.id),
      'invoices', (select count(*) from pack_invoices where supplier_id = s.id),
      'invoices_paid', (select count(*) from pack_invoices where supplier_id = s.id and status = 'paid'),
      'leads', (select count(*) from partner_leads where supplier_id = s.id),
      'followups', (select count(*) from partner_followups where supplier_id = s.id),
      'posts', (select count(*) from social_posts where supplier_id = s.id),
      'choices', (select count(*) from client_project_choices ch join partner_articles a on a.id = ch.article_id where a.supplier_id = s.id),
      'models', (select count(*) from house_models where architect_id = s.id),
      'client_files', (select count(*) from client_projects where architect_id = s.id)
                    + (select count(*) from housing_requests where architect_id = s.id),
      'crm', (select count(*) from partner_prospects where supplier_id = s.id)
    ),
    'blockers', jsonb_build_object(
      'purchases', (select count(*) from purchase_orders where supplier_id = s.id)
                 + (select count(*) from supplier_quotes where supplier_id = s.id)
                 + (select count(*) from actual_expenses where supplier_id = s.id)
                 + (select count(*) from purchase_request_suppliers where supplier_id = s.id),
      'missions', (select count(*) from architect_missions where supplier_id = s.id),
      -- مشروع (ملفّ الشركة) هو معماريه: ما يتبدّلش بالسكات — بدّل المعماري ولّا امسح المشروع قبل
      'projects', (select count(*) from projects where architect_id = s.id),
      'estimates', (select count(*) from estimate_item_materials e join partner_articles a on a.id = e.article_id where a.supplier_id = s.id)
                 + (select count(*) from estimate_item_materials e join material_prices p on p.id = e.price_ref_id where p.supplier_id = s.id)
                 + (select count(*) from purchase_order_items i join material_prices p on p.id = i.price_ref_id where p.supplier_id = s.id)
                 + (select count(*) from material_prices d join material_prices p on p.id = d.derived_from where p.supplier_id = s.id and d.supplier_id is distinct from s.id),
      'metres', (select count(*) from metre_choices m join partner_articles a on a.id = m.article_id where a.supplier_id = s.id),
      'sent', (select count(*) from client_project_choices ch join partner_articles a on a.id = ch.article_id join client_projects cp on cp.id = ch.project_id
                where a.supplier_id = s.id and cp.status = 'sent')
            + (select count(*) from client_projects where architect_id = s.id and status = 'sent')
    ),
    -- شكون ماسكو: الحرفاء (CIT-…) والمشاريع (PRJ-…) اللي لازم يتمسحو قبل، باش الشريك يتمسح
    'ties', (select coalesce(jsonb_agg(distinct x.ref order by x.ref), '[]'::jsonb) from (
      select ci.ref from client_project_choices ch join partner_articles a on a.id = ch.article_id
        join client_projects cp on cp.id = ch.project_id join citizens ci on ci.id = cp.citizen_id
       where a.supplier_id = s.id and cp.status = 'sent'
      union select ci.ref from client_projects cp join citizens ci on ci.id = cp.citizen_id where cp.architect_id = s.id and cp.status = 'sent'
      union select p.ref from projects p where p.architect_id = s.id
      union select p.ref from estimate_item_materials e join estimate_items i on i.id = e.item_id join estimate_versions v on v.id = i.version_id
        join cost_estimates ce on ce.id = v.estimate_id join projects p on p.id = ce.project_id
        left join partner_articles a on a.id = e.article_id left join material_prices mp on mp.id = e.price_ref_id
       where a.supplier_id = s.id or mp.supplier_id = s.id
      union select p.ref from metre_choices m join partner_articles a on a.id = m.article_id join metres mt on mt.id = m.metre_id
        join projects p on p.id = mt.project_id where a.supplier_id = s.id
      union select p.ref from purchase_orders o join projects p on p.id = o.project_id where o.supplier_id = s.id
      union select p.ref from actual_expenses x join projects p on p.id = x.project_id where x.supplier_id = s.id
      union select p.ref from architect_missions x join projects p on p.id = x.project_id where x.supplier_id = s.id
      union select p.ref from purchase_request_suppliers x join purchase_requests r on r.id = x.request_id join projects p on p.id = r.project_id where x.supplier_id = s.id
      union select p.ref from supplier_quotes q join purchase_requests r on r.id = q.request_id join projects p on p.id = r.project_id where q.supplier_id = s.id
    ) x)
  )), '{}'::jsonb)
  from suppliers s
  where s.id = any (p_suppliers)
$$;

-- ── 3. المسح النهائي ─────────────────────────────────────────
-- الشريك لازم يكون في السلّة. يرجّع شنوّة تمسح، وروابط الملفّات باش الموقع يمسحها من التخزين.
create or replace function purge_supplier(p_supplier uuid, p_actor uuid) returns jsonb
language plpgsql as $$
declare
  s suppliers;
  v_print jsonb;
  v_photos text[];
  v_docs text[];
begin
  select * into s from suppliers where id = p_supplier for update;
  if not found then
    raise exception 'supplier not found';
  end if;
  if s.deleted_at is null then
    raise exception 'supplier is not in the trash';
  end if;
  v_print := partner_footprint(array[p_supplier]) -> p_supplier::text;
  if exists (select 1 from jsonb_each_text(v_print -> 'blockers') b where b.value::int > 0) then
    raise exception 'supplier is tied to a project or an estimate';
  end if;

  perform set_config('labina.purge', 'on', true);

  select coalesce(array_agg(storage_path), '{}') into v_photos
    from partner_media where supplier_id = p_supplier and storage_path is not null;
  select coalesce(array_agg(storage_path), '{}') into v_docs
    from material_documents where supplier_id = p_supplier and storage_path is not null;

  -- الفلوس متاع الباكات (فواتير، اشتراكات) والأسوام اللي اقترحها
  delete from pack_invoices where supplier_id = p_supplier;
  delete from partner_subscriptions where supplier_id = p_supplier;
  delete from material_prices where supplier_id = p_supplier;
  -- الإشعارات اللي تحلّ صفحتو تتقرا
  update notifications set read_at = now(), seen_at = coalesce(seen_at, now())
   where read_at is null and link like '%/fournisseurs/' || p_supplier::text || '%';
  -- الشركة: والباقي يمشي معاها (منتوجات، تصاور، كاتالوجات، فروع، أعمال، طلبات، متابعة، منشورات، اختيارات حرفاء في
  -- المسودّات). الموديلات وملفّات الحرفاء والمشاريع اللي هو معماريها تقعد بلا اسمو.
  delete from suppliers where id = p_supplier;

  perform set_config('labina.purge', 'off', true);
  return jsonb_build_object(
    'ref', s.ref,
    'name', s.company_name,
    'user_id', s.user_id,
    'counts', v_print -> 'counts',
    'photos', to_jsonb(v_photos),
    'documents', to_jsonb(v_docs)
  );
end $$;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
