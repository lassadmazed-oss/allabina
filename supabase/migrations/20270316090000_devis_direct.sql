-- الديفي مباشرة للشركة (04/12/2026). كلام صاحب المشروع: الحريف يطلب الديفي من الشركة «من غير ما تتدخل
-- اللبنة… مش لازم تكون عندنا حتى تراسابيليتي»؛ الطلبات بلاش للشركات، والمكسب من التنفيذ والباكات.
--
-- 1. إيميل الحريف في الطلب: الشركة تبعثلو الديفي عليه (إجباري في «اطلب ديفي»، الخادم يفحصو).
-- 2. كلّ الشركات كيف المعماريين والبنوك: الاسم والتليفون والإيميل يمشيو للشركة، وفريق اللَّبنة ما يجيه
--    لا جرس لا إيميل (يبطل قرار 21/11/2026 «تليفون الحريف ما يمشيش للمزوّد»). الإدارة تشوف العدد برك.
-- يتعاود بلا ضرر (if not exists / or replace).

alter table partner_leads add column if not exists email text;
alter table partner_leads drop constraint if exists partner_leads_email_check;
alter table partner_leads add constraint partner_leads_email_check
  check (email is null or (length(email) <= 254 and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'));

create or replace function on_partner_lead() returns trigger
language plpgsql as $$
declare
  s suppliers;
  v_chosen boolean := new.request_id is not null;
  v_project jsonb := '{}';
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
  return new;
end $$;

-- الدوال ما تتنفّذش من المفتاح العمومي (tests/guards.test.ts)
revoke execute on all functions in schema public from public, anon, authenticated;
