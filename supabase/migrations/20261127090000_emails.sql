-- الإيميل للشركاء — «اعمل الايميل … مهمّ جدّاً: كلّهم نورمالمون عندهم لي ايميل خاطر نتعاملو مع
-- البروفيسيونال … الميل يجيه من اللَّبنة، وبطبيعة احنا نكلّموه زادة» (صاحب المشروع، 19/11/2026).
-- الرسائل القصيرة مؤجَّلة بكلمته: «نزيدو نشوفو حكاية الاس ام اس ومن بعد نشوفو قدّاش تتكلّفنا».
--
-- كلّ رسالة تُكتب هنا قبل أن تُبعث، بنصّها كما سيقرؤه صاحبها. ما لم يُبعث (المزوّد غير مهيّأ،
-- الإيميل موقوف، أو خطأ) يبقى ظاهراً للفريق فيتّصل بالهاتف. ورسالة واحدة لكلّ حدث (dedupe_key).
-- لا دفع ولا رابط خلاص في أيّ رسالة: الخلاص خارج المنصّة.

create table email_outbox (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in (
    'partner.welcome', 'partner.activated', 'pack.requested', 'pack.subscribed',
    'pack.ending', 'pack.ended', 'pack.reminder',
    'team.partner_signup', 'team.pack_request', 'team.test'
  )),
  to_email text not null check (to_email ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'),
  to_name text,
  supplier_id uuid references suppliers (id) on delete set null,
  locale text not null default 'ar' check (locale in ('ar', 'fr')),
  subject text not null check (length(trim(subject)) >= 3),
  body_text text not null,
  body_html text not null,
  -- نفس الحدث لا يُبعث مرّتين: «pack.ending:<شريك>:<تاريخ النهاية>»
  dedupe_key text unique,
  status text not null default 'queued' check (status in ('queued', 'sent', 'failed', 'skipped')),
  provider text,
  provider_id text,
  -- سبب عدم البعث: not_configured · disabled · أو جواب المزوّد
  error text,
  attempts smallint not null default 0,
  created_by uuid references users (id),
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  check ((status = 'sent') = (sent_at is not null))
);
create index email_outbox_created_idx on email_outbox (created_at desc);
create index email_outbox_supplier_idx on email_outbox (supplier_id, created_at desc);
create index email_outbox_retry_idx on email_outbox (created_at) where status = 'failed';
alter table email_outbox enable row level security;

alter table pack_settings
  -- زرّ إيقاف: مطفأً تُسجَّل الرسائل ولا تُبعث
  add column emails_enabled boolean not null default true,
  -- بريد الفريق: تصله تنبيهات التسجيل وطلبات الباكات، وإليه يجيب الشريك (Reply-To)
  add column team_email text check (team_email is null or team_email ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'),
  -- آخر مرّة اشتغل فيها التذكير اليومي: لا يشتغل مرّتين في نصف ساعة
  add column emails_last_run_at timestamptz;

revoke execute on all functions in schema public from public, anon, authenticated;
