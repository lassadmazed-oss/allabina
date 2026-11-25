-- تفصيل صلاحيات المشاريع والديفيات — صاحب المشروع، 25/11/2026: «باهي كمّل تفصيل المشاريع والديفيات».
-- وقبلها (24/11/2026): «كل تاس تخرج لنا ويخرج لنا قدامها واش نعطيوها واش ما نعطيوهاش، ونحب تفصيل كبير
-- في العمليات الكل».
--
-- كانت ثلاث علامات تحمل كلّ شيء: «ينشئ المشاريع ويعدّل بطاقاتها وأقساطها» (ومعها حالة المشروع، مراحله،
-- قائمة اللوطات، والمخابر ومكاتب المراقبة)، «يحضّر الديفي» (ومعه المتري كلّه)، و«يبدّل أجور اليد العاملة»
-- (ومعها أثمان الفصول، نسبة ربح الشركة، أثمان المحاكي ونشره للعموم).
--
-- 1. ثلاث عشرة علامة، كلّ عملية وحدها. الثلاث القديمة تبقى في القاعدة (الكود المنشور قبل هذا الترحيل يقرؤها)
--    لكنّ الكود الجديد لا يفحصها ولا يعرضها.
-- 2. لا أحد يخسر ولا يربح شيئاً يوم التبديل: من يحمل القديمة — بدوره كما هو في القاعدة اليوم، أو بما زِيد له
--    أو نُزع منه هو — يأخذ أقسامها كلّها (كما في 20270107090000_droits_fins.sql).
-- لا إشعار يُبلَّغ بهذه العلامات: جدول notification_routes لا يتبدّل.

-- ── 1. العلامات ─────────────────────────────────────────────
insert into permissions (code, module, label_ar, label_fr) values
  -- المشاريع
  ('projects.file', 'projects', 'يفتح مشروعاً ويعدّل بطاقته: الخدمة، المكان، الحريف، الرزنامة وتفاصيل البناء', 'Ouvrir un projet et modifier sa fiche : prestation, lieu, client, calendrier et détails de construction'),
  ('projects.contract', 'projects', 'يكتب مبلغ العقد وأقساطه', 'Saisir le montant du contrat et son échéancier'),
  ('projects.status', 'projects', 'يحرّك المشروع: دراسة، أشغال، استلام، أرشيف', 'Faire avancer le projet : étude, travaux, réception, archives'),
  ('projects.phases', 'projects', 'يحدّث مراحل المشروع: التواريخ، المسؤول، ونسبة التقدّم', 'Mettre à jour les phases du projet : dates, responsable et avancement'),
  ('projects.lots', 'projects', 'يعدّل قائمة لوطات الأشغال', 'Modifier la liste des lots de travaux'),
  ('projects.providers', 'projects', 'يعدّل قائمة المخابر ومكاتب المراقبة والدراسات', 'Modifier la liste des laboratoires, bureaux de contrôle et d’études'),
  -- الديفي والمتري
  ('estimates.prepare', 'estimates', 'يحضّر الديفي: يفتحه، يكتب أسطره وكمّياته وأسعاره، ويبعثه للمصادقة', 'Préparer le devis : l’ouvrir, saisir ses lignes, quantités et prix, l’envoyer à la validation'),
  ('estimates.metre', 'estimates', 'يكتب المتري ويستورده من البلان', 'Rédiger le métré et l’importer depuis le plan'),
  -- الأسعار والمحاكي
  ('rates.labor', 'estimates', 'يبدّل أجور اليد العاملة وكراء المعدّات', 'Modifier les tarifs de main-d’œuvre et de location d’engins'),
  ('rates.workitems', 'estimates', 'يبدّل أثمان الفصول وبطاقاتها', 'Modifier les prix et les fiches des postes'),
  ('rates.margin', 'estimates', 'يبدّل نسبة ربح الشركة ومعاملات الديفي', 'Modifier la marge de l’entreprise et les coefficients du devis'),
  ('rates.simulator', 'estimates', 'يبدّل أثمان المحاكي وطرق البناء واختياراته', 'Modifier les prix du simulateur, les modes de construction et les options'),
  ('rates.publish', 'estimates', 'ينشر المحاكي للعموم أو يسحبه', 'Publier le simulateur au public ou le retirer')
on conflict (code) do nothing;

-- ── 2. من يحمل القديمة يحمل أقسامها ────────────────────────
create temporary table permission_splits (old_code text not null, new_code text not null);
insert into permission_splits (old_code, new_code) values
  ('projects.manage', 'projects.file'),
  ('projects.manage', 'projects.contract'),
  ('projects.manage', 'projects.status'),
  ('projects.manage', 'projects.phases'),
  ('projects.manage', 'projects.lots'),
  ('projects.manage', 'projects.providers'),
  ('estimates.manage', 'estimates.prepare'),
  ('estimates.manage', 'estimates.metre'),
  ('rates.manage', 'rates.labor'),
  ('rates.manage', 'rates.workitems'),
  ('rates.manage', 'rates.margin'),
  ('rates.manage', 'rates.simulator'),
  ('rates.manage', 'rates.publish');

-- الأدوار كما هي في القاعدة اليوم (لا كما زُرعت): ما بدّله صاحب المشروع من اللوحة يُحترم
insert into role_permissions (role_id, permission_code)
select rp.role_id, s.new_code
from role_permissions rp
join permission_splits s on s.old_code = rp.permission_code
on conflict do nothing;

-- وما زِيد لشخص أو نُزع منه: نفس القرار على كلّ قسم
insert into user_permissions (user_id, permission_code, granted, set_by, set_at)
select x.user_id, s.new_code, x.granted, x.set_by, x.set_at
from user_permissions x
join permission_splits s on s.old_code = x.permission_code
on conflict (user_id, permission_code) do nothing;

drop table permission_splits;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
