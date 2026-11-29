-- «حضيرتك» — تنبيه في الجرس للحريف كي الإدارة تصادق على تقرير (29/11/2026، سيف: «زيد التنبيه في الجرس كي يتصادق تقرير»).
-- الحريف يتفرّج برك (lib/client-site.ts): التقرير يوصلو كان بعد مصادقة الإدارة، والتنبيه يقولّو اللي فمّا نهار جديد يتشاف.
--   - لكلّ حريف عندو مطلب مربوط بالمشروع (housing_requests.project_id)، تنبيه واحد على كلّ تقرير.
--   - الرابط لصفحة «حضيرتك» متاع مطلبو، على النهار هذاكا.
--   - في الجرس برك: ما فمّا لا SMS لا إيميل (الإيميلات تمشي من طابور notification_emails، وهذا ما يكتبش فيه).
--   - فريق الحضيرة ما يتبدّلّو شي (on_site_report_reviewed كيف ما هي).

-- ── 1. الأنواع ──────────────────────────────────────────────
-- القائمة كلّها تُعاد كتابتها مع كلّ نوع جديد (من 20270206090000_notifs_comptes.sql؛ 20270207 و20270208 ما بدّلوهاش)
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
    'staff.story_media',
    'client_site_report'
  ));

-- ── 2. تقرير تصادق عليه ← الحريف ─────────────────────────────
-- حريف عندو زوز مطالب على نفس المشروع: تنبيه واحد، على مطلبو الأحدث
create or replace function on_site_report_for_client() returns trigger
language plpgsql as $$
begin
  if new.status <> 'validated' or old.status is not distinct from 'validated' then
    return new;
  end if;
  insert into notifications (user_id, kind, request_id, payload, link)
  select distinct on (c.user_id)
         c.user_id, 'client_site_report', r.id,
         jsonb_build_object('ref', r.ref, 'date', new.report_date),
         '/citoyen/demandes/' || r.id || '/chantier#r-' || to_char(new.report_date, 'YYYY-MM-DD')
    from housing_requests r
    join citizens c on c.id = r.citizen_id
    join users u on u.id = c.user_id and u.status = 'active'
   where r.project_id = new.project_id
   order by c.user_id, r.created_at desc;
  return new;
end $$;

drop trigger if exists site_reports_client_trg on site_reports;
create trigger site_reports_client_trg after update of status on site_reports
  for each row execute function on_site_report_for_client();

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
