-- صلاحيات المال والشراءات بالتفصيل — صاحب المشروع، 24/11/2026 (كلام منطوق):
-- «ينجم يكونوا عندنا برشا مديرين ماليين اما كل واحد نعطيه حاجه … كل تاس تخرج لنا ويخرج لنا قدامها واش
--  نعطيوها واش ما نعطيوهاش، ونحب تفصيل كبير في العمليات الكل»، ثمّ: «كمّل تفصيل صلاحيات المال والشراءات».
--
-- كانت علامة واحدة («يسجّل الفواتير والدفوعات والمصاريف») تحمل خمس عمليات، وأخرى («يحضّر مطلب الشراء
-- والطلبية ويسجّل الاستلام») تحمل ثلاثاً، والمصادقة على مطلب الشراء تحمل معها القرار في طلب سلعة الحضيرة.
--
-- 1. المال: فاتورة · دفعة · مصروف مباشر · عهدة · إلغاء.
-- 2. الشراءات: مطلب · مصادقة · قرار طلب الحضيرة · طلبية · استلام.
-- 3. لا أحد يخسر شيئاً ولا يربح شيئاً يوم الترحيل: من يحمل العلامة القديمة (دوراً كان أو شخصاً) يحمل
--    كلّ ما قُسّمت إليه، ومن نُزعت منه تُنزع منه أقسامها. بعدها يُفصَّل بالبطاقة، شخصاً شخصاً.
--
-- `expenses.manage` و`purchases.manage` تبقيان في القاعدة (الكود المنشور قبل هذا الترحيل يقرؤهما، والرجوع
-- إليه يشتغل) لكنّ الكود الجديد لا يفحصهما ولا يعرضهما: تُنزعان في ترحيل لاحق، مع `sites.manage`.

-- ── 1. العمليات الجديدة ─────────────────────────────────────
insert into permissions (code, module, label_ar, label_fr) values
  ('expenses.invoice',  'budgets',   'يسجّل فاتورة المزوّد على الطلبية', 'Enregistrer la facture du fournisseur sur la commande'),
  ('expenses.pay',      'budgets',   'يسجّل دفعة على فاتورة مزوّد', 'Enregistrer un paiement sur une facture fournisseur'),
  ('expenses.direct',   'budgets',   'يسجّل مصروفاً مباشراً في الدفتر: أجور، كراء، رخص', 'Enregistrer une dépense directe au livre : salaires, location, autorisations'),
  ('expenses.advance',  'budgets',   'يسجّل العهدة المسلَّمة لمن يسيّر الحضيرة', 'Enregistrer l’avance de caisse remise à celui qui conduit le chantier'),
  ('expenses.cancel',   'budgets',   'يلغي دفعة أو مصروفاً أو عهدة، بسبب مكتوب', 'Annuler un paiement, une dépense ou une avance, avec un motif écrit'),
  ('purchases.request', 'purchases', 'يحضّر مطلب الشراء ويبعثه للمصادقة', 'Préparer la demande d’achat et l’envoyer en validation'),
  ('purchases.needs',   'purchases', 'يوافق على طلب سلعة الحضيرة أو يرفضه', 'Accepter ou refuser une demande de fourniture venue du chantier'),
  ('purchases.order',   'purchases', 'يحرّر الطلبية ويبعثها للمزوّد (تصير التزاماً على الميزانية)', 'Rédiger la commande et l’envoyer au fournisseur (elle engage le budget)'),
  ('purchases.receive', 'purchases', 'يسجّل استلام السلعة: الكمّيات التي وصلت', 'Enregistrer la réception : les quantités livrées')
on conflict (code) do nothing;

update permissions set
  label_ar = 'يصادق على مطلب الشراء أو يرفضه',
  label_fr = 'Valider ou refuser une demande d’achat'
where code = 'purchases.validate';

-- ── 2. من يحمل القديمة يحمل أقسامها ─────────────────────────
-- الأدوار كما هي اليوم في القاعدة (لا كما زُرعت: صاحب المنصّة بدّل علاماتها)، ثمّ بطاقات الأشخاص.
create temporary table permission_splits (old_code text not null, new_code text not null);
insert into permission_splits (old_code, new_code) values
  ('expenses.manage', 'expenses.invoice'),
  ('expenses.manage', 'expenses.pay'),
  ('expenses.manage', 'expenses.direct'),
  ('expenses.manage', 'expenses.advance'),
  ('expenses.manage', 'expenses.cancel'),
  ('purchases.manage', 'purchases.request'),
  ('purchases.manage', 'purchases.order'),
  ('purchases.manage', 'purchases.receive'),
  ('purchases.validate', 'purchases.needs');

insert into role_permissions (role_id, permission_code)
select rp.role_id, s.new_code
from role_permissions rp
join permission_splits s on s.old_code = rp.permission_code
on conflict do nothing;

-- ما زِيد لشخصٍ أو نُزع منه في القديمة يُنقل كما هو إلى أقسامها
insert into user_permissions (user_id, permission_code, granted, set_by, set_at)
select x.user_id, s.new_code, x.granted, x.set_by, x.set_at
from user_permissions x
join permission_splits s on s.old_code = x.permission_code
on conflict (user_id, permission_code) do nothing;

drop table permission_splits;

-- ── 3. طلب سلعة الحضيرة يُشعَر به من يقرّر فيه ───────────────
create or replace function on_site_need_event() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    perform notify_staff('purchases.needs', 'staff.site_need', jsonb_build_object('ref', new.ref), '/admin/achats#besoins');
  elsif new.status is distinct from old.status and new.status in ('approved', 'refused') then
    insert into notifications (user_id, kind, payload, link)
    values (new.requested_by, 'site_need_decided', jsonb_build_object('ref', new.ref, 'status', new.status), '/admin/chantiers/' || new.project_id);
  end if;
  return new;
end $$;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
