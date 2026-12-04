-- الفروع (المقرّات) للشركات والبنوك (04/12/2026). كلام صاحب المشروع: «في البروسبكسيون… يقول له عندك شي مقر
-- آخر… يعطينا عنوان… كل مقر ينجم يكون باك»؛ «عنده في صفاقس وعنده في تونس نتصور تتعدى، اما عنده صفاقس وتونس
-- وسوسة وكلهم نفس السوم في بالي لا»؛ «الارشيتيكت… يخدم بالسافوار فير نتاعو»؛ مكاتب الدراسات «اللي ليكيب تخرج
-- تخدم في تونس ولا في سوسة… خليها هكاكا»؛ «البنوك… خلي يزيدوا فروع… ماهيش مشكل».
--
-- 1. الإعدادات: الباك فيه المقرّ الرئيسي + `branches_included` فرع (1)؛ وكلّ فرع زايد بـ`branch_monthly_price`
--    في الشهر. فارغ = ما يتحسب حتّى شيء (السوم يكتبو هو من الإدارة).
-- 2. الفاتورة: سطر «المقرّات الزايدة» (العدد × سوم الشهر × الأشهر)، بلا تخفيض عليه، يتزاد على الصافي قبل الأداء.
-- 3. `subscribe_partner`: يحسب الفروع يوم الاشتراك (المعماريين ما عندهمش فروع).
-- 4. حارس الفاتورة: الأرقام الجديدة ما تتبدّلش بعد الصدور.
-- 5. فروع الشركة في الاستكشاف: الفريق يكتبهم في بطاقة الشركة، ورابط الدعوة يعمّرهم في التسجيل.
-- يتعاود بلا ضرر.

-- ── 1. الإعدادات ─────────────────────────────────────────────
alter table pack_settings
  add column if not exists branches_included smallint not null default 1 check (branches_included between 0 and 20),
  add column if not exists branch_monthly_price numeric(12, 3) check (branch_monthly_price is null or branch_monthly_price >= 0);

-- ── 2. الفاتورة ──────────────────────────────────────────────
alter table pack_invoices
  add column if not exists extra_branches smallint not null default 0 check (extra_branches >= 0),
  add column if not exists branch_monthly_price numeric(12, 3) not null default 0 check (branch_monthly_price >= 0),
  add column if not exists branches_amount numeric(14, 3) not null default 0 check (branches_amount >= 0);

-- المعماريين (والمعماريين الداخليين) ما عندهمش فروع: يخدمو بالسافوار فير متاعهم
create or replace function trade_has_branches(p_trade text) returns boolean
language sql immutable as $$
  select coalesce(p_trade, '') not in ('architecte', 'architecteinterieur')
$$;

-- ── 3. الاشتراك وفاتورته ─────────────────────────────────────
-- كيف 20261217090000_packs_periodes.sql، وزيد سطر الفروع الزايدة (بلا تخفيض).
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
  v_branches int := 0;
  v_extra int := 0;
  v_branch_price numeric := 0;
  v_branches_amount numeric := 0;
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

  -- الفروع الزايدة: من بعد اللي في الباك، بسوم الشهر المكتوب في الإعدادات (فارغ = بلاش)
  if trade_has_branches(v_trade) and coalesce(st.branch_monthly_price, 0) > 0 then
    select count(*) into v_branches from partner_branches where supplier_id = p_supplier;
    v_extra := greatest(v_branches - st.branches_included, 0);
    if v_extra > 0 then
      v_branch_price := st.branch_monthly_price;
      v_branches_amount := round(v_branch_price * v_extra * p_months, 3);
    end if;
  end if;

  v_ht := v_full - v_discount + v_branches_amount;
  v_vat := round(v_ht * st.vat_rate / 100, 3);

  insert into partner_subscriptions (
    supplier_id, pack_code, starts_on, months, ends_on, monthly_price, launch_offer, discount_rate, discount_months, annual_price, created_by
  ) values (
    p_supplier, p_pack, p_start, p_months, (p_start + make_interval(months => p_months))::date,
    pk.monthly_price, v_launch, v_rate, v_dmonths, v_annual_price, p_actor
  ) returning id into v_sub;

  insert into pack_invoices (
    subscription_id, supplier_id, issued_on, pack_name_ar, pack_name_fr, months, monthly_price,
    discount_amount, extra_branches, branch_monthly_price, branches_amount,
    amount_ht, vat_rate, amount_vat, amount_ttc, created_by
  ) values (
    v_sub, p_supplier, current_date, pk.name_ar, pk.name_fr, p_months, pk.monthly_price,
    v_discount, v_extra, v_branch_price, v_branches_amount,
    v_ht, st.vat_rate, v_vat, v_ht + v_vat, p_actor
  ) returning id into v_invoice;

  return v_invoice;
end $$;

-- ── 4. حارس الفاتورة: أرقام الفروع زادة ما تتبدّلش ─────────────
create or replace function pack_invoices_guard() returns trigger
language plpgsql as $$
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
     or new.branches_amount is distinct from old.branches_amount then
    raise exception 'pack_invoices: an issued invoice keeps its figures';
  end if;
  if old.status = 'cancelled' then
    raise exception 'pack_invoices: already cancelled';
  end if;
  return new;
end $$;

-- ── 5. فروع الشركة في الاستكشاف ──────────────────────────────
create table if not exists partner_prospect_branches (
  id uuid primary key default gen_random_uuid(),
  prospect_id uuid not null references partner_prospects (id) on delete cascade,
  label text not null check (char_length(label) between 2 and 60),
  address text check (address is null or char_length(address) <= 200),
  governorate_code text references governorates (code),
  sort smallint not null default 0,
  created_by uuid references users (id),
  created_at timestamptz not null default now()
);
create index if not exists partner_prospect_branches_prospect on partner_prospect_branches (prospect_id, sort);
alter table partner_prospect_branches enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- الدوال ما تتنفّذش من المفتاح العمومي (tests/guards.test.ts)
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
