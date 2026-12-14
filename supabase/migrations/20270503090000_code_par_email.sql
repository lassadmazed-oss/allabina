-- «ابعثلي الكود بالإيميل» (Saif 14/12/2026: «الميساج راهو ما يوصلش»). The SMS code sometimes never reaches the
-- phone (WinSMS says «sent», the operator drops it). A NEW number can ask for the same kind of code on the e-mail it
-- typed. Each code now says how it left: by SMS (the phone is proven) or by e-mail (only the mailbox is proven).
-- An account opened with an e-mailed code keeps its phone unproven (citizens.phone_verified_at stays null), so the
-- day the real owner of that number signs in with an SMS code, the account comes back to them (lib/phone-login.ts takeBack).
alter table phone_codes add column if not exists channel text not null default 'sms';

do $$
begin
  alter table phone_codes add constraint phone_codes_channel_check check (channel in ('sms', 'email'));
exception when duplicate_object then null;
end $$;
