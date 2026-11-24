-- قصّة النجاح مهمّة وحدها — صاحب المشروع، 25/11/2026 (كلام منطوق):
-- «قصة النجاح راهي ميسيون وحدها. ينجم يكون فيها تصوير بروفيسيونيل وإكيب وحدها تخدمها … نعطيها لزوز ولا
--  ثلاثة من الناس، اللي يمشي الصباح واللي يمشي العشية، ونعطيها للاركتيكت اللي ماشي يصور وللانجينير اللي
--  ماشي يصور … مش مربوطة بحاجتين، وقصة وحدها.»
--
-- كانت القصّة مربوطة بشيئين: علامة «يحضّر قصّة النجاح» على الشخص، وأن يكون في فريق أشغال الحضيرة.
--
-- 1. `site_story_members`: المكلَّفون بقصّة هذه الحضيرة، كلٌّ بوقته (الصباح، العشية، أيّ وقت). التكليف هو
--    الباب: من كُلّف يحضّر قصّة هذه الحضيرة ولو لم يكن في فريق أشغالها، ولا يرى من الحضيرة غير قصّتها.
-- 2. صفة «مصوّر»: حسابٌ للتصوير وحده («إكيب وحدها») — يدخل فضاء الحضائر ولا يرى إلّا ما كُلّف به.
-- 3. إشعار لمن كُلّف: «تكلّفت بقصّة نجاح».

-- ── 1. فريق القصّة ──────────────────────────────────────────
create table site_story_members (
  project_id uuid not null references projects (id) on delete cascade,
  user_id uuid not null references users (id) on delete cascade,
  shift text not null default 'any' check (shift in ('morning', 'evening', 'any')),
  added_by uuid references users (id),
  added_at timestamptz not null default now(),
  primary key (project_id, user_id)
);
create index site_story_members_user_idx on site_story_members (user_id);
alter table site_story_members enable row level security;

-- ── 2. صفة المصوّر ──────────────────────────────────────────
insert into roles (code, name_ar, name_fr, kind, sort) values
  ('photographe', 'مصوّر', 'Photographe', 'staff', 14)
on conflict (code) do nothing;

insert into role_permissions (role_id, permission_code)
select r.id, p.code
from (values
  ('photographe', 'sites.work')
) as m (role_code, permission_code)
join roles r on r.code = m.role_code
join permissions p on p.code = m.permission_code
on conflict do nothing;

-- ── 3. الإشعار ──────────────────────────────────────────────
-- القائمة كلّها تُعاد كتابتها مع كلّ نوع جديد (كما في 20270103093000_chef_jour.sql).
alter table notifications drop constraint if exists notifications_kind_check;
alter table notifications add constraint notifications_kind_check
  check (kind in (
    'request_status', 'account', 'details_request', 'rfq', 'quote_accepted', 'quote_declined', 'order_sent', 'client_offer',
    'staff.request_new', 'staff.offer_answered', 'staff.complement', 'staff.pro_application', 'staff.ad_request',
    'staff.report_submitted', 'staff.estimate_submitted', 'staff.partner_signup', 'staff.pack_request',
    'partner.lead', 'partner.chosen', 'staff.partner_lead',
    'staff.password_reset', 'staff.citizen_new',
    'staff.site_need', 'site_need_decided',
    'story_mission'
  ));

-- من كُلّف بقصّة يُشعَر بها (إلّا إذا كلّف نفسه): المرجع، والوقت، والرابط إلى القصّة نفسها
create or replace function on_story_member_added() returns trigger
language plpgsql as $$
begin
  if new.added_by is distinct from new.user_id then
    insert into notifications (user_id, kind, payload, link)
    select new.user_id, 'story_mission', jsonb_build_object('ref', p.ref, 'shift', new.shift), '/admin/chantiers/' || new.project_id || '/histoire'
    from projects p where p.id = new.project_id;
  end if;
  return new;
end $$;
drop trigger if exists site_story_members_notify_trg on site_story_members;
create trigger site_story_members_notify_trg after insert on site_story_members
  for each row execute function on_story_member_added();

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
