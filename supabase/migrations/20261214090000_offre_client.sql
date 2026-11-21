-- مسار الحريف — عرض الأشغال في حساب الحريف (صاحب المشروع، 21/11/2026: «كمّل الشطر الأوّل:
-- العرض في حساب الحريف»).
--
-- الخطوة الخامسة من «كيفاش تمشي الحكاية»: «ندرسو ونعطيوك عرض واضح … قبل التعاقد».
-- 1. العرض = إصدارٌ مصادَق عليه من ديفي مشروع المطلب. الإصدار المصادَق عليه متجمّد، فما يراه
--    الحريف هو ما صادق عليه الفريق، سطراً بسطر. والمجموع يُحفظ مع العرض يوم الإرسال.
-- 2. يبعثه من له صلاحية القرار في المطالب (citizens.decide — «القرار ديما للإدارة»).
-- 3. الحريف يقبل، أو يبعث ملاحظاته (والملاحظة واجبة). القبول ليس العقد: الفريق يتّصل به للعقد.
-- 4. عرضٌ مفتوح واحد لكلّ مطلب: عرضٌ جديد يعوّض المفتوح. والسحب ممكن ما دام الحريف لم يجب.
-- 5. لا شيء يُمحى، ولا تبديل إلّا من الدوالّ؛ كلّ خطوة سطرٌ في تاريخ المطلب، والحريف يُبلَّغ في حسابه.

create type client_offer_status as enum ('sent', 'accepted', 'declined', 'replaced', 'withdrawn');
create sequence client_offer_ref_seq;

create table client_offers (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default 'OFT-' || lpad(nextval('client_offer_ref_seq')::text, 5, '0'),
  request_id uuid not null references housing_requests (id) on delete restrict,
  version_id uuid not null references estimate_versions (id) on delete restrict,
  status client_offer_status not null default 'sent',
  -- المجموع دون أداءات يوم الإرسال (من مجموع الإصدار المجمَّد) — «ديما أورتاكس في الدوفيات»
  amount_ht numeric(16, 3) not null check (amount_ht >= 0),
  -- اختياري: يكتبه الفريق إن أراد، ولا تاريخ يُفرض
  valid_until date,
  message text check (message is null or length(message) <= 1000),
  sent_by uuid references users (id),
  sent_at timestamptz not null default now(),
  responded_by uuid references users (id),
  responded_at timestamptz,
  response_note text check (response_note is null or length(response_note) <= 1000),
  closed_by uuid references users (id),
  closed_at timestamptz
);
create index client_offers_request_idx on client_offers (request_id, sent_at desc);
create index client_offers_version_idx on client_offers (version_id);
-- عرضٌ ينتظر الجواب واحدٌ لكلّ مطلب
create unique index client_offers_one_open on client_offers (request_id) where status = 'sent';

-- لا محو، ولا تبديل إلّا من الدوالّ أسفله
create function client_offers_guard() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'client_offers: no delete — offers are kept';
  end if;
  if coalesce(current_setting('labina.offer_change', true), '') <> 'on' then
    raise exception 'client_offers: changes go through the offer functions';
  end if;
  if old.status <> 'sent' then
    raise exception 'client_offers: this offer is closed';
  end if;
  if (to_jsonb(new) - 'status' - 'responded_by' - 'responded_at' - 'response_note' - 'closed_by' - 'closed_at')
     is distinct from (to_jsonb(old) - 'status' - 'responded_by' - 'responded_at' - 'response_note' - 'closed_by' - 'closed_at') then
    raise exception 'client_offers: an offer is frozen once sent';
  end if;
  return new;
end $$;
create trigger client_offers_guard_trg before update or delete on client_offers
  for each row execute function client_offers_guard();

-- ── تاريخ المطلب والإشعارات: أنواع العرض ─────────────────────
alter table application_history drop constraint application_history_kind_check;
alter table application_history add constraint application_history_kind_check
  check (kind in (
    'status', 'note', 'contact', 'document', 'details_request', 'details_submitted',
    'offer_sent', 'offer_accepted', 'offer_declined', 'offer_withdrawn'
  ));

alter table notifications drop constraint notifications_kind_check;
alter table notifications add constraint notifications_kind_check
  check (kind in ('request_status', 'account', 'details_request', 'rfq', 'quote_accepted', 'quote_declined', 'order_sent', 'client_offer'));

-- ── إرسال العرض ──────────────────────────────────────────────
create function send_client_offer(
  p_request uuid, p_version uuid, p_valid_until date, p_message text, p_actor uuid
) returns uuid
language plpgsql as $$
declare
  r housing_requests;
  v estimate_versions;
  v_project uuid;
  v_id uuid;
  v_ref text;
  v_user uuid;
begin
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

  perform set_config('labina.offer_change', 'on', true);
  -- العرض المفتوح السابق يعوّضه هذا
  update client_offers
     set status = 'replaced', closed_by = p_actor, closed_at = now()
   where request_id = p_request and status = 'sent';

  insert into client_offers (request_id, version_id, amount_ht, valid_until, message, sent_by)
  values (
    p_request, p_version,
    case when v.tax_mode = 'HT' then v.total else round(v.total * 100 / (100 + v.vat_rate), 3) end,
    p_valid_until, nullif(trim(coalesce(p_message, '')), ''), p_actor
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

-- ── جواب الحريف: يقبل، أو يبعث ملاحظاته ─────────────────────
create function respond_client_offer(
  p_offer uuid, p_citizen uuid, p_accept boolean, p_note text, p_actor uuid
) returns void
language plpgsql as $$
declare
  o client_offers;
  r housing_requests;
  v_note text := nullif(trim(coalesce(p_note, '')), '');
begin
  select * into o from client_offers where id = p_offer for update;
  if not found then
    raise exception 'offer not found';
  end if;
  select * into r from housing_requests where id = o.request_id;
  -- عرض حريف آخر «غير موجود»
  if r.citizen_id is distinct from p_citizen then
    raise exception 'offer not found';
  end if;
  if o.status <> 'sent' then
    raise exception 'offer is closed';
  end if;
  if o.valid_until is not null and o.valid_until < current_date then
    raise exception 'offer has expired';
  end if;
  -- الإصدار أُرشف بعد الإرسال: العرض لم يعد قائماً
  if not exists (select 1 from estimate_versions where id = o.version_id and status = 'validated') then
    raise exception 'offer is no longer valid';
  end if;
  if not p_accept and (v_note is null or length(v_note) < 3) then
    raise exception 'a note is needed';
  end if;

  perform set_config('labina.offer_change', 'on', true);
  update client_offers
     set status = case when p_accept then 'accepted'::client_offer_status else 'declined'::client_offer_status end,
         responded_by = p_actor, responded_at = now(), response_note = v_note
   where id = p_offer;
  perform set_config('labina.offer_change', 'off', true);

  insert into application_history (request_id, kind, note, created_by)
  values (o.request_id, case when p_accept then 'offer_accepted' else 'offer_declined' end, o.ref, p_actor);
end $$;

-- ── سحب عرض لم يجب عنه الحريف (بُعث غلطاً) ───────────────────
create function withdraw_client_offer(p_offer uuid, p_actor uuid) returns void
language plpgsql as $$
declare
  o client_offers;
begin
  select * into o from client_offers where id = p_offer for update;
  if not found then
    raise exception 'offer not found';
  end if;
  if o.status <> 'sent' then
    raise exception 'offer is closed';
  end if;

  perform set_config('labina.offer_change', 'on', true);
  update client_offers set status = 'withdrawn', closed_by = p_actor, closed_at = now() where id = p_offer;
  perform set_config('labina.offer_change', 'off', true);

  insert into application_history (request_id, kind, note, created_by)
  values (o.request_id, 'offer_withdrawn', o.ref, p_actor);
end $$;

alter table client_offers enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
