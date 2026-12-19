-- «اعطيني بوطون خالص نعطيه 3 شهور بلاش … من غير ما نخرج له فاكتور. احنا الفاكتور تولي تمشي علينا في الكونتابيليتي»
-- (Saif 19/12/2026، ثمّ «سجل و انشر» على الخطّة «هديّة على باك حقيقي»).
--
-- الفريق يعطي للشركة شهور بلاش على باك حقيقي (Essentiel / Pro / Premium)، في أيّ وقت، حتّى بعد باك مخلّص:
-- اشتراك عادي في كلّ شيء (الصفحة، الحدود، القواعد)، أما بلا فاتورة، وهكّا ما يدخل حتّى شيء للكونتابل.
--
-- 1. partner_subscriptions.is_gift: الاشتراك هديّة؛ ثمنو 0 ديما.
-- 2. gift_partner_months: نفس شروط subscribe_partner (باك يتباع، شركة مفعّلة، الباك يخصّ مهنتها، ما يطيحش على باك
--    آخر)، بلا ثمن، بلا شهور ترحيب، بلا عرض انطلاق، بلا فاتورة. 1 حتّى 12 شهر.
--    الباك الجاري اللي يتعوّض (ترقية) يتعالج قبل في الكود (makeRoom)، كيما الاشتراك المخلّص.

-- ── 1. the flag ──
alter table partner_subscriptions add column if not exists is_gift boolean not null default false;
alter table partner_subscriptions drop constraint if exists partner_subscriptions_gift_check;
alter table partner_subscriptions add constraint partner_subscriptions_gift_check check (not is_gift or monthly_price = 0);

-- ── 2. give the months ──
create or replace function gift_partner_months(p_supplier uuid, p_pack text, p_start date, p_months integer, p_actor uuid)
returns uuid
language plpgsql
as $$
declare
  pk packs;
  v_trade text;
  v_sub uuid;
begin
  if p_months is null or p_months < 1 or p_months > 12 then
    raise exception 'months out of range';
  end if;
  if p_start is null then
    raise exception 'start missing';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('gift_partner_months:' || p_supplier::text, 0));
  select * into pk from packs where code = p_pack and is_active;
  if not found or pk.is_trial then
    raise exception 'pack not found';
  end if;
  if pk.is_free then
    raise exception 'free level needs no subscription';
  end if;
  select trade into v_trade from suppliers where id = p_supplier and status = 'active';
  if not found then
    raise exception 'partner must be active';
  end if;
  if pk.trades is not null and not (v_trade = any (pk.trades)) then
    raise exception 'pack not offered to this trade';
  end if;
  -- one pack at a time, as subscribe_partner
  if exists (
    select 1 from partner_subscriptions
    where supplier_id = p_supplier and status = 'active' and p_start < ends_on
      and (p_start + make_interval(months => p_months))::date > starts_on
  ) then
    raise exception 'subscription overlaps a running one';
  end if;
  insert into partner_subscriptions (supplier_id, pack_code, starts_on, months, free_months, ends_on, monthly_price, is_gift, created_by)
  values (p_supplier, p_pack, p_start, p_months, 0, (p_start + make_interval(months => p_months))::date, 0, true, p_actor)
  returning id into v_sub;
  return v_sub;
end $$;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
