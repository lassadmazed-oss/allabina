-- حالة الجلسة في نفس الرحلة مع ملفّ الشخص (السرعة، 25/11/2026: «the platform too slow»).
--
-- قبل: كلّ صفحة تسأل خادم التوثيق (getUser) «شكون هذا؟»، تستنّى، ومن بعد تقرا ملفّو وأدوارو وصلاحياتو:
-- رحلتين متتابعتين قبل ما تبدا الصفحة. توّا: الإمضاء يتثبّت بالمفتاح العمومي في الخادم متاعنا (getClaims)، والباقي
-- اللي كان يثبّتو خادم التوثيق — الجلسة مازالت موجودة (ما خرجش، ما تسكّرتش)، الحساب موش ممسوح ولا موقوف، وعلامة
-- «كلمة سرّ مؤقّتة» كيما هي توّا — تثبّتو الدالّة هذي، في نفس الرحلة مع ملفّو. نفس الحماية، رحلة أقلّ.
--
-- للخادم وحدو (service_role): لا الزائر ولا الحساب يناديها.

create or replace function session_state(p_session uuid, p_user uuid)
returns table (alive boolean, temp_password boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select
    u.deleted_at is null
      and (u.banned_until is null or u.banned_until <= now())
      and exists (
        select 1
        from auth.sessions s
        where s.id = p_session
          and s.user_id = p_user
          and (s.not_after is null or s.not_after > now())
      ) as alive,
    coalesce(u.raw_app_meta_data -> 'temp_password' = 'true'::jsonb, false) as temp_password
  from auth.users u
  where u.id = p_user
$$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
