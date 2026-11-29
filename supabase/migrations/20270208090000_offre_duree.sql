-- «مدّة الإنجاز» في عرض الأشغال (29/11/2026، صاحب المشروع: «"مدّة الإنجاز" في العرض … بالأيّام، الفريق يكتبها، تبدا بعد
-- العقد والـ30 %»). من التقرير الخارجي للموقع: ما نعلنوش مدّة عامّة («60 إلى 90 يوم»)، المدّة تتحدّد لكلّ مشروع في العرض.
--
-- 1. duration_days: بالأيّام، يكتبها الفريق قبل ما يبعث (العروض القديمة: فارغة).
-- 2. advance_percent: نسبة التسبقة نهار بُعث العرض (من إعدادات الحاسبة)، باش الجملة «تبدا بعد إمضاء العقد ووصول التسبقة»
--    تقعد كيما قراها الحريف حتّى لو تبدّلت الإعدادات من بعد.
-- العرض يتجمّد كي يتبعث (client_offers_guard): الخانتين ما يتبدّلوش من بعد.
-- send_client_offer القديمة (5 مداخل) تقعد كيما هي، باش الكود القديم يخدم إذا رجعنا للنسخة اللي قبل.

alter table client_offers add column if not exists duration_days integer
  check (duration_days is null or (duration_days >= 1 and duration_days <= 3650));
alter table client_offers add column if not exists advance_percent numeric(5, 2)
  check (advance_percent is null or (advance_percent >= 0 and advance_percent <= 100));

create or replace function send_client_offer(
  p_request uuid, p_version uuid, p_valid_until date, p_message text, p_actor uuid, p_duration_days integer
) returns uuid
language plpgsql as $$
declare
  r housing_requests;
  v estimate_versions;
  v_project uuid;
  v_id uuid;
  v_ref text;
  v_user uuid;
  v_advance numeric;
begin
  -- الفريق يكتب المدّة قبل ما يبعث
  if p_duration_days is null or p_duration_days < 1 or p_duration_days > 3650 then
    raise exception 'duration is required';
  end if;

  select * into r from housing_requests where id = p_request for update;
  if not found then
    raise exception 'request not found';
  end if;
  if r.status in ('refused', 'completed') then
    raise exception 'request is closed';
  end if;

  select * into v from estimate_versions where id = p_version;
  if not found then
    raise exception 'version not found';
  end if;
  if v.status <> 'validated' or v.total is null then
    raise exception 'an offer needs a validated estimate';
  end if;
  select project_id into v_project from cost_estimates where id = v.estimate_id;
  if r.project_id is null or r.project_id <> v_project then
    raise exception 'estimate is not for this request';
  end if;
  if p_valid_until is not null and p_valid_until < current_date then
    raise exception 'validity date is in the past';
  end if;
  -- 26/11/2026: سوم مؤقّت ولّا ناقص ما يوصلش للحريف
  if estimate_unconfirmed_lines(p_version) > 0 then
    raise exception 'estimate has unconfirmed prices';
  end if;

  select advance_percent into v_advance from simulator_settings limit 1;

  perform set_config('labina.offer_change', 'on', true);
  -- العرض المفتوح السابق يعوّضه هذا
  update client_offers
     set status = 'replaced', closed_by = p_actor, closed_at = now()
   where request_id = p_request and status = 'sent';

  insert into client_offers (request_id, version_id, amount_ht, valid_until, message, sent_by, duration_days, advance_percent)
  values (
    p_request, p_version,
    case when v.tax_mode = 'HT' then v.total else round(v.total * 100 / (100 + v.vat_rate), 3) end,
    p_valid_until, nullif(trim(coalesce(p_message, '')), ''), p_actor,
    p_duration_days, coalesce(v_advance, 30)
  )
  returning id, ref into v_id, v_ref;
  perform set_config('labina.offer_change', 'off', true);

  insert into application_history (request_id, kind, note, created_by)
  values (p_request, 'offer_sent', v_ref, p_actor);

  -- الحريف صاحب الحساب يُبلَّغ: المرجعان فقط، والعرض في صفحة مطلبه
  select c.user_id into v_user from citizens c where c.id = r.citizen_id;
  if v_user is not null then
    insert into notifications (user_id, kind, request_id, payload)
    values (v_user, 'client_offer', p_request, jsonb_build_object('ref', r.ref, 'offer', v_ref));
  end if;
  return v_id;
end $$;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
