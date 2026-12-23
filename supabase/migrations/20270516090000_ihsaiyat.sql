-- «الإحصائيات» (سيف، 23/12/2026: «i want a full statistics page with analytics, all the data of the website visitors …
-- all the users' names, phone numbers, when they entered, what they saw, what they did»).
--
-- 1. العلامة stats.read: المدير العامّ وحدو (واللي يعطيهالو هو من بطاقة صلاحيات الشخص).
-- 2. الزيارات: site_visits (دخلة)، site_views (كلّ صفحة تشافت)، site_events (سؤال في المحاكي، ضغطة على الرقم…).
--    بلا كعكة وبلا عنوان شبكة: الزائر اللي بلا حساب رقم متاع نهارو برك (بصمة مخلوطة بملح عشوائي site_salts
--    يتمسح في الغد، فما عادش ينجّم حتّى حدّ يرجّعها لشخص). صاحب الحساب: زيارتو مربوطة بحسابو.
-- 3. site_day_totals: مجموع كلّ نهار، يقعد ديما. التفاصيل تتمسح بعد 90 يوم (site_visits_rollup، كلّ ليلة).
-- 4. الدوال: site_visit_record (التسجيل)، site_stats (الأرقام)، site_now (شكون توّا)، site_people (الناس الكلّ).
--
-- الترحيلة تزيد برك: ما تمسّ حتّى جدول موجود.

-- ── 1. العلامة ───────────────────────────────────────────────
insert into permissions (code, module, label_ar, label_fr) values
  ('stats.read', 'users',
   'يشوف الإحصائيات: زوّار الموقع، والناس الكلّ بأرقامهم وشنوّة شافو وشنوّة عملو',
   'Consulte les statistiques : visiteurs du site, et toutes les personnes avec leur numéro, ce qu’elles ont vu et fait')
on conflict (code) do nothing;

insert into role_permissions (role_id, permission_code)
select r.id, p.code
from (values ('super_admin', 'stats.read')) as m (role_code, permission_code)
join roles r on r.code = m.role_code
join permissions p on p.code = m.permission_code
on conflict do nothing;

-- ── 2. الزيارات ──────────────────────────────────────────────
create table if not exists site_salts (
  day date primary key,
  salt text not null
);

create table if not exists site_visits (
  id uuid primary key default gen_random_uuid(),
  day date not null,
  visitor text not null check (length(visitor) between 8 and 40),
  -- حساب تمسح: زياراتو تتمسح معاه (المجاميع في site_day_totals تقعد، وما فيهاش أسامي)
  user_id uuid references users (id) on delete cascade,
  team boolean not null default false,
  source text not null default 'direct' check (length(source) <= 80),
  device text not null default 'phone' check (device in ('phone', 'tablet', 'computer')),
  os text check (os is null or length(os) <= 20),
  browser text check (browser is null or length(browser) <= 20),
  country text check (country is null or length(country) <= 2),
  region text check (region is null or length(region) <= 3),
  city text check (city is null or length(city) <= 60),
  locale text check (locale is null or locale in ('ar', 'fr')),
  landing text not null check (length(landing) <= 120),
  views integer not null default 0,
  started_at timestamptz not null default now(),
  last_at timestamptz not null default now()
);
create index if not exists site_visits_day_idx on site_visits (day);
create index if not exists site_visits_visitor_idx on site_visits (visitor, last_at desc);
create index if not exists site_visits_user_idx on site_visits (user_id, started_at desc) where user_id is not null;
create index if not exists site_visits_last_idx on site_visits (last_at desc);

create table if not exists site_views (
  -- رقم يصنعو المتصفّح لكلّ صفحة: بيه يوصل «قدّاش قعد فيها»
  id uuid primary key,
  visit_id uuid not null references site_visits (id) on delete cascade,
  at timestamptz not null default now(),
  page text not null check (length(page) <= 120),
  item text check (item is null or length(item) <= 100),
  seconds integer not null default 0 check (seconds between 0 and 3600)
);
create index if not exists site_views_visit_idx on site_views (visit_id, at);

create table if not exists site_events (
  id bigint generated always as identity primary key,
  visit_id uuid not null references site_visits (id) on delete cascade,
  at timestamptz not null default now(),
  name text not null check (length(name) <= 40),
  step text check (step is null or length(step) <= 60)
);
create index if not exists site_events_visit_idx on site_events (visit_id, at);

-- ── 3. مجموع كلّ نهار ────────────────────────────────────────
create table if not exists site_day_totals (
  day date not null,
  dim text not null check (length(dim) <= 20),
  key text not null check (length(key) <= 230),
  visitors integer not null default 0,
  visits integer not null default 0,
  views integer not null default 0,
  seconds bigint not null default 0,
  primary key (day, dim, key)
);

alter table site_salts enable row level security;
alter table site_visits enable row level security;
alter table site_views enable row level security;
alter table site_events enable row level security;
alter table site_day_totals enable row level security;

-- ── 4. التسجيل ───────────────────────────────────────────────
-- p_who: بصمة الجهاز من الخادم (بلا عنوان الشبكة نفسو). p_prev: آخر صفحة تسجّلت في نفس النافذة، هي اللي تربط بالضبط:
-- واحد دخل لحسابو في نفس النافذة، زيارتو الكلّ تولّي متاعو؛ وإلّا زيارة بلا حساب ما تتلصق بحتّى حساب.
-- يرجّع false كي p_prev مازالت ما وصلتش (رسالة «خرج» سبقت رسالة «دخل»): الخادم يستنّى شويّة ويعاود (app/api/visite).
create or replace function site_visit_record(
  p_who text,
  p_user uuid,
  p_view uuid,
  p_page text,
  p_item text,
  p_prev uuid,
  p_prev_seconds integer,
  p_events jsonb,
  p_source text,
  p_device text,
  p_os text,
  p_browser text,
  p_country text,
  p_region text,
  p_city text,
  p_locale text
) returns boolean
language plpgsql as $$
declare
  v_day date := (now() at time zone 'Africa/Tunis')::date;
  v_salt text;
  v_visitor text;
  v_user uuid := p_user;
  v_team boolean := false;
  v_visit uuid;
  v_owner uuid;
  v_prev boolean := true;
begin
  select salt into v_salt from site_salts where day = v_day;
  if v_salt is null then
    insert into site_salts (day, salt) values (v_day, gen_random_uuid()::text || gen_random_uuid()::text) on conflict (day) do nothing;
    select salt into v_salt from site_salts where day = v_day;
  end if;
  v_visitor := left(encode(sha256(convert_to(p_who || v_salt, 'UTF8')), 'hex'), 24);

  -- زوز رسائل من نفس الجهاز في نفس اللحظة: وحدة بعد وحدة، باش ما يتحلّوش زوز زيارات
  perform pg_advisory_xact_lock(hashtextextended(v_visitor, 23122026));

  if v_user is not null then
    select u.kind = 'staff' into v_team from users u where u.id = v_user;
    if not found then
      v_user := null;
      v_team := false;
    end if;
  end if;

  -- وقت الصفحة اللي فاتت
  if p_prev is not null then
    v_prev := exists (select 1 from site_views where id = p_prev);
    if coalesce(p_prev_seconds, 0) > 0 then
      update site_views set seconds = greatest(seconds, least(p_prev_seconds, 1800)) where id = p_prev and at > now() - interval '12 hours';
    end if;
    select s.id, s.user_id into v_visit, v_owner
    from site_views w join site_visits s on s.id = w.visit_id
    where w.id = p_prev and s.last_at > now() - interval '30 minutes';
    -- خرج من حسابو، ولّا حساب آخر في نفس النافذة: زيارة جديدة (كان فمّا صفحة جديدة برك: وقت الخروج يتكتب وبس)
    if v_visit is not null and p_view is not null and v_owner is not null and v_owner is distinct from v_user then
      v_visit := null;
    end if;
  end if;

  -- صفحة تحلّت من جديد: آخر زيارة لنفس الحساب، ولّا لنفس الجهاز بلا حساب
  if v_visit is null and p_view is not null then
    if v_user is not null then
      select s.id into v_visit from site_visits s
      where s.user_id = v_user and s.last_at > now() - interval '30 minutes' order by s.last_at desc limit 1;
    else
      select s.id into v_visit from site_visits s
      where s.visitor = v_visitor and s.user_id is null and s.last_at > now() - interval '30 minutes' order by s.last_at desc limit 1;
    end if;
  end if;

  if v_visit is null then
    if p_view is null then
      return v_prev;
    end if;
    -- حماية من الإغراق: 20 000 زيارة في النهار، و60 لنفس الجهاز
    if (select count(*) from site_visits where day = v_day) >= 20000
      or (select count(*) from site_visits where day = v_day and visitor = v_visitor) >= 60 then
      return v_prev;
    end if;
    insert into site_visits (day, visitor, user_id, team, source, device, os, browser, country, region, city, locale, landing)
    values (v_day, v_visitor, v_user, v_team, p_source, p_device, p_os, p_browser, p_country, p_region, p_city, p_locale, p_page)
    returning id into v_visit;
  end if;

  if p_view is not null then
    -- 400 صفحة في زيارة وحدة: موش إنسان
    if (select views from site_visits where id = v_visit) >= 400 then
      return v_prev;
    end if;
    insert into site_views (id, visit_id, page, item) values (p_view, v_visit, p_page, p_item) on conflict (id) do nothing;
    if found then
      update site_visits set views = views + 1 where id = v_visit;
    end if;
  end if;

  update site_visits set last_at = now(), user_id = coalesce(user_id, v_user), team = team or v_team where id = v_visit;

  if jsonb_typeof(p_events) = 'array' and (select count(*) from site_events where visit_id = v_visit) < 300 then
    insert into site_events (visit_id, name, step)
    select v_visit, left(e ->> 'n', 40), left(e ->> 's', 60)
    from jsonb_array_elements(p_events) with ordinality as x (e, i)
    where e ->> 'n' is not null
    order by i
    limit 20;
  end if;
  return v_prev;
end
$$;

-- ── 5. الأرقام ───────────────────────────────────────────────
-- «زائر» = شخص في نهار: اللي يرجع في نهار آخر يتحسب مرّة أخرى (بلا كعكة ما نعرفوهش). فمجموع الأيّام هو العدد بالضبط،
-- وتقعد صحيحة حتّى بعد ما تتمسح التفاصيل. الفريق ما يتحسبش.
create or replace function site_live_rows(p_from date, p_to date)
returns table (day date, dim text, key text, visitors integer, visits integer, views integer, seconds bigint)
language sql stable as $$
  with v as (
    select s.*, coalesce(s.user_id::text, s.visitor) as who
    from site_visits s
    where s.day between p_from and p_to
      and not s.team
      and not exists (select 1 from site_day_totals t where t.day = s.day)
  ),
  w as (
    select x.visit_id, v.day, v.who, x.page, x.item, x.seconds
    from site_views x join v on v.id = x.visit_id
  ),
  sums as (select visit_id, count(*) as n, sum(w.seconds) as secs from w group by visit_id),
  vv as (
    select v.*, coalesce(sums.n, 0) as n, coalesce(sums.secs, 0) as secs
    from v left join sums on sums.visit_id = v.id
  ),
  ev as (
    select v.day, v.who, e.visit_id, e.id, e.name, e.step
    from site_events e join v on v.id = e.visit_id
  ),
  -- المحاكي: كلّ سؤال وصلّو، ووين وقف اللي ما كمّلش (step = «رقم:سؤال»)
  sim as (
    select ev.day, ev.who, ev.visit_id, ev.step, nullif(substring(ev.step from '^[0-9]+'), '')::int as pos, ev.id
    from ev where ev.name = 'sim_step' and ev.step is not null
  ),
  stop as (
    select distinct on (sim.visit_id) sim.day, sim.who, sim.visit_id, sim.step
    from sim
    where not exists (select 1 from ev d where d.visit_id = sim.visit_id and d.name = 'sim_done')
    order by sim.visit_id, sim.pos desc nulls last, sim.id desc
  )
  select vv.day, 'all', '', count(distinct who)::int, count(*)::int, sum(n)::int, sum(secs)::bigint from vv group by vv.day
  union all
  select vv.day, d.dim, d.key, count(distinct who)::int, count(*)::int, sum(n)::int, sum(secs)::bigint
  from vv cross join lateral (values
    ('source', vv.source),
    ('device', vv.device),
    ('os', vv.os),
    ('browser', vv.browser),
    ('place', case when vv.country is null then null else vv.country || coalesce(':' || vv.region, '') end),
    ('locale', vv.locale),
    ('landing', vv.landing),
    ('hour', to_char(vv.started_at at time zone 'Africa/Tunis', 'HH24')),
    ('account', case when vv.user_id is null then 'no' else 'yes' end),
    ('depth', case when vv.n <= 1 then 'one' else 'more' end)
  ) as d (dim, key)
  where d.key is not null
  group by vv.day, d.dim, d.key
  union all
  select w.day, 'page', w.page, count(distinct who)::int, count(distinct visit_id)::int, count(*)::int, sum(w.seconds)::bigint from w group by w.day, w.page
  union all
  select w.day, 'item', w.page || ' ' || w.item, count(distinct who)::int, count(distinct visit_id)::int, count(*)::int, sum(w.seconds)::bigint
  from w where w.item is not null group by w.day, w.page, w.item
  union all
  select ev.day, 'event', ev.name, count(distinct who)::int, count(distinct visit_id)::int, count(*)::int, 0::bigint from ev group by ev.day, ev.name
  union all
  select sim.day, 'simstep', sim.step, count(distinct who)::int, count(distinct visit_id)::int, count(*)::int, 0::bigint from sim group by sim.day, sim.step
  union all
  select stop.day, 'simstop', stop.step, count(distinct who)::int, count(*)::int, count(*)::int, 0::bigint from stop group by stop.day, stop.step
$$;

-- كلّ ليلة: الأيّام اللي كملت تتجمع، وتفاصيل أكثر من p_keep يوم تتمسح، والملح القديم زادة
create or replace function site_visits_rollup(p_keep integer default 90) returns jsonb
language plpgsql as $$
declare
  v_today date := (now() at time zone 'Africa/Tunis')::date;
  v_day date;
  v_days integer := 0;
  v_gone integer := 0;
begin
  for v_day in
    select distinct s.day from site_visits s
    where s.day < v_today and not exists (select 1 from site_day_totals t where t.day = s.day)
    order by 1
  loop
    insert into site_day_totals (day, dim, key, visitors, visits, views, seconds)
    select r.day, r.dim, r.key, r.visitors, r.visits, r.views, r.seconds from site_live_rows(v_day, v_day) r
    on conflict do nothing;
    -- نهار فيه الفريق وحدو: سطر بالأصفار، باش ما يتعاودش كلّ ليلة
    insert into site_day_totals (day, dim, key) values (v_day, 'all', '') on conflict do nothing;
    v_days := v_days + 1;
  end loop;
  delete from site_visits where day < v_today - greatest(p_keep, 30);
  get diagnostics v_gone = row_count;
  delete from site_salts where day < v_today;
  return jsonb_build_object('days', v_days, 'removed', v_gone);
end
$$;

-- أرقام فترة: الزيارات من المجاميع واللي مازال ما تجمعش، والحسابات والمطالب من جداولها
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
    select (q.created_at at time zone 'Africa/Tunis')::date, 'consultation' from consultation_requests q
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

-- شكون في الموقع توّا (آخر 5 دقايق)، بلا الفريق
create or replace function site_now() returns jsonb
language sql stable as $$
  with v as (select s.* from site_visits s where s.last_at > now() - interval '5 minutes' and not s.team)
  select jsonb_build_object(
    'count', (select count(*) from v),
    'people', coalesce((
      select jsonb_agg(jsonb_build_object('user_id', x.user_id, 'name', x.full_name, 'source', x.source, 'device', x.device, 'country', x.country, 'region', x.region, 'page', x.page, 'item', x.item, 'started_at', x.started_at, 'views', x.views) order by x.last_at desc)
      from (
        select v.*, u.full_name, p.page, p.item
        from v
        left join users u on u.id = v.user_id
        left join lateral (select w.page, w.item from site_views w where w.visit_id = v.id order by w.at desc limit 1) p on true
        order by v.last_at desc
        limit 30
      ) x
    ), '[]'::jsonb)
  )
$$;

-- ── 6. الناس الكلّ ───────────────────────────────────────────
-- آخر دخول للحساب: من auth.users برك، وما يرجّع شيء آخر منها
create or replace function account_last_logins()
returns table (user_id uuid, last_login timestamptz)
language sql stable security definer set search_path = ''
as $$
  select u.id, u.last_sign_in_at from auth.users u where u.deleted_at is null
$$;

-- الحسابات الكلّ، ومعاهم الحرفاء والشركات اللي مازالو بلا حساب. واحد عندو حساب حريف وشركة: سطر واحد بزوز أنواع.
create or replace function site_people(p_q text, p_type text, p_sort text, p_limit integer, p_offset integer) returns jsonb
language sql stable as $$
  with base as (
    select 'u' || u.id::text as key, u.id as user_id, c.id as citizen_id, s.id as supplier_id,
      u.full_name as name, coalesce(u.phone, c.phone, s.phone) as phone, coalesce(u.email, c.email, s.email) as email,
      s.company_name as company, coalesce(c.governorate_code, s.governorate_code) as governorate,
      u.kind = 'staff' as is_staff, (c.id is not null or u.kind = 'citizen') as is_client, (s.id is not null or u.kind = 'supplier') as is_company, true as has_account,
      u.status::text as status, u.created_at
    from users u
    left join citizens c on c.user_id = u.id and c.deleted_at is null
    left join suppliers s on s.user_id = u.id and s.deleted_at is null
    union all
    select 'c' || c.id::text, null, c.id, null, c.full_name, c.phone, c.email, null, c.governorate_code, false, true, false, false, 'none', c.created_at
    from citizens c where c.user_id is null and c.deleted_at is null
    union all
    select 's' || s.id::text, null, null, s.id, coalesce(nullif(trim(s.contact_name), ''), s.company_name), s.phone, s.email, s.company_name, s.governorate_code, false, false, true, false, 'none', s.created_at
    from suppliers s where s.user_id is null and s.deleted_at is null
  ),
  hit as (
    select b.* from base b
    where (coalesce(p_q, '') = ''
        or b.name ilike '%' || p_q || '%'
        or b.company ilike '%' || p_q || '%'
        or b.email ilike '%' || p_q || '%'
        or (regexp_replace(p_q, '[^0-9]', '', 'g') <> '' and regexp_replace(coalesce(b.phone, ''), '[^0-9]', '', 'g') like '%' || regexp_replace(p_q, '[^0-9]', '', 'g') || '%'))
      and case p_type
        when 'client' then b.is_client
        when 'company' then b.is_company
        when 'team' then b.is_staff
        when 'noaccount' then not b.has_account
        else true end
  ),
  full_rows as (
    select h.*, l.last_login, v.last_seen, v.visits, v.views, a.action as last_action, a.created_at as last_action_at,
      greatest(l.last_login, v.last_seen, a.created_at) as active_at
    from hit h
    left join account_last_logins() l on l.user_id = h.user_id
    left join lateral (select max(s.last_at) as last_seen, count(*)::int as visits, coalesce(sum(s.views), 0)::int as views from site_visits s where s.user_id = h.user_id) v on true
    left join lateral (select g.action, g.created_at from audit_logs g where g.actor_id = h.user_id order by g.created_at desc limit 1) a on true
  ),
  page as (
    select f.*, row_number() over (order by
      case when p_sort = 'new' then f.created_at end desc nulls last,
      case when p_sort = 'name' then f.name end asc nulls last,
      f.active_at desc nulls last, f.created_at desc) as pos
    from full_rows f
    order by pos
    limit greatest(1, least(p_limit, 5000)) offset greatest(0, p_offset)
  )
  select jsonb_build_object(
    'total', (select count(*) from hit),
    'counts', (select jsonb_build_object('all', count(*), 'client', count(*) filter (where is_client), 'company', count(*) filter (where is_company), 'team', count(*) filter (where is_staff), 'noaccount', count(*) filter (where not has_account)) from base),
    'people', coalesce((
      select jsonb_agg(to_jsonb(p) || jsonb_build_object('last_page', w.page, 'last_item', w.item) order by p.pos)
      from page p
      left join lateral (
        select x.page, x.item from site_visits s join site_views x on x.visit_id = s.id
        where s.user_id = p.user_id order by s.last_at desc, x.at desc limit 1
      ) w on true
    ), '[]'::jsonb)
  )
$$;

create index if not exists audit_logs_actor_time_idx on audit_logs (actor_id, created_at desc);

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
