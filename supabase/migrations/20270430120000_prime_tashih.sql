-- البريم، القطعة 3ب (11/12/2026، Saif: «ابدا القطعة 3ب، قلّي الخطّة قبل»، ثمّ «ابنيها بالاقتراحات هذي»):
-- التصحيحات بعد التسكير، والباقي اللي يترحّل.
--  · نهار التسكير: كلّ فاتورة باك ودفعة حريف تحسبت تتسجّل بشكون خذا منها وقدّاش (prime_statement_items)، والصندوق زادة.
--  · فاتورة تلغات بعد التسكير → سطر ناقص في الكشف الجاي لنفس الموظّف؛ دفعة تسجّلت متأخّرة بنهار في ثلاثي مسكّر → سطر
--    زايد (prime_corrections). نصيب الصندوق يمشي لصندوق الثلاثي الجاي (jar_correction_millimes).
--  · خصم أكبر من البريم: المبلغ النهائي يوقف على 0، والباقي (سالب) يترحّل للثلاثي الجاي (debt_in_millimes).
--  · موظّف عندو تصحيح أمّا ما خدمش في الثلاثي الجاي: سطر بلا بريم (away) باش المدير يشوفو.

-- ── 1. الكشف والسطور: الباقي المرحّل، الغايب، وتصحيح الصندوق ───────────────
alter table prime_statement_rows add column if not exists debt_in_millimes bigint not null default 0 check (debt_in_millimes <= 0);
alter table prime_statement_rows add column if not exists away boolean not null default false;
alter table prime_statements add column if not exists jar_correction_millimes bigint not null default 0;

-- ── 2. شنوّة تحسب نهار التسكير: فاتورة/دفعة، لشكون (ولّا الصندوق: staff_id null)، HT، وقدّاش عطات ─────
create table if not exists prime_statement_items (
  id uuid primary key default gen_random_uuid(),
  statement_id uuid not null references prime_statements (id) on delete cascade,
  kind text not null check (kind in ('pack_invoice', 'client_payment')),
  item_id uuid not null,
  label text not null default '' check (char_length(label) <= 120),
  source text not null check (source in ('platform_new', 'platform_renewal', 'construction')),
  staff_id uuid references staff_files (id),
  ht_millimes bigint not null check (ht_millimes >= 0),
  amount_millimes bigint not null check (amount_millimes >= 0)
);
create unique index if not exists prime_statement_items_once
  on prime_statement_items (statement_id, kind, item_id, coalesce(staff_id, '00000000-0000-0000-0000-000000000000'::uuid));
create index if not exists prime_statement_items_item on prime_statement_items (kind, item_id);
alter table prime_statement_items enable row level security;

-- ── 3. التصحيحات اللي دخلت في كشف (statement_id) على كشف قديم (origin_statement_id) ─────────
create table if not exists prime_corrections (
  id uuid primary key default gen_random_uuid(),
  statement_id uuid not null references prime_statements (id) on delete cascade,
  row_id uuid references prime_statement_rows (id) on delete cascade,
  origin_statement_id uuid not null references prime_statements (id) on delete cascade,
  origin_quarter text not null check (origin_quarter ~ '^[0-9]{4}-Q[1-4]$'),
  kind text not null check (kind in ('pack_invoice', 'client_payment')),
  item_id uuid not null,
  label text not null default '' check (char_length(label) <= 120),
  source text not null check (source in ('platform_new', 'platform_renewal', 'construction')),
  staff_id uuid references staff_files (id),
  ht_millimes bigint not null check (ht_millimes >= 0),
  reason text not null check (reason in ('cancelled', 'late')),
  amount_millimes bigint not null check (amount_millimes <> 0),
  created_at timestamptz not null default now(),
  -- سطر موظّف مربوط بسطرو في الكشف؛ سطر الصندوق لا
  check ((staff_id is null) = (row_id is null))
);
create index if not exists prime_corrections_statement on prime_corrections (statement_id);
create index if not exists prime_corrections_origin on prime_corrections (origin_statement_id);
alter table prime_corrections enable row level security;

-- ── 4. التسكير بدالّة وحدة: الكشف، السطور، اللي تحسب، والتصحيحات — الكلّ ولّا حتّى شي ─────────
drop function if exists prime_close_statement(jsonb, jsonb);
create or replace function prime_close_statement(p_statement jsonb, p_rows jsonb, p_items jsonb, p_corrections jsonb) returns uuid
language plpgsql as $$
declare
  v_id uuid;
begin
  insert into prime_statements (quarter, money, collected_millimes, jar_own_millimes, jar_carry_in_millimes, jar_correction_millimes, jar_released, jar_carry_out_millimes, settings, closed_by)
  values (
    p_statement->>'quarter',
    coalesce(p_statement->'money', '{}'::jsonb),
    (p_statement->>'collected_millimes')::bigint,
    (p_statement->>'jar_own_millimes')::bigint,
    (p_statement->>'jar_carry_in_millimes')::bigint,
    coalesce((p_statement->>'jar_correction_millimes')::bigint, 0),
    (p_statement->>'jar_released')::boolean,
    (p_statement->>'jar_carry_out_millimes')::bigint,
    coalesce(p_statement->'settings', '{}'::jsonb),
    (p_statement->>'closed_by')::uuid
  )
  returning id into v_id;

  insert into prime_statement_rows (statement_id, staff_id, full_name, role_ar, days, lines, prime_millimes, jar_millimes, debt_in_millimes, away)
  select v_id, (r->>'staff_id')::uuid, r->>'full_name', nullif(r->>'role_ar', ''), (r->>'days')::integer,
         coalesce(r->'lines', '[]'::jsonb), (r->>'prime_millimes')::bigint, (r->>'jar_millimes')::bigint,
         coalesce((r->>'debt_in_millimes')::bigint, 0), coalesce((r->>'away')::boolean, false)
  from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) r;

  insert into prime_statement_items (statement_id, kind, item_id, label, source, staff_id, ht_millimes, amount_millimes)
  select v_id, i->>'kind', (i->>'item_id')::uuid, coalesce(i->>'label', ''), i->>'source', nullif(i->>'staff_id', '')::uuid,
         (i->>'ht_millimes')::bigint, (i->>'amount_millimes')::bigint
  from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) i;

  insert into prime_corrections (statement_id, row_id, origin_statement_id, origin_quarter, kind, item_id, label, source, staff_id, ht_millimes, reason, amount_millimes)
  select v_id, sr.id, (c->>'origin_statement_id')::uuid, c->>'origin_quarter', c->>'kind', (c->>'item_id')::uuid, coalesce(c->>'label', ''),
         c->>'source', nullif(c->>'staff_id', '')::uuid, (c->>'ht_millimes')::bigint, c->>'reason', (c->>'amount_millimes')::bigint
  from jsonb_array_elements(coalesce(p_corrections, '[]'::jsonb)) c
  left join prime_statement_rows sr on sr.statement_id = v_id and sr.staff_id = nullif(c->>'staff_id', '')::uuid;

  return v_id;
end $$;

-- ── 5. الإشعارات ───────────────────────────────────────────────
-- نفس القائمة متاع 20270429120000_prime_kashf.sql (آخر تعريف على v1) + prime_correction (للموظّف: «تصحيح في بريمك»).
-- اللي يعاود يعرّف القاعدة هذي من بعد، يبدا من القائمة هذي.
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
    'staff.card_use_refused', 'prime_line_added', 'staff.prime_closed', 'staff.prime_approved', 'prime_approved', 'prime_paid',
    'prime_correction'
  ));

-- ── الحقوق: الخادم برك (كيما بقيّة الجداول) ─────────────────
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
