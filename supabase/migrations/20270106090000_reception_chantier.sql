-- استلام السلعة من صفحة الحضيرة — صاحب المشروع، 25/11/2026: «باهي كمّل استلام السلعة من صفحة الحضيرة».
--
-- ما كان: الاستلام يُسجَّل في صفحة الطلبية وحدها (purchases.receive)، وصاحبها يرى قائمة الشراءات والمشاريع
-- كلّها ومبالغ الطلبيات. رئيس المشروع الذي تصله السلعة في حضيرته لا يُعطى ذلك دون أن يُفتح له الباب كلّه.
--
-- 1. صلاحية جديدة للشخص: يسجّل استلام السلعة في حضيرته. تمرّ بباب الحضيرة: حضائر فريقه وحدها.
-- 2. `record_site_delivery`: نفس الاستلام (record_delivery)، بقفلٍ في القاعدة — الطلبية طلبية هذه الحضيرة،
--    لا طلبية حضيرة أخرى — وإشعارٌ لمن يحرّر الطلبيات: «وصلت السلعة».
-- لا جدول جديد: الاستلام هو الاستلام (deliveries)، أينما سُجّل.

-- ── 1. الصلاحية ─────────────────────────────────────────────
insert into permissions (code, module, label_ar, label_fr) values
  ('sites.receive', 'sites', 'يسجّل استلام السلعة في حضيرته: الكمّيات التي وصلت، وصورة وصل التسليم', 'Enregistrer la réception des fournitures sur son chantier : quantités livrées et photo du bon de livraison')
on conflict (code) do nothing;

-- من يطلب السلعة لحضيرته هو من تصله: نفس الأدوار التي زُرعت لها «يطلب سلعة لحضيرته»
insert into role_permissions (role_id, permission_code)
select r.id, p.code
from (values
  ('super_admin', 'sites.receive'),
  ('admin', 'sites.receive'),
  ('resp_technique', 'sites.receive'),
  ('chef_projet', 'sites.receive')
) as m (role_code, permission_code)
join roles r on r.code = m.role_code
join permissions p on p.code = m.permission_code
on conflict do nothing;

-- العلامتان جنباً لجنب في بطاقة الشخص: هذه من الشراءات، لكلّ المشاريع
update permissions set
  label_ar = 'يسجّل استلام السلعة على أيّ طلبية، من صفحة الشراءات',
  label_fr = 'Enregistrer la réception sur n’importe quelle commande, depuis les achats'
where code = 'purchases.receive';

-- ── 2. الإشعار ──────────────────────────────────────────────
-- القائمة كلّها تُعاد كتابتها مع كلّ نوع جديد (كما في 20270105090000_equipe_histoire.sql).
alter table notifications drop constraint if exists notifications_kind_check;
alter table notifications add constraint notifications_kind_check
  check (kind in (
    'request_status', 'account', 'details_request', 'rfq', 'quote_accepted', 'quote_declined', 'order_sent', 'client_offer',
    'staff.request_new', 'staff.offer_answered', 'staff.complement', 'staff.pro_application', 'staff.ad_request',
    'staff.report_submitted', 'staff.estimate_submitted', 'staff.partner_signup', 'staff.pack_request',
    'partner.lead', 'partner.chosen', 'staff.partner_lead',
    'staff.password_reset', 'staff.citizen_new',
    'staff.site_need', 'site_need_decided',
    'story_mission',
    'staff.site_delivery'
  ));

-- ── 3. الاستلام من الحضيرة ──────────────────────────────────
-- p_lines: [{"item": uuid, "quantity": number}, …] — كما في record_delivery، وهي التي تفحص الكمّيات وتبدّل حالة
-- الطلبية. هنا القفل الذي يخصّ الحضيرة: طلبيةٌ ليست لهذا المشروع لا تُستلَم من بابه. ومن يحرّر الطلبيات يُشعَر
-- (إلّا من سجّل الاستلام نفسه): المرجع، رقم الاستلام، وهل وصلت كاملة.
create or replace function record_site_delivery(
  p_project uuid, p_order uuid, p_received_on date, p_note_no text, p_note text, p_lines jsonb, p_actor uuid
) returns uuid
language plpgsql as $$
declare
  o purchase_orders;
  v_delivery uuid;
  v_ref text;
  v_status purchase_order_status;
begin
  select * into o from purchase_orders where id = p_order;
  if not found or o.project_id is distinct from p_project then
    raise exception 'order is not for this site';
  end if;

  v_delivery := record_delivery(p_order, p_received_on, p_note_no, p_note, p_lines, p_actor);

  select ref into v_ref from deliveries where id = v_delivery;
  select status into v_status from purchase_orders where id = p_order;
  insert into notifications (user_id, kind, payload, link)
  select distinct u.id, 'staff.site_delivery', jsonb_build_object('ref', o.ref, 'delivery', v_ref, 'status', v_status), '/admin/commandes/' || p_order
  from users u
  join user_effective_permissions e on e.user_id = u.id
  where u.kind = 'staff' and u.status = 'active' and e.permission_code = 'purchases.order' and u.id is distinct from p_actor;

  return v_delivery;
end $$;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
