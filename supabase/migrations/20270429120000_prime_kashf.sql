-- البريم، القطعة 3أ (11/12/2026، Saif: «ابدا القطعة 3، قلّي الخطّة قبل»، ثمّ «ابنيها بالاقتراحات هذي»):
--   · «سكّر الثلاثي» (staff.manage): الأرقام تتثبّت في كشف ما يتبدّلش وحدو — حتّى كان القواعد ولّا الدفعات تبدّلو من بعد.
--   · المراجعة: «زيد ولّا نقّص» لكلّ موظّف بالسبب (المبلغ النهائي ما يهبطش تحت الصفر، في الشفرة).
--   · «اقبل الكشف» (المدير العامّ برك)، و«رجّعو للمراجعة» كان حتّى حدّ ما تخلّص.
--   · «خلّص» (حقّ الخلاص في المصاريف): لكلّ موظّف النهار، الطريقة والمرجع، والمبلغ اللي تخلّص.
--   · الصندوق: كي الفريق ما يوصلش للهدف، الصندوق يتسجّل مع التسكير ويتزاد للثلاثي الجاي.

-- ── 1. الكشف (ثلاثي واحد = كشف واحد) ────────────────────────
create table if not exists prime_statements (
  id uuid primary key default gen_random_uuid(),
  quarter text not null unique check (quarter ~ '^[0-9]{4}-Q[1-4]$'),
  status text not null default 'review' check (status in ('review', 'approved')),
  -- القبض HT في الثلاثي بالنوع (platform_new، platform_renewal، construction)
  money jsonb not null default '{}'::jsonb,
  collected_millimes bigint not null check (collected_millimes >= 0),
  -- الصندوق: اللي جا من الثلاثي هذا، واللي ترحّل من اللي قبلو، ويتقسم ولّا يترحّل للجاي
  jar_own_millimes bigint not null check (jar_own_millimes >= 0),
  jar_carry_in_millimes bigint not null default 0 check (jar_carry_in_millimes >= 0),
  jar_released boolean not null,
  jar_carry_out_millimes bigint not null default 0 check (jar_carry_out_millimes >= 0),
  -- الإعدادات وقت التسكير (الهدف، التقسيم، الخطّ الأحمر، الأعباء، الهوامش)
  settings jsonb not null default '{}'::jsonb,
  closed_at timestamptz not null default now(),
  closed_by uuid references users (id),
  approved_at timestamptz,
  approved_by uuid references users (id),
  check ((status = 'approved') = (approved_at is not null)),
  check ((approved_at is null) = (approved_by is null))
);
alter table prime_statements enable row level security;

-- ── 2. سطر كلّ موظّف في الكشف ─────────────────────────────────
create table if not exists prime_statement_rows (
  id uuid primary key default gen_random_uuid(),
  statement_id uuid not null references prime_statements (id) on delete cascade,
  staff_id uuid not null references staff_files (id),
  full_name text not null,
  role_ar text,
  days integer not null default 0 check (days >= 0),
  -- سطور القواعد وقت التسكير: [{rule_id, unit_ar, unit_fr, source, base, amount}]
  lines jsonb not null default '[]'::jsonb,
  prime_millimes bigint not null default 0 check (prime_millimes >= 0),
  jar_millimes bigint not null default 0 check (jar_millimes >= 0),
  paid_on date,
  paid_method text check (paid_method in ('transfer', 'cheque', 'cash')),
  paid_ref text check (paid_ref is null or char_length(paid_ref) <= 80),
  paid_amount_millimes bigint check (paid_amount_millimes is null or paid_amount_millimes > 0),
  paid_at timestamptz,
  paid_by uuid references users (id),
  check ((paid_on is null) = (paid_at is null)),
  check ((paid_on is null) = (paid_method is null)),
  check ((paid_on is null) = (paid_amount_millimes is null)),
  check ((paid_on is null) = (paid_by is null)),
  unique (statement_id, staff_id)
);
create index if not exists prime_statement_rows_staff_idx on prime_statement_rows (staff_id);
alter table prime_statement_rows enable row level security;

-- ── 3. «زيد ولّا نقّص» ────────────────────────────────────────
create table if not exists prime_adjustments (
  id uuid primary key default gen_random_uuid(),
  row_id uuid not null references prime_statement_rows (id) on delete cascade,
  -- موجب = زيادة، سالب = خصم (حتّى 100 000 د.ت)
  amount_millimes bigint not null check (amount_millimes <> 0 and amount_millimes between -100000000 and 100000000),
  note text not null check (char_length(trim(note)) between 2 and 300),
  created_by uuid references users (id),
  created_at timestamptz not null default now(),
  removed_at timestamptz,
  removed_by uuid references users (id),
  check ((removed_at is null) = (removed_by is null))
);
create index if not exists prime_adjustments_row_idx on prime_adjustments (row_id) where removed_at is null;
alter table prime_adjustments enable row level security;

-- ── 3ب. التسكير مرّة وحدة: الكشف وسطورو مع بعضهم، ولّا حتّى شيء ──────────
create or replace function prime_close_statement(p_statement jsonb, p_rows jsonb) returns uuid
language plpgsql as $$
declare
  v_id uuid;
begin
  insert into prime_statements (quarter, money, collected_millimes, jar_own_millimes, jar_carry_in_millimes, jar_released, jar_carry_out_millimes, settings, closed_by)
  values (
    p_statement->>'quarter',
    coalesce(p_statement->'money', '{}'::jsonb),
    (p_statement->>'collected_millimes')::bigint,
    (p_statement->>'jar_own_millimes')::bigint,
    (p_statement->>'jar_carry_in_millimes')::bigint,
    (p_statement->>'jar_released')::boolean,
    (p_statement->>'jar_carry_out_millimes')::bigint,
    coalesce(p_statement->'settings', '{}'::jsonb),
    (p_statement->>'closed_by')::uuid
  )
  returning id into v_id;
  insert into prime_statement_rows (statement_id, staff_id, full_name, role_ar, days, lines, prime_millimes, jar_millimes)
  select v_id, (r->>'staff_id')::uuid, r->>'full_name', nullif(r->>'role_ar', ''), (r->>'days')::integer,
         coalesce(r->'lines', '[]'::jsonb), (r->>'prime_millimes')::bigint, (r->>'jar_millimes')::bigint
  from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) r;
  return v_id;
end $$;

-- ── 3. (تابع) الترتيب محروس في القاعدة: ما يتسبقش حتّى زرّ على الآخر ─────────
-- زيادة ولّا خصم: كان والكشف «تحت المراجعة». خلاص: كان والكشف «تقبل». رجوع للمراجعة: كان حتّى حدّ ما تخلّص.
-- (الكود يثبّت قبل؛ هذا يمنع زوز ضغطات في نفس اللحظة: قبول وخصم، ولّا رجوع وخلاص)
create or replace function prime_statement_guard() returns trigger
language plpgsql as $$
declare
  v_status text;
begin
  if tg_table_name = 'prime_adjustments' then
    select s.status into v_status from prime_statement_rows r join prime_statements s on s.id = r.statement_id where r.id = new.row_id for update of s;
    if v_status is distinct from 'review' then raise exception 'prime statement locked' using errcode = 'P0001'; end if;
  elsif tg_table_name = 'prime_statement_rows' then
    if new.paid_on is not null and old.paid_on is null then
      select s.status into v_status from prime_statements s where s.id = new.statement_id for update;
      if v_status is distinct from 'approved' then raise exception 'prime statement not approved' using errcode = 'P0001'; end if;
    end if;
  elsif tg_table_name = 'prime_statements' then
    if new.status = 'review' and old.status = 'approved'
       and exists (select 1 from prime_statement_rows r where r.statement_id = new.id and r.paid_on is not null) then
      raise exception 'prime statement already paid' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists prime_adjustments_guard on prime_adjustments;
create trigger prime_adjustments_guard before insert or update on prime_adjustments
  for each row execute function prime_statement_guard();
drop trigger if exists prime_statement_rows_guard on prime_statement_rows;
create trigger prime_statement_rows_guard before update of paid_on on prime_statement_rows
  for each row execute function prime_statement_guard();
drop trigger if exists prime_statements_guard on prime_statements;
create trigger prime_statements_guard before update of status on prime_statements
  for each row execute function prime_statement_guard();

-- ── 4. الإشعارات ───────────────────────────────────────────
-- نفس القائمة متاع 20270427130000_prime_jabou.sql (آخر تعريف على v1) + أربعة أنواع:
--   staff.prime_closed (للمدير العامّ: كشف يستنّى موافقتك)، staff.prime_approved (للمالية: كشف تقبل ويستنّى الخلاص)،
--   prime_approved و prime_paid (للموظّف). اللي يعاود يعرّف القاعدة هذي من بعد، يبدا من القائمة هذي.
alter table notifications drop constraint if exists notifications_kind_check;
alter table notifications add constraint notifications_kind_check
  check (kind in (
    'request_status', 'account', 'details_request', 'rfq', 'quote_accepted', 'quote_declined',
    'order_sent', 'client_offer', 'staff.request_new', 'staff.offer_answered', 'staff.complement', 'staff.pro_application',
    'staff.ad_request', 'staff.report_submitted', 'staff.estimate_submitted', 'staff.partner_signup', 'staff.pack_request', 'partner.lead',
    'partner.chosen', 'staff.partner_lead', 'staff.password_reset', 'staff.citizen_new', 'staff.site_need', 'site_need_decided',
    'story_mission', 'staff.site_delivery', 'partner.mission', 'staff.mission', 'staff.site_transport', 'site_transport_decided',
    'staff.report_issue', 'site_report_returned', 'site_report_validated', 'site_task_assigned', 'site_task_done', 'site_member_added',
    'site_advance_given', 'staff.site_need_approved', 'staff.purchase_submitted', 'purchase_decided', 'staff.purchase_validated', 'purchase_quote_received',
    'order_cancelled', 'staff.invoice_recorded', 'invoice_paid', 'project_lead_assigned', 'staff.price_proposed', 'price_decided',
    'staff.material_proposed', 'material_decided', 'staff.article_pending', 'article_decided', 'staff.banner_pending', 'banner_decided',
    'partner_status', 'partner_verified', 'pack_subscribed', 'pack_invoice_paid', 'staff.model_submitted', 'model_decided',
    'mission_documents_shared', 'request_assigned', 'staff.client_document', 'client_document_added', 'offer_withdrawn', 'estimate_decided',
    'staff.estimate_validated', 'staff.metre_validated', 'account_rights_changed', 'admin_opened', 'admin_closed', 'prospect_assigned',
    'prospect_signed_up', 'staff.prospect_referred', 'staff.story_media', 'client_site_report', 'staff.site_advance_request', 'site_advance_refused',
    'staff.site_worker_no_rate', 'staff.site_no_report', 'site_pay_day', 'site_worker_rate_changed', 'site_worker_paid_office', 'site_float_returned',
    'staff.consultation', 'staff.rfq_response', 'rfq_team_reply', 'lead_replied', 'staff.choices_sent', 'prospect_mission',
    'staff.prospect_story', 'prospect_story_decided', 'staff.card_request', 'card_activated', 'card_use', 'card_use_decided',
    'staff.card_use_refused', 'prime_line_added', 'staff.prime_closed', 'staff.prime_approved', 'prime_approved', 'prime_paid'
  ));

-- ── الحقوق: الخادم برك (كيما بقيّة الجداول) ─────────────────
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
