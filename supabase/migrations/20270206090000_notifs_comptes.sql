-- إشعارات الحسابات والمتابعة — الدفعة الخامسة والأخيرة من «ديما تجي نوتيفيكاسيون أي حاجة» (28/11/2026، صاحب
-- المشروع: «إيه، ابدا»). الإشعار للّي يهمّو، موش للّي عمل الحاجة؛ ولا واحد لفريق الحضيرة.
--   1. الحقوق: أدوار واحد ولّا صلاحياتو تبدّلت، فضاء الإدارة تحلّ ولّا تسكّر ← هو (تتبعث من العمليات، lib/notify-user.ts:
--      القاعدة ما تعرفش شكون عمل التبديل؛ هنا الأنواع برك).
--   2. شركات في المتابعة (CRM) تعطات لواحد ← هو، إشعار واحد لكلّ واحد في كلّ مرّة (التوزيع بالجملة)، موش كي ياخذها لروحو.
--   3. شركة جات من رابط الدعوة وتسجّلت ← اللي يتابعها، ولّا اللي يتابعو الشركاء إن ما فمّاش.
--   4. شريك دلّ على شركة أخرى ← اللي يتابعو الشركاء.
--   5. صور وفيديوهات قصّة النجاح تزادت ← اللي يعمل المونتاج والنشر، إشعار واحد لكلّ رفعة، موش اللي رفعها (من العملية،
--      lib/actions/story-media.ts: الصور تتسجّل وحدة وحدة، والقاعدة ما تعرفش وين توفى الرفعة).

-- ── 1. الأنواع ──────────────────────────────────────────────
-- القائمة كلّها تُعاد كتابتها مع كلّ نوع جديد (من 20270203090000_notifs_clients.sql؛ 20270204 و20270205 ما بدّلوهاش)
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
    'staff.site_delivery',
    'partner.mission', 'staff.mission',
    'staff.site_transport', 'site_transport_decided',
    'staff.report_issue',
    'site_report_returned', 'site_report_validated',
    'site_task_assigned', 'site_task_done',
    'site_member_added', 'site_advance_given',
    'staff.site_need_approved',
    'staff.purchase_submitted', 'purchase_decided', 'staff.purchase_validated', 'purchase_quote_received',
    'order_cancelled', 'staff.invoice_recorded', 'invoice_paid',
    'project_lead_assigned',
    'staff.price_proposed', 'price_decided',
    'staff.material_proposed', 'material_decided',
    'staff.article_pending', 'article_decided',
    'staff.banner_pending', 'banner_decided',
    'partner_status', 'partner_verified',
    'pack_subscribed', 'pack_invoice_paid',
    'staff.model_submitted', 'model_decided',
    'mission_documents_shared',
    'request_assigned', 'staff.client_document', 'client_document_added', 'offer_withdrawn',
    'estimate_decided', 'staff.estimate_validated', 'staff.metre_validated',
    'account_rights_changed', 'admin_opened', 'admin_closed',
    'prospect_assigned', 'prospect_signed_up', 'staff.prospect_referred',
    'staff.story_media'
  ));

insert into notification_routes (kind, permission_code) values
  ('staff.prospect_referred', 'suppliers.followup'),
  ('staff.story_media', 'media.publish')
on conflict (kind) do nothing;

-- ── 2. شركات المتابعة ───────────────────────────────────────
-- جديدة (استيراد بالجملة، ولّا دلّ عليها شريك): اللي تعطاتلو، وإشعار واحد بعددها؛ واللي جات من شريك ← المتابعين
create or replace function on_prospects_added() returns trigger
language plpgsql as $$
begin
  insert into notifications (user_id, kind, payload, link)
  select p.owner_id, 'prospect_assigned',
         jsonb_build_object('ref', (array_agg(p.ref order by p.ref))[1], 'name', (array_agg(p.company_name order by p.ref))[1], 'count', count(*)),
         case when count(*) = 1 then '/admin/prospection/' || (array_agg(p.ref))[1] else '/admin/prospection' end
    from new_prospects p
    join users u on u.id = p.owner_id and u.status = 'active'
   where p.owner_id is distinct from p.created_by
   group by p.owner_id;

  insert into notifications (user_id, kind, payload, link)
  select distinct u.id, 'staff.prospect_referred',
         jsonb_build_object('ref', p.ref, 'name', p.company_name, 'by', (select s.company_name from suppliers s where s.id = p.referred_by)),
         '/admin/prospection/' || p.ref
    from new_prospects p
    cross join users u
    join user_effective_permissions e on e.user_id = u.id
   where p.referred_by is not null
     and u.kind = 'staff' and u.status = 'active'
     and e.permission_code = coalesce((select r.permission_code from notification_routes r where r.kind = 'staff.prospect_referred'), 'suppliers.followup');
  return null;
end $$;

drop trigger if exists partner_prospects_added_trg on partner_prospects;
create trigger partner_prospects_added_trg after insert on partner_prospects
  referencing new table as new_prospects
  for each statement execute function on_prospects_added();

-- تبدّل اللي يتابعها (التوزيع بالجملة ولّا البطاقة)، ولّا تسجّلت من رابط الدعوة
create or replace function on_prospects_changed() returns trigger
language plpgsql as $$
begin
  -- تعطات لواحد آخر: إشعار واحد لكلّ واحد، موش كي ياخذها لروحو
  insert into notifications (user_id, kind, payload, link)
  select n.owner_id, 'prospect_assigned',
         jsonb_build_object('ref', (array_agg(n.ref order by n.ref))[1], 'name', (array_agg(n.company_name order by n.ref))[1], 'count', count(*)),
         case when count(*) = 1 then '/admin/prospection/' || (array_agg(n.ref))[1] else '/admin/prospection' end
    from new_prospects n
    join old_prospects o on o.id = n.id
    join users u on u.id = n.owner_id and u.status = 'active'
   where n.owner_id is distinct from o.owner_id
     and n.owner_id is distinct from n.updated_by
   group by n.owner_id;

  -- تسجّلت (رابط الدعوة): اللي يتابعها
  insert into notifications (user_id, kind, payload, link)
  select n.owner_id, 'prospect_signed_up', jsonb_build_object('ref', n.ref, 'name', n.company_name), '/admin/prospection/' || n.ref
    from new_prospects n
    join old_prospects o on o.id = n.id
    join users u on u.id = n.owner_id and u.status = 'active'
   where o.supplier_id is null and n.supplier_id is not null;
  -- … وإن ما عندهاش شكون يتابعها: المتابعين
  insert into notifications (user_id, kind, payload, link)
  select distinct u.id, 'prospect_signed_up', jsonb_build_object('ref', n.ref, 'name', n.company_name), '/admin/prospection/' || n.ref
    from new_prospects n
    join old_prospects o on o.id = n.id
    cross join users u
    join user_effective_permissions e on e.user_id = u.id
   where o.supplier_id is null and n.supplier_id is not null and n.owner_id is null
     and u.kind = 'staff' and u.status = 'active' and e.permission_code = 'suppliers.followup';
  return null;
end $$;

drop trigger if exists partner_prospects_changed_trg on partner_prospects;
create trigger partner_prospects_changed_trg after update on partner_prospects
  referencing old table as old_prospects new table as new_prospects
  for each statement execute function on_prospects_changed();

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
