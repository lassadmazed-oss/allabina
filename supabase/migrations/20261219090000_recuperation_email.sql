-- استرجاع كلمة السرّ بالإيميل — صاحب المشروع (23/11/2026): «نسيت كلمة المرور … يا إمّا جيميل ولّا
-- يكلّمو عون من اللَّبنة … يجيه ميل ويكلّمو عون … وإذا ما عندوش ميل نحلّولو الصفحة متاع الميل باش
-- يدخّل الميل متاعو … وإذا تعرّض مشكلة يكلّموه ولّا هو يكلّم عون من اللَّبنة».
--
-- الطلب يحمل الآن:
--   channel        كيفاش اختار: عون يكلّمو (agent) ولّا رمز على الإيميل (email).
--   email          الإيميل اللي كتبو في الطلب. الرمز يمشي وحدو كان للإيميل المسجّل في حسابو؛ إيميل جديد
--                  يستنّى عون يتأكّد منّو بالتليفون ثمّ يبعثلو الرمز بضغطة (وإلّا أيّ واحد يعرف نومرو
--                  حريف يكتب إيميلو هو وياخذ حسابو).
--   code_sent_at · code_sends   وقتاش تبعث آخر رمز بالإيميل، وقدّاش من مرّة: حدّ على الإعادة.
--   agent_asked_at وقتاش تبلّغ الفريق باش يكلّمو (مرّة واحدة لكلّ طلب).
--
-- الأعمدة اختيارية أو بقيمة أصلية: ما سبق من طلبات يبقى كما هو («عون يكلّمو»).

alter table password_reset_requests add column if not exists channel text not null default 'agent' check (channel in ('agent', 'email'));
alter table password_reset_requests
  add column if not exists email text check (email is null or (length(email) <= 254 and email ~ '^[^@[:space:]<>]+@[^@[:space:]<>]+[.][^@[:space:]<>]+$'));
alter table password_reset_requests add column if not exists code_sent_at timestamptz;
alter table password_reset_requests add column if not exists code_sends smallint not null default 0 check (code_sends >= 0);
alter table password_reset_requests add column if not exists agent_asked_at timestamptz;

-- «نحبّ حلّ أسرع» (نفس اليوم): الجهاز المعروف. كي يدخل الحريف لحسابو (ولّا يسجّل)، المتصفّح ياخذ كعكة
-- فيها رمز عشوائي وبصمتو تتسجّل هنا مع ملفّو. حريف بلا إيميل مسجّل، على نفس الجهاز، يكتب إيميلو
-- والرمز يمشيلو توّا بلا ما يستنّى العون؛ من جهاز آخر العون يتأكّد منّو كيما قبل.
-- الرمز نفسو ما يتخزّنش (بصمتو فقط). الجدول مسكّر: ما يقراه كان الخادم.
create table if not exists citizen_devices (
  citizen_id uuid not null references citizens (id) on delete cascade,
  token_hash text not null check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  primary key (citizen_id, token_hash)
);
alter table citizen_devices enable row level security;

-- «إيه، زيدهم» (نفس اليوم): الشركاء والفريق يدخلو بإيميلهم، والرمز يمشيلهم عليه. الرمز يتعلّق
-- إمّا بملفّ حريف (citizen_id، كيما قبل) ولّا بحساب شريك/فريق (user_id) — واحد منهم بالضبط.
alter table account_codes alter column citizen_id drop not null;
alter table account_codes add column if not exists user_id uuid references users (id) on delete cascade;
alter table account_codes drop constraint if exists account_codes_owner_check;
alter table account_codes add constraint account_codes_owner_check check ((citizen_id is null) <> (user_id is null));
create index if not exists account_codes_user_idx on account_codes (user_id, created_at desc) where user_id is not null;

-- إشعار الفريق: حريف يستنّى اتّصال باش يرجّع كلمة سرّه
alter table notifications drop constraint if exists notifications_kind_check;
alter table notifications add constraint notifications_kind_check
  check (kind in (
    'request_status', 'account', 'details_request', 'rfq', 'quote_accepted', 'quote_declined', 'order_sent', 'client_offer',
    'staff.request_new', 'staff.offer_answered', 'staff.complement', 'staff.pro_application', 'staff.ad_request',
    'staff.report_submitted', 'staff.estimate_submitted', 'staff.partner_signup', 'staff.pack_request',
    'partner.lead', 'partner.chosen', 'staff.partner_lead',
    'staff.password_reset'
  ));
