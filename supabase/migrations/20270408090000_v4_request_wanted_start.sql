-- V4, الحلقة المغلقة (07/12/2026، أمر صاحب المشروع: «+ start date + note»): «وقتاش تحبّ تبدا؟»
-- أوّل يوم في الشهر اللي يحبّ الحريف يبدا فيه. null = «ما نعرفش توّا». إضافة فقط: لا سطر قديم يتبدّل.
-- يُكتب من «ابعثلنا» (sendBoardAction) ومن «ابعث مطلبك توّا» (depositRequestAction)، عبر lib/wanted-start.ts.

alter table housing_requests add column if not exists wanted_start date null;

alter table housing_requests drop constraint if exists housing_requests_wanted_start_month;
alter table housing_requests
  add constraint housing_requests_wanted_start_month
  check (wanted_start is null or wanted_start = date_trunc('month', wanted_start)::date);

comment on column housing_requests.wanted_start is 'First day of the month the client wants to start (V4). Null = not known yet.';
