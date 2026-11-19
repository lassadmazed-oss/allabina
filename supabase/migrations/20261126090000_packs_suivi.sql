-- الباكات: «نزيدو نجتهدو أكثر في لي باك باش ما نضيّعو حدّ» (صاحب المشروع، 19/11/2026).
--
-- أربعة أبواب اختارها كلّها:
--   1. متابعة حتّى لا يُنسى أحد: من سجّل وما أخذ باكاً، من طلب وينتظر، من يقرب اشتراكه
--      من نهايته، ومن انتهى وما جدّد — مع ما كتبه الفريق عن كلّ اتّصال.
--   2. الباك يحكي بلغة كلّ مهنة: باكٌ قد يُخصَّص لمهن بعينها (`trades`).
--   3. دخول مجّاني قبل الخلاص: مستوى مجّاني يظهر به الشريك المفعَّل بلا اشتراك.
--      مزروع **غير مفعَّل**: لا وعد تجاري قبل أن يشعله صاحب المشروع ويضبط حدوده.
--   4. مستويات وأثمان جديدة: الباكات تُضاف من الإدارة، وتخفيضٌ للاشتراك السنوي
--      نسبته صفر إلى أن تُكتب.
--
-- لا رقم تجاري هنا من عندنا يُعلَن: كلّ ما زيد يبدأ مطفأً أو صفراً.

-- ── 1. الباك: مجّاني؟ ولأيّ مهن؟ ─────────────────────────────
alter table packs
  add column is_free boolean not null default false,
  -- null = لكلّ المهن؛ وإلّا فالباك لا يُعرض ولا يُشترك فيه إلّا لهذه المهن
  add column trades text[] check (trades is null or cardinality(trades) between 1 and 20),
  add constraint packs_free_is_free check (not is_free or monthly_price = 0);
-- مستوى مجّاني واحد على الأكثر
create unique index packs_one_free_idx on packs (is_free) where is_free;

-- المستوى المجّاني: مزروع مطفأً. حدوده اقتراحٌ يُصحَّح من اللوحة قبل تشغيله:
-- نفس الصور الثلاث التي يحضّر بها الشريك صفحته اليوم، بلا قطع في الكاتالوج، بلا هاتف ظاهر.
insert into packs (code, name_ar, name_fr, monthly_price, max_photos, max_articles, shows_phone, featured, sort, is_active, is_free) values
  ('gratuit', 'المجّاني', 'Gratuit', 0, 3, 0, false, false, 0, false, true);

-- ── 2. الإعدادات: تخفيض الاشتراك السنوي، ومهلة التنبيه قبل النهاية ──
alter table pack_settings
  -- اشتراك 12 شهراً فأكثر: تخفيض على المدّة كلّها. صفر = لا تخفيض ولا إعلان.
  add column annual_discount_rate numeric(5, 2) not null default 0 check (annual_discount_rate between 0 and 100),
  -- كم يوماً قبل نهاية الاشتراك يُنبَّه الشريك والفريق
  add column renewal_notice_days smallint not null default 30 check (renewal_notice_days between 1 and 120);

-- ── 3. المتابعة: ما كتبه الفريق بعد كلّ اتّصال بشريك ──────────
create table partner_followups (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references suppliers (id) on delete cascade,
  note text not null check (length(trim(note)) between 2 and 500),
  created_by uuid references users (id),
  created_at timestamptz not null default now()
);
create index partner_followups_supplier_idx on partner_followups (supplier_id, created_at desc);
alter table partner_followups enable row level security;

-- ── 4. الاشتراك: لا يُشترك في المجّاني، الباك لمهنته، والتخفيض السنوي ──
-- التخفيضان لا يُجمعان: عرض الانطلاق (على الأشهر الأولى) أو السنوي (على المدّة كلّها) —
-- الأكبر وحده، وما يُكتب في الاشتراك يقول أيّهما طُبّق.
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
  if p_months >= 12 and st.annual_discount_rate > 0 then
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

-- ── 5. من يظهر للعموم: حساب مفعَّل + باك جارٍ، أو المستوى المجّاني إن كان مشغَّلاً ──
-- بلا مستوى مجّاني مشغَّل (الحال يوم الزرع) لا يتبدّل شيء: من لا باك له لا يظهر.
-- العمود الجديد في الآخر: النظرة تُعوَّض في مكانها وما يقرأ منها يبقى كما هو.
create or replace view partner_directory
with (security_invoker = true) as
select
  s.id as supplier_id, s.ref, s.company_name, s.trade, s.presentation, s.governorate_code, s.address, s.website,
  case when p.shows_phone then s.phone end as phone,
  p.code as pack_code, p.name_ar as pack_name_ar, p.name_fr as pack_name_fr,
  p.featured, p.max_photos, p.max_articles, p.sort as pack_sort,
  sub.starts_on, sub.ends_on,
  s.specialties, s.experience_years, s.order_number,
  (select m.id from partner_media m where m.supplier_id = s.id and m.is_logo limit 1) as logo_media_id,
  p.is_free
from suppliers s
left join lateral (
  select x.pack_code, x.starts_on, x.ends_on
  from partner_subscriptions x
  where x.supplier_id = s.id and x.status = 'active' and current_date >= x.starts_on and current_date < x.ends_on
  order by x.ends_on desc
  limit 1
) sub on true
join packs p on p.code = coalesce(
  sub.pack_code,
  (select f.code from packs f where f.is_free and f.is_active and (f.trades is null or s.trade = any (f.trades)) limit 1)
)
where s.status = 'active';

-- ── 6. الكاتالوج: ما يسمح به مستوى الشريك اليوم، لا أكثر ──────
-- كان الحدّ يُفحص عند إضافة القطعة فقط: شريكٌ نزل من باكٍ إلى أصغر منه (أو إلى المجّاني)
-- تبقى قطعه كلّها ظاهرة. الآن النظرة تعرض أقدم قطعه المنشورة إلى حدّ مستواه؛ الزائد محفوظ ولا يُعرض.
create or replace view choice_catalogue
with (security_invoker = true) as
select
  x.article_id, x.ref, x.category_code, x.name, x.description, x.price, x.created_at,
  x.quantity_mode, x.area_factor, x.count_per_100m2, x.category_sort,
  x.supplier_id, x.partner_ref, x.company_name, x.trade, x.featured, x.pack_sort,
  x.family, x.logo_media_id
from (
  select
    a.id as article_id, a.ref, a.category_code, a.name, a.description, a.price, a.created_at,
    c.quantity_mode, c.area_factor, c.count_per_100m2, c.sort as category_sort,
    d.supplier_id, d.ref as partner_ref, d.company_name, d.trade, d.featured, d.pack_sort,
    a.family, d.logo_media_id,
    d.max_articles,
    row_number() over (partition by a.supplier_id order by a.created_at, a.id) as rank_in_partner
  from partner_articles a
  join choice_categories c on c.code = a.category_code and c.is_active
  join partner_directory d on d.supplier_id = a.supplier_id
  where a.status = 'published'
) x
where x.rank_in_partner <= x.max_articles;

revoke execute on all functions in schema public from public, anon, authenticated;
