-- إشعارات الشركاء — الدفعة الثالثة من «ديما تجي نوتيفيكاسيون أي حاجة» (28/11/2026، صاحب المشروع: «إيه، ابدا»).
-- الإشعار للّي يهمّو، موش للّي عمل الحاجة. اللي يقترحو الشريك يوصل للفريق اللي يقرّر، والقرار يرجع للشريك:
--   1. سوم اقترحو مزوّد ← اللي يصادقو على الأسوام؛ القرار ← المزوّد (بالسبب).
--   2. منتج جديد اقترحو مزوّد ← اللي يصادقو على الكاتالوج؛ القرار ← المزوّد.
--   3. مقال (اختيار) يستنّى ← اللي يراجعو المحتوى؛ القرار ← الشريك (بالسبب).
--   4. شعار الإشهار يستنّى ← اللي يراجعو المحتوى؛ القرار ← الشريك (بالسبب).
--   5. حساب الشريك تفعّل ولّا توقّف ← الشريك؛ معطياتو تثبّتت ← الشريك.
--   6. اشتراك في باك ← الشريك؛ فاتورة الباك تخلّصت ← الشريك.
--   7. تصميم معماري تبعث للمراجعة ← اللي يسيّرو النماذج؛ ترفض (بالسبب) ولّا تنشر ← المعماري.
--   8. وثائق المشروع تشاركت مع المعماري في مهمّة ← المعماري.
-- وتصليح: «شريك جديد سجّل» كان يوصل للفريق كي يفعّل شريك ما أكّدش إيميلو (التأكيد يجي مع التفعيل) —
-- توّا يوصل كي يأكّد الشريك بروحو برك (الحساب مازال «يستنّى»).

-- ── 1. الأنواع ──────────────────────────────────────────────
-- القائمة كلّها تُعاد كتابتها مع كلّ نوع جديد (من 20270131090000_notifs_achats.sql)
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
    'mission_documents_shared'
  ));

insert into notification_routes (kind, permission_code) values
  ('staff.price_proposed', 'prices.validate'),
  ('staff.material_proposed', 'catalog.validate'),
  ('staff.article_pending', 'suppliers.content'),
  ('staff.banner_pending', 'suppliers.content'),
  ('staff.model_submitted', 'citizens.models')
on conflict (kind) do nothing;

-- إشعار لصاحب حساب الشريك (إن كان عندو حساب)
create or replace function notify_partner(p_supplier uuid, p_kind text, p_payload jsonb, p_link text) returns void
language sql as $$
  insert into notifications (user_id, kind, payload, link)
  select s.user_id, p_kind, p_payload, p_link
  from suppliers s
  join users u on u.id = s.user_id and u.status = 'active'
  where s.id = p_supplier
$$;

-- ── 2. الأسوام اللي يقترحها المزوّد ─────────────────────────
create or replace function on_material_price_event() returns trigger
language plpgsql as $$
declare
  m record;
begin
  if new.supplier_id is null then
    return new;
  end if;
  select mt.ref, mt.name_ar, mt.name_fr, s.company_name into m
    from materials mt, suppliers s
   where mt.id = new.material_id and s.id = new.supplier_id;

  if tg_op = 'INSERT' and new.status = 'pending' then
    perform notify_staff('prices.validate', 'staff.price_proposed',
      jsonb_build_object('ref', m.ref, 'name', m.name_ar, 'name_fr', m.name_fr, 'company', m.company_name, 'amount', new.amount),
      '/admin/prix');
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status in ('validated', 'refused') then
    perform notify_partner(new.supplier_id, 'price_decided',
      jsonb_build_object('ref', m.ref, 'name', m.name_ar, 'name_fr', m.name_fr, 'status', new.status, 'note', left(coalesce(new.decision_note, ''), 160)),
      '/fournisseur/produits');
  end if;
  return new;
end $$;

drop trigger if exists material_prices_notify_trg on material_prices;
create trigger material_prices_notify_trg after insert or update of status on material_prices
  for each row execute function on_material_price_event();

-- ── 3. المنتجات الجديدة اللي يقترحها المزوّد ────────────────
create or replace function on_material_proposal_event() returns trigger
language plpgsql as $$
declare
  company text;
begin
  if new.proposed_by_supplier is null then
    return new;
  end if;
  if tg_op = 'INSERT' and new.status = 'pending' then
    select s.company_name into company from suppliers s where s.id = new.proposed_by_supplier;
    perform notify_staff('catalog.validate', 'staff.material_proposed',
      jsonb_build_object('ref', new.ref, 'name', new.name_ar, 'name_fr', new.name_fr, 'company', company),
      '/admin/materiaux/' || new.id);
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status in ('validated', 'refused') then
    perform notify_partner(new.proposed_by_supplier, 'material_decided',
      jsonb_build_object('ref', new.ref, 'name', new.name_ar, 'name_fr', new.name_fr, 'status', new.status, 'note', left(coalesce(new.status_note, ''), 160)),
      '/fournisseur/produits');
  end if;
  return new;
end $$;

drop trigger if exists materials_proposal_notify_trg on materials;
create trigger materials_proposal_notify_trg after insert or update of status on materials
  for each row execute function on_material_proposal_event();

-- ── 4. المقالات (الاختيارات) ────────────────────────────────
create or replace function on_partner_article_event() returns trigger
language plpgsql as $$
declare
  company text;
begin
  if new.status = 'pending' and (tg_op = 'INSERT' or old.status is distinct from 'pending') then
    select s.company_name into company from suppliers s where s.id = new.supplier_id;
    perform notify_staff('suppliers.content', 'staff.article_pending',
      jsonb_build_object('ref', new.ref, 'name', new.name, 'company', company), '/admin/choix');
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status in ('published', 'refused') then
    perform notify_partner(new.supplier_id, 'article_decided',
      jsonb_build_object('ref', new.ref, 'name', new.name, 'status', new.status, 'note', left(coalesce(new.refuse_reason, ''), 160)),
      '/fournisseur/articles/' || new.id);
  end if;
  return new;
end $$;

drop trigger if exists partner_articles_notify_trg on partner_articles;
create trigger partner_articles_notify_trg after insert or update of status on partner_articles
  for each row execute function on_partner_article_event();

-- ── 5. الشريك: الشعار، الحساب، التثبّت ───────────────────────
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
  -- الحساب تفعّل ولّا توقّف
  if new.status is distinct from old.status and new.status in ('active', 'suspended') then
    perform notify_partner(new.id, 'partner_status', jsonb_build_object('ref', new.ref, 'status', new.status), '/fournisseur');
  end if;
  -- معطياتو تثبّتت
  if old.coordinates_verified_at is null and new.coordinates_verified_at is not null then
    perform notify_partner(new.id, 'partner_verified', jsonb_build_object('ref', new.ref), '/fournisseur');
  end if;
  return new;
end $$;

drop trigger if exists suppliers_partner_notify_trg on suppliers;
create trigger suppliers_partner_notify_trg after update of banner_status, status, coordinates_verified_at on suppliers
  for each row execute function on_supplier_partner_event();

-- «شريك جديد سجّل»: كي يأكّد الشريك إيميلو بروحو (الحساب مازال يستنّى)، موش كي يتأكّد مع التفعيل
-- (نفس دالّة 20261227090000_confirmation_email.sql، والشرط الجديد في الفرع الثاني)
create or replace function on_supplier_event() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if new.email_confirmed_at is not null then
      perform notify_staff('suppliers.manage', 'staff.partner_signup', jsonb_build_object('ref', new.ref, 'name', new.company_name), '/admin/fournisseurs/' || new.id);
    end if;
  elsif old.email_confirmed_at is null and new.email_confirmed_at is not null then
    if new.status = 'pending' then
      perform notify_staff('suppliers.manage', 'staff.partner_signup', jsonb_build_object('ref', new.ref, 'name', new.company_name), '/admin/fournisseurs/' || new.id);
    end if;
  elsif new.requested_pack is not null and new.requested_pack is distinct from old.requested_pack then
    perform notify_staff('suppliers.manage', 'staff.pack_request',
      jsonb_strip_nulls(jsonb_build_object('ref', new.ref, 'name', new.company_name, 'pack', new.requested_pack, 'period', new.requested_period)),
      '/admin/abonnements');
  end if;
  return new;
end $$;

-- ── 6. الباك: اشتراك، فاتورة تخلّصت ─────────────────────────
create or replace function on_partner_subscription_event() returns trigger
language plpgsql as $$
begin
  perform notify_partner(new.supplier_id, 'pack_subscribed',
    jsonb_build_object('pack', (select k.name_ar from packs k where k.code = new.pack_code), 'pack_fr', (select k.name_fr from packs k where k.code = new.pack_code),
                       'ends_on', new.ends_on, 'months', new.months),
    '/fournisseur/abonnement');
  return new;
end $$;

drop trigger if exists partner_subscriptions_notify_trg on partner_subscriptions;
create trigger partner_subscriptions_notify_trg after insert on partner_subscriptions
  for each row execute function on_partner_subscription_event();

create or replace function on_pack_invoice_paid() returns trigger
language plpgsql as $$
begin
  if new.status = 'paid' and old.status is distinct from 'paid' then
    perform notify_partner(new.supplier_id, 'pack_invoice_paid',
      jsonb_build_object('ref', new.ref, 'amount', new.amount_ttc, 'pack', new.pack_name_ar, 'pack_fr', new.pack_name_fr),
      '/fournisseur/abonnement/facture/' || new.id);
  end if;
  return new;
end $$;

drop trigger if exists pack_invoices_paid_trg on pack_invoices;
create trigger pack_invoices_paid_trg after update of status on pack_invoices
  for each row execute function on_pack_invoice_paid();

-- ── 7. تصاميم المعماريين ────────────────────────────────────
create or replace function on_architect_model_event() returns trigger
language plpgsql as $$
declare
  company text;
begin
  if new.architect_id is null then
    return new;
  end if;
  -- تبعث للمراجعة
  if old.submitted_at is null and new.submitted_at is not null then
    select s.company_name into company from suppliers s where s.id = new.architect_id;
    perform notify_staff('citizens.models', 'staff.model_submitted',
      jsonb_build_object('ref', new.ref, 'name', new.title_ar, 'name_fr', new.title_fr, 'company', company), '/admin/modeles/' || new.id);
  -- ترفض (رجعت مسودّة بالسبب)
  elsif old.submitted_at is not null and new.submitted_at is null and new.refuse_reason is not null then
    perform notify_partner(new.architect_id, 'model_decided',
      jsonb_build_object('ref', new.ref, 'name', new.title_ar, 'name_fr', new.title_fr, 'status', 'refused', 'note', left(new.refuse_reason, 160)),
      '/fournisseur/modeles/' || new.id);
  -- تنشر
  elsif new.status = 'published' and old.status is distinct from 'published' then
    perform notify_partner(new.architect_id, 'model_decided',
      jsonb_build_object('ref', new.ref, 'name', new.title_ar, 'name_fr', new.title_fr, 'status', 'published'),
      '/fournisseur/modeles/' || new.id);
  end if;
  return new;
end $$;

drop trigger if exists house_models_architect_notify_trg on house_models;
create trigger house_models_architect_notify_trg after update of submitted_at, status on house_models
  for each row execute function on_architect_model_event();

-- ── 8. وثائق المشروع تشاركت مع المعماري ─────────────────────
-- إشعار واحد لكلّ مهمّة في كلّ مشاركة، بعدد الوثائق
create or replace function on_mission_documents_shared() returns trigger
language plpgsql as $$
begin
  insert into notifications (user_id, kind, payload, link)
  select s.user_id, 'mission_documents_shared',
         jsonb_build_object('ref', m.ref, 'title', m.title, 'count', count(*)),
         '/fournisseur/missions/' || m.ref
    from new_docs d
    join architect_missions m on m.id = d.mission_id
    join suppliers s on s.id = m.supplier_id
    join users u on u.id = s.user_id and u.status = 'active'
   group by s.user_id, m.ref, m.title;
  return null;
end $$;

drop trigger if exists architect_mission_documents_shared_trg on architect_mission_documents;
create trigger architect_mission_documents_shared_trg after insert on architect_mission_documents
  referencing new table as new_docs
  for each statement execute function on_mission_documents_shared();

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
