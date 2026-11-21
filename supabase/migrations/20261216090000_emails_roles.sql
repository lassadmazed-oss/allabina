-- كلّ دور وإيميلو (صاحب المشروع، 21/11/2026): «Super Admin, Administrateur, Responsable financier … these are
-- the roles i want in the gmail i can send from to clients depend on the case», ثمّ «every role fill its own
-- email»، ثمّ «ok its to the clients from us».
--
-- عمل في Hostinger عشرة عناوين على نفس الصندوق contact@allabina.site (achats, administration, architecte,
-- commercial, direction, finance, ingenieur, interieur, projets, technique). الكلّ يصبّ في نفس الصندوق.
--
-- 1. كلّ دور موظّف عندو إيميلو (يتبدّل من شاشة «الإيميلات»). رئيس الحضيرة ما عندوش عنوان: على projets@.
-- 2. كلّ حالة إيميل يخرج للحريف ولا للشريك، من أنا دور تخرج (يتبدّل من نفس الشاشة).
-- 3. الإيميل اللي يكتبو الفريق بيدّو للحريف ولا للشريك: نوعان جديدان، ومن أنا عنوان خرج يتسجّل في السطر.
-- التنبيهات الداخلية (للفريق) ما تبدّلتش: تقعد على بريد الفريق.

-- ── 1. إيميل كلّ دور ─────────────────────────────────────────
alter table roles add column email text
  check (email is null or (length(email) <= 254 and email ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'));

update roles r set email = v.email
from (values
  ('super_admin',          'direction@allabina.site'),
  ('admin',                'administration@allabina.site'),
  ('resp_financier',       'finance@allabina.site'),
  ('resp_technique',       'technique@allabina.site'),
  ('ingenieur',            'ingenieur@allabina.site'),
  ('resp_achats',          'achats@allabina.site'),
  ('agent_commercial',     'commercial@allabina.site'),
  ('chef_projet',          'projets@allabina.site'),
  ('chef_chantier',        'projets@allabina.site'),
  ('architecte',           'architecte@allabina.site'),
  ('architecte_interieur', 'interieur@allabina.site')
) as v(code, email)
where r.code = v.code and r.kind = 'staff' and r.email is null;

-- ── 2. كلّ حالة، من أنا دور تخرج ─────────────────────────────
create table email_senders (
  topic text primary key check (topic in ('client.offer', 'client.request', 'partner.account', 'partner.packs', 'partner.leads')),
  role_code text references roles (code) on update cascade on delete set null,
  updated_by uuid references users (id),
  updated_at timestamptz not null default now()
);
alter table email_senders enable row level security;

insert into email_senders (topic, role_code) values
  ('client.offer',    'agent_commercial'),   -- عرض الأشغال للحريف
  ('client.request',  'agent_commercial'),   -- متابعة المطلب: حالتو، معلومات ناقصة
  ('partner.account', 'admin'),              -- ترحيب الشريك وتفعيل حسابو
  ('partner.packs',   'resp_financier'),     -- الباكات والفواتير والتذكير
  ('partner.leads',   'agent_commercial')    -- حريف اختار الشريك ولا يحبّ يتّصل بيه
on conflict (topic) do nothing;

-- ── 3. الإيميل المكتوب باليد، ومن أنا عنوان خرج ───────────────
alter table email_outbox
  add column citizen_id uuid references citizens (id) on delete set null,
  add column from_email text,
  add column from_name text;
create index email_outbox_citizen_idx on email_outbox (citizen_id, created_at desc);

alter table email_outbox drop constraint email_outbox_kind_check;
alter table email_outbox add constraint email_outbox_kind_check check (kind in (
  'partner.welcome', 'partner.activated', 'pack.requested', 'pack.subscribed',
  'pack.ending', 'pack.ended', 'pack.reminder',
  'team.partner_signup', 'team.pack_request', 'team.pro_application', 'team.test',
  'notify.team', 'notify.client', 'notify.partner',
  'direct.client', 'direct.partner'
));

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
