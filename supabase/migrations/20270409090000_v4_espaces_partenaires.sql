-- V4, agent 2 (client / partner / team-task spaces): the partner space.
-- Additive only: one new column.
--
-- Merged with the live partner space (08/12/2026; was 20270402100000, renamed to run after the live 20270402–20270405
-- files; 20270402090000_espace_partenaire.sql is the live one):
--   · the referral ("who brought this partner in") is the live suppliers.referred_by + suppliers.referral_code; the
--     first V4 draft's suppliers.referred_by_supplier was the same thing twice (and its index had the live index's name,
--     suppliers_referred_by_idx, so it would have got none), so it is gone;
--   · a client's request answered in the platform uses the live partner_leads columns (quantity, reply_price, reply_days,
--     reply_note, replied_at, replied_by) and the live statuses (new · seen · answered · declined). The first V4 draft
--     added reply_delay_days / closed_at and rewrote the status rule to new · seen · replied · won · lost: removed, the
--     live rule stays as it is.
-- It only adds. Nothing live has a WhatsApp number of its own (the live space builds wa.me links from suppliers.phone).

-- 1. The partner's WhatsApp number (eight Tunisian digits), shown as a quick button next to the phone.
alter table suppliers add column if not exists whatsapp text
  check (whatsapp is null or whatsapp ~ '^[0-9]{8}$');

-- 2. The Requests door lists a company's requests by status, newest first.
create index if not exists partner_leads_status_idx on partner_leads (supplier_id, status, created_at desc);
