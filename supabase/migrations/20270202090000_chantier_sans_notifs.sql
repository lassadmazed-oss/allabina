-- الحضيرة بلا إشعارات (28/11/2026، صاحب المشروع: «les notifications donc الكل نحبهم يظهروا للإدارة باهي. الحظيرة
-- ما عنده علاش يظهر لها … دونك نحي النوتيفيكاسيون من الحظيرة. دونك اللي يبدا عنده حظيرة يجي واحد نوتيفيكاسيون ويقول
-- له صادق، ومع كيفاش يصادق؟ … كان الإدارة دونك تصادق، معناها هو عون إداري صحيح في الإدارة، أما ما يصدقش.»).
--
-- إشعار رابطو حضيرة (/admin/chantiers/<المشروع>…، الرابط بلا لغة) ما يوصلش لواحد من فريق الحضيرة هذيكا
-- (project_members): لا مهامّ، لا تقرير رجع ولّا تصادق عليه، لا «تقرير يستنّى المصادقة»، لا مشكل في التقرير، لا تسبقة،
-- لا قرار على طلب سلعة ولّا نقلة. الإدارة اللي موش في الفريق يوصلها كلّ شيء كيما قبل. المصادقة نفسها (الكود):
-- اللي في فريق الحضيرة ما يصادقش على تقاريرها (lib/sites.ts accessOf).
--
-- ما يتنحّى حتّى شيء: مفتاح notification_settings.site_team (مسكّر). كي يتحلّ، الفريق يرجعلو كلّ شيء كيما كان.
-- الإشعارات اللي وصلت قبل لفريق الحضيرة وما تقراوش تتعلّم مقروءة (ما تتمسحش).

create table if not exists notification_settings (
  id boolean primary key default true check (id),
  -- فريق الحضيرة يوصلو إشعارات حضيرتو؟ لا، بكلمة صاحب المشروع
  site_team boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references users(id)
);
insert into notification_settings (id) values (true) on conflict (id) do nothing;
alter table notification_settings enable row level security;

create or replace function notifications_site_team_guard() returns trigger
language plpgsql as $$
declare
  site text;
begin
  if coalesce((select s.site_team from notification_settings s where s.id), false) then
    return new;
  end if;
  -- uuid كامل برك: رابط آخر ما يتمسّش، والتحويل ما يطيّحش الإشعار
  site := substring(coalesce(new.link, '') from '^/admin/chantiers/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})');
  if site is not null and exists (select 1 from project_members m where m.project_id = site::uuid and m.user_id = new.user_id) then
    return null;
  end if;
  return new;
end $$;

drop trigger if exists notifications_site_team_trg on notifications;
create trigger notifications_site_team_trg before insert on notifications
  for each row execute function notifications_site_team_guard();

-- اللي وصل قبل لفريق الحضيرة على حضيرتو، وما تقراش: مقروء
update notifications n
   set read_at = now()
  from project_members m
 where n.read_at is null
   and n.user_id = m.user_id
   and substring(coalesce(n.link, '') from '^/admin/chantiers/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})') = m.project_id::text;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
