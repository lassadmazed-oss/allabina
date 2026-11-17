-- ============================================================
-- نظرة للقوائم: كلّ إصدار ديفي مع مشروعه ومجموعه
-- ============================================================
-- المجموع: المخزَّن للإصدار المصادَق عليه (مجمَّد)، والمحسوب من السطور
-- للإصدار المفتوح — بنفس دالّة estimate_version_sums، فلا رقم ثانٍ يخالف.
-- security_invoker: تُقرأ بصلاحيات القارئ، فتبقى مغلقة على المفتاح العمومي.
-- ============================================================

create view estimate_version_overview
with (security_invoker = true) as
select
  v.id, v.estimate_id, v.version_no, v.status, v.tax_mode, v.created_at, v.submitted_at, v.decided_at,
  e.ref, e.title, e.project_id,
  p.ref as project_ref, p.name as project_name,
  coalesce(v.total, live.total) as total
from estimate_versions v
join cost_estimates e on e.id = v.estimate_id
join projects p on p.id = e.project_id
cross join lateral (
  select x.sub + round(x.sub * v.indirect_rate / 100, 3) + round(x.sub * v.reserve_rate / 100, 3) as total
  from (
    select s.materials + s.labor + s.equipment + s.transport as sub
    from estimate_version_sums(v.id) s
  ) x
) live;

revoke all on estimate_version_overview from anon, authenticated;
grant select on estimate_version_overview to service_role;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
