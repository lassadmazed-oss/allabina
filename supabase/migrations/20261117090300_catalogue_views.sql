-- ============================================================
-- نظرتان للقراءة: المادّة مع سعريها الجاريين، وعدد الموادّ في كلّ صنف
-- ============================================================
-- security_invoker: النظرة تُقرأ بصلاحيات من يقرأها، فتبقى مغلقة على
-- المفتاح العمومي كجداولها.
-- والقائمة تعرض السعر **الوطني**؛ أسعار الولايات في بطاقة المادّة.
-- ============================================================

create view material_overview
with (security_invoker = true) as
select
  m.id, m.ref, m.name_ar, m.name_fr, m.category_id, m.unit_code, m.status,
  m.brand, m.manufacturer, m.proposed_by_supplier, m.created_at, m.updated_at,
  rp.amount   as reference_amount,
  rp.unit_code as reference_unit,
  rp.tax_mode as reference_tax,
  rp.decided_at as reference_at,
  ip.amount   as indicative_amount,
  ip.amount_min as indicative_min,
  ip.amount_max as indicative_max,
  ip.unit_code as indicative_unit,
  ip.tax_mode as indicative_tax
from materials m
left join material_prices rp
  on rp.material_id = m.id and rp.is_reference and rp.governorate_code is null
left join lateral (
  select p.amount, p.amount_min, p.amount_max, p.unit_code, p.tax_mode
  from material_prices p
  where p.material_id = m.id and p.price_type = 'indicatif'
    and p.status = 'validated' and p.governorate_code is null
  order by p.proposed_at desc
  limit 1
) ip on true;

create view material_category_counts
with (security_invoker = true) as
select category_id, count(*)::int as materials
from materials
where status in ('validated', 'pending')
group by category_id;

revoke all on material_overview, material_category_counts from anon, authenticated;
grant select on material_overview, material_category_counts to service_role;
