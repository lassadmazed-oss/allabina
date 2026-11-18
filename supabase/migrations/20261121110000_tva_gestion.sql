-- المال الداخلي بثلاثة أرقام: دون أداء · الأداء · بالأداء — قرار صاحب المشروع 18/11/2026.
--
-- كلامه: «الميزانية والمصاريف، طلبات الشراء وفواتير المزوّدين داخل الإدارة تخدمهم بالأداء،
-- تابلو TVA وهور TVA … يعطينا الهور TVA، والTVA يحسبها وحدو، ويعطينا المونطون تو تاكس —
-- الوحدة وحدها». (والديفي دائماً دون أداءات: ترحيل devis_hors_taxes.)
--
-- لا شيء يتبدّل في ما يُحفظ: المبلغ المحفوظ يبقى ما خرج فعلاً من الصندوق (بالأداء)، فقواعد
-- المال كما هي — لا حذف، إلغاءٌ بسبب، ميزانية أصلية لا تُمسّ. نزيد ما يلزم لحساب الرقمين
-- الآخرين، والحساب في القاعدة: مكانٌ واحد، لا صفحة تحسب أداءً بطريقتها.
--
--   دون أداء = المبلغ ÷ (1 + النسبة)   ·   الأداء = المبلغ − دون أداء
-- فمجموع الرقمين هو المبلغ المحفوظ دائماً، بلا ملّيم ضائع.

-- 1. المصروف المباشر يحمل نسبة أدائه: وصلٌ بنسبة، خدمةٌ بأخرى، أو معفى (صفر)
alter table actual_expenses
  add column vat_rate numeric(5, 2) not null default 19 check (vat_rate between 0 and 100);

-- 2. كلّ مصروف بأرقامه الثلاثة. دفعة فاتورة: نسبة طلبيتها. مصروف مباشر: نسبته هو.
create view expense_amounts
with (security_invoker = true) as
select
  e.id as expense_id,
  e.project_id,
  e.work_category_id,
  e.payment_id,
  e.cancelled_at,
  x.rate as vat_rate,
  round(e.amount / (1 + x.rate / 100), 3) as amount_ht,
  e.amount - round(e.amount / (1 + x.rate / 100), 3) as amount_vat,
  e.amount as amount_ttc
from actual_expenses e
left join payments p on p.id = e.payment_id
left join invoices i on i.id = p.invoice_id
left join purchase_orders o on o.id = i.order_id
cross join lateral (select coalesce(o.vat_rate, e.vat_rate) as rate) x;

-- 3. الميزانية: نفس الأعمدة كما كانت (بالأداء)، وبعدها نفسها دون أداء.
--    المرصود: نسبة الديفي الذي اعتُمدت منه الميزانية. الملتزَم به والمدفوع: نسبة كلّ طلبية وكلّ مصروف.
create or replace view project_budget_overview
with (security_invoker = true) as
with keys as (
  select project_id, work_category_id from project_budgets
  union
  select project_id, work_category_id from purchase_orders where status in ('sent', 'partially_received', 'received')
  union
  select project_id, work_category_id from actual_expenses where cancelled_at is null
),
rates as (
  select b.project_id, max(v.vat_rate) as vat_rate
  from project_budgets b
  join estimate_versions v on v.id = b.source_version_id
  group by b.project_id
)
select
  k.project_id, k.work_category_id,
  b.id as budget_id,
  coalesce(b.initial_amount, 0) as initial_amount,
  coalesce(b.current_amount, 0) as current_amount,
  coalesce(po.amount, 0) + coalesce(dx.amount, 0) as committed,
  coalesce(px.amount, 0) as paid,
  coalesce(r.vat_rate, 19) as vat_rate,
  round(coalesce(b.initial_amount, 0) / (1 + coalesce(r.vat_rate, 19) / 100), 3) as initial_ht,
  round(coalesce(b.current_amount, 0) / (1 + coalesce(r.vat_rate, 19) / 100), 3) as current_ht,
  coalesce(po.amount_ht, 0) + coalesce(dx.amount_ht, 0) as committed_ht,
  coalesce(px.amount_ht, 0) as paid_ht
from keys k
left join project_budgets b
  on b.project_id = k.project_id and b.work_category_id is not distinct from k.work_category_id
left join rates r on r.project_id = k.project_id
left join lateral (
  select sum(t.total_ttc) as amount, sum(t.total_ht) as amount_ht
  from purchase_orders o
  cross join lateral purchase_order_totals(o.id) t
  where o.project_id = k.project_id and o.work_category_id is not distinct from k.work_category_id
    and o.status in ('sent', 'partially_received', 'received')
) po on true
left join lateral (
  select sum(e.amount_ttc) as amount, sum(e.amount_ht) as amount_ht
  from expense_amounts e
  where e.project_id = k.project_id and e.work_category_id is not distinct from k.work_category_id
    and e.cancelled_at is null and e.payment_id is null
) dx on true
left join lateral (
  select sum(e.amount_ttc) as amount, sum(e.amount_ht) as amount_ht
  from expense_amounts e
  where e.project_id = k.project_id and e.work_category_id is not distinct from k.work_category_id
    and e.cancelled_at is null
) px on true;
