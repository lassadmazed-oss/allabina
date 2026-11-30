-- المطلب يتقدّم وحدو مع المسار، والعقد ياخو مبلغو من العرض المقبول (30/11/2026، سيف: «صلّح الأربعة الكلّ واتّفق مع
-- الجلسة الأخرى» — ديمو دوبلكس 70/70: المطلب قعد «مطلب جديد» بعد الديفي والعرض والقبول، وإشعار «مطلب جديد» ما
-- تسكّرش، ومبلغ العقد يلزم يتكتب باليد).
--   1. الفريق يربط مشروع بالمطلب («اعمل مشروع من المطلب»، «اعمل ديفي تقديري»، لوحة «مشروعي») والمطلب «جديد»
--      ← «قيد الدراسة»: سطر في التاريخ، وإشعار للحريف كيما أيّ حالة.
--   2. الحريف يقبل العرض ← المطلب «مقبول»، بلا إشعار للحريف (هو اللي قبل). القرار باسم اللي بعث العرض.
--   3. نفس القبول: مبلغ العقد فارغ وما تمضاش ← مبلغ العرض دون أداء، بنسبة أداء الإصدار، والعقد يعرف العرض
--      (contract_offer_id). عرض بصفر ما يعمّرش (projects_contract_amount_check: أكبر من صفر).
--   4. مرّة وحدة: المطالب «الجديدة» اللي عندها مشروع ← «قيد الدراسة»، بلا إشعار وبلا إيميل.
-- المطالب اللي في السلّة ما يمسّهم شيء. التقدّم للقدّام برك: حالة أبعد ولّا «مرفوض»/«تسلّم» تقعد كيما هي.
-- كلّ مشغّل محروس: مشكل فيه ما يوقفش ربط المشروع ولا قبول العرض.

-- ── 1. العقد يعرف من أين جاء مبلغه ─────────────────────────────
alter table projects add column if not exists contract_offer_id uuid references client_offers (id) on delete set null;

-- ── 2. إيميل الحالة: يسكت في التصليح الجماعي (labina.quiet) ─────
create or replace function on_request_history() returns trigger
language plpgsql as $$
declare
  r housing_requests;
begin
  if new.kind not in ('details_submitted', 'details_request', 'status') then
    return new;
  end if;
  if new.kind = 'status' and coalesce(current_setting('labina.quiet', true), '') = 'on' then
    return new;
  end if;
  select * into r from housing_requests where id = new.request_id;
  if new.kind = 'details_submitted' then
    perform notify_staff('citizens.manage', 'staff.complement', jsonb_build_object('ref', r.ref), '/admin/demandes/' || r.id || '#complement');
    perform queue_email('team', 'complement', null, null, request_digest(r), '/admin/demandes/' || r.id);
  elsif new.kind = 'details_request' then
    perform queue_email('citizen', 'details_request', r.citizen_id, null,
      jsonb_strip_nulls(jsonb_build_object('ref', r.ref, 'note', new.note)), '/citoyen/demandes/' || r.id || '/complement');
  elsif new.to_status is not null and new.to_status <> 'new' then
    perform queue_email('citizen', 'request_status', r.citizen_id, null,
      jsonb_strip_nulls(jsonb_build_object('ref', r.ref, 'status', new.to_status,
        'note', case when new.to_status in ('missing_documents', 'accepted_conditional', 'refused') then new.note end)),
      '/citoyen/demandes/' || r.id);
  end if;
  return new;
end $$;

-- ── 3. تقدّم المطلب للقدّام ─────────────────────────────────────
-- «قيد الدراسة» ولّا «مقبول» برك. يرجّع true كي تبدّلت الحالة.
create or replace function advance_housing_request(p_request uuid, p_to housing_request_status, p_actor uuid, p_notify boolean)
returns boolean
language plpgsql as $$
declare
  r housing_requests;
  v_from int;
  v_to int;
  v_user uuid;
  v_decision boolean;
begin
  v_to := case p_to when 'under_study' then 1 when 'accepted_conditional' then 3 end;
  if v_to is null then
    raise exception 'advance_housing_request: under_study or accepted_conditional only';
  end if;
  select * into r from housing_requests where id = p_request for update;
  if not found or r.deleted_at is not null then
    return false;
  end if;
  -- «مرفوض» و«تسلّم» ما يتحرّكوش؛ «وثائق ناقصة» في نفس درجة «قيد الدراسة»
  v_from := case r.status
    when 'new' then 0
    when 'under_study' then 1
    when 'missing_documents' then 1
    when 'pending_decision' then 2
    when 'accepted_conditional' then 3
    when 'in_progress' then 4
    else 9
  end;
  if v_from >= v_to then
    return false;
  end if;

  v_decision := p_to = 'accepted_conditional';
  perform set_config('labina.status_change', 'on', true);
  update housing_requests
     set status = p_to,
         decided_by = case when v_decision then coalesce(p_actor, decided_by) else decided_by end,
         decided_at = case when v_decision then now() else decided_at end
   where id = p_request;
  perform set_config('labina.status_change', 'off', true);

  insert into application_history (request_id, kind, from_status, to_status, note, created_by)
  values (p_request, 'status', r.status, p_to, null, p_actor);

  if p_notify then
    select c.user_id into v_user from citizens c where c.id = r.citizen_id;
    if v_user is not null then
      insert into notifications (user_id, kind, request_id, payload)
      values (v_user, 'request_status', p_request, jsonb_build_object('ref', r.ref, 'status', p_to));
    end if;
  end if;
  return true;
end $$;

-- ── 4. مشروع تربط بالمطلب ← «قيد الدراسة» ──────────────────────
create or replace function on_request_project_linked() returns trigger
language plpgsql as $$
declare
  v_actor uuid;
begin
  if old.project_id is null and new.project_id is not null and new.status = 'new' and new.deleted_at is null then
    select coalesce(p.created_by, p.technical_lead_id) into v_actor from projects p where p.id = new.project_id;
    perform advance_housing_request(new.id, 'under_study', v_actor, true);
  end if;
  return new;
exception when others then
  raise warning 'on_request_project_linked: %', sqlerrm;
  return new;
end $$;
drop trigger if exists housing_requests_project_trg on housing_requests;
create trigger housing_requests_project_trg after update of project_id on housing_requests
  for each row execute function on_request_project_linked();

-- ── 5. الحريف قبل العرض ← المطلب «مقبول»، والعقد ياخو المبلغ ────
create or replace function on_offer_accepted_advance() returns trigger
language plpgsql as $$
declare
  r housing_requests;
  v_project uuid;
  v_vat numeric;
begin
  if old.status <> 'sent' or new.status <> 'accepted' then
    return new;
  end if;
  select * into r from housing_requests where id = new.request_id;
  if not found or r.deleted_at is not null then
    return new;
  end if;
  perform advance_housing_request(r.id, 'accepted_conditional', new.sent_by, false);

  -- مشروع الديفي اللي تبعث (وإلّا مشروع المطلب)
  select e.project_id, v.vat_rate into v_project, v_vat
    from estimate_versions v join cost_estimates e on e.id = v.estimate_id
   where v.id = new.version_id;
  v_project := coalesce(v_project, r.project_id);
  if v_project is not null and new.amount_ht > 0 then
    update projects
       set contract_amount = new.amount_ht,
           contract_tax_mode = 'HT',
           contract_vat_rate = coalesce(v_vat, contract_vat_rate),
           contract_offer_id = new.id
     where id = v_project
       and contract_amount is null
       and contract_signed_on is null;
  end if;
  return new;
exception when others then
  raise warning 'on_offer_accepted_advance: %', sqlerrm;
  return new;
end $$;
drop trigger if exists client_offers_accepted_advance_trg on client_offers;
create trigger client_offers_accepted_advance_trg after update of status on client_offers
  for each row execute function on_offer_accepted_advance();

-- ── 6. مرّة وحدة: «جديد» وعندو مشروع ← «قيد الدراسة»، بالسكات ───
do $$
declare
  x record;
begin
  perform set_config('labina.quiet', 'on', true);
  for x in
    select r.id, coalesce(p.created_by, p.technical_lead_id) as actor
      from housing_requests r join projects p on p.id = r.project_id
     where r.status = 'new' and r.deleted_at is null
  loop
    perform advance_housing_request(x.id, 'under_study', x.actor, false);
  end loop;
  perform set_config('labina.quiet', 'off', true);
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
