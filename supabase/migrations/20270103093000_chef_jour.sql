-- نهار رئيس المشروع — صاحب المشروع، 24/11/2026 (كلام منطوق):
-- «نعطيوه رئيس المشروع فلوس يدفعهم يوميا … نحبوا ديتاي للمصروف: خلص خدام كذا، شو اسمه الخدام اللي خذا
--  فلوس … يكتب الاسم بيدو … يطلب نقلة وتسجيل مصروف … عنده سلعة مش ياخوها دونك يعمل كوموند نتاع سلع،
--  يخرجوا له اسامي لي كونتوار باش يبعث البزوان نتاعو، يبعث البزوان والادريس، ويصادق عليها المدير.»
-- ثمّ: «كمّل الأمر كلّه وخلّي له تجربة سهلة، حاجة معمّرة … ما ياخذش برشا وقت … لمّا باش يخدم على
--  الأبليكاسيون مش هاذيك خدمته.»
--
-- 1. المستفيد على كلّ سطر مصروف في تقرير اليوم: اسم الخدّام، الناقل، أو الدكّان — ويدخل الدفتر معه.
--    سطرٌ لكلّ خدّام، لا لكلّ اختصاص.
-- 2. طلب سلعة من الحضيرة: المزوّد، الحاجة، عنوان التسليم؛ يصادق عليه من يصادق على الشراءات.
-- 3. العهدة: ما سُلّم لمن يسيّر الحضيرة من مال، وما صرفه منه في تقاريره.
-- 4. صلاحية جديدة، تُعطى للشخص: يطلب سلعة لحضيرته. العهدة يسجّلها من يسجّل المصاريف في الدفتر.

-- ── 1. المستفيد ─────────────────────────────────────────────
alter table site_report_costs
  add column if not exists payee text check (payee is null or char_length(trim(payee)) between 2 and 80);
-- كان سطرٌ واحد لكلّ اختصاص في اليوم (عدد × أجر): الآن سطرٌ لكلّ خدّام باسمه
drop index if exists site_report_costs_labor_idx;

-- المصادقة تحمل اسم المستفيد إلى دفتر المصاريف. الباقي كما في 20261123090000_chantiers.sql حرفاً بحرف.
create or replace function validate_site_report(p_report uuid, p_actor uuid) returns int
language plpgsql as $$
declare
  rep site_reports;
  c site_report_costs;
  v_expense uuid;
  v_count int := 0;
begin
  select * into rep from site_reports where id = p_report for update;
  if not found then
    raise exception 'report not found';
  end if;
  if rep.status <> 'submitted' then
    raise exception 'only a submitted report is validated';
  end if;

  perform set_config('labina.report_validation', 'on', true);
  for c in select * from site_report_costs where report_id = p_report and expense_id is null and amount > 0 order by created_at loop
    insert into actual_expenses (
      project_id, work_category_id, kind, label, amount, vat_rate, expense_date, source, payee, created_by
    ) values (
      rep.project_id, rep.work_category_id, c.kind, c.label, c.amount, c.vat_rate, rep.report_date, rep.ref, c.payee, p_actor
    ) returning id into v_expense;
    update site_report_costs set expense_id = v_expense where id = c.id;
    v_count := v_count + 1;
  end loop;

  update site_reports set status = 'validated', validated_by = p_actor, validated_at = now() where id = p_report;
  return v_count;
end $$;

-- ── 2. طلب سلعة من الحضيرة ──────────────────────────────────
-- ليس مطلب شراء (ذاك بموادّ الكاتالوج وكمّياتها، يحضّره مسؤول المشتريات): هنا رئيس المشروع يكتب حاجته
-- بكلماته من هاتفه، يختار المزوّد إن عرفه، ويبعث. القرار لمن يصادق على الشراءات، بسببٍ عند الرفض.
create sequence if not exists site_need_ref_seq;
create table if not exists site_needs (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default 'BES-' || lpad(nextval('site_need_ref_seq')::text, 5, '0'),
  project_id uuid not null references projects (id) on delete restrict,
  supplier_id uuid references suppliers (id) on delete set null,
  need text not null check (char_length(trim(need)) between 3 and 1000),
  delivery_address text check (delivery_address is null or char_length(delivery_address) <= 300),
  needed_on date,
  status text not null default 'sent' check (status in ('sent', 'approved', 'refused')),
  requested_by uuid not null references users (id),
  created_at timestamptz not null default now(),
  decided_by uuid references users (id),
  decided_at timestamptz,
  decision_note text check (decision_note is null or char_length(decision_note) <= 400),
  check ((status = 'sent') = (decided_at is null)),
  check (status <> 'refused' or char_length(trim(coalesce(decision_note, ''))) >= 3)
);
create index if not exists site_needs_project_idx on site_needs (project_id, created_at desc);
create index if not exists site_needs_status_idx on site_needs (status, created_at);
alter table site_needs enable row level security;

-- ── 3. العهدة ───────────────────────────────────────────────
-- مالٌ سُلّم لشخصٍ على حضيرة. كأيّ سطر مال: لا يُمحى ولا يُعدَّل، يُلغى بسبب (money_guard).
-- ما صرفه منه = سطور المصاريف التي كتبها هو في تقارير هذه الحضيرة المبعوثة أو المصادَق عليها.
create sequence if not exists site_advance_ref_seq;
create table if not exists site_advances (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default 'AVC-' || lpad(nextval('site_advance_ref_seq')::text, 5, '0'),
  project_id uuid not null references projects (id) on delete restrict,
  user_id uuid not null references users (id) on delete restrict,
  amount numeric(16, 3) not null check (amount > 0),
  given_on date not null,
  method text not null default 'especes' check (method in ('especes', 'virement', 'cheque')),
  note text check (note is null or char_length(note) <= 300),
  created_by uuid references users (id),
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  cancelled_by uuid references users (id),
  cancel_reason text
);
create index if not exists site_advances_project_idx on site_advances (project_id, user_id, given_on desc);
alter table site_advances enable row level security;
drop trigger if exists site_advances_guard_trg on site_advances;
create trigger site_advances_guard_trg before update or delete on site_advances
  for each row execute function money_guard();

-- ── 4. الصلاحية ─────────────────────────────────────────────
insert into permissions (code, module, label_ar, label_fr) values
  ('sites.supply', 'sites', 'يطلب سلعة لحضيرته: المزوّد، الحاجة، وعنوان التسليم', 'Demander une fourniture pour son chantier : fournisseur, besoin, adresse de livraison')
on conflict (code) do nothing;

insert into role_permissions (role_id, permission_code)
select r.id, p.code
from (values
  ('super_admin', 'sites.supply'),
  ('admin', 'sites.supply'),
  ('resp_technique', 'sites.supply'),
  ('chef_projet', 'sites.supply')
) as m (role_code, permission_code)
join roles r on r.code = m.role_code
join permissions p on p.code = m.permission_code
on conflict do nothing;

update permissions set
  label_ar = 'يصادق على مطلب الشراء وعلى طلب سلعة الحضيرة',
  label_fr = 'Valider une demande d’achat et une demande de fourniture de chantier'
where code = 'purchases.validate';
update permissions set
  label_ar = 'يسجّل الفواتير والدفوعات والمصاريف في الدفتر، والعهدة المسلَّمة لمن يسيّر الحضيرة',
  label_fr = 'Enregistrer factures, paiements et dépenses au livre, et les avances remises à celui qui mène le chantier'
where code = 'expenses.manage';

-- ── 5. الإشعارات ────────────────────────────────────────────
-- القائمة كلّها تُعاد كتابتها مع كلّ نوع جديد (كما في 20261220090000_code_sms.sql).
alter table notifications drop constraint if exists notifications_kind_check;
alter table notifications add constraint notifications_kind_check
  check (kind in (
    'request_status', 'account', 'details_request', 'rfq', 'quote_accepted', 'quote_declined', 'order_sent', 'client_offer',
    'staff.request_new', 'staff.offer_answered', 'staff.complement', 'staff.pro_application', 'staff.ad_request',
    'staff.report_submitted', 'staff.estimate_submitted', 'staff.partner_signup', 'staff.pack_request',
    'partner.lead', 'partner.chosen', 'staff.partner_lead',
    'staff.password_reset', 'staff.citizen_new',
    'staff.site_need', 'site_need_decided'
  ));

-- طلب سلعة جديد ← من يصادق على الشراءات. القرار ← صاحب الطلب.
create or replace function on_site_need_event() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    perform notify_staff('purchases.validate', 'staff.site_need', jsonb_build_object('ref', new.ref), '/admin/achats#besoins');
  elsif new.status is distinct from old.status and new.status in ('approved', 'refused') then
    insert into notifications (user_id, kind, payload, link)
    values (new.requested_by, 'site_need_decided', jsonb_build_object('ref', new.ref, 'status', new.status), '/admin/chantiers/' || new.project_id);
  end if;
  return new;
end $$;
drop trigger if exists site_needs_notify_trg on site_needs;
create trigger site_needs_notify_trg after insert or update of status on site_needs
  for each row execute function on_site_need_event();

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
