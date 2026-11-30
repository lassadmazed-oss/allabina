-- الحريف يقبل العرض ← المشروع «مقبول» زادة (30/11/2026، سيف: «صلّح المشروع يولّي «مقبول» بعد القبول زادة»).
-- نفس مشغّل 20270216090000 (المطلب «مقبول» + مبلغ العقد)، وزيد: المشروع «قيد الدراسة» ← «مقبول».
-- للقدّام برك: مشروع «جارٍ» ولّا «منتهٍ» ولّا «مؤرشف» يقعد كيما هو.
-- ومرّة وحدة: المشاريع «قيد الدراسة» اللي عندها عرض مقبول ← «مقبول». المطالب اللي في السلّة ما يمسّهم شيء.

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
  if v_project is null then
    return new;
  end if;

  update projects set status = 'accepted' where id = v_project and status = 'study';

  if new.amount_ht > 0 then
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

-- مرّة وحدة: «قيد الدراسة» وعندو عرض مقبول ← «مقبول»
update projects p
   set status = 'accepted'
 where p.status = 'study'
   and exists (
     select 1
       from client_offers o
       join housing_requests r on r.id = o.request_id and r.deleted_at is null
       left join estimate_versions v on v.id = o.version_id
       left join cost_estimates e on e.id = v.estimate_id
      where o.status = 'accepted'
        and coalesce(e.project_id, r.project_id) = p.id
   );

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
