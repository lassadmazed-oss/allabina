-- Partner packs (owner 10/12/2026, through the manager): «PACK 299: catalog and post images UNLIMITED, and can create
-- ANOTHER AGENCY. 99 gives 2 months free, 199 gives 3 months free, 299 gives 4 months free. Extra agency place 30 TND
-- for the pack 199. When I say free I mean they pay one month and they get the 2 or 3 or 4 free.» Confirmed the same
-- day: the extra agency is 30 DT PER MONTH, for every paid month of the subscription (the free months at 0, like the rest).
--
-- 1. Welcome months, per pack (packs.welcome_free_months: essentiel 2, pro 3, premium 4). On a partner's FIRST
--    subscription (he has none but cancelled ones), whatever its length, subscribe_partner adds them after the paid
--    months: ends_on counts them (so the renewal date and the next subscription's start do too), and the subscription
--    and its invoice carry them (free_months: a line «N months offered» at 0 on the paper). The subscriptions that exist
--    today are not touched: their partners have had their first one.
-- 2. Unlimited: NULL in max_photos, max_articles, max_catalogs, max_article_photos = no limit. Here only the columns
--    take NULL, and choice_catalogue keeps every published article of such a partner; premium's limits stay as they
--    are. They become NULL in 20270417090100_premium_illimite.sql, applied only once the code that reads NULL as
--    «unlimited» (lib/pack-limits.ts) is live: today's live code would read NULL as 0 and hide premium's galleries.
--    Live order: this file → the code → 20270417090100 (manager 10/12/2026).
-- 3. Agencies, per pack, not one value for all: packs.branches_included = agencies beyond the main one, in the price;
--    packs.branch_monthly_price = each one more, per paid month (NULL = the pack takes no more). essentiel: the main one
--    only; pro: 30 DT/month each; premium: one more included (two in all), then 30 DT/month each. pack_settings keeps
--    its two old values (the code deployed today reads them) but subscribe_partner no longer does.
-- Prices are not touched here (live: 99 / 199 / 299 already).

-- ── 1. the columns ──────────────────────────────────────────────
alter table packs
  add column if not exists welcome_free_months smallint not null default 0 check (welcome_free_months between 0 and 12),
  add column if not exists branches_included smallint not null default 0 check (branches_included between 0 and 20),
  add column if not exists branch_monthly_price numeric(12, 3) check (branch_monthly_price is null or branch_monthly_price >= 0);

alter table packs alter column max_photos drop not null;
alter table packs alter column max_articles drop not null;
alter table packs alter column max_catalogs drop not null;
alter table packs alter column max_article_photos drop not null;

alter table partner_subscriptions
  add column if not exists free_months smallint not null default 0 check (free_months between 0 and 12);

alter table pack_invoices
  add column if not exists free_months smallint not null default 0 check (free_months between 0 and 12);

-- ── 2. the three paid packs ─────────────────────────────────────
update packs set welcome_free_months = 2, branches_included = 0, branch_monthly_price = null where code = 'essentiel';
update packs set welcome_free_months = 3, branches_included = 0, branch_monthly_price = 30 where code = 'pro';
update packs set welcome_free_months = 4, branches_included = 1, branch_monthly_price = 30 where code = 'premium';
-- (premium's limits → NULL: 20270417090100_premium_illimite.sql, after the code)

-- ── 3. the catalogue: an unlimited partner shows all his published articles ──
create or replace view choice_catalogue
with (security_invoker = true) as
select
  x.article_id, x.ref, x.category_code, x.name, x.description, x.price, x.created_at, x.quantity_mode, x.area_factor,
  x.count_per_100m2, x.category_sort, x.supplier_id, x.partner_ref, x.company_name, x.trade, x.featured, x.pack_sort,
  x.family, x.logo_media_id, x.name_fr, x.description_fr, x.company_name_fr, x.catalog_id, x.supply_mode,
  x.availability, x.delivery_note, x.stage_code
from (
  select
    a.id as article_id, a.ref, a.category_code, a.name, a.description, a.price, a.created_at,
    c.quantity_mode, c.area_factor, c.count_per_100m2, c.sort as category_sort,
    d.supplier_id, d.ref as partner_ref, d.company_name, d.trade, d.featured, d.pack_sort, a.family, d.logo_media_id,
    d.max_articles,
    row_number() over (partition by a.supplier_id order by a.created_at, a.id) as rank_in_partner,
    a.name_fr, a.description_fr, d.company_name_fr, a.catalog_id, a.supply_mode, a.availability, a.delivery_note,
    a.stage_code
  from partner_articles a
  join choice_categories c on c.code = a.category_code and c.is_active
  join partner_directory d on d.supplier_id = a.supplier_id
  where a.status = 'published'
) x
where x.max_articles is null or x.rank_in_partner <= x.max_articles;

-- ── 4. subscribe_partner: the welcome months and the pack's own agencies ──
-- As 20270317090000_fourou.sql, with: v_free (the welcome months, first subscription only) counted in the overlap
-- check and in ends_on, stored on the subscription and its invoice; the agencies read from the pack.
create or replace function subscribe_partner(p_supplier uuid, p_pack text, p_start date, p_months integer, p_actor uuid)
returns uuid
language plpgsql
as $$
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
  v_branches int := 0;
  v_extra int := 0;
  v_branch_price numeric := 0;
  v_branches_amount numeric := 0;
  v_free int := 0;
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

  -- أشهر الترحيب: على أوّل اشتراك للشريك (ما عندو كان اللي تلغاو)، بعد الأشهر اللي خلّصها
  if pk.welcome_free_months > 0
     and not exists (select 1 from partner_subscriptions where supplier_id = p_supplier and status <> 'cancelled') then
    v_free := pk.welcome_free_months;
  end if;

  -- اشتراك واحد جارٍ في الوقت: الجديد (بأشهرو المجانية) لا يتداخل مع ما لم ينتهِ
  if exists (
    select 1 from partner_subscriptions
    where supplier_id = p_supplier and status = 'active' and p_start < ends_on
      and (p_start + make_interval(months => p_months + v_free))::date > starts_on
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

  -- الوكالات الزايدة: من بعد اللي في الباك، بسوم الشهر متاع الباك، على الأشهر المدفوعة (فارغ = الباك ما ياخذش)
  if trade_has_branches(v_trade) and coalesce(pk.branch_monthly_price, 0) > 0 then
    select count(*) into v_branches from partner_branches where supplier_id = p_supplier;
    v_extra := greatest(v_branches - pk.branches_included, 0);
    if v_extra > 0 then
      v_branch_price := pk.branch_monthly_price;
      v_branches_amount := round(v_branch_price * v_extra * p_months, 3);
    end if;
  end if;

  v_ht := v_full - v_discount + v_branches_amount;
  v_vat := round(v_ht * st.vat_rate / 100, 3);

  insert into partner_subscriptions (
    supplier_id, pack_code, starts_on, months, free_months, ends_on, monthly_price, launch_offer, discount_rate,
    discount_months, annual_price, created_by
  ) values (
    p_supplier, p_pack, p_start, p_months, v_free, (p_start + make_interval(months => p_months + v_free))::date,
    pk.monthly_price, v_launch, v_rate, v_dmonths, v_annual_price, p_actor
  ) returning id into v_sub;

  insert into pack_invoices (
    subscription_id, supplier_id, issued_on, pack_name_ar, pack_name_fr, months, free_months, monthly_price,
    discount_amount, extra_branches, branch_monthly_price, branches_amount,
    amount_ht, vat_rate, amount_vat, amount_ttc, created_by
  ) values (
    v_sub, p_supplier, current_date, pk.name_ar, pk.name_fr, p_months, v_free, pk.monthly_price,
    v_discount, v_extra, v_branch_price, v_branches_amount,
    v_ht, st.vat_rate, v_vat, v_ht + v_vat, p_actor
  ) returning id into v_invoice;

  return v_invoice;
end $$;

-- ── 5. an issued invoice keeps its free months too ──────────────
create or replace function pack_invoices_guard() returns trigger
language plpgsql
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'pack_invoices: no delete — cancel it with a reason';
  end if;
  if new.ref is distinct from old.ref or new.subscription_id is distinct from old.subscription_id
     or new.supplier_id is distinct from old.supplier_id or new.issued_on is distinct from old.issued_on
     or new.months is distinct from old.months or new.monthly_price is distinct from old.monthly_price
     or new.discount_amount is distinct from old.discount_amount or new.amount_ht is distinct from old.amount_ht
     or new.vat_rate is distinct from old.vat_rate or new.amount_vat is distinct from old.amount_vat
     or new.amount_ttc is distinct from old.amount_ttc
     or new.extra_branches is distinct from old.extra_branches or new.branch_monthly_price is distinct from old.branch_monthly_price
     or new.branches_amount is distinct from old.branches_amount
     or new.free_months is distinct from old.free_months then
    raise exception 'pack_invoices: an issued invoice keeps its figures';
  end if;
  if old.status = 'cancelled' then
    raise exception 'pack_invoices: already cancelled';
  end if;
  return new;
end $$;

-- ── 6. the partner's notice says the months offered ─────────────
create or replace function on_partner_subscription_event() returns trigger
language plpgsql
as $$
begin
  perform notify_partner(new.supplier_id, 'pack_subscribed',
    jsonb_build_object('pack', (select k.name_ar from packs k where k.code = new.pack_code), 'pack_fr', (select k.name_fr from packs k where k.code = new.pack_code),
                       'ends_on', new.ends_on, 'months', new.months, 'free_months', new.free_months),
    '/fournisseur/abonnement');
  return new;
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
