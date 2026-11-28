-- مطلب واحد ولو الحريف يبعث مرّتين — التقرير الخارجي على الموقع (28/11/2026): «ضغط الإرسال مرّتين يعطي رقم ملف واحد».
--
-- في التليفون والشبكة ضعيفة، الضغطة الثانية كانت تعمل مطلب ثاني برقم ثاني. الزرّ ولّى يتسكّر من الضغطة الأولى
-- (components/SubmitOnce.tsx)، وهنا الحراسة في القاعدة:
-- • نفس الحريف: الطلبين يتعدّاو واحد ورا الآخر (قفل على الحريف، يتحلّ مع آخر المعاملة).
-- • كان فمّا مطلب «جديد» لنفس الحريف في الدقيقتين اللي فاتو، بنفس النوع والولاية والمساحة والمستوى والوصف:
--   يرجع نفس الرقم وما يتعملش مطلب ثاني.
-- مطلب آخر (معطيات أخرى، ولّا بعد دقيقتين) يتعمل كيف العادة. نفس الإمضاء: العمليات الثلاثة اللي تناديها ما تتبدّلش.

create or replace function create_housing_request(
  p_citizen uuid, p_type text, p_gov text, p_area numeric, p_level text, p_description text, p_actor uuid
) returns uuid
language plpgsql as $$
declare
  v_id uuid;
begin
  if not exists (select 1 from citizens where id = p_citizen) then
    raise exception 'citizen not found';
  end if;

  -- نفس الحريف: الضغطة الثانية تستنّى الأولى، وكي تكمّل تشوف المطلب اللي تعمل
  perform pg_advisory_xact_lock(hashtext('housing_request:' || p_citizen::text));

  select r.id into v_id
    from housing_requests r
   where r.citizen_id = p_citizen
     and r.status = 'new'
     and r.created_at > now() - interval '2 minutes'
     and r.housing_type = p_type
     and r.governorate_code = p_gov
     and r.desired_area_m2 is not distinct from p_area
     and r.finishing_level_code is not distinct from p_level
     and coalesce(r.description, '') = coalesce(p_description, '')
   order by r.created_at desc
   limit 1;
  if v_id is not null then
    return v_id;
  end if;

  insert into housing_requests (citizen_id, housing_type, governorate_code, desired_area_m2, finishing_level_code, description, created_by)
  values (p_citizen, p_type, p_gov, p_area, p_level, p_description, p_actor)
  returning id into v_id;
  insert into application_history (request_id, kind, to_status, created_by) values (v_id, 'status', 'new', p_actor);
  return v_id;
end $$;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
