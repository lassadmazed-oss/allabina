-- تفصيل صلاحيات الحرفاء والشركاء والكاتالوج — صاحب المشروع، 25/11/2026:
-- «باهي كمّل تفصيل صلاحيات الحرفاء والشركاء والكاتالوج».
-- وقبلها (24/11/2026): «كل تاس تخرج لنا ويخرج لنا قدامها واش نعطيوها واش ما نعطيوهاش، ونحب تفصيل كبير
-- في العمليات الكل».
--
-- كانت ثلاث علامات تحمل كلّ شيء: «يسجّل الحرفاء ويعالج مطالبهم»، «يدير المزوّدين والشركاء ويفعّل حساباتهم»،
-- «يضيف ويعدّل الأصناف والموادّ والوحدات». من يسجّل حريفاً يولّد له رمز الدخول ويراسله وينشر نماذج الدور؛ ومن
-- يكتب ملاحظة متابعة على شريك يفعّل حسابه ويسجّل خلاص فاتورته ويبدّل أثمان الباكات.
--
-- 1. عشرون علامة، كلّ عملية وحدها. الثلاث القديمة تبقى في القاعدة (الكود المنشور قبل هذا الترحيل يقرؤها) لكنّ
--    الكود الجديد لا يفحصها ولا يعرضها. علامتان تضيقان: «يقرّر قبول المطلب» لم تعد تبعث عرض الأشغال، و«يصادق
--    على الأسعار» لم تعد تثبّت السعر المرجعي.
-- 2. لا أحد يخسر ولا يربح شيئاً يوم التبديل: من يحمل القديمة — بدوره كما هو في القاعدة اليوم، أو بما زِيد له
--    أو نُزع منه هو — يأخذ أقسامها كلّها (كما في 20270104093000_droits_finances.sql).
-- 3. من يُشعَر بماذا: جدول واحد (notification_routes). دوالّ الأحداث تنادي notify_staff بالعلامة القديمة،
--    والجدول يقول من يخلفها لكلّ نوع إشعار — فلا تُعاد كتابة ثماني دوالّ فيها قواعد الهاتف.

-- ── 1. العلامات ─────────────────────────────────────────────
insert into permissions (code, module, label_ar, label_fr) values
  -- الحرفاء
  ('citizens.register', 'citizens', 'يسجّل حريفاً جديداً ويعدّل بطاقته', 'Enregistrer un client et modifier sa fiche'),
  ('citizens.requests', 'citizens', 'يعالج مطلب الحريف: يفتحه، يعدّله، يحرّكه من مرحلة لمرحلة، ويكتب ملاحظات المتابعة', 'Traiter la demande du client : l’ouvrir, la modifier, la faire avancer d’étape en étape, noter le suivi'),
  ('citizens.access', 'citizens', 'يولّد للحريف رمز الدخول ويبعث له رمز استرجاع كلمة السرّ', 'Générer le code d’accès du client et lui envoyer le code de récupération du mot de passe'),
  ('citizens.email', 'citizens', 'يبعث إيميل للحريف', 'Envoyer un e-mail au client'),
  ('citizens.models', 'citizens', 'يضيف نماذج الدور وينشرها، ويقرّر في تصاميم المعماريين', 'Ajouter et publier les modèles de maisons, décider des plans proposés par les architectes'),
  ('citizens.offer', 'citizens', 'يبعث عرض الأشغال للحريف ويسحبه', 'Envoyer l’offre de travaux au client et la retirer'),
  -- الشركاء
  ('suppliers.file', 'suppliers', 'يضيف شريكاً ويعدّل بطاقته: الأصناف والمناطق', 'Ajouter un partenaire et modifier sa fiche : catégories et zones'),
  ('suppliers.approve', 'suppliers', 'يفعّل حساب الشريك أو يوقفه، يبدّل نوعه، ويعطيه علامة «موثّق»', 'Activer ou suspendre le compte d’un partenaire, changer son type, lui donner la mention « vérifié »'),
  ('suppliers.packs', 'suppliers', 'يعرّف الباكات: أسماؤها، أثمانها ومزاياها', 'Définir les packs : noms, prix et avantages'),
  ('suppliers.subscribe', 'suppliers', 'يقبل طلب الباك أو ينحّيه، يشترك للشريك ويلغي اشتراكه', 'Accepter ou écarter une demande de pack, abonner un partenaire, annuler son abonnement'),
  ('suppliers.invoices', 'suppliers', 'يسجّل خلاص فاتورة الباك ويلغي الفاتورة', 'Enregistrer le paiement d’une facture de pack et annuler la facture'),
  ('suppliers.followup', 'suppliers', 'يتابع الشركاء: ملاحظات المتابعة، الشركات التي نتّصل بها، وطلبات المهنيين', 'Suivre les partenaires : notes de suivi, sociétés à contacter, candidatures des professionnels'),
  ('suppliers.email', 'suppliers', 'يبعث إيميل للشريك: تذكير أو رسالة', 'Envoyer un e-mail au partenaire : rappel ou message'),
  ('suppliers.content', 'suppliers', 'يقبل أو يرفض ما ينشره الشريك: منتوجاته وشعاره الإشهاري', 'Accepter ou refuser ce que publie le partenaire : ses produits et son slogan'),
  ('suppliers.choices', 'suppliers', 'يعدّل أصناف كاتالوج الاختيارات ومعاملاتها', 'Modifier les catégories du catalogue des choix et leurs coefficients'),
  ('suppliers.ads', 'suppliers', 'يسيّر الإشهار: الإعلانات، أثمان المساحات، وطلبات المعلنين', 'Gérer la publicité : annonces, prix des espaces, demandes des annonceurs'),
  -- الكاتالوج
  ('catalog.materials', 'catalog', 'يضيف المادّة ويعدّل بطاقتها: الخصائص، الصور والوثائق', 'Ajouter un matériau et modifier sa fiche : caractéristiques, photos et documents'),
  ('catalog.validate', 'catalog', 'يصادق على مادّة مقترحة، يرفضها أو يؤرشفها', 'Valider un matériau proposé, le refuser ou l’archiver'),
  ('catalog.structure', 'catalog', 'يعدّل أصناف الموادّ، الوحدات ومعاملات التحويل', 'Modifier les catégories de matériaux, les unités et les conversions'),
  ('prices.reference', 'prices', 'يثبّت السعر المرجعي للمادّة', 'Fixer le prix de référence d’un matériau')
on conflict (code) do nothing;

-- العلامتان اللتان ضاقتا: اسمٌ يقول ما بقي فيهما
update permissions set
  label_ar = 'يقرّر قبول مطلب الحريف أو رفضه',
  label_fr = 'Décider d’accepter ou de refuser la demande du client'
where code = 'citizens.decide';
update permissions set
  label_ar = 'يصادق على سعر اقترحه مزوّد أو يرفضه',
  label_fr = 'Valider ou refuser un prix proposé par un fournisseur'
where code = 'prices.validate';

-- ── 2. من يحمل القديمة يحمل أقسامها ────────────────────────
create temporary table permission_splits (old_code text not null, new_code text not null);
insert into permission_splits (old_code, new_code) values
  ('citizens.manage', 'citizens.register'),
  ('citizens.manage', 'citizens.requests'),
  ('citizens.manage', 'citizens.access'),
  ('citizens.manage', 'citizens.email'),
  ('citizens.manage', 'citizens.models'),
  ('citizens.decide', 'citizens.offer'),
  ('suppliers.manage', 'suppliers.file'),
  ('suppliers.manage', 'suppliers.approve'),
  ('suppliers.manage', 'suppliers.packs'),
  ('suppliers.manage', 'suppliers.subscribe'),
  ('suppliers.manage', 'suppliers.invoices'),
  ('suppliers.manage', 'suppliers.followup'),
  ('suppliers.manage', 'suppliers.email'),
  ('suppliers.manage', 'suppliers.content'),
  ('suppliers.manage', 'suppliers.choices'),
  ('suppliers.manage', 'suppliers.ads'),
  ('catalog.manage', 'catalog.materials'),
  ('catalog.manage', 'catalog.validate'),
  ('catalog.manage', 'catalog.structure'),
  ('prices.validate', 'prices.reference');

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

-- ── 3. من يُشعَر بماذا ──────────────────────────────────────
-- نوع الإشعار ← العلامة التي يُبلَّغ حاملوها. ما لا سطر له يُبلَّغ بالعلامة المكتوبة في دالّة الحدث، كما كان.
create table notification_routes (
  kind text primary key,
  permission_code text not null references permissions (code)
);
alter table notification_routes enable row level security;

insert into notification_routes (kind, permission_code) values
  -- مطلب جديد، أو جواب الحريف على ما طُلب منه: لمن يعالج المطالب
  ('staff.request_new', 'citizens.requests'),
  ('staff.complement', 'citizens.requests'),
  -- حريف فتح حسابه بنفسه: لمن يسجّل الحرفاء
  ('staff.citizen_new', 'citizens.register'),
  -- «نسيت كلمة السرّ»: لمن يولّد الرموز
  ('staff.password_reset', 'citizens.access'),
  -- الحريف جاوب على عرض الأشغال: لمن يبعث العروض
  ('staff.offer_answered', 'citizens.offer'),
  -- شريك سجّل ← من يفعّل الحسابات؛ طلب باك ← من يشترك للشركاء
  ('staff.partner_signup', 'suppliers.approve'),
  ('staff.pack_request', 'suppliers.subscribe'),
  -- حريف يطلب الاتّصال بشريك، ومهنيّ يحبّ يخدم: لمن يتابع الشركاء
  ('staff.partner_lead', 'suppliers.followup'),
  ('staff.pro_application', 'suppliers.followup'),
  -- طلب إشهار: لمن يسيّر الإشهار
  ('staff.ad_request', 'suppliers.ads')
on conflict (kind) do nothing;

-- إشعارات الفريق تتبع الصلاحية الفعلية (كما في 20270102093000_droits_personne.sql)، والعلامة علامة الطريق إن وُجد
create or replace function notify_staff(p_permission text, p_kind text, p_payload jsonb, p_link text) returns void
language sql as $$
  insert into notifications (user_id, kind, payload, link)
  select distinct u.id, p_kind, p_payload, p_link
  from users u
  join user_effective_permissions e on e.user_id = u.id
  where u.kind = 'staff' and u.status = 'active'
    and e.permission_code = coalesce((select r.permission_code from notification_routes r where r.kind = p_kind), p_permission)
$$;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
