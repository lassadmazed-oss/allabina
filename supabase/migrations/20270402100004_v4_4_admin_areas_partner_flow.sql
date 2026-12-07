-- V4، المسار 4 (07/12/2026): الشريك في خمس خطوات — مترشّح ← تكلّمنا معاه ← وريناه الباك ← يخلّص ← ظاهر.
-- candidate → contacted → shown → paying → live, plus the exits (postponed, refused, rejected, suspended).
--
-- Additive only:
--   1. «الباك اللي وريناه»: two nullable columns on the CRM card, written by the pitch screen.
--      PLAN.md (الفضاءات كيما استوديو التصميم) already planned "the pack shown to the prospect".
--   2. A read-only view: one row per company (its CRM card and/or its account), with its step.
--      The Partners board reads 50 rows of it per page, and counts per step.
-- The 10 stored CRM stages stay as they are; the view maps them (manager's decision for the owner, 07/12).
-- The same rules live in components/admin/areas/partners/flow.ts; tests/v4-admin-areas-flow.test.ts keeps both in step.
-- The owner's rule stays: an active company is live even on the free pack, before any invoice is paid.

alter table partner_prospects
  add column if not exists pack_shown_code text references packs (code),
  add column if not exists pack_shown_at timestamptz,
  add column if not exists pack_shown_by uuid references users (id);

alter table partner_prospects drop constraint if exists partner_prospects_pack_shown_pair;
alter table partner_prospects
  add constraint partner_prospects_pack_shown_pair check ((pack_shown_code is null) = (pack_shown_at is null));

create or replace view v4_partner_flow
with (security_invoker = true) as
with subs as (
  -- only running or booked packs count; cancelled ones and cancelled invoices don't
  select
    ps.supplier_id,
    bool_or(ps.ends_on > current_date and pi.status = 'issued') as has_unpaid,
    bool_or(not coalesce(pk.is_free, false) and ps.starts_on <= current_date and ps.ends_on > current_date and pi.status = 'paid') as has_paid_running,
    max(ps.ends_on) filter (where ps.ends_on > current_date) as covered_until
  from partner_subscriptions ps
  left join pack_invoices pi on pi.subscription_id = ps.id
  left join packs pk on pk.code = ps.pack_code
  where ps.status = 'active'
  group by ps.supplier_id
),
companies as (
  select
    p.id as prospect_id,
    p.ref as prospect_ref,
    s.id as supplier_id,
    s.ref as supplier_ref,
    coalesce(s.company_name, p.company_name) as company_name,
    coalesce(s.trade, p.trade) as trade,
    coalesce(s.governorate_code, p.governorate_code) as governorate_code,
    p.status as prospect_status,
    s.status::text as supplier_status,
    s.requested_pack,
    p.pack_shown_code,
    p.pack_shown_at,
    p.owner_id,
    p.next_step,
    p.next_step_on,
    p.last_contact_at,
    coalesce(s.created_at, p.created_at) as created_at,
    -- signed up but never clicked the link in the e-mail (the old list's «e-mail not confirmed»)
    (s.user_id is not null and s.email_confirmed_at is null) as email_unconfirmed,
    -- the CRM's filters (where it works, where we found it)
    p.coverage,
    p.source,
    -- CRM stage → step number (flow.ts PROSPECT_STEP)
    case p.status
      when 'new' then 1
      when 'qualified' then 1
      when 'contacted' then 2
      when 'meeting' then 2
      when 'agreed' then 3
      when 'invited' then 3
      when 'review' then 3
      when 'active' then 3
    end as card_n,
    case when p.pack_shown_at is not null then 3 end as shown_n
  from partner_prospects p
  full join suppliers s on s.id = p.supplier_id
),
flow as (
  select
    c.*,
    coalesce(sb.has_unpaid, false) as has_unpaid,
    coalesce(sb.has_paid_running, false) as has_paid_running,
    sb.covered_until,
    case
      when c.supplier_status = 'rejected' then 'rejected'
      when c.supplier_status = 'suspended' then 'suspended'
      when c.supplier_id is null and c.prospect_status = 'postponed' then 'postponed'
      when c.supplier_id is null and c.prospect_status = 'refused' then 'refused'
    end as flow_exit,
    case
      when c.supplier_status in ('rejected', 'suspended') then null
      when c.supplier_status = 'pending' then greatest(case when c.requested_pack is not null then 3 else 1 end, c.card_n, c.shown_n)
      when c.supplier_status = 'active' then case when coalesce(sb.has_unpaid, false) then 4 else 5 end
      when c.supplier_id is null and c.prospect_status in ('postponed', 'refused') then null
      else coalesce(greatest(c.card_n, c.shown_n), 1)
    end as flow_n
  from companies c
  left join subs sb on sb.supplier_id = c.supplier_id
)
select
  f.prospect_id,
  f.prospect_ref,
  f.supplier_id,
  f.supplier_ref,
  f.company_name,
  f.trade,
  f.governorate_code,
  f.prospect_status,
  f.supplier_status,
  f.requested_pack,
  f.pack_shown_code,
  f.pack_shown_at,
  f.owner_id,
  f.next_step,
  f.next_step_on,
  f.last_contact_at,
  f.created_at,
  f.flow_n,
  (array['candidate', 'contacted', 'shown', 'paying', 'live'])[f.flow_n] as flow_step,
  f.flow_exit,
  case
    when f.flow_exit is not null then null
    when f.requested_pack is not null and f.supplier_status in ('pending', 'active') then 'pack_request'
    when f.supplier_status = 'active' and f.has_unpaid then 'invoice'
  end as waiting,
  f.supplier_status = 'active' as visible,
  f.supplier_status = 'active' and not f.has_paid_running as free,
  case
    when f.supplier_status = 'active' and f.covered_until <= current_date + (select renewal_notice_days from pack_settings limit 1)
      then f.covered_until
  end as renewal_on,
  coalesce(f.email_unconfirmed, false) as email_unconfirmed,
  f.coverage,
  f.source
from flow f;

-- the team reads it on the server (service role), never the public key
revoke all on v4_partner_flow from anon, authenticated;
grant select on v4_partner_flow to service_role;
