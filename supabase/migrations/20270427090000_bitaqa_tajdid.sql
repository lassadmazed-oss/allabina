-- «بطاقة اللّبنة» — تجديد البطاقة (Saif 11/12/2026: «باهي ابدا بتجديد البطاقة»).
--
-- نفس البطاقة تتجدّد: نفس الرقم ونفس رمز QR (ما فمّاش طباعة جديدة)، والشراءات والتوفير متاعها يكمّلو. كلّ خلاص كاش
-- يولّي سطر في card_payments: الأوّل (نهار التفعيل) وكلّ تجديد، بسومو ونسبة الأداء متاع نهارو والفترة اللي يغطّيها — منو
-- يتطبع الوصل وتتحسب الفلوس. cards.valid_until يقعد «صالحة حتّى» الحالي (آخر فترة)، باش صفحة التثبّت والشريك ما يتبدّلوش.
--
-- القاعدة (lib/carte.ts، renewalPeriod): التجديد قبل ما توفى ← العام الجديد يبدا نهار بعد انتهاء القديمة (ما يخسر حتّى
-- نهار)؛ بعد ما وفات ← يبدا نهار الخلاص. يتجدّد من 30 يوم قبل ما توفى، والملغاة ما تتجدّدش.
--
-- الحريف ينجم يطلب التجديد من «بطاقتي»: طلب في card_requests بـ card_id (البطاقة اللي يجدّدها). القاعدة القديمة (طلب مفتوح
-- واحد لكلّ حريف) تقعد كيما هي.

-- ── 1. الخلاصات ─────────────────────────────────────────────────────────────────────────────
create table card_payments (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references cards (id) on delete restrict,
  kind text not null check (kind in ('first', 'renewal')),
  request_id uuid references card_requests (id) on delete set null,
  paid_on date not null,
  valid_from date not null,
  valid_until date not null,
  price_ttc numeric(10, 3) not null check (price_ttc > 0),
  vat_percent numeric(5, 2) not null check (vat_percent >= 0 and vat_percent < 100),
  pay_method text not null default 'cash' check (pay_method in ('cash')),
  received_by uuid references users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint card_payments_dates_check check (valid_until > valid_from),
  -- ضغطتين على «جدّد» = نفس الفترة = سطر واحد
  constraint card_payments_period_key unique (card_id, valid_from)
);
-- الخلاص الأوّل واحد لكلّ بطاقة
create unique index card_payments_first_idx on card_payments (card_id) where kind = 'first';
create index card_payments_paid_idx on card_payments (paid_on desc);
alter table card_payments enable row level security;

-- البطاقات اللي تفعّلت قبل اليوم: خلاصها الأوّل
insert into card_payments (card_id, kind, request_id, paid_on, valid_from, valid_until, price_ttc, vat_percent, pay_method, received_by, created_at)
select id, 'first', request_id, paid_on, paid_on, valid_until, price_ttc, vat_percent, pay_method, received_by, created_at
  from cards;

-- كلّ بطاقة جديدة: خلاصها الأوّل يتسجّل معاها، في نفس المعاملة
create or replace function cards_first_payment() returns trigger
language plpgsql as $$
begin
  insert into card_payments (card_id, kind, request_id, paid_on, valid_from, valid_until, price_ttc, vat_percent, pay_method, received_by, created_at)
  values (new.id, 'first', new.request_id, new.paid_on, new.paid_on, new.valid_until, new.price_ttc, new.vat_percent, new.pay_method, new.received_by, new.created_at);
  return new;
end $$;

create trigger cards_first_payment_trg after insert on cards
  for each row execute function cards_first_payment();

-- ── 2. طلب التجديد ──────────────────────────────────────────────────────────────────────────
alter table card_requests add column card_id uuid references cards (id) on delete set null;
create index card_requests_card_idx on card_requests (card_id) where card_id is not null;

-- ── 3. التجديد: الخلاص + «صالحة حتّى» في معاملة وحدة ─────────────────────────────────────────
-- الفترة تتحسب في lib/carte.ts (renewalPeriod) وتجي هنا؛ القاعدة تثبّت إلّي هي بداية الفترة الصحيحة للبطاقة كيما هي توّا
-- (البطاقة مشدودة)، باش تجديد يتعمل مرّتين في نفس اللحظة ما يزيدش عامين. يرجع: 'ok'، 'same' (نفس الفترة تسجّلت قبل)،
-- 'cancelled'، 'too_early'، 'stale' (البطاقة تبدّلت من وقت ما تحلّت الصفحة).
create or replace function renew_card(
  p_card uuid,
  p_paid_on date,
  p_from date,
  p_until date,
  p_price numeric,
  p_vat numeric,
  p_by uuid,
  p_request uuid,
  p_today date
) returns text
language plpgsql as $$
declare
  c cards;
begin
  select * into c from cards where id = p_card for update;
  if not found then
    raise exception 'card not found';
  end if;
  if exists (select 1 from card_payments where card_id = p_card and valid_from = p_from) then
    return 'same';
  end if;
  if c.status <> 'active' then
    return 'cancelled';
  end if;
  if c.valid_until > p_today + 30 then
    return 'too_early';
  end if;
  if p_from <> (case when p_paid_on <= c.valid_until then c.valid_until + 1 else p_paid_on end) or p_until <= p_from then
    return 'stale';
  end if;
  insert into card_payments (card_id, kind, request_id, paid_on, valid_from, valid_until, price_ttc, vat_percent, pay_method, received_by)
  values (p_card, 'renewal', p_request, p_paid_on, p_from, p_until, p_price, p_vat, 'cash', p_by);
  update cards set valid_until = p_until where id = p_card;
  return 'ok';
end $$;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
