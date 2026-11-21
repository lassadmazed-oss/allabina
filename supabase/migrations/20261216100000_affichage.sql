-- اختيارات العرض لكلّ حساب (صاحب المشروع، 21/11/2026): «نحبّ التصميم متاع هالفضاء يكون أكثر مرونة … نتحكّم
-- في عرض القائمة، حجم الكتابة … وما نحبّش كلام مقصوص».
--
-- تتسجّل في الحساب لا في المتصفّح: سياسة الخصوصية تقول إنّ المنصّة ما تحفظ في المتصفّح كان كعكة الجلسة.
-- وزيادة على هذا تتبعو من الحاسوب للهاتف. ثلاث قيم صغيرة (حجم الكتابة، عرض القائمة، عرض الصفحة)،
-- تتنظّف في الشفرة (lib/display.ts) قبل ما تتكتب.
alter table users add column display_prefs jsonb not null default '{}'::jsonb
  check (jsonb_typeof(display_prefs) = 'object' and length(display_prefs::text) <= 200);

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
