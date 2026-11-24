-- بطاقة المشروع — صاحب المشروع، 24/11/2026 (كلام منطوق):
-- «عندنا مشاريع ناخذوهم إحنا بحكم تجربتنا … ماذا بينا حاجة في الأدمين ندخلو مشروع نحنا بالديتاي،
--  نعملو السويفي ونعطيو لي تاش للناس اللي مش تخدم … والكونتابل يبدا عندو لي ديتاي وش دخل وش خرج.»
-- ثمّ: «باهي ابدا بالأولى: بطاقة المشروع».
--
-- هذه القطعة الأولى: المشروع الذي تأخذه اللَّبنة بيدها يُكتب في الإدارة بحريفه وعقده وأقساطه.
-- ما قُبض وما صُرف والكيسة والبنك تأتي في القطع التالية؛ الأقساط هنا رزنامة متّفق عليها، لا مال دخل.
--
-- 1. نوعا خدمة جديدان: سور، تهيئة محلّ (الكلمتان كما في «ابدأ مشروعك»).
-- 2. تفاصيل البناء (المساحة، الطوابق، المساكن، مستوى التشطيب) تصير اختيارية: سورٌ بلا طوابق.
-- 3. الحريف والعقد على المشروع نفسه.
-- 4. الأقساط.
-- 5. وثيقتان جديدتان: العقد، وديفي الحريف.
-- 6. المصادقة على ديفي مشروعٍ بلا مستوى تشطيب تحفظ لقطته كاملة.

-- ── 1. أنواع الخدمة ─────────────────────────────────────────
insert into project_types (code, name_ar, name_fr, sort) values
  ('cloture', 'سور', 'Clôture', 9),
  ('amenagement', 'تهيئة محلّ', 'Aménagement de local', 10)
on conflict (code) do nothing;
-- «نوع آخر» يبقى آخر القائمة
update project_types set sort = 20 where code = 'autre' and sort = 8;

-- ── 2. تفاصيل البناء اختيارية ───────────────────────────────
-- الشروط على القيم تبقى (مساحة موجبة، طوابق بين 1 و60…): الفارغ معناه «لم يُكتب»، لا صفر.
alter table projects
  alter column built_area_m2 drop not null,
  alter column floors drop not null,
  alter column dwellings drop not null,
  alter column finishing_level_code drop not null;

-- ── 3. الحريف والعقد ────────────────────────────────────────
-- الهاتف ثمانية أرقام كما في حسابات الحرفاء. مبلغ العقد يُحفظ كما كُتب (دون أداء أو بالأداء) مع نسبة
-- أدائه؛ الرقمان الآخران يُحسبان منه بقاعدة الديفيات نفسها (lib/calc.ts، `convertTax`).
alter table projects
  add column if not exists client_name text check (client_name is null or char_length(trim(client_name)) between 2 and 120),
  add column if not exists client_phone text check (client_phone is null or client_phone ~ '^[2-9][0-9]{7}$'),
  add column if not exists contract_amount numeric(16, 3) check (contract_amount is null or contract_amount > 0),
  add column if not exists contract_tax_mode text not null default 'HT' check (contract_tax_mode in ('HT', 'TTC')),
  add column if not exists contract_vat_rate numeric(5, 2) not null default 19 check (contract_vat_rate between 0 and 100),
  add column if not exists contract_signed_on date,
  add column if not exists contract_ref text check (contract_ref is null or char_length(contract_ref) <= 60);

-- ── 4. الأقساط ──────────────────────────────────────────────
-- ما اتُّفق عليه مع الحريف: كم يدفع، ومتى (تاريخ أو مرحلة). المبلغ بالأداء: ما يدفعه الحريف فعلاً.
-- إن كُتب القسط بالمئة من العقد تُحفظ النسبة للعرض؛ المبلغ هو المرجع.
create table if not exists project_installments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects (id) on delete restrict,
  sort smallint not null default 0,
  label text not null check (char_length(trim(label)) between 2 and 120),
  amount numeric(16, 3) not null check (amount > 0),
  percent numeric(5, 2) check (percent is null or (percent > 0 and percent <= 100)),
  due_date date,
  phase_code text references project_phases (code),
  created_by uuid references users (id),
  created_at timestamptz not null default now()
);
create index if not exists project_installments_project_idx on project_installments (project_id, sort, created_at);
alter table project_installments enable row level security;

-- ── 5. وثائق المشروع: العقد وديفي الحريف ────────────────────
alter table project_documents drop constraint if exists project_documents_kind_check;
alter table project_documents add constraint project_documents_kind_check
  check (kind in ('plan', 'devis_fournisseur', 'bon_commande', 'bon_livraison', 'facture', 'justificatif_paiement', 'contrat', 'devis_client', 'autre'));

-- ── 6. المصادقة على ديفي مشروعٍ بلا مستوى تشطيب ─────────────
-- لقطة المشروع المحفوظة مع الديفي المصادَق عليه كانت تربط «مستوى التشطيب» ربطاً لازماً: مشروعٌ بلا
-- مستوى (سور، تهيئة محلّ) كان يُصادَق على ديفيه بلقطة فارغة. الربط يصير اختيارياً؛ الباقي كما في
-- 20261211090000_fourniture_marge.sql حرفاً بحرف.
create or replace function set_estimate_status(p_version uuid, p_to estimate_status, p_actor uuid, p_note text)
returns void
language plpgsql as $$
declare
  v estimate_versions;
  s record;
  v_subtotal numeric;
  v_indirect numeric;
  v_reserve numeric;
  v_margin numeric;
begin
  select * into v from estimate_versions where id = p_version for update;
  if not found then
    raise exception 'version not found';
  end if;

  if not (
       (v.status = 'draft' and p_to in ('in_preparation', 'pending_validation', 'archived'))
    or (v.status = 'in_preparation' and p_to in ('pending_validation', 'archived'))
    or (v.status = 'pending_validation' and p_to in ('in_preparation', 'validated', 'refused'))
    or (v.status in ('validated', 'refused') and p_to = 'archived')
  ) then
    raise exception 'transition not allowed: % -> %', v.status, p_to;
  end if;

  if p_to in ('pending_validation', 'validated')
     and not exists (select 1 from estimate_items where version_id = p_version) then
    raise exception 'estimate is empty';
  end if;

  if p_to = 'pending_validation' then
    update estimate_versions
       set status = p_to, submitted_by = p_actor, submitted_at = now()
     where id = p_version;

  elsif p_to = 'validated' then
    select * into s from estimate_version_sums(p_version);
    v_subtotal := s.materials + s.labor + s.equipment + s.transport;
    v_indirect := round(v_subtotal * v.indirect_rate / 100, 3);
    v_reserve := round(v_subtotal * v.reserve_rate / 100, 3);
    v_margin := estimate_version_margin(p_version, v.margin_rate, v.choice_margin_rate);
    update estimate_versions
       set status = p_to, decided_by = p_actor, decided_at = now(), decision_note = p_note,
           total_materials = s.materials, total_labor = s.labor,
           total_equipment = s.equipment, total_transport = s.transport,
           subtotal = v_subtotal, indirect_amount = v_indirect, reserve_amount = v_reserve,
           margin_amount = v_margin,
           total = v_subtotal + v_indirect + v_reserve + v_margin,
           project_snapshot = (
             select jsonb_build_object(
               'ref', p.ref, 'name', p.name, 'address', p.address,
               'type_ar', t.name_ar, 'type_fr', t.name_fr,
               'governorate_ar', g.name_ar, 'governorate_fr', g.name_fr,
               'built_area_m2', p.built_area_m2, 'floors', p.floors, 'dwellings', p.dwellings,
               'level_ar', l.name_ar, 'level_fr', l.name_fr,
               'technical_lead', u.full_name
             )
             from cost_estimates e
             join projects p on p.id = e.project_id
             join project_types t on t.code = p.project_type_code
             join governorates g on g.code = p.governorate_code
             left join finishing_levels l on l.code = p.finishing_level_code
             join users u on u.id = p.technical_lead_id
             where e.id = v.estimate_id
           )
     where id = p_version;

  elsif p_to = 'refused' then
    if p_note is null or length(trim(p_note)) = 0 then
      raise exception 'a refusal needs a reason';
    end if;
    update estimate_versions
       set status = p_to, decided_by = p_actor, decided_at = now(), decision_note = p_note
     where id = p_version;

  else
    update estimate_versions set status = p_to where id = p_version;
  end if;
end $$;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
