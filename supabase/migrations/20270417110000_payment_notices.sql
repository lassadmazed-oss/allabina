-- «وصلنا خلاصك / Paiement reçu» (owner 10/12/2026: «after payment they should get SMS and the email»).
-- After a payment is recorded the payer is told by SMS and e-mail (lib/payment-notices.ts):
--   a client's payment on his project, a company's pack invoice marked paid, AL LABINA paying a partner.
-- Additive only: the two lists of kinds widen, and the SMS log gets the key that keeps one payment to one message.

-- the SMS log: three notice templates next to the codes
alter table sms_log drop constraint if exists sms_log_template_check;
alter table sms_log add constraint sms_log_template_check check (template in ('code', 'payment_client', 'payment_pack', 'payment_partner'));

-- one event, one SMS: 'payment_client:<payment id>' … (the codes leave it empty)
alter table sms_log add column if not exists dedupe_key text;
create unique index if not exists sms_log_dedupe_key_idx on sms_log (dedupe_key) where dedupe_key is not null;

-- the e-mail outbox: the same list as lib/email-templates.ts EMAIL_KINDS (tests/emails.test.ts reads it here)
alter table email_outbox drop constraint if exists email_outbox_kind_check;
alter table email_outbox add constraint email_outbox_kind_check check (kind in (
  'partner.welcome', 'partner.activated', 'pack.requested', 'pack.subscribed',
  'pack.ending', 'pack.ended', 'pack.reminder',
  'team.partner_signup', 'team.pack_request', 'team.pro_application', 'team.test',
  'notify.team', 'notify.client', 'notify.partner',
  'direct.client', 'direct.partner',
  'payment.client', 'payment.pack', 'payment.partner'
));
