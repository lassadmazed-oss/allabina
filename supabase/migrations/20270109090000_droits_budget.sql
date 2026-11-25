-- تفصيل صلاحية الميزانية — صاحب المشروع، 25/11/2026: «باهي كمّل تفصيل الميزانية».
-- وقبلها (24/11/2026): «كل تاس تخرج لنا ويخرج لنا قدامها واش نعطيوها واش ما نعطيوهاش، ونحب تفصيل كبير
-- في العمليات الكل».
--
-- كانت علامة واحدة تحمل كلّ شيء: «يعتمد ميزانية المشروع ويحيّنها» — ومعها كتابة أقساط خلاص الحريف في بطاقة
-- المشروع (لمن لا يكتب العقد).
--
-- 1. ثلاث علامات، كلّ عملية وحدها. القديمة تبقى في القاعدة (الكود المنشور قبل هذا الترحيل يقرؤها) لكنّ
--    الكود الجديد لا يفحصها ولا يعرضها.
-- 2. لا أحد يخسر ولا يربح شيئاً يوم التبديل: من يحمل القديمة — بدوره كما هو في القاعدة اليوم، أو بما زِيد له
--    أو نُزع منه هو — يأخذ أقسامها كلّها (كما في 20270108090000_droits_etude.sql).
-- لا إشعار يُبلَّغ بهذه العلامات: جدول notification_routes لا يتبدّل.

-- ── 1. العلامات ─────────────────────────────────────────────
insert into permissions (code, module, label_ar, label_fr) values
  ('budgets.adopt', 'budgets', 'يعتمد ميزانية المشروع من ديفي مصادَق عليه', 'Arrêter le budget d’un projet à partir d’un devis validé'),
  ('budgets.revise', 'budgets', 'يحيّن الميزانية المعتمدة، بسببٍ مكتوب', 'Réviser un budget arrêté, motif à l’appui'),
  ('budgets.instalments', 'budgets', 'يكتب أقساط خلاص الحريف ومواعيدها، دون مبلغ العقد', 'Planifier les échéances de paiement du client, sans le montant du contrat')
on conflict (code) do nothing;

-- ── 2. من يحمل القديمة يحمل أقسامها ────────────────────────
create temporary table permission_splits (old_code text not null, new_code text not null);
insert into permission_splits (old_code, new_code) values
  ('budgets.manage', 'budgets.adopt'),
  ('budgets.manage', 'budgets.revise'),
  ('budgets.manage', 'budgets.instalments');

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
