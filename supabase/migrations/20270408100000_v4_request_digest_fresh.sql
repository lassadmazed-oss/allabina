-- V4 (07/12/2026، وجدها agent 3): إيميل «مطلب جديد» للفريق كان يتجمّد وقت الإنشاء.
-- on_request_created() يحطّ request_digest(new) في الطابور عند الـINSERT، والمطلب يتفتح بالنوع والمكان والمساحة والملاحظة
-- برك؛ الطوابق، الميزانية، البلان، المعماري، نوع الأشغال (سور، محلّ)، المتر الطولي وشهر البداية يجيو بعده بـUPDATE.
-- فالإيميل كان يخرج بلاهم، ومطلب سور ولّا محلّ يتقرا كيف دار.
-- الإصلاح: الملخّص يزيد «wanted_start»، ودالّة تقرا الملخّص من المطلب بمعرّفه؛ lib/notify-emails.ts يناديها وقت البعث
-- (الـflush يمشي في after() وفي الـcron، والتحديثات تمّت). إضافة فقط: لا جدول ولا سطر يتبدّل.

create or replace function request_digest(r housing_requests) returns jsonb
language sql stable as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'ref', r.ref, 'work_kind', r.work_kind, 'housing_type', r.housing_type,
    'governorate', r.governorate_code, 'city', r.city, 'area', r.desired_area_m2, 'floors', r.floors,
    'linear_meters', r.linear_meters, 'space_kind', r.space_kind, 'budget', r.budget_amount,
    'has_plan', r.has_plan, 'description', left(r.description, 600),
    'wanted_start', r.wanted_start,
    'client', c.full_name, 'phone', c.phone,
    'architect', (select s.company_name from suppliers s where s.id = r.architect_id)
  ))
  from citizens c where c.id = r.citizen_id
$$;

-- الملخّص كيما هو توّا، بمعرّف المطلب — للبعث وحده (الخادم بمفتاح الخدمة)
create or replace function request_digest_by_id(p_request uuid) returns jsonb
language sql stable as $$
  select request_digest(r) from housing_requests r where r.id = p_request
$$;

-- فيها اسم الحريف وهاتفه: لا تُنادى من المتصفّح (قاعدة المشروع: كلّ ترحيل فيه دالّة يسحب التنفيذ من المفتاح العمومي)
revoke execute on function request_digest(housing_requests) from public, anon, authenticated;
revoke execute on function request_digest_by_id(uuid) from public, anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
