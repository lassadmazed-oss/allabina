-- الباك بالشهر ولّا بالعام، والشريك يختار (صاحب المشروع، 21/11/2026): «نحبّ انا نصنع له باك نتاع شهر وباك
-- نتاع عام وهو يختار … خليني ديما انا نختار، كلّ شيء بارامترابل». وزيد: «الباك وحدها … والفاكتيراسيون وحدها».
--
-- 1. لكلّ باك: ثمن العام (يكتبو هو؛ فارغ = 12 شهراً بثمن الشهر، ناقص التخفيض السنوي العامّ إن كُتب)،
--    وخانتان: يتباع بالشهر، يتباع بالعام. باك مدفوع لازمو طريقة على الأقلّ.
-- 2. الشريك يختار في طلبو: بالشهر ولّا بالعام (`suppliers.requested_period`).
-- 3. الاشتراك يحفظ ثمن العام اللي تطبّق: الفاتورة تقول «ثمن العام» لا نسبة مدوَّرة.
-- 4. `subscribe_partner`: سنين كاملة بثمن العام المكتوب؛ باك «بالعام فقط» ما يتباعش بالأشهر.
-- 5. إشعار «طلب باك» يحلّ شاشة «طلبات الباكات» الجديدة.

-- ── 1. الباك ─────────────────────────────────────────────────
alter table packs
  add column annual_price numeric(12, 3) check (annual_price is null or annual_price >= 0),
  add column sells_monthly boolean not null default true,
  add column sells_annual boolean not null default true;
alter table packs add constraint packs_sold_check check (is_free or sells_monthly or sells_annual);

-- ── 2. الطلب ─────────────────────────────────────────────────
alter table suppliers add column requested_period text check (requested_period in ('month', 'year'));

-- ── 3. الاشتراك ──────────────────────────────────────────────
alter table partner_subscriptions add column annual_price numeric(12, 3) check (annual_price is null or annual_price >= 0);

-- ── 4. الاشتراك وفاتورته ─────────────────────────────────────
-- التخفيضات لا تُجمع: عرض الانطلاق (على الأشهر الأولى) أو السنوي (على المدّة كلّها) — الأكبر وحده.
-- السنوي: ثمن العام المكتوب للباك إذا كانت المدّة سنين كاملة، وإلّا النسبة العامّة (12 شهراً فأكثر).
create or replace function subscribe_partner(p_supplier uuid, p_pack text, p_start date, p_months int, p_actor uuid)
returns uuid
language plpgsql as $$
declare
  pk packs;
  st pack_settings;
  v_trade text;
  v_sub uuid;
  v_invoice uuid;
  v_launch boolean := false;
  v_rate numeric := 0;
  v_dmonths int := 0;
  v_full numeric;
  v_discount numeric := 0;
  v_annual numeric := 0;
  v_annual_price numeric := null;
  v_ht numeric;
  v_vat numeric;
begin
  if p_months is null or p_months < 1 or p_months > 36 then
    raise exception 'months out of range';
  end if;
  select * into pk from packs where code = p_pack and is_active;
  if not found then
    raise exception 'pack not found';
  end if;
  if pk.is_free then
    raise exception 'free level needs no subscription';
  end if;
  if not pk.sells_monthly and p_months % 12 <> 0 then
    raise exception 'pack sold by the year only';
  end if;
  select trade into v_trade from suppliers where id = p_supplier and status = 'active';
  if not found then
    raise exception 'partner must be active';
  end if;
  if pk.trades is not null and not (v_trade = any (pk.trades)) then
    raise exception 'pack not offered to this trade';
  end if;
  -- اشتراك واحد جارٍ في الوقت: الجديد لا يتداخل مع ما لم ينتهِ
  if exists (
    select 1 from partner_subscriptions
    where supplier_id = p_supplier and status = 'active' and p_start < ends_on and (p_start + make_interval(months => p_months))::date > starts_on
  ) then
    raise exception 'subscription overlaps a running one';
  end if;

  select * into st from pack_settings where id;
  if st.launch_discount_rate > 0 and st.launch_months > 0
     and not exists (select 1 from partner_subscriptions where supplier_id = p_supplier)
     and (select count(distinct supplier_id) from partner_subscriptions where launch_offer) < st.launch_slots then
    v_launch := true;
    v_rate := st.launch_discount_rate;
    v_dmonths := least(p_months, st.launch_months);
  end if;

  v_full := round(pk.monthly_price * p_months, 3);
  v_discount := round(pk.monthly_price * v_dmonths * v_rate / 100, 3);
  if p_months % 12 = 0 and pk.sells_annual and pk.annual_price is not null then
    v_annual := greatest(v_full - round(pk.annual_price * (p_months / 12), 3), 0);
    if v_annual > v_discount then
      v_launch := false;
      v_rate := round(v_annual * 100 / v_full, 2);
      v_dmonths := p_months;
      v_discount := v_annual;
      v_annual_price := pk.annual_price;
    end if;
  elsif p_months >= 12 and st.annual_discount_rate > 0 then
    v_annual := round(pk.monthly_price * p_months * st.annual_discount_rate / 100, 3);
    if v_annual > v_discount then
      v_launch := false;
      v_rate := st.annual_discount_rate;
      v_dmonths := p_months;
      v_discount := v_annual;
    end if;
  end if;
  v_ht := v_full - v_discount;
  v_vat := round(v_ht * st.vat_rate / 100, 3);

  insert into partner_subscriptions (
    supplier_id, pack_code, starts_on, months, ends_on, monthly_price, launch_offer, discount_rate, discount_months, annual_price, created_by
  ) values (
    p_supplier, p_pack, p_start, p_months, (p_start + make_interval(months => p_months))::date,
    pk.monthly_price, v_launch, v_rate, v_dmonths, v_annual_price, p_actor
  ) returning id into v_sub;

  insert into pack_invoices (
    subscription_id, supplier_id, issued_on, pack_name_ar, pack_name_fr, months, monthly_price,
    discount_amount, amount_ht, vat_rate, amount_vat, amount_ttc, created_by
  ) values (
    v_sub, p_supplier, current_date, pk.name_ar, pk.name_fr, p_months, pk.monthly_price,
    v_discount, v_ht, st.vat_rate, v_vat, v_ht + v_vat, p_actor
  ) returning id into v_invoice;

  return v_invoice;
end $$;

-- ── 5. إشعار «طلب باك»: يحلّ «طلبات الباكات»، ويقول الاختيار ──
create or replace function on_supplier_event() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    perform notify_staff('suppliers.manage', 'staff.partner_signup', jsonb_build_object('ref', new.ref, 'name', new.company_name), '/admin/fournisseurs/' || new.id);
  elsif new.requested_pack is not null and new.requested_pack is distinct from old.requested_pack then
    perform notify_staff('suppliers.manage', 'staff.pack_request',
      jsonb_strip_nulls(jsonb_build_object('ref', new.ref, 'name', new.company_name, 'pack', new.requested_pack, 'period', new.requested_period)),
      '/admin/abonnements');
  end if;
  return new;
end $$;

update notifications set link = '/admin/abonnements' where kind = 'staff.pack_request' and link = '/admin/packs';

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
