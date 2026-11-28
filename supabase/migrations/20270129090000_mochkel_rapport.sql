-- «مشكل في الحضيرة» (28/11/2026، صاحب المشروع: «اعطيني الاشكاليه نتاع … تقرير اليوم في الحظيره … وابعث لي
-- دي نوتيفيكاسيون»).
--
-- ما يكتبو فريق الحضيرة في «مشكل أو حاجة ناقصة؟» (site_report_entries.issues) كان يتسجّل ساكت: الإدارة ما تعرف
-- بيه كان كي تحلّ التقرير. توّا يوصل إشعار للإدارة من وقتو، بنصّ المشكل واسم الحضيرة ورابط التقرير — حتّى قبل ما
-- يتبعث التقرير.
--   - يتبعث كي يتكتب المشكل أوّل مرّة، ولّا كي يتبدّل نصّو. تسجيل نفس الخطوة بنفس المشكل ما يعاودش يبعث.
--   - لمن يصادق على التقارير (sites.validate)، والطريق يتبدّل من notification_routes كيما الإشعارات الأخرى.
--   - اللي كتب المشكل ما يوصلوش إشعار باللي كتبو هو.

-- ── 1. نوع الإشعار ──────────────────────────────────────────
-- القائمة كلّها تُعاد كتابتها مع كلّ نوع جديد (كما في 20270113090000_naqla.sql)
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
    'staff.report_issue'
  ));

-- ── 2. لمن ─────────────────────────────────────────────────
insert into notification_routes (kind, permission_code) values ('staff.report_issue', 'sites.validate')
on conflict (kind) do nothing;

-- ── 3. الحدث ───────────────────────────────────────────────
create or replace function on_report_issue() returns trigger
language plpgsql as $$
declare
  issue text := nullif(trim(coalesce(new.issues, '')), '');
  r record;
begin
  if issue is null then
    return new;
  end if;
  -- نفس المشكل (الخطوة تتسجّل من جديد بلا ما يتبدّل): ما يتعاودش
  if tg_op = 'UPDATE' and nullif(trim(coalesce(old.issues, '')), '') is not distinct from issue then
    return new;
  end if;

  select s.ref, s.project_id, s.report_date, p.name as site, u.full_name as author
    into r
    from site_reports s
    join projects p on p.id = s.project_id
    left join users u on u.id = new.author_id
   where s.id = new.report_id;
  if not found then
    return new;
  end if;

  -- نفس اختيار notify_staff (الصلاحية الفعلية والطريق)، بلا صاحب المشكل
  insert into notifications (user_id, kind, payload, link)
  select distinct u.id, 'staff.report_issue',
         jsonb_build_object('ref', r.ref, 'date', r.report_date, 'site', r.site, 'name', r.author, 'issue', left(issue, 160)),
         '/admin/chantiers/' || r.project_id || '/rapport/' || to_char(r.report_date, 'YYYY-MM-DD') || '?step=envoi'
    from users u
    join user_effective_permissions e on e.user_id = u.id
   where u.kind = 'staff' and u.status = 'active'
     and u.id <> new.author_id
     and e.permission_code = coalesce((select x.permission_code from notification_routes x where x.kind = 'staff.report_issue'), 'sites.validate');
  return new;
end $$;

drop trigger if exists site_report_entries_issue_trg on site_report_entries;
create trigger site_report_entries_issue_trg after insert or update of issues on site_report_entries
  for each row execute function on_report_issue();

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
