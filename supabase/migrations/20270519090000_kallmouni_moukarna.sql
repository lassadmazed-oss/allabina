-- «كلّموني» تحت السوم + المقارنة بنفس الساعة (سيف، 28/12/2026: «إيه، ابني كلّموني ونحّي شريط ثبّت وصلّح المقارنة»).
--
-- 1. consultation_requests تقبل source = 'call_me': اسم ورقم برك، بلا أسئلة وبلا حساب وبلا رمز، ومعاه التقدير كيما
--    تحسب في الخادم. الفريق يتبلّغ بالجرس وبإيميل (باش يكلّمو بالوقت). ما يتبعث للزائر حتّى شيء.
-- 2. site_day_until: نهار واحد حتّى ساعة معيّنة. نهار مازال ما كملش يتقارن بنفس الساعة، موش بنهار كامل.
-- 3. site_stats: «كلّموني» يتحسب وحدو، موش وسط «طلبو استشارة».
-- 4. تطبيق Google (com.google.android.googlequicksearchbox) كان يتسجّل كيما موقع آخر: يولّي Google.
--
-- ما يتمسح حتّى مطلب وحتّى زيارة.

-- ── 1. «كلّموني» ─────────────────────────────────────────────
alter table consultation_requests drop constraint if exists consultation_requests_source_check;
alter table consultation_requests add constraint consultation_requests_source_check check (source in ('simulator', 'maison_eco', 'call_me'));

-- كيما قبل (20270505090000)، و«كلّموني» زادة يمشي بالإيميل للفريق
create or replace function on_consultation_request() returns trigger
language plpgsql as $$
begin
  -- each alert on its own: one failing never breaks the request, nor the other alert
  begin
    perform notify_staff('citizens.requests', 'staff.consultation', jsonb_build_object('name', new.full_name, 'source', new.source),
      '/admin/consultations/' || new.id);
  exception when others then null;
  end;
  if new.source = 'maison_eco' then
    begin
      perform queue_email('team', 'maison_eco', null, null,
        jsonb_strip_nulls(jsonb_build_object('name', new.full_name, 'phone', new.phone, 'ref', new.ref, 'locale', new.locale) || coalesce(new.house, '{}')),
        '/admin/consultations/' || new.id);
    exception when others then null;
    end;
  elsif new.source = 'call_me' then
    begin
      perform queue_email('team', 'call_me', null, null,
        jsonb_strip_nulls(jsonb_build_object('name', new.full_name, 'phone', new.phone, 'estimate', new.estimate)),
        '/admin/consultations/' || new.id);
    exception when others then null;
    end;
  end if;
  return new;
end $$;

-- ── 2. نهار واحد حتّى ساعة معيّنة ────────────────────────────
-- p_until: لحظة وسط النهار. known = false كي النهار فيه زوّار أمّا تفاصيلو تمسحت (أكثر من 90 يوم): نقعدو على النهار كامل.
create or replace function site_day_until(p_until timestamptz) returns jsonb
language sql stable as $$
  with d as (select (p_until at time zone 'Africa/Tunis')::date as day, ((p_until at time zone 'Africa/Tunis')::date::timestamp at time zone 'Africa/Tunis') as start_at),
  v as (
    select s.id, coalesce(s.user_id::text, s.visitor) as who
    from site_visits s, d
    where s.day = d.day and not s.team and s.started_at < p_until
  ),
  w as (select x.seconds from site_views x join v on v.id = x.visit_id where x.at < p_until)
  select jsonb_build_object(
    'day', d.day,
    'known', exists (select 1 from site_visits s where s.day = d.day)
      or not exists (select 1 from site_day_totals t where t.day = d.day and t.dim = 'all' and t.visits > 0),
    'visitors', (select count(distinct who)::int from v),
    'visits', (select count(*)::int from v),
    'views', (select count(*)::int from w),
    'seconds', (select coalesce(sum(seconds), 0)::bigint from w),
    'account', (select count(*)::int from users c where c.kind <> 'staff' and c.created_at >= d.start_at and c.created_at < p_until),
    'request', (select count(*)::int from housing_requests q where q.deleted_at is null and q.created_at >= d.start_at and q.created_at < p_until)
  )
  from d
$$;

-- ── 3. الأرقام: «كلّموني» وحدو ───────────────────────────────
create or replace function site_stats(p_from date, p_to date) returns jsonb
language sql stable as $$
  with r as (
    select t.day, t.dim, t.key, t.visitors, t.visits, t.views, t.seconds from site_day_totals t where t.day between p_from and p_to
    union all
    select l.day, l.dim, l.key, l.visitors, l.visits, l.views, l.seconds from site_live_rows(p_from, p_to) l
  ),
  biz as (
    select (c.created_at at time zone 'Africa/Tunis')::date as day, 'account' as what from users c
      where c.kind <> 'staff' and c.created_at >= (p_from::timestamp at time zone 'Africa/Tunis') and c.created_at < ((p_to + 1)::timestamp at time zone 'Africa/Tunis')
    union all
    select (q.created_at at time zone 'Africa/Tunis')::date, 'request' from housing_requests q
      where q.deleted_at is null and q.created_at >= (p_from::timestamp at time zone 'Africa/Tunis') and q.created_at < ((p_to + 1)::timestamp at time zone 'Africa/Tunis')
    union all
    select (q.created_at at time zone 'Africa/Tunis')::date, case when q.source = 'call_me' then 'call_me' else 'consultation' end from consultation_requests q
      where q.created_at >= (p_from::timestamp at time zone 'Africa/Tunis') and q.created_at < ((p_to + 1)::timestamp at time zone 'Africa/Tunis')
    union all
    select (q.created_at at time zone 'Africa/Tunis')::date, 'lead' from partner_leads q
      where q.created_at >= (p_from::timestamp at time zone 'Africa/Tunis') and q.created_at < ((p_to + 1)::timestamp at time zone 'Africa/Tunis')
    union all
    select (q.created_at at time zone 'Africa/Tunis')::date, 'card' from card_requests q
      where q.created_at >= (p_from::timestamp at time zone 'Africa/Tunis') and q.created_at < ((p_to + 1)::timestamp at time zone 'Africa/Tunis')
  )
  select jsonb_build_object(
    'since', least((select min(t.day) from site_day_totals t), (select min(s.day) from site_visits s)),
    'days', coalesce((select jsonb_agg(jsonb_build_object('day', d.day, 'visitors', d.visitors, 'visits', d.visits, 'views', d.views, 'seconds', d.seconds) order by d.day) from r d where d.dim = 'all'), '[]'::jsonb),
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object('dim', g.dim, 'key', g.key, 'visitors', g.visitors, 'visits', g.visits, 'views', g.views, 'seconds', g.seconds) order by g.visitors desc, g.views desc, g.key)
      from (select r.dim, r.key, sum(r.visitors)::int as visitors, sum(r.visits)::int as visits, sum(r.views)::int as views, sum(r.seconds)::bigint as seconds from r where r.dim <> 'all' group by r.dim, r.key) g
    ), '[]'::jsonb),
    'biz', coalesce((select jsonb_agg(jsonb_build_object('day', b.day, 'what', b.what, 'n', b.n)) from (select day, what, count(*)::int as n from biz group by day, what) b), '[]'::jsonb)
  )
$$;

-- ── 4. تطبيق Google = Google ─────────────────────────────────
update site_visits set source = 'google' where source = 'site:com.google.android.googlequicksearchbox';
insert into site_day_totals as t (day, dim, key, visitors, visits, views, seconds)
select day, dim, 'google', visitors, visits, views, seconds from site_day_totals
where dim = 'source' and key = 'site:com.google.android.googlequicksearchbox'
on conflict (day, dim, key) do update set
  visitors = t.visitors + excluded.visitors, visits = t.visits + excluded.visits, views = t.views + excluded.views, seconds = t.seconds + excluded.seconds;
delete from site_day_totals where dim = 'source' and key = 'site:com.google.android.googlequicksearchbox';

-- functions never run from the public key (tests/guards.test.ts)
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
