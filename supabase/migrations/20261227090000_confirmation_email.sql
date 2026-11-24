-- تأكيد الإيميل قبل ما يتفتح حساب الشريك (24/11/2026، بقوله «إيه، ابدا بتأكيد الإيميل للشريك»).
--
-- قبل: «سجّل شركتك» يفتح حساب مأكّد حالاً لأيّ إيميل يتكتب، ويبعثلو إيميل ترحيب، والفريق يتنبّه. الآن:
-- الحساب يتفتح «يستنّى تأكيد الإيميل»، يوصلو رابط على الإيميل اللي كتبو، وما يدخل ولا يتنبّه الفريق
-- ولا يتبعث الترحيب كان كي يضغط على الرابط. حساب يفعّلو الفريق بعد ما يكلّمو يتأكّد زادة.

-- ── 1. متى تأكّد إيميل الشريك ──────────────────────────────────
-- الموجودين الكلّ تأكّدو (الحساب كان يتفتح مأكّد): تاريخ دخولهم. وكلّ سطر جديد مأكّد افتراضاً (الفريق،
-- الأمثلة) ما عدا التسجيل من الموقع اللي يكتب فارغ صراحة.
alter table suppliers add column if not exists email_confirmed_at timestamptz;
update suppliers set email_confirmed_at = created_at where email_confirmed_at is null;
alter table suppliers alter column email_confirmed_at set default now();

-- ── 2. روابط التأكيد: بصمة الرابط وحدها، أجل يومين، مرّة واحدة ──
create table if not exists email_confirmations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users (id) on delete cascade,
  -- الإيميل اللي مشالو الرابط: يتأكّد هو، ولّا لا شيء
  email text not null check (char_length(email) <= 254),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists email_confirmations_user_idx on email_confirmations (user_id, created_at desc);
alter table email_confirmations enable row level security;

-- ── 3. الفريق يتنبّه كي يتأكّد الإيميل، موش كي يتكتب الفورم ──
-- تسجيل ما تأكّدش (روبوت، ولّا إيميل موش متاعو) ما يوصّلش حتّى إشعار.
create or replace function on_supplier_event() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if new.email_confirmed_at is not null then
      perform notify_staff('suppliers.manage', 'staff.partner_signup', jsonb_build_object('ref', new.ref, 'name', new.company_name), '/admin/fournisseurs/' || new.id);
    end if;
  elsif old.email_confirmed_at is null and new.email_confirmed_at is not null then
    perform notify_staff('suppliers.manage', 'staff.partner_signup', jsonb_build_object('ref', new.ref, 'name', new.company_name), '/admin/fournisseurs/' || new.id);
  elsif new.requested_pack is not null and new.requested_pack is distinct from old.requested_pack then
    perform notify_staff('suppliers.manage', 'staff.pack_request',
      jsonb_strip_nulls(jsonb_build_object('ref', new.ref, 'name', new.company_name, 'pack', new.requested_pack, 'period', new.requested_period)),
      '/admin/abonnements');
  end if;
  return new;
end $$;
drop trigger if exists suppliers_notify_trg on suppliers;
create trigger suppliers_notify_trg after insert or update of requested_pack, email_confirmed_at on suppliers
  for each row execute function on_supplier_event();

revoke all on all tables in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
