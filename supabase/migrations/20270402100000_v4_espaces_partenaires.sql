-- V4, agent 2 (client / partner / team-task spaces): the partner space.
-- Additive only: new columns, and the request statuses widened (the two old ones stay).

-- 1. The partner's WhatsApp number (eight Tunisian digits), shown as a quick button next to the phone.
alter table suppliers add column if not exists whatsapp text
  check (whatsapp is null or whatsapp ~ '^[0-9]{8}$');

-- 2. Who brought a partner in: the personal referral link (/fournisseur/inscription?parrain=<ref>).
alter table suppliers add column if not exists referred_by_supplier uuid references suppliers (id) on delete set null;
create index if not exists suppliers_referred_by_idx on suppliers (referred_by_supplier) where referred_by_supplier is not null;

-- 3. A client's request is answered inside the platform: a price, a delay, a note; then won or lost.
alter table partner_leads
  add column if not exists reply_price numeric(14, 3) check (reply_price is null or (reply_price > 0 and reply_price <= 100000000)),
  add column if not exists reply_delay_days smallint check (reply_delay_days is null or reply_delay_days between 0 and 365),
  add column if not exists reply_note text check (reply_note is null or char_length(reply_note) <= 600),
  add column if not exists replied_at timestamptz,
  add column if not exists closed_at timestamptz;
alter table partner_leads drop constraint if exists partner_leads_status_check;
alter table partner_leads add constraint partner_leads_status_check
  check (status in ('new', 'seen', 'replied', 'won', 'lost'));
create index if not exists partner_leads_status_idx on partner_leads (supplier_id, status, created_at desc);

-- 4. An item added in one line carries its unit (m², piece, bag…), from the same list as the materials.
alter table partner_articles add column if not exists unit_code text references material_units (code);
