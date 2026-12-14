-- Messages to a company that cannot receive them (Saif 14/12/2026: «اي صلّح الميساجات للشركات»).
--
-- Since «الديفي مباشرة للشركة» (20270316090000) a visitor's message goes to the company only: a bell in its space
-- and an e-mail with the details. A company with no e-mail (the 22 «مثال» suppliers, and real companies that never
-- wrote one) gets no e-mail, and the team is not told: three messages were lost on live (07/12 ×2, 11/12).
--
-- Now: the company gets the same as before. When it has no e-mail (the same rule as the e-mail queue,
-- lib/notify-emails.ts: suppliers.email, else its account's e-mail, and it must look like an address), the team also
-- gets a bell (suppliers.manage) and an e-mail with the client's name, phone, e-mail and message, so someone calls.
-- A company with an e-mail: nothing changes, the team gets nothing (the owner's rule of 20270316090000).
-- Safe to run again (create or replace).

create or replace function on_partner_lead() returns trigger
language plpgsql as $$
declare
  s suppliers;
  v_chosen boolean := new.request_id is not null;
  v_project jsonb := '{}';
  v_mail text;
begin
  select * into s from suppliers where id = new.supplier_id;
  if v_chosen then
    select jsonb_strip_nulls(jsonb_build_object('work_kind', r.work_kind, 'housing_type', r.housing_type, 'governorate', r.governorate_code,
      'city', r.city, 'area', r.desired_area_m2, 'floors', r.floors, 'has_plan', r.has_plan))
      into v_project from housing_requests r where r.id = new.request_id;
  end if;
  if s.user_id is not null then
    insert into notifications (user_id, kind, payload, link)
    values (s.user_id, case when v_chosen then 'partner.chosen' else 'partner.lead' end,
            jsonb_build_object('name', new.full_name), '/fournisseur/contacts');
  end if;
  -- كلّ التفاصيل للشركة (قاعدتو: الملخّص الكامل للّي يوصلو الإيميل)
  perform queue_email('partner', case when v_chosen then 'chosen' else 'lead' end, null, new.supplier_id,
    jsonb_strip_nulls(jsonb_build_object('name', new.full_name, 'phone', new.phone, 'email', new.email,
      'message', left(new.message, 1000)) || coalesce(v_project, '{}')),
    '/fournisseur/contacts');

  -- the address the e-mail queue would use: the company's e-mail, else its account's (s.email ?? user.email)
  v_mail := s.email;
  if v_mail is null and s.user_id is not null then
    select u.email into v_mail from users u where u.id = s.user_id;
  end if;
  -- no address: the message reaches no inbox, so the team calls the client
  if v_mail is null or btrim(v_mail) !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    perform notify_staff('suppliers.manage', 'staff.partner_lead', jsonb_build_object('name', new.full_name, 'company', s.company_name),
      '/admin/fournisseurs/' || s.id);
    perform queue_email('team', 'partner_lead', null, null,
      jsonb_strip_nulls(jsonb_build_object('name', new.full_name, 'phone', new.phone, 'email', new.email, 'company', s.company_name,
        'message', left(new.message, 1000))),
      '/admin/fournisseurs/' || s.id);
  end if;
  return new;
end $$;

-- functions never run from the public key (tests/guards.test.ts)
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
