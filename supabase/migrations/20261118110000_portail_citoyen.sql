-- ============================================================
-- المرحلة 4 — بوّابة المواطن (الشطر 1)
-- الحساب بكلمة سرّ · استرجاعها بلا SMS · المحاكي · الإشعارات
-- كرّاس الشروط V1 — §2.1 · §6 · §9 · §11.5
-- ============================================================
-- قرار صاحب المشروع (17/11/2026): المواطن يدخل برقم هاتفه وكلمة سرّ؛ لا رمز
-- SMS ولا كلفة على كلّ رسالة. ومن نسي كلمته يطلب استرجاعها، فيتثبّت منه عون
-- بالهاتف ويعطيه رمزاً مؤقّتاً يختار به كلمة جديدة.
--
-- 1. الرمز لا يُخزَّن: يُخزَّن بصمته فقط، وله أجل وعدد محاولات.
-- 2. إعدادات المحاكي تُدار من اللوحة ولا تُنشر إلّا بقرار: لا رقم تجربة يصل مواطناً.
-- 3. الإشعار يُكتب مع تبديل الحالة في نفس العملية.
-- ============================================================

-- ── رموز التفعيل والاسترجاع ─────────────────────────────────
-- يولّدها عون بعد التثبّت من صاحب الرقم. «activation»: ملفّ فتحته الإدارة
-- ولم يكن له حساب. «reset»: كلمة سرّ منسيّة.
create table account_codes (
  id uuid primary key default gen_random_uuid(),
  citizen_id uuid not null references citizens (id) on delete cascade,
  purpose text not null check (purpose in ('activation', 'reset')),
  code_hash text not null,
  expires_at timestamptz not null,
  attempts smallint not null default 0 check (attempts >= 0),
  used_at timestamptz,
  created_by uuid references users (id),
  created_at timestamptz not null default now()
);
create index account_codes_citizen_idx on account_codes (citizen_id, created_at desc);

-- طلبات الاسترجاع: ما يكتبه المواطن في «نسيت كلمة السرّ». citizen_id فارغ
-- حين لا ملفّ بهذا الرقم — والصفحة تجيب نفس الجواب في الحالتين.
create table password_reset_requests (
  id uuid primary key default gen_random_uuid(),
  phone text not null check (phone ~ '^[0-9]{8}$'),
  citizen_id uuid references citizens (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'handled')),
  created_at timestamptz not null default now(),
  handled_by uuid references users (id),
  handled_at timestamptz
);
create index password_reset_requests_pending_idx on password_reset_requests (created_at) where status = 'pending';

-- ── المحاكي (§6): إعداداته كلّها أرقام تُدار من اللوحة ──────
create table simulator_settings (
  -- سطر واحد
  id boolean primary key default true check (id),
  -- لا نتيجة تُعرض للمواطن قبل النشر
  published boolean not null default false,
  -- المصاريف التكميلية: نسبة من (الأشغال الكبرى + الثانوية + التشطيبات + اليد العاملة)
  extras_rate numeric(5, 2) not null default 0 check (extras_rate between 0 and 100),
  -- زيادة الأشغال الكبرى عن كلّ طابق فوق الأرضي
  floor_extra_rate numeric(5, 2) not null default 0 check (floor_extra_rate between 0 and 100),
  -- هامش التقدير: النتيجة تُعرض «بين … و…»
  margin_rate numeric(5, 2) not null default 10 check (margin_rate between 0 and 50),
  updated_by uuid references users (id),
  updated_at timestamptz not null default now()
);

-- كلفة المتر المربّع بالأداء، لكلّ مستوى تشطيب (§6.2 — الخطوة 3 والنتيجة)
create table simulator_rates (
  finishing_level_code text primary key references finishing_levels (code),
  gros_oeuvre_m2 numeric(14, 3) not null default 0 check (gros_oeuvre_m2 >= 0),
  second_oeuvre_m2 numeric(14, 3) not null default 0 check (second_oeuvre_m2 >= 0),
  finitions_m2 numeric(14, 3) not null default 0 check (finitions_m2 >= 0),
  labor_m2 numeric(14, 3) not null default 0 check (labor_m2 >= 0),
  updated_by uuid references users (id),
  updated_at timestamptz not null default now()
);

-- معامل نوع السكن (§6.2 — الخطوة 1)
create table simulator_type_factors (
  housing_type text primary key check (housing_type in ('maison', 'appartement', 'autre')),
  factor numeric(6, 3) not null default 1 check (factor > 0 and factor <= 5)
);

-- الخيارات (§6.2 — الخطوة 4): غرف، حمّامات، مطبخ، عزل، نجارة، تجهيزات
create table simulator_options (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name_ar text not null check (length(trim(name_ar)) >= 2),
  name_fr text not null check (length(trim(name_fr)) >= 2),
  -- عدد يكتبه المواطن، أو خانة يعلّمها
  input text not null check (input in ('count', 'toggle')),
  -- للعدد: مبلغ عن كلّ وحدة فوق المتضمَّنة. للخانة: مبلغ عن المتر المربّع أو مبلغ ثابت
  mode text not null check (mode in ('per_unit', 'per_m2', 'fixed')),
  bucket text not null check (bucket in ('gros_oeuvre', 'second_oeuvre', 'finitions', 'extras')),
  amount numeric(14, 3) not null default 0 check (amount >= 0),
  -- وحدات متضمَّنة في كلفة المتر (غرفتان، حمّام واحد…)
  included smallint not null default 0 check (included >= 0),
  max_count smallint not null default 10 check (max_count between 1 and 50),
  sort int not null default 0,
  is_active boolean not null default true,
  check ((input = 'count') = (mode = 'per_unit'))
);

-- ── المحاكاة المحفوظة ───────────────────────────────────────
-- المدخلات والنتيجة كما حُسبت يومها: إعدادات تتبدّل غداً لا تبدّل محاكاة الأمس.
create table housing_simulations (
  id uuid primary key default gen_random_uuid(),
  citizen_id uuid not null references citizens (id) on delete cascade,
  housing_type text not null check (housing_type in ('maison', 'appartement', 'autre')),
  area_m2 numeric(10, 2) not null check (area_m2 > 0),
  floors smallint not null check (floors between 1 and 10),
  finishing_level_code text not null references finishing_levels (code),
  options jsonb not null default '{}',
  result jsonb not null,
  total numeric(16, 3) not null check (total >= 0),
  created_at timestamptz not null default now()
);
create index housing_simulations_citizen_idx on housing_simulations (citizen_id, created_at desc);
create trigger housing_simulations_guard_trg before update on housing_simulations
  for each row execute function append_only_guard();

alter table housing_requests add column simulation_id uuid references housing_simulations (id) on delete set null;

-- ── الإشعارات (§9 «Notifications») — داخل المنصّة ───────────
create table notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references users (id) on delete cascade,
  kind text not null check (kind in ('request_status', 'account')),
  request_id uuid references housing_requests (id) on delete cascade,
  -- ما يلزم لكتابة الجملة بلغة القارئ: المرجع، الحالة الجديدة
  payload jsonb not null default '{}',
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on notifications (user_id, created_at desc);

-- ── تبديل حالة مطلب: والإشعار معه ───────────────────────────
create or replace function set_housing_request_status(
  p_request uuid, p_to housing_request_status, p_actor uuid, p_note text, p_project uuid default null
) returns void
language plpgsql as $$
declare
  r housing_requests;
  v_decision boolean;
  v_user uuid;
begin
  select * into r from housing_requests where id = p_request for update;
  if not found then
    raise exception 'request not found';
  end if;

  if not (
       (r.status = 'new' and p_to = 'under_study')
    or (r.status = 'under_study' and p_to in ('missing_documents', 'pending_decision'))
    or (r.status = 'missing_documents' and p_to = 'under_study')
    or (r.status = 'pending_decision' and p_to in ('under_study', 'accepted_conditional', 'refused'))
    or (r.status = 'accepted_conditional' and p_to = 'in_progress')
    or (r.status = 'in_progress' and p_to = 'completed')
  ) then
    raise exception 'transition not allowed: % -> %', r.status, p_to;
  end if;

  v_decision := p_to in ('accepted_conditional', 'refused');
  if (v_decision or p_to = 'missing_documents') and (p_note is null or length(trim(p_note)) < 3) then
    raise exception 'this status needs a note';
  end if;

  perform set_config('labina.status_change', 'on', true);
  update housing_requests
     set status = p_to,
         decided_by = case when v_decision then p_actor else decided_by end,
         decided_at = case when v_decision then now() else decided_at end,
         decision_note = case when v_decision then trim(p_note) else decision_note end,
         project_id = case when p_to = 'in_progress' and p_project is not null then p_project else project_id end
   where id = p_request;
  perform set_config('labina.status_change', 'off', true);

  insert into application_history (request_id, kind, from_status, to_status, note, created_by)
  values (p_request, 'status', r.status, p_to, nullif(trim(coalesce(p_note, '')), ''), p_actor);

  -- المواطن صاحب الحساب يُبلَّغ: المرجع والحالة فقط، والتفاصيل في صفحة مطلبه
  select c.user_id into v_user from citizens c where c.id = r.citizen_id;
  if v_user is not null then
    insert into notifications (user_id, kind, request_id, payload)
    values (v_user, 'request_status', p_request, jsonb_build_object('ref', r.ref, 'status', p_to));
  end if;
end $$;

-- ── البيانات المرجعية: الهيكل بلا أرقام، وغير منشور ─────────
insert into simulator_settings (id) values (true) on conflict (id) do nothing;

insert into simulator_rates (finishing_level_code)
select code from finishing_levels
on conflict (finishing_level_code) do nothing;

insert into simulator_type_factors (housing_type, factor) values
  ('maison', 1), ('appartement', 1), ('autre', 1)
on conflict (housing_type) do nothing;

insert into simulator_options (code, name_ar, name_fr, input, mode, bucket, included, max_count, sort) values
  ('chambres',     'عدد الغرف',              'Nombre de chambres',        'count',  'per_unit', 'finitions',     2, 10, 10),
  ('salles-bain',  'عدد بيوت الاستحمام',     'Nombre de salles de bain',  'count',  'per_unit', 'second_oeuvre', 1, 6,  20),
  ('cuisine',      'مطبخ مجهَّز',             'Cuisine équipée',           'toggle', 'fixed',    'finitions',     0, 1,  30),
  ('isolation',    'عزل حراري',              'Isolation thermique',       'toggle', 'per_m2',   'second_oeuvre', 0, 1,  40),
  ('menuiserie',   'نجارة ألمنيوم',          'Menuiserie aluminium',      'toggle', 'per_m2',   'second_oeuvre', 0, 1,  50),
  ('chauffe-eau',  'سخّان ماء شمسي',         'Chauffe-eau solaire',       'toggle', 'fixed',    'extras',        0, 1,  60),
  ('climatisation','تكييف',                  'Climatisation',             'toggle', 'fixed',    'extras',        0, 1,  70)
on conflict (code) do nothing;

-- ── مغلق على المفتاح العمومي، مفتوح للخادم ──────────────────
alter table account_codes enable row level security;
alter table password_reset_requests enable row level security;
alter table simulator_settings enable row level security;
alter table simulator_rates enable row level security;
alter table simulator_type_factors enable row level security;
alter table simulator_options enable row level security;
alter table housing_simulations enable row level security;
alter table notifications enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
