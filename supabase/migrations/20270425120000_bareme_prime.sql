-- «قواعد البريم» — بريم المردودية للفريق كامل، كلّها تتبدّل من الإدارة (11/12/2026، Saif على محاكي «الملحق ب»:
-- «زيد حسّنوا … عطينا حاجة بروبورسيون مزيانة للإيكيب كاملة … محفّزة»، ثمّ «ابنيها بالنسب هذي … كل شيء نخليه
-- بارامترابل من الادمين. نجموا نبدلوا القواعد ونجموا نزيدوا ونجموا ننقصوا»).
--
-- القطعة الأولى: القواعد والإعدادات والمحاكي برك. ما ثمّاش حتّى حركة نقاط ولا كشف ولا صرف (القطع الجاية).
-- قاعدة = شكون ياخذ (دور، ولّا «صندوق الفريق»)، من أيّ فلوس (المنصّة العام الأوّل، التجديد، عقود البناء)
-- بنسبة من القبض HT وشرائح الثلاثي، ولّا مبلغ قارّ على كلّ وحدة نشاط مثبّتة. «ننحّيوها» = تتسكّر (active = false)
-- وتقعد في التاريخ، والإدارة ترجّعها كي تحبّ.
--
-- الوحدات: المبالغ بالمليم (bigint)، والنسب بجزء من عشرة آلاف (1200 = 12 %، 40 = 0,4 %).
-- الحقوق: staff.read يطّلع، staff.manage يبدّل (موجودين من 20270416113700_fariq_malaf.sql).

-- ── 1. القواعد ─────────────────────────────────────────────────
create table if not exists prime_rules (
  id uuid primary key default gen_random_uuid(),
  -- من أيّ فلوس: فلوس المنصّة في العام الأوّل (الباكات، الإشهار، البطاقة)، تجديدها، عقود البناء، ولّا وحدة نشاط
  source text not null check (source in ('platform_new', 'platform_renewal', 'construction', 'activity')),
  -- شكون ياخذ: دور (role_ar) ولّا صندوق الفريق
  to_jar boolean not null default false,
  role_ar text check (role_ar is null or length(trim(role_ar)) between 2 and 80),
  role_fr text check (role_fr is null or length(role_fr) <= 80),
  -- وحدة النشاط («زيارة مؤهّلة»): للقواعد activity برك
  unit_ar text check (unit_ar is null or length(trim(unit_ar)) between 2 and 120),
  unit_fr text check (unit_fr is null or length(unit_fr) <= 120),
  -- الشرط بالكلام («للّي جاب الشركة»، «مع كلّ مرحلة تتقبل»)
  note_ar text check (note_ar is null or length(note_ar) <= 300),
  note_fr text check (note_fr is null or length(note_fr) <= 300),
  -- النسبة من القبض HT (القواعد اللي موش activity)
  rate_bp integer check (rate_bp is null or rate_bp between 1 and 10000),
  -- الشرائح فوق النسبة الأولى، على مجموع الثلاثي متاع الواحد: [{"from": مليمات, "rate": نسبة}, …]
  tiers jsonb not null default '[]'::jsonb check (jsonb_typeof(tiers) = 'array' and jsonb_array_length(tiers) <= 6),
  -- المبلغ على كلّ وحدة (activity)
  amount_millimes bigint check (amount_millimes is null or amount_millimes between 1 and 100000000),
  active boolean not null default true,
  sort integer not null default 0,
  created_by uuid references users (id),
  updated_by uuid references users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- النشاط بمبلغ، والباقي بنسبة
  check ((source = 'activity') = (amount_millimes is not null)),
  check ((source = 'activity') = (rate_bp is null)),
  check ((source = 'activity') = (unit_ar is not null)),
  -- الصندوق ياخذ من الفلوس برك، والدور لازم كي موش للصندوق
  check (not (to_jar and source = 'activity')),
  check (to_jar or role_ar is not null),
  check (not to_jar or role_ar is null),
  -- الشرائح للأدوار برك
  check (not to_jar or jsonb_array_length(tiers) = 0)
);
create index if not exists prime_rules_active_idx on prime_rules (active, source, sort);
drop trigger if exists prime_rules_updated on prime_rules;
create trigger prime_rules_updated before update on prime_rules
  for each row execute function set_updated_at();
alter table prime_rules enable row level security;

-- ── 2. الإعدادات (سطر واحد) ────────────────────────────────────
create table if not exists prime_settings (
  id boolean primary key default true check (id),
  -- الربح الخام التقديري، باش المحاكي يحسب قدّاش ياخذ الفريق من الربح
  margin_platform_bp integer not null default 9000 check (margin_platform_bp between 1 and 10000),
  margin_construction_bp integer not null default 1500 check (margin_construction_bp between 1 and 10000),
  -- السقف اللي يولّي فيه المحاكي أحمر: البريم الكلّ (بلا الأعباء) من الربح الخام. 20 % موش 15: الباكات وحدها تاخذ
  -- بين 19 و26 % من ربحها بالنسب هذي، ومع عقود البناء ينزل لقريب 14 %
  ceiling_bp integer not null default 2000 check (ceiling_bp between 1 and 10000),
  -- أعباء الأعراف على البريم (CNSS) — رقم يثبّتو المحاسب
  charges_bp integer not null default 1657 check (charges_bp between 0 and 5000),
  -- هدف الفريق في الثلاثي (مجموع القبض HT): كي يوصلو، الصندوق يتقسم؛ وإلّا يتزاد للثلاثي الجاي
  jar_goal_millimes bigint not null default 100000000 check (jar_goal_millimes between 0 and 100000000000),
  -- كيفاش يتقسم الصندوق: بأيّام الحضور ولّا بالتساوي
  jar_split text not null default 'days' check (jar_split in ('days', 'equal')),
  updated_by uuid references users (id),
  updated_at timestamptz not null default now()
);
drop trigger if exists prime_settings_updated on prime_settings;
create trigger prime_settings_updated before update on prime_settings
  for each row execute function set_updated_at();
alter table prime_settings enable row level security;
insert into prime_settings (id) values (true) on conflict (id) do nothing;

-- ── 3. النسب اللي قبلها Saif (11/12/2026)، كأوّل نسخة ─────────
-- فلوس المنصّة، العام الأوّل: 12 % ثمّ 15 % فوق 3 000 د.ت ثمّ 18 % فوق 9 000 في الثلاثي، و5 % للصندوق.
-- التجديد: 5 % للّي يتبّع الشركة، و5 % للصندوق. عقود البناء: 1,5 % (رئيس المشروع 0,5، الكوميرسيال 0,4،
-- المكتب الفنّي 0,3، الصندوق 0,3). النشاط: زيارة 1 د.ت، قصّة نجاح 20، رابور أسبوعي 5، دراسة 25، معقّدة 50.
insert into prime_rules (source, to_jar, role_ar, role_fr, unit_ar, unit_fr, note_ar, note_fr, rate_bp, tiers, amount_millimes, sort)
select * from (values
  ('platform_new', false, 'الكوميرسيال', 'Commercial', null, null,
    'للّي جاب الشركة، على القبض HT في العام الأوّل. الشرائح على مجموع الثلاثي متاعو.',
    'Pour celui qui a amené l’entreprise, sur l’encaissé HT de la première année. Paliers sur son total du trimestre.',
    1200, '[{"from": 3000000, "rate": 1500}, {"from": 9000000, "rate": 1800}]'::jsonb, null::bigint, 10),
  ('platform_new', true, null, null, null, null, null, null, 500, '[]'::jsonb, null, 20),
  ('platform_renewal', false, 'الكوميرسيال', 'Commercial', null, null,
    'للّي يتبّع الشركة، من العام الثاني.', 'Pour celui qui suit l’entreprise, à partir de la deuxième année.',
    500, '[]'::jsonb, null, 30),
  ('platform_renewal', true, null, null, null, null, null, null, 500, '[]'::jsonb, null, 40),
  ('construction', false, 'رئيس المشروع', 'Chef de projet', null, null,
    'مع كلّ مرحلة تتقبل.', 'À chaque étape réceptionnée.', 50, '[]'::jsonb, null, 50),
  ('construction', false, 'الكوميرسيال', 'Commercial', null, null,
    'للّي جاب الحريف.', 'Pour celui qui a amené le client.', 40, '[]'::jsonb, null, 60),
  ('construction', false, 'المكتب الفنّي', 'Bureau technique', null, null,
    'معماري، مهندس، متري: يتقسم على اللي خدمو الدراسة والديفي.',
    'Architecte, ingénieur, métreur : partagé entre ceux qui ont fait l’étude et le devis.', 30, '[]'::jsonb, null, 70),
  ('construction', true, null, null, null, null, null, null, 30, '[]'::jsonb, null, 80),
  ('activity', false, 'الكوميرسيال', 'Commercial', 'زيارة مؤهّلة', 'Visite qualifiée',
    'أوّل زيارة لكلّ شركة في الثلاثي، ولها متابعة.', 'Première visite de chaque entreprise dans le trimestre, avec un suivi.',
    null, '[]'::jsonb, 1000, 90),
  ('activity', false, 'الكوميرسيال', 'Commercial', 'قصّة نجاح مقبولة', 'Histoire de réussite acceptée',
    null, null, null, '[]'::jsonb, 20000, 100),
  ('activity', false, 'رئيس المشروع', 'Chef de projet', 'رابور أسبوعي كامل', 'Rapport hebdomadaire complet',
    null, null, null, '[]'::jsonb, 5000, 110),
  ('activity', false, 'المكتب الفنّي', 'Bureau technique', 'دراسة ولّا مخطّطات مقبولة', 'Étude ou plans acceptés',
    null, null, null, '[]'::jsonb, 25000, 120),
  ('activity', false, 'المكتب الفنّي', 'Bureau technique', 'دراسة معقّدة مقبولة', 'Étude complexe acceptée',
    'معقّدة من نهار التكليف.', 'Complexe dès l’attribution.', null, '[]'::jsonb, 50000, 130)
) as v (source, to_jar, role_ar, role_fr, unit_ar, unit_fr, note_ar, note_fr, rate_bp, tiers, amount_millimes, sort)
where not exists (select 1 from prime_rules);

-- ── 4. من الخادم وحدو (المفتاح السرّي) ─────────────────────────
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
