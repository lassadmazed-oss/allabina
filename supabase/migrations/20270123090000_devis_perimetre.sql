-- الديفي يطابق الأشغال المطلوبة، والسوم الناقص يوقف الإرسال (26/11/2026).
--
-- مراجعة صاحب المشروع للكرّاس: «قبل ما نطوّروا ديفي آلي أو نزيدوا شاشات، يلزم نخلّيو الفريق يخرج ديفي
-- صحيح من مطلب واحد … مطلب اختار الأشغال الكبرى فقط، لكن الديفي خرج فيه الـlots الكل. هذي أول حالة
-- نصلحوها» · «كل بند عنده كمية، وحدة، مصدر السعر وتاريخه، وحالته: معتمد / مؤقت / ناقص. إذا بند داخل
-- في العرض مازال ناقص أو مؤقت، يتمنع الإرسال».
--
-- 1. لكلّ لوط شطرو (الأشغال الكبرى · الثانوية · التشطيبات · الخارج). التقسيم الأوّل من عندنا، يتبدّل
--    من «لوطات الأشغال».
-- 2. لكلّ مشروع الأشغال اللي داخلة فيه (work_scope)، ومعطيات المطلب اللي كانت تضيع: الميزانية، طول
--    السياج، نوع المحلّ، الغرف والحمّامات.
-- 3. لكلّ سطر في الديفي: بند المكتبة اللي جا منه، حالة سوم اليد وحالة سوم السلعة، ومن وين جا ووقتاش.
-- 4. صلاحية «يعتمد أسوام الديفي» (estimates.prices): المالية تراجع، والإدارة تعتمد.
-- 5. «ابعث العرض» يرفض إصداراً فيه سوم مؤقّت أو ناقص؛ والإصدار الجديد ينسخ الحالات.

-- ── 1. شطر كلّ لوط ─────────────────────────────────────────
alter table work_categories
  add column stage_part text not null default 'finitions'
    check (stage_part in ('gros_oeuvre', 'second_oeuvre', 'finitions', 'exterieurs'));

update work_categories set stage_part = 'gros_oeuvre' where code in ('installation', 'terrassement', 'fondations', 'structure', 'maconnerie');
update work_categories set stage_part = 'second_oeuvre' where code in ('etancheite', 'enduits', 'electricite', 'plomberie');
update work_categories set stage_part = 'finitions' where code in ('menuiserie', 'aluminium', 'ferronnerie', 'revetements', 'peinture', 'sanitaires');
update work_categories set stage_part = 'exterieurs' where code = 'exterieurs';

-- ── 2. المشروع: الأشغال اللي داخلة فيه، ومعطيات المطلب ───────────
alter table projects
  add column work_scope text[]
    check (work_scope is null or (cardinality(work_scope) between 1 and 4
      and work_scope <@ array['gros_oeuvre', 'second_oeuvre', 'finitions', 'exterieurs']::text[])),
  add column budget_amount numeric(14, 3) check (budget_amount is null or budget_amount between 0 and 1000000000),
  add column linear_meters numeric(10, 2) check (linear_meters is null or linear_meters between 0 and 100000),
  add column space_kind text check (space_kind is null or length(space_kind) <= 60),
  add column rooms integer check (rooms is null or rooms between 0 and 100),
  add column bathrooms integer check (bathrooms is null or bathrooms between 0 and 100);

comment on column projects.work_scope is 'أشطر الأشغال الداخلة في المشروع؛ null = ما تحدّدتش (الكلّ)';

-- ── 3. سطور الديفي: من وين جا السوم، وحالتو ─────────────────
alter table estimate_items
  add column work_item_id uuid references work_items (id) on delete set null,
  add column labor_price_status text not null default 'none'
    check (labor_price_status in ('confirmed', 'provisional', 'missing', 'none')),
  add column supply_price_status text not null default 'none'
    check (supply_price_status in ('confirmed', 'provisional', 'missing', 'none')),
  add column price_note text check (price_note is null or length(price_note) <= 300),
  add column priced_at timestamptz not null default now();

create index estimate_items_work_item_idx on estimate_items (work_item_id) where work_item_id is not null;

-- السطور اللي موجودة: ما نعرفوش من وين جا سومها، كان «المؤقّت» متاع السلعة.
-- الإصدارات المصادَق عليها مجمَّدة: الحماية تتوقّف وقت التعبئة برك (نفس المعاملة)، والسوم ما يتبدّلش.
alter table estimate_items disable trigger estimate_items_guard_trg;
update estimate_items
   set labor_price_status = case
         when coalesce(labor_quantity, 0) = 0 then 'none'
         when labor_rate is null then 'missing'
         else 'confirmed'
       end,
       supply_price_status = case
         when supply_provisional then 'provisional'
         when supply_rate is not null then 'confirmed'
         else 'none'
       end;
alter table estimate_items enable trigger estimate_items_guard_trg;

-- العلامة القديمة «مؤقّت» تتبع الحالة الجديدة، باش ما يتفرّقوش
create or replace function estimate_items_price_flags() returns trigger
language plpgsql as $$
begin
  new.supply_provisional := new.supply_price_status = 'provisional';
  return new;
end $$;

create trigger estimate_items_price_flags
  before insert or update on estimate_items
  for each row execute function estimate_items_price_flags();

-- ── 4. الصلاحية ────────────────────────────────────────────
insert into permissions (code, module, label_ar, label_fr) values
  ('estimates.prices', 'estimates', 'يعتمد أسوام سطور الديفي (المؤقّت يولّي معتمد)', 'Approuver les prix des lignes de devis (provisoire → approuvé)')
on conflict (code) do nothing;

insert into role_permissions (role_id, permission_code)
select r.id, p.code
from (values
  ('super_admin', 'estimates.prices'),
  ('admin', 'estimates.prices'),
  ('resp_financier', 'estimates.prices')
) as m (role_code, permission_code)
join roles r on r.code = m.role_code
join permissions p on p.code = m.permission_code
on conflict do nothing;

-- ── 5a. سطر «ما عندوش سوم» في إصدار ───────────────────────────
-- مؤقّت أو ناقص في اليد ولّا في السلعة؛ ولّا سطر بلا حتّى سوم (لا يد، لا سلعة، لا موادّ، لا معدّات، لا نقل)
create or replace function estimate_unconfirmed_lines(p_version uuid) returns integer
language sql stable as $$
  select count(*)::integer
    from estimate_items i
   where i.version_id = p_version
     and (
       i.labor_price_status in ('provisional', 'missing')
       or i.supply_price_status in ('provisional', 'missing')
       or (
         i.labor_price_status = 'none' and i.supply_price_status = 'none'
         and i.equipment_rate is null and coalesce(i.transport_cost, 0) = 0
         and not exists (select 1 from estimate_item_materials m where m.item_id = i.id)
       )
     )
$$;

-- ── 5b. «ابعث العرض»: نفس الدالّة، مع فحص الأسوام ──────────────
create or replace function send_client_offer(
  p_request uuid, p_version uuid, p_valid_until date, p_message text, p_actor uuid
) returns uuid
language plpgsql as $$
declare
  r housing_requests;
  v estimate_versions;
  v_project uuid;
  v_id uuid;
  v_ref text;
  v_user uuid;
begin
  select * into r from housing_requests where id = p_request for update;
  if not found then
    raise exception 'request not found';
  end if;
  if r.status in ('refused', 'completed') then
    raise exception 'request is closed';
  end if;

  select * into v from estimate_versions where id = p_version;
  if not found then
    raise exception 'version not found';
  end if;
  if v.status <> 'validated' or v.total is null then
    raise exception 'an offer needs a validated estimate';
  end if;
  select project_id into v_project from cost_estimates where id = v.estimate_id;
  if r.project_id is null or r.project_id <> v_project then
    raise exception 'estimate is not for this request';
  end if;
  if p_valid_until is not null and p_valid_until < current_date then
    raise exception 'validity date is in the past';
  end if;
  -- 26/11/2026: سوم مؤقّت ولّا ناقص ما يوصلش للحريف
  if estimate_unconfirmed_lines(p_version) > 0 then
    raise exception 'estimate has unconfirmed prices';
  end if;

  perform set_config('labina.offer_change', 'on', true);
  -- العرض المفتوح السابق يعوّضه هذا
  update client_offers
     set status = 'replaced', closed_by = p_actor, closed_at = now()
   where request_id = p_request and status = 'sent';

  insert into client_offers (request_id, version_id, amount_ht, valid_until, message, sent_by)
  values (
    p_request, p_version,
    case when v.tax_mode = 'HT' then v.total else round(v.total * 100 / (100 + v.vat_rate), 3) end,
    p_valid_until, nullif(trim(coalesce(p_message, '')), ''), p_actor
  )
  returning id, ref into v_id, v_ref;
  perform set_config('labina.offer_change', 'off', true);

  insert into application_history (request_id, kind, note, created_by)
  values (p_request, 'offer_sent', v_ref, p_actor);

  -- الحريف صاحب الحساب يُبلَّغ: المرجعان فقط، والعرض في صفحة مطلبه
  select c.user_id into v_user from citizens c where c.id = r.citizen_id;
  if v_user is not null then
    insert into notifications (user_id, kind, request_id, payload)
    values (v_user, 'client_offer', p_request, jsonb_build_object('ref', r.ref, 'offer', v_ref));
  end if;
  return v_id;
end $$;

-- ── 5c. الإصدار الجديد ينسخ بند المكتبة وحالات الأسوام ──────────
create or replace function new_estimate_version(p_from uuid, p_actor uuid) returns uuid
language plpgsql as $$
declare
  src estimate_versions;
  v_new uuid;
  v_item uuid;
  r estimate_items;
begin
  select * into src from estimate_versions where id = p_from for update;
  if not found then
    raise exception 'version not found';
  end if;
  if exists (
    select 1 from estimate_versions
    where estimate_id = src.estimate_id and status in ('draft', 'in_preparation', 'pending_validation')
  ) then
    raise exception 'an open version already exists';
  end if;

  insert into estimate_versions (
    estimate_id, version_no, status, tax_mode, vat_rate, indirect_rate, reserve_rate, margin_rate, choice_margin_rate, notes, created_by
  ) values (
    src.estimate_id,
    (select max(version_no) + 1 from estimate_versions where estimate_id = src.estimate_id),
    'in_preparation', src.tax_mode, src.vat_rate, src.indirect_rate, src.reserve_rate, src.margin_rate, src.choice_margin_rate, src.notes, p_actor
  ) returning id into v_new;

  for r in select * from estimate_items where version_id = p_from order by sort, created_at loop
    insert into estimate_items (
      version_id, work_category_id, sort, designation, labor_category_id, labor_unit, labor_quantity, labor_rate, supply_rate, supply_provisional,
      equipment_rate_id, equipment_label, equipment_quantity, equipment_rate, transport_cost, note,
      work_item_id, labor_price_status, supply_price_status, price_note, priced_at
    ) values (
      v_new, r.work_category_id, r.sort, r.designation, r.labor_category_id, r.labor_unit, r.labor_quantity, r.labor_rate, r.supply_rate, r.supply_provisional,
      r.equipment_rate_id, r.equipment_label, r.equipment_quantity, r.equipment_rate, r.transport_cost, r.note,
      r.work_item_id, r.labor_price_status, r.supply_price_status, r.price_note, r.priced_at
    ) returning id into v_item;

    insert into estimate_item_materials (
      item_id, material_id, label, article_id, unit_code, quantity, waste_rate, unit_price, price_origin, price_ref_id, sort
    )
    select v_item, m.material_id, m.label, m.article_id, m.unit_code, m.quantity, m.waste_rate, m.unit_price, m.price_origin, m.price_ref_id, m.sort
    from estimate_item_materials m where m.item_id = r.id;
  end loop;

  return v_new;
end $$;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
