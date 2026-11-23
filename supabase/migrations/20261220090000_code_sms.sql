-- الدخول بكود SMS — «نطلبو منه اسمه ورقم التليفون … يولّي عندنا معروف … نجّمو نتبعوه من أوّل لحظة»
-- (صاحب المشروع، 23/11/2026). وبعد الرأي: «حتّى أنا نمشي في الـSMS … يخدم على WinSMS … خلّي يجينا
-- باسم المزاد، ومن بعد ناخذو من عندهم الـID متاع اللَّبنة».
--
-- الكود يعوّض كلمة السرّ: الاسم والرقم، يجيه كود، يدخلو، وعندو حساب من أوّل لحظة. كلّ رسالة بالفلوس،
-- فكلّ شيء بإعدادات تكتبها الإدارة: مفتوح أو مسكّر، اسم المرسل، الحدود لكلّ رقم، والسقف اليومي.
-- مسكّر افتراضاً: لا رسالة تخرج قبل ما تفتحها الإدارة (ومتغيّر البيئة SMS_ENABLED معها).

-- ── 1. الولاية ما عادش واجبة عند فتح الملفّ: تُسأل وقت «ابعثلنا» («وين الأرض؟») ──
alter table citizens alter column governorate_code drop not null;

-- ── 2. الإعدادات ──────────────────────────────────────────────
create table if not exists sms_settings (
  id boolean primary key default true check (id),
  -- الإدارة تفتح الإرسال؛ مسكّر = الدخول بكلمة السرّ كما كان
  enabled boolean not null default false,
  -- نطلبو الاسم والرقم قبل ما يخرج التقدير
  gate_estimate boolean not null default false,
  -- اسم المرسل المصادق عليه عند المزوّد: حروف لاتينية وأرقام، حتّى 11
  sender text not null default 'MAZED' check (sender ~ '^[A-Za-z0-9 ]{3,11}$'),
  code_ttl_minutes smallint not null default 10 check (code_ttl_minutes between 2 and 60),
  -- الحدود: لكلّ رقم في الساعة وفي النهار، لكلّ عنوان شبكة في الساعة، وللموقع الكلّ في النهار
  per_phone_hour smallint not null default 3 check (per_phone_hour between 1 and 20),
  per_phone_day smallint not null default 6 check (per_phone_day between 1 and 50),
  per_ip_hour smallint not null default 10 check (per_ip_hour between 1 and 200),
  daily_cap int not null default 100 check (daily_cap between 0 and 100000),
  updated_by uuid references users (id),
  updated_at timestamptz not null default now()
);
insert into sms_settings (id) values (true) on conflict (id) do nothing;
alter table sms_settings enable row level security;

-- ── 3. الأكواد: بصمة الكود وحدها، أجل قصير، مرّة واحدة، وخمس محاولات ──
create table if not exists phone_codes (
  id uuid primary key default gen_random_uuid(),
  phone text not null check (phone ~ '^[0-9]{8}$'),
  -- ما كتبه قبل التثبّت: يدخل ملفّه إن كان رقمه جديداً
  full_name text check (full_name is null or length(trim(full_name)) between 2 and 120),
  email text,
  code_hash text not null,
  attempts smallint not null default 0,
  expires_at timestamptz not null,
  used_at timestamptz,
  -- بصمة عنوان الشبكة (لا العنوان نفسه): للحدّ من من يطلب أكواداً لأرقام الناس
  ip_hash text,
  -- الوجهة بعد التثبّت: تُفحص عند الاستعمال (وجهة حريف من الموقع وحدها)
  next text check (next is null or length(next) <= 600),
  locale text not null default 'ar' check (locale in ('ar', 'fr')),
  created_at timestamptz not null default now()
);
create index if not exists phone_codes_phone_idx on phone_codes (phone, created_at desc);
create index if not exists phone_codes_ip_idx on phone_codes (ip_hash, created_at desc);
alter table phone_codes enable row level security;

-- ── 4. سجلّ الرسائل: كم خرج، لمن، وبأيّ نتيجة — لمتابعة الكلفة ──
create table if not exists sms_log (
  id bigint generated always as identity primary key,
  phone text not null check (phone ~ '^[0-9]{8}$'),
  template text not null check (template in ('code')),
  segments smallint not null default 1,
  -- sent: خرجت · failed: المزوّد رفض أو ما جاوبش · dev: جهاز التطوير (ما خرج شيء)
  status text not null check (status in ('sent', 'failed', 'dev')),
  sender text,
  provider_ref text,
  error text,
  created_at timestamptz not null default now()
);
create index if not exists sms_log_created_idx on sms_log (created_at desc);
alter table sms_log enable row level security;

-- ── 5. الفريق يعرف بيه من أوّل لحظة: حريف فتح ملفّه بنفسه ──
-- القائمة كلّها تُعاد كتابتها مع كلّ نوع جديد. 'staff.password_reset' نوع ترحيل «استرجاع كلمة السرّ»
-- (فرع آخر، رقمه قبل هذا): مكتوب هنا كذلك حتّى لا يرفض هذا الترحيل ما كتبه ذاك، أيّاً كان ترتيب التطبيق.
alter table notifications drop constraint if exists notifications_kind_check;
alter table notifications add constraint notifications_kind_check
  check (kind in (
    'request_status', 'account', 'details_request', 'rfq', 'quote_accepted', 'quote_declined', 'order_sent', 'client_offer',
    'staff.request_new', 'staff.offer_answered', 'staff.complement', 'staff.pro_application', 'staff.ad_request',
    'staff.report_submitted', 'staff.estimate_submitted', 'staff.partner_signup', 'staff.pack_request',
    'partner.lead', 'partner.chosen', 'staff.partner_lead',
    'staff.password_reset', 'staff.citizen_new'
  ));

create or replace function on_citizen_self_registered() returns trigger
language plpgsql as $$
begin
  -- ملفّ فتحه صاحبه (حسابه هو من كتبه)؛ ما تفتحه الإدارة لا يُبلَّغ عنه
  if new.user_id is null or new.created_by is distinct from new.user_id then
    return new;
  end if;
  perform notify_staff('citizens.manage', 'staff.citizen_new', jsonb_build_object('ref', new.ref, 'name', new.full_name), '/admin/citoyens/' || new.id);
  return new;
end $$;
drop trigger if exists citizens_self_registered_trg on citizens;
create trigger citizens_self_registered_trg after insert on citizens
  for each row execute function on_citizen_self_registered();

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
