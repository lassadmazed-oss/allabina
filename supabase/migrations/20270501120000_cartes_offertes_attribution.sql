-- «بطاقات اللّبنة» مجّانية مع الباك — القطعة الأولى (صاحب المشروع، 12/12/2026): «هو ياخذهم ويعطيهم للي يحب يستعملوه،
-- تخرجوا باسمه … البنوك لا … تتجدد مع الباك». الشريك يكتب من فضاءو اسم الشخص ونمرتو، والبطاقة تتعمل ديراكت باسم
-- الشخص هذا: رقم LB-…، رمز QR، بلاش (0)، صالحة حتّى يوفى الباك. الفريق يطبعها ويوصّلها كيما البطاقات المخلّصة.
--
-- 1. cards: منين جات (source: 'paid' الخلاص كاش كيما قبل، 'pack' مجّانية مع باك)، الشركة اللي عطاتها، ونمرة الحامل.
--    المجّانية سومها 0 وطريقة خلاصها 'pack' — والمخلّصة تقعد كيما كانت (السوم > 0، كاش).
-- 2. card_payments: الخلاص الأوّل يتكتب بالتريغر (cards_first_payment) — 0 و'pack' للمجّانية.
-- 3. give_pack_card: العدد يتثبّت والبطاقة تتعمل في معاملة وحدة، بقفل على الشركة: ضغطتين في نفس اللحظة ما يعطيوش
--    أكثر من حقّ الباك. يرجّع 'ok' مع البطاقة، ولّا 'full'.
--
-- هذا الترحيل يزيد برك: البطاقات اللي موجودة تولّي 'paid' كيما هي.

alter table cards
  add column if not exists source text not null default 'paid',
  add column if not exists supplier_id uuid references suppliers (id) on delete set null,
  add column if not exists holder_phone text;

alter table cards drop constraint if exists cards_source_check;
alter table cards add constraint cards_source_check check (source in ('paid', 'pack'));
alter table cards drop constraint if exists cards_holder_phone_check;
alter table cards add constraint cards_holder_phone_check check (holder_phone is null or holder_phone ~ '^[0-9]{8}$');
alter table cards drop constraint if exists cards_price_ttc_check;
alter table cards add constraint cards_price_ttc_check check (price_ttc > 0 or (source = 'pack' and price_ttc = 0));
alter table cards drop constraint if exists cards_pay_method_check;
alter table cards add constraint cards_pay_method_check check (pay_method in ('cash', 'pack') and ((source = 'pack') = (pay_method = 'pack')));
create index if not exists cards_supplier_idx on cards (supplier_id, created_at desc) where supplier_id is not null;

alter table card_payments drop constraint if exists card_payments_price_ttc_check;
alter table card_payments add constraint card_payments_price_ttc_check check (price_ttc >= 0);
alter table card_payments drop constraint if exists card_payments_pay_method_check;
alter table card_payments add constraint card_payments_pay_method_check check (pay_method in ('cash', 'pack'));

create or replace function give_pack_card(
  p_supplier uuid,
  p_name text,
  p_phone text,
  p_locale text,
  p_token text,
  p_today date,
  p_until date,
  p_max integer,
  p_vat numeric
) returns table (result text, card_id uuid, card_number text)
language plpgsql as $$
declare
  used integer;
  made record;
begin
  perform pg_advisory_xact_lock(hashtextextended('give_pack_card:' || p_supplier::text, 0));
  select count(*) into used
    from cards
   where supplier_id = p_supplier and source = 'pack' and status = 'active' and valid_until >= p_today;
  if used >= coalesce(p_max, 0) then
    return query select 'full'::text, null::uuid, null::text;
    return;
  end if;
  insert into cards (holder_name, holder_phone, locale, token, price_ttc, vat_percent, pay_method, paid_on, valid_until, source, supplier_id)
  values (p_name, p_phone, p_locale, p_token, 0, p_vat, 'pack', p_today, p_until, 'pack', p_supplier)
  returning id, number into made;
  return query select 'ok'::text, made.id, made.number;
end $$;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
