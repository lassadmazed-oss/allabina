-- رابط إشعار «تقرير ورشة يستنّى المصادقة» (25/11/2026، صاحب المشروع: صورة الإشعارات ثمّ صفحة 404).
--
-- الإشعار كان يحلّ /admin/chantiers/<الحضيرة>/rapport/<رقم التقرير>، والصفحة مكتوبة على التاريخ
-- (/rapport/[date]، YYYY-MM-DD): رقم في بلاصة التاريخ ← notFound() ← 404. الرابط الصحيح هو نفسه
-- اللي تحلّو صفحة الحضيرة والدوسي لتقرير مبعوث: التاريخ، على خطوة الإرسال (?step=envoi).

create or replace function on_report_submitted() returns trigger
language plpgsql as $$
begin
  if new.status = 'submitted' and old.status is distinct from 'submitted' then
    perform notify_staff('sites.validate', 'staff.report_submitted', jsonb_build_object('ref', new.ref, 'date', new.report_date),
      '/admin/chantiers/' || new.project_id || '/rapport/' || to_char(new.report_date, 'YYYY-MM-DD') || '?step=envoi');
  end if;
  return new;
end $$;

-- الإشعارات اللي تبعثت قبل: نفس التقرير، بالرابط الصحيح (المقروءة وغير المقروءة)
update notifications n
   set link = '/admin/chantiers/' || r.project_id || '/rapport/' || to_char(r.report_date, 'YYYY-MM-DD') || '?step=envoi'
  from site_reports r
 where n.kind = 'staff.report_submitted'
   and n.link = '/admin/chantiers/' || r.project_id || '/rapport/' || r.id;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
