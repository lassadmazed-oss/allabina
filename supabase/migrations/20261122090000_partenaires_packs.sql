-- دليل الشركاء والباكات — المرحلة 1 من وجهة صاحب المشروع (18/11/2026).
--
-- كلامه: «أيّ واحد عندو برودوي ينجّم يكون عندو بلاصة في البلاتفورم … نبيعولو باك معيّن …
-- اللي ياخذ عندنا باك عندو اكسيسيبيليتي» · «3 مستويات … من 59 حتّى لـ200 دينار كلّ شهر» ·
-- «أوّل 100 شركة عندهم أوفر» · «الفاكتير تخرج أوتوماتيك، نطبعوها، ونفوترو باليد من الإدارة،
-- والخلاص موش داخل المنصّة».
--
-- الشريك هو حساب «المزوّد» الموجود، ومعه مهنته. يظهر للعموم متى كان حسابه مفعَّلاً
-- وله اشتراك جارٍ. الباك يحدّد عدد الصور والقطع ودرجة الظهور. لا دفع على المنصّة:
-- الفاتورة وثيقة تُطبع، وخلاصها يُسجَّل باليد.

-- ── 1. المهنة والصفحة العمومية ─────────────────────────────
alter table suppliers
  add column trade text not null default 'materiaux' check (trade in (
    'materiaux', 'architecte', 'menuiserie', 'peinture', 'revetement', 'eclairage',
    'cuisine', 'sanitaire', 'mobilier', 'jardin', 'autre'
  )),
  add column website text check (website is null or website ~ '^https?://[^[:space:]]{3,200}$'),
  -- الشريك يطلب باكاً من فضائه؛ الفريق يتّصل، يفوتر، ويفعّل. لا دفع على المنصّة.
  add column requested_pack text,
  add column pack_requested_at timestamptz;
create index suppliers_trade_idx on suppliers (trade) where status = 'active';

-- ── 2. الباكات: ثلاثة مستويات، أثمانها وحدودها من الإدارة ──
create table packs (
  code text primary key check (code ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name_ar text not null check (length(trim(name_ar)) >= 2),
  name_fr text not null check (length(trim(name_fr)) >= 2),
  -- بالدينار للشهر، دون احتساب الأداءات
  monthly_price numeric(12, 3) not null check (monthly_price >= 0),
  max_photos smallint not null check (max_photos between 0 and 500),
  max_articles smallint not null check (max_articles between 0 and 5000),
  -- رقم الهاتف يظهر في الصفحة العمومية
  shows_phone boolean not null default false,
  -- يتقدّم في الدليل وفي نتائج الكاتالوج
  featured boolean not null default false,
  sort int not null default 0,
  is_active boolean not null default true,
  updated_by uuid references users (id),
  updated_at timestamptz not null default now()
);

-- المستويات الثلاثة. الثمنان الأدنى والأعلى من كلامه (59 … 200)؛ الأوسط والحدود اقتراحٌ يُصحَّح من اللوحة.
insert into packs (code, name_ar, name_fr, monthly_price, max_photos, max_articles, shows_phone, featured, sort) values
  ('essentiel', 'الأساسي', 'Essentiel',  59,  6,  10, false, false, 1),
  ('pro',       'المهني',  'Pro',       119, 20,  60, true,  false, 2),
  ('premium',   'المميّز', 'Premium',   199, 60, 300, true,  true,  3);

alter table suppliers add constraint suppliers_requested_pack_fkey foreign key (requested_pack) references packs (code);

-- ── 3. إعدادات الباكات: عرض الانطلاق، وما يُكتب على الفاتورة ──
create table pack_settings (
  id boolean primary key default true check (id),
  -- «أوّل 100 شركة عندهم أوفر»: الشروط لم تُحدَّد بعد — صفرٌ يعني لا عرض معلَن
  launch_slots int not null default 100 check (launch_slots between 0 and 100000),
  launch_discount_rate numeric(5, 2) not null default 0 check (launch_discount_rate between 0 and 100),
  launch_months smallint not null default 0 check (launch_months between 0 and 36),
  -- الباك خدمة: فاتورتها بالأداء (دون أداء · الأداء · بالأداء)
  vat_rate numeric(5, 2) not null default 19 check (vat_rate between 0 and 100),
  seller_name text,
  seller_tax_id text,
  seller_address text,
  updated_by uuid references users (id),
  updated_at timestamptz not null default now()
);
insert into pack_settings (id) values (true);

-- ── 4. الاشتراك: باكٌ لشريك، لمدّة. الثمن والتخفيض يُنسخان يوم الاشتراك ──
create table partner_subscriptions (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references suppliers (id) on delete restrict,
  pack_code text not null references packs (code),
  starts_on date not null,
  months smallint not null check (months between 1 and 36),
  -- أوّل يوم خارج الاشتراك
  ends_on date not null,
  monthly_price numeric(12, 3) not null check (monthly_price >= 0),
  launch_offer boolean not null default false,
  discount_rate numeric(5, 2) not null default 0 check (discount_rate between 0 and 100),
  discount_months smallint not null default 0 check (discount_months between 0 and 36),
  status text not null default 'active' check (status in ('active', 'cancelled')),
  cancelled_at timestamptz,
  cancelled_by uuid references users (id),
  cancel_reason text,
  created_by uuid references users (id),
  created_at timestamptz not null default now(),
  check (ends_on > starts_on),
  check ((status = 'cancelled') = (cancelled_at is not null))
);
create index partner_subscriptions_supplier_idx on partner_subscriptions (supplier_id, ends_on desc);

-- ── 5. الفاتورة: تخرج مع الاشتراك، تُطبع، وخلاصها يُسجَّل باليد ──
create sequence pack_invoice_ref_seq;
create table pack_invoices (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default 'FAC-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('pack_invoice_ref_seq')::text, 5, '0'),
  subscription_id uuid not null unique references partner_subscriptions (id) on delete restrict,
  supplier_id uuid not null references suppliers (id) on delete restrict,
  issued_on date not null default current_date,
  -- ما كان عليه الباك والمدّة يوم الفوترة: الباك قد يتبدّل اسمه وثمنه بعدها
  pack_name_ar text not null,
  pack_name_fr text not null,
  months smallint not null,
  monthly_price numeric(12, 3) not null,
  discount_amount numeric(14, 3) not null default 0 check (discount_amount >= 0),
  amount_ht numeric(14, 3) not null check (amount_ht >= 0),
  vat_rate numeric(5, 2) not null,
  amount_vat numeric(14, 3) not null check (amount_vat >= 0),
  amount_ttc numeric(14, 3) not null check (amount_ttc >= 0),
  status text not null default 'issued' check (status in ('issued', 'paid', 'cancelled')),
  paid_on date,
  payment_method text check (payment_method in ('virement', 'cheque', 'especes', 'traite', 'autre')),
  payment_note text,
  paid_by uuid references users (id),
  cancelled_at timestamptz,
  cancel_reason text,
  created_by uuid references users (id),
  created_at timestamptz not null default now(),
  check (amount_ttc = amount_ht + amount_vat),
  check ((status = 'paid') = (paid_on is not null))
);
create index pack_invoices_supplier_idx on pack_invoices (supplier_id, issued_on desc);

-- أرقام الفاتورة لا تتبدّل بعد صدورها: يتبدّل الخلاص والإلغاء فقط
create function pack_invoices_guard() returns trigger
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
     or new.amount_ttc is distinct from old.amount_ttc then
    raise exception 'pack_invoices: an issued invoice keeps its figures';
  end if;
  if old.status = 'cancelled' then
    raise exception 'pack_invoices: already cancelled';
  end if;
  return new;
end $$;
create trigger pack_invoices_guard_trg before update or delete on pack_invoices
  for each row execute function pack_invoices_guard();

-- ── 6. اشتراكٌ وفاتورته في عملية واحدة ───────────────────────
-- عرض الانطلاق: لأوّل اشتراكٍ لشريك، ما دامت الأماكن لم تنفد والشروط مكتوبة في الإعدادات.
create function subscribe_partner(p_supplier uuid, p_pack text, p_start date, p_months int, p_actor uuid)
returns uuid
language plpgsql as $$
declare
  pk packs;
  st pack_settings;
  v_sub uuid;
  v_invoice uuid;
  v_launch boolean := false;
  v_rate numeric := 0;
  v_dmonths int := 0;
  v_full numeric;
  v_discount numeric := 0;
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
  if not exists (select 1 from suppliers where id = p_supplier and status = 'active') then
    raise exception 'partner must be active';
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
  v_ht := v_full - v_discount;
  v_vat := round(v_ht * st.vat_rate / 100, 3);

  insert into partner_subscriptions (
    supplier_id, pack_code, starts_on, months, ends_on, monthly_price, launch_offer, discount_rate, discount_months, created_by
  ) values (
    p_supplier, p_pack, p_start, p_months, (p_start + make_interval(months => p_months))::date,
    pk.monthly_price, v_launch, v_rate, v_dmonths, p_actor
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

-- ── 7. صور الشريك (أعماله ومعرضه) ───────────────────────────
create table partner_media (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references suppliers (id) on delete cascade,
  -- صورة قطعة من الكاتالوج (المرحلة 2)؛ null = صورة من صفحة الشريك
  article_id uuid,
  storage_path text not null unique,
  mime text not null check (mime in ('image/jpeg', 'image/png', 'image/webp')),
  size_bytes int not null check (size_bytes > 0),
  caption text,
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create index partner_media_supplier_idx on partner_media (supplier_id, sort, created_at);

-- ── 8. طلبات الاتّصال: الزائر يكتب، والشريك يقرأ في فضائه ──
create table partner_leads (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references suppliers (id) on delete cascade,
  citizen_id uuid references citizens (id) on delete set null,
  -- القطعة التي سُئل عنها (المرحلة 2)
  article_id uuid,
  full_name text not null check (length(trim(full_name)) >= 2),
  phone text not null check (phone ~ '^[0-9]{8}$'),
  message text,
  status text not null default 'new' check (status in ('new', 'seen')),
  created_at timestamptz not null default now()
);
create index partner_leads_supplier_idx on partner_leads (supplier_id, created_at desc);
create index partner_leads_phone_idx on partner_leads (phone, created_at desc);

-- ── 9. من يظهر للعموم: حساب مفعَّل + اشتراك جارٍ اليوم ──────
create view partner_directory
with (security_invoker = true) as
select
  s.id as supplier_id, s.ref, s.company_name, s.trade, s.presentation, s.governorate_code, s.address, s.website,
  case when p.shows_phone then s.phone end as phone,
  p.code as pack_code, p.name_ar as pack_name_ar, p.name_fr as pack_name_fr,
  p.featured, p.max_photos, p.max_articles, p.sort as pack_sort,
  sub.starts_on, sub.ends_on
from suppliers s
join lateral (
  select x.pack_code, x.starts_on, x.ends_on
  from partner_subscriptions x
  where x.supplier_id = s.id and x.status = 'active' and current_date >= x.starts_on and current_date < x.ends_on
  order by x.ends_on desc
  limit 1
) sub on true
join packs p on p.code = sub.pack_code
where s.status = 'active';

alter table packs enable row level security;
alter table pack_settings enable row level security;
alter table partner_subscriptions enable row level security;
alter table pack_invoices enable row level security;
alter table partner_media enable row level security;
alter table partner_leads enable row level security;

revoke execute on all functions in schema public from public, anon, authenticated;
