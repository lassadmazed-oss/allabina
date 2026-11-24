-- الصلاحيات بالشخص وبالتفصيل — صاحب المشروع، 24/11/2026 (كلام منطوق):
-- «نحب ندقق أكثر في الصلاحيات، نقسمهم أكثر ونوضحوهم أكثر … نجم نعطيه صلاحية باش يخلص خدام ولا ما
--  يخلصش … واحد نعطيه وواحد ما نعطيهش … يظهروا له كان المشاريع اللي عطيناهم له … كل تاس تخرج لنا ويخرج
--  لنا قدامها واش نعطيوها واش ما نعطيوهاش، ونحب تفصيل كبير في العمليات الكل.»
-- وكان قد علّم «الأسعار» لرئيس المشروع وهو يقصد المصروف: الصلاحيات كانت تُعطى للدور كلّه، بكلام غير واضح.
--
-- 1. صلاحيات الحضيرة تُقسَّم: «إدارة الحضائر كلّها» كانت تحمل ستّة أشياء في علامة واحدة.
-- 2. قوالب الأدوار: رئيس المشروع يرى حضائره وحدها (لا «الحضائر كلّها»، ولا تكوين الفريق).
-- 3. `user_permissions`: ما زِيد لشخصٍ على دوره وما نُزع منه. الدور نقطة بداية، والبطاقة للشخص.
-- 4. `user_effective_permissions`: صلاحيات كلّ حساب كما هي فعلاً — مصدر واحد للموقع ولإشعارات الفريق.
-- 5. أسماء الصلاحيات بأفعال واضحة («يسجّل أسعار الموادّ (لا المصاريف)»).
--
-- `sites.manage` تبقى في القاعدة (الكود المنشور قبل هذا الترحيل يقرؤها) لكنّ الكود الجديد لا يفحصها
-- ولا يعرضها: تُنزع في ترحيل لاحق.

-- ── 1. صلاحيات الحضيرة مفصّلة ───────────────────────────────
insert into permissions (code, module, label_ar, label_fr) values
  ('sites.all',   'sites', 'يدخل الحضائر كلّها، لا حضائره وحدها', 'Accéder à tous les chantiers, pas seulement les siens'),
  ('sites.team',  'sites', 'يكوّن فريق الحضيرة: يضيف الناس وينزعهم', 'Composer l’équipe du chantier : ajouter et retirer des personnes'),
  ('sites.tasks', 'sites', 'يوزّع المهامّ ويحدّث تقدّم المراحل', 'Répartir les tâches et mettre à jour l’avancement des étapes'),
  ('sites.pay',   'sites', 'يكتب خدّامة اليوم وأجورهم', 'Saisir les ouvriers du jour et leurs salaires'),
  ('sites.costs', 'sites', 'يسجّل مصاريف اليوم الأخرى: موادّ، معدّات، نقل', 'Saisir les autres frais du jour : matériaux, engins, transport'),
  ('sites.story', 'sites', 'يحضّر قصّة النجاح: عنوانها وصورها', 'Préparer la success story : titre et photos')
on conflict (code) do nothing;

-- ── 2. قوالب الأدوار ────────────────────────────────────────
-- الإدارة والمسؤول التقني: كلّ شيء كما كان. رئيس المشروع: مهامّ حضائره وخدّامتها ومصاريفها — لا الحضائر
-- كلّها ولا تكوين الفريق («لا ما يزيدش رئيس المشروع عباد»). رئيس الحضيرة: خدّامة يومه ومصاريفه.
insert into role_permissions (role_id, permission_code)
select r.id, p.code
from (values
  ('super_admin', 'sites.all'), ('super_admin', 'sites.team'), ('super_admin', 'sites.tasks'), ('super_admin', 'sites.pay'), ('super_admin', 'sites.costs'), ('super_admin', 'sites.story'),
  ('admin', 'sites.all'), ('admin', 'sites.team'), ('admin', 'sites.tasks'), ('admin', 'sites.pay'), ('admin', 'sites.costs'), ('admin', 'sites.story'),
  ('resp_technique', 'sites.all'), ('resp_technique', 'sites.team'), ('resp_technique', 'sites.tasks'), ('resp_technique', 'sites.pay'), ('resp_technique', 'sites.costs'), ('resp_technique', 'sites.story'),

  ('chef_projet', 'sites.tasks'), ('chef_projet', 'sites.pay'), ('chef_projet', 'sites.costs'),
  ('chef_chantier', 'sites.pay'), ('chef_chantier', 'sites.costs')
) as m (role_code, permission_code)
join roles r on r.code = m.role_code
join permissions p on p.code = m.permission_code
on conflict do nothing;

-- ── 3. ما زِيد لشخصٍ وما نُزع منه ───────────────────────────
-- `granted = true`: صلاحية لا يعطيها دوره. `granted = false`: صلاحية يعطيها دوره ونُزعت منه هو.
-- إدارة الحسابات وفضاء المزوّد لا يدخلان هنا أبداً (نفس قفل set_role_permissions).
create table if not exists user_permissions (
  user_id uuid not null references users (id) on delete cascade,
  permission_code text not null references permissions (code) on delete cascade,
  granted boolean not null,
  set_by uuid references users (id),
  set_at timestamptz not null default now(),
  primary key (user_id, permission_code),
  check (permission_code not in ('users.manage', 'supplier.self'))
);
alter table user_permissions enable row level security;

-- ── 4. الصلاحيات كما هي فعلاً ───────────────────────────────
-- صلاحيات الأدوار، ناقص ما نُزع من الشخص، زائد ما زِيد له.
-- قفلان في القاعدة نفسها: لا يُنزع شيء من مدير عامّ (لا أحد يُقفل الباب على المنصّة)، ولا يُزاد شيء
-- لغير موظّف (حريف أو مزوّد لا يأخذ صلاحية إدارة ولو كُتب له سطر).
create or replace view user_effective_permissions
with (security_invoker = true) as
select ur.user_id, rp.permission_code
from user_roles ur
join role_permissions rp on rp.role_id = ur.role_id
where not exists (
  select 1
  from user_permissions x
  where x.user_id = ur.user_id and x.permission_code = rp.permission_code and not x.granted
    and not exists (
      select 1 from user_roles s join roles sr on sr.id = s.role_id
      where s.user_id = x.user_id and sr.code = 'super_admin'
    )
)
union
select x.user_id, x.permission_code
from user_permissions x
join users u on u.id = x.user_id and u.kind = 'staff'
where x.granted;

-- بطاقة شخص تُكتب كلّها في عملية واحدة: لا نصف بطاقة إن انقطع شيء في الوسط.
-- الأقفال في القاعدة: موظّف فقط، لا مدير عامّ، لا صلاحية مقفولة، لا صلاحية غير معروفة.
create or replace function set_user_permissions(p_user uuid, p_grants text[], p_revokes text[], p_actor uuid) returns void
language plpgsql as $$
declare
  v_kind user_kind;
  v_grants text[] := coalesce(p_grants, '{}');
  v_revokes text[] := coalesce(p_revokes, '{}');
begin
  select kind into v_kind from users where id = p_user;
  if not found or v_kind <> 'staff' then
    raise exception 'user is not staff';
  end if;
  if exists (
    select 1 from user_roles ur join roles r on r.id = ur.role_id
    where ur.user_id = p_user and r.code = 'super_admin'
  ) then
    raise exception 'user is locked';
  end if;
  if (v_grants || v_revokes) && array['users.manage', 'supplier.self'] then
    raise exception 'permission is locked';
  end if;
  if v_grants && v_revokes then
    raise exception 'permission both granted and revoked';
  end if;
  if exists (
    select 1 from unnest(v_grants || v_revokes) as x (code)
    where not exists (select 1 from permissions p where p.code = x.code)
  ) then
    raise exception 'unknown permission';
  end if;

  delete from user_permissions where user_id = p_user;
  insert into user_permissions (user_id, permission_code, granted, set_by)
  select p_user, x.code, true, p_actor from (select distinct unnest(v_grants) as code) x
  union all
  select p_user, x.code, false, p_actor from (select distinct unnest(v_revokes) as code) x;
end $$;

-- إشعارات الفريق تتبع الصلاحية الفعلية: من نُزعت منه لا يُشعَر، ومن زِيدت له يُشعَر
create or replace function notify_staff(p_permission text, p_kind text, p_payload jsonb, p_link text) returns void
language sql as $$
  insert into notifications (user_id, kind, payload, link)
  select distinct u.id, p_kind, p_payload, p_link
  from users u
  join user_effective_permissions e on e.user_id = u.id
  where u.kind = 'staff' and u.status = 'active' and e.permission_code = p_permission
$$;

-- ── 5. أسماء واضحة: كلّ صلاحية فعل ──────────────────────────
update permissions p set label_ar = m.label_ar, label_fr = m.label_fr
from (values
  ('audit.read', 'يطّلع على سجلّ التدقيق: من عمل ماذا ومتى', 'Consulter le journal d’audit : qui a fait quoi, quand'),
  ('users.manage', 'يدير الحسابات والأدوار والصلاحيات', 'Gérer les comptes, les rôles et les droits'),
  ('budgets.read', 'يرى ميزانية المشاريع وما صُرف منها', 'Voir le budget des projets et ce qui a été dépensé'),
  ('budgets.manage', 'يعتمد ميزانية المشروع ويحيّنها', 'Arrêter le budget d’un projet et le réviser'),
  ('expenses.manage', 'يسجّل الفواتير والدفوعات والمصاريف في الدفتر', 'Enregistrer factures, paiements et dépenses au livre'),
  ('catalog.read', 'يرى كاتالوج الموادّ', 'Voir le catalogue des matériaux'),
  ('catalog.manage', 'يضيف ويعدّل الأصناف والموادّ والوحدات', 'Ajouter et modifier catégories, matériaux et unités'),
  ('citizens.read', 'يرى الحرفاء ومطالبهم وهواتفهم', 'Voir les clients, leurs demandes et leurs téléphones'),
  ('citizens.manage', 'يسجّل الحرفاء ويعالج مطالبهم', 'Enregistrer les clients et traiter leurs demandes'),
  ('citizens.finance', 'يرى الوضعية العائلية والمالية للحريف', 'Voir la situation familiale et financière du client'),
  ('citizens.decide', 'يقرّر قبول المطلب أو رفضه', 'Décider d’accepter ou de refuser une demande'),
  ('estimates.read', 'يرى الديفيات ومبالغها، ومبلغ العقد وأقساطه', 'Voir les devis et leurs montants, le montant du contrat et son échéancier'),
  ('estimates.manage', 'يحضّر الديفي: الكمّيات والأسعار', 'Préparer le devis : quantités et prix'),
  ('estimates.validate', 'يصادق على الديفي أو يرفضه', 'Valider ou refuser un devis'),
  ('rates.manage', 'يبدّل أجور اليد العاملة وكراء المعدّات', 'Modifier les tarifs de main-d’œuvre et d’engins'),
  ('prices.read', 'يرى أسعار الموادّ وتاريخها', 'Voir les prix des matériaux et leur historique'),
  ('prices.manage', 'يسجّل أسعار الموادّ (لا المصاريف)', 'Saisir les prix des matériaux (pas les dépenses)'),
  ('prices.validate', 'يصادق على أسعار الموادّ ويثبّت السعر المرجعي', 'Valider les prix des matériaux et fixer le prix de référence'),
  ('projects.read', 'يرى المشاريع وبطاقاتها', 'Voir les projets et leurs fiches'),
  ('projects.manage', 'ينشئ المشاريع ويعدّل بطاقاتها وأقساطها', 'Créer les projets, modifier leurs fiches et leurs échéanciers'),
  ('purchases.read', 'يرى مطالب الشراء والطلبيات', 'Voir les demandes d’achat et les commandes'),
  ('purchases.manage', 'يحضّر مطلب الشراء والطلبية ويسجّل الاستلام', 'Préparer demande d’achat et commande, enregistrer la réception'),
  ('purchases.validate', 'يصادق على مطلب الشراء', 'Valider une demande d’achat'),
  ('sites.work', 'يدخل حضائره: مهامّه، ما عمله اليوم، والصور', 'Accéder à ses chantiers : ses tâches, son travail du jour, les photos'),
  ('sites.validate', 'يصادق على تقرير اليوم (مصاريفه تدخل الدفتر) وينشر قصّة النجاح', 'Valider le rapport du jour (ses frais entrent au livre) et publier la success story'),
  ('suppliers.read', 'يرى المزوّدين والشركاء', 'Voir les fournisseurs et les partenaires'),
  ('suppliers.manage', 'يدير المزوّدين والشركاء ويفعّل حساباتهم', 'Gérer les fournisseurs et partenaires, activer leurs comptes')
) as m (code, label_ar, label_fr)
where p.code = m.code;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
