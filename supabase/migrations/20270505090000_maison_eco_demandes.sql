-- «المنزل الاقتصادي السريع» requests reach the team (Saif 15/12/2026: publish the page and put it on the landing page;
-- he picked «نوصّل الطلب ومن بعد ننشر»). Until now the page's «ابعث» kept the request on the visitor's phone only
-- (components/maison-eco/ui/memory.ts): nothing reached us.
--
-- Now the request is a row of «طلبات الاستشارة» (consultation_requests, the team already works that inbox:
-- /admin/consultations, new → called → closed, never deleted), marked source = 'maison_eco', with the house the
-- visitor chose (design, size, payment plan, pool, total HT as the server recomputed it) and its ME-YYMM-XXXX reference.
-- The team gets the same bell as a consultation (its sentence says «المنزل الاقتصادي السريع», lib/notifications.ts)
-- and an e-mail to the team address with the name, phone and house. Nothing is sent to the visitor (no SMS, no e-mail).
-- Only adds: no row changes, nothing deleted. Safe to run again.

alter table consultation_requests add column if not exists source text not null default 'simulator';
do $$ begin
  alter table consultation_requests add constraint consultation_requests_source_check check (source in ('simulator', 'maison_eco'));
exception when duplicate_object then null; end $$;

-- the calculator's two questions stay required for the calculator; the house page does not ask them
alter table consultation_requests alter column project_stage drop not null;
alter table consultation_requests alter column start_when drop not null;
do $$ begin
  alter table consultation_requests add constraint consultation_requests_simulator_answers_check
    check (source <> 'simulator' or (project_stage is not null and start_when is not null));
exception when duplicate_object then null; end $$;

-- the house as the server computed it: design, names, size, plan, pool, total, the link that reopens it
alter table consultation_requests add column if not exists house jsonb check (house is null or jsonb_typeof(house) = 'object');
alter table consultation_requests add column if not exists ref text;
do $$ begin
  alter table consultation_requests add constraint consultation_requests_ref_key unique (ref);
exception when duplicate_object or duplicate_table then null; end $$;
do $$ begin
  alter table consultation_requests add constraint consultation_requests_maison_eco_check
    check (source <> 'maison_eco' or (house is not null and ref is not null));
exception when duplicate_object then null; end $$;

-- the bell as before (+ the source, so its sentence can say which page); for the house page also an e-mail to the team
create or replace function on_consultation_request() returns trigger
language plpgsql as $$
begin
  -- each alert on its own: one failing never breaks the request, nor the other alert
  begin
    perform notify_staff('citizens.requests', 'staff.consultation', jsonb_build_object('name', new.full_name, 'source', new.source),
      '/admin/consultations/' || new.id);
  exception when others then null;
  end;
  if new.source = 'maison_eco' then
    begin
      perform queue_email('team', 'maison_eco', null, null,
        jsonb_strip_nulls(jsonb_build_object('name', new.full_name, 'phone', new.phone, 'ref', new.ref, 'locale', new.locale) || coalesce(new.house, '{}')),
        '/admin/consultations/' || new.id);
    exception when others then null;
    end;
  end if;
  return new;
end $$;

-- functions never run from the public key (tests/guards.test.ts)
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
