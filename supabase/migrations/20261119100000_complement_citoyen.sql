-- ============================================================
-- ملفّ المواطن: المختصر أوّلاً، والتكملة حين يصير الملفّ جدّياً
-- كرّاس الشروط V1 — §9
-- ============================================================
-- قرار صاحب المشروع (17/11/2026): معطيات المواطن في الأوّل «المختصر
-- المفيد» — اسم، هاتف، ولاية، وماذا يريد. الوضعية العائلية والمالية
-- (§9) لا تُطلب عند الإيداع: يطلبها الفريق لاحقاً، حين يصير الملفّ جدّياً
-- أو يُقبل، فيظهر للمواطن نموذج تكميلي في فضائه ويُبلَّغ به.
--
-- الطلب يُكتب على المطلب نفسه: من طلب، متى، وماذا يحتاج بالضبط — ثمّ متى
-- أجاب المواطن. وكلّ ذلك سطرٌ في تاريخ المطلب.
-- ============================================================

alter table housing_requests
  add column details_requested_at timestamptz,
  add column details_requested_by uuid references users (id),
  -- ما يحتاجه الفريق بالضبط، بكلماته: يقرؤه المواطن فوق النموذج
  add column details_note text,
  add column details_submitted_at timestamptz;

alter table application_history drop constraint application_history_kind_check;
alter table application_history add constraint application_history_kind_check
  check (kind in ('status', 'note', 'contact', 'document', 'details_request', 'details_submitted'));

alter table notifications drop constraint notifications_kind_check;
alter table notifications add constraint notifications_kind_check
  check (kind in ('request_status', 'account', 'details_request'));

-- ── الفريق يطلب التكملة ─────────────────────────────────────
create function request_citizen_details(p_request uuid, p_actor uuid, p_note text) returns void
language plpgsql as $$
declare
  r housing_requests;
  v_user uuid;
begin
  select * into r from housing_requests where id = p_request for update;
  if not found then
    raise exception 'request not found';
  end if;
  if r.status in ('refused', 'completed') then
    raise exception 'request is closed';
  end if;

  update housing_requests
     set details_requested_at = now(),
         details_requested_by = p_actor,
         details_note = nullif(trim(coalesce(p_note, '')), ''),
         details_submitted_at = null
   where id = p_request;

  insert into application_history (request_id, kind, note, created_by)
  values (p_request, 'details_request', nullif(trim(coalesce(p_note, '')), ''), p_actor);

  select c.user_id into v_user from citizens c where c.id = r.citizen_id;
  if v_user is not null then
    insert into notifications (user_id, kind, request_id, payload)
    values (v_user, 'details_request', p_request, jsonb_build_object('ref', r.ref));
  end if;
end $$;

-- ── المواطن يكمّل معطياته ───────────────────────────────────
-- لا تُكتب المعطيات إلّا لمطلبٍ طُلبت له التكملة، ولصاحبه هو.
create function submit_citizen_details(
  p_request uuid, p_citizen uuid, p_family text, p_dependents smallint,
  p_income numeric, p_spouse_income numeric, p_charges numeric, p_contribution numeric, p_actor uuid
) returns void
language plpgsql as $$
declare
  r housing_requests;
begin
  select * into r from housing_requests where id = p_request and citizen_id = p_citizen for update;
  if not found then
    raise exception 'request not found';
  end if;
  if r.details_requested_at is null then
    raise exception 'details were not requested';
  end if;
  if r.status in ('refused', 'completed') then
    raise exception 'request is closed';
  end if;

  insert into financial_profiles (citizen_id, family_status, dependents, income, spouse_income, charges, personal_contribution, updated_by, updated_at)
  values (p_citizen, p_family, p_dependents, p_income, p_spouse_income, p_charges, p_contribution, p_actor, now())
  on conflict (citizen_id) do update
    set family_status = excluded.family_status,
        dependents = excluded.dependents,
        income = excluded.income,
        spouse_income = excluded.spouse_income,
        charges = excluded.charges,
        personal_contribution = excluded.personal_contribution,
        updated_by = excluded.updated_by,
        updated_at = now();

  update housing_requests set details_submitted_at = now() where id = p_request;

  insert into application_history (request_id, kind, created_by) values (p_request, 'details_submitted', p_actor);
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
