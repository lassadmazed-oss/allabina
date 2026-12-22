-- كونتوات المنتوجات متاع الإدارة (سيف، 22/12/2026): «نحبّو نعملو des comptes يدخّلو لنا les produits الموجودين في السوق …
-- اصنع لي 2 كونت illimité … هذوما متاع الإدارة، أنا نعطيهم اللي نحبّ من الخدّامة»، ثمّ «ابدا».
--
-- 1. suppliers.is_house: شركة وحدة «اللَّبنة»، متاع الإدارة. منتوجاتها في الكاتالوج بلا حدّ وبلا باك؛ هي ما تبانش في
--    «شركاء اللّبنة» ولا في الاشتراكات.
-- 2. house_members: حسابات الدخول اللي يهبّطو في منتوجاتها (زوز اليوم، وأكثر كي يحبّ). الدخول لكلّ واحد وحدو،
--    والقائمة مشتركة: منتوج ما يتهبّطش مرّتين.
-- 3. partner_articles.entered_by: شكون هبّط المنتوج.

-- ── 1. the management's own company ──
alter table suppliers add column if not exists is_house boolean not null default false;
comment on column suppliers.is_house is 'متاع الإدارة (22/12/2026): منتوجات السوق باسم اللَّبنة — بلا باك، بلا حدّ، وموش شريك';
create unique index if not exists suppliers_one_house on suppliers (is_house) where is_house;

-- ── 2. who enters its products ──
create table if not exists house_members (
  user_id uuid primary key references users (id) on delete cascade,
  created_by uuid references users (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table house_members enable row level security;

-- ── 3. who entered an item ──
alter table partner_articles add column if not exists entered_by uuid references users (id) on delete set null;
create index if not exists partner_articles_entered_by_idx on partner_articles (entered_by) where entered_by is not null;

-- ── the social posts: «شريك جديد» never for the management's own company ──
create or replace function social_post_from_supplier() returns trigger
language plpgsql as $$
begin
  if new.status = 'active' and (tg_op = 'INSERT' or old.status is distinct from 'active')
     and new.company_name not like '%(مثال)' and not new.is_house
     and coalesce(current_setting('labina.quiet', true), '') <> 'on' then
    insert into social_posts (source_kind, supplier_id) values ('partner', new.id) on conflict do nothing;
  elsif tg_op = 'UPDATE' and old.status = 'active' and new.status <> 'active' then
    delete from social_posts where supplier_id = new.id and status in ('pending', 'scheduled');
  end if;
  return new;
exception when others then
  raise warning 'social_post_from_supplier: %', sqlerrm;
  return new;
end $$;

-- ── the bell: products come in by the dozen, so the team hears of the first one waiting, not of each ──
create or replace function on_partner_article_event() returns trigger
language plpgsql as $$
declare
  v_company text;
  v_house boolean;
begin
  if new.status = 'pending' and (tg_op = 'INSERT' or old.status is distinct from 'pending') then
    select s.company_name, s.is_house into v_company, v_house from suppliers s where s.id = new.supplier_id;
    if v_house and exists (select 1 from partner_articles a where a.supplier_id = new.supplier_id and a.status = 'pending' and a.id <> new.id) then
      return new;
    end if;
    perform notify_staff('suppliers.content', 'staff.article_pending',
      jsonb_build_object('ref', new.ref, 'name', new.name, 'company', v_company), '/admin/choix');
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status in ('published', 'refused') then
    perform notify_partner(new.supplier_id, 'article_decided',
      jsonb_build_object('ref', new.ref, 'name', new.name, 'status', new.status, 'note', left(coalesce(new.refuse_reason, ''), 160)),
      '/fournisseur/articles/' || new.id);
  end if;
  return new;
end $$;

-- email_confirmed_at null on purpose (its default is now()): the team is not told of a «new partner»
insert into suppliers (company_name, company_name_fr, status, is_house, email_confirmed_at)
select 'اللَّبنة', 'Al Labina', 'active', true, null
where not exists (select 1 from suppliers where is_house);

-- ── the session: a member's company is the management's (his own company first, if he has one) ──
create or replace function session_bundle(p_session uuid, p_user uuid) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'state', (select to_jsonb(s) from session_state(p_session, p_user) s limit 1),
    'profile', (select jsonb_build_object('id', u.id, 'kind', u.kind, 'full_name', u.full_name, 'email', u.email, 'status', u.status, 'display_prefs', u.display_prefs) from users u where u.id = p_user),
    'roles', coalesce((select jsonb_agg(r.code) from user_roles ur join roles r on r.id = ur.role_id where ur.user_id = p_user), '[]'::jsonb),
    'permissions', coalesce((select jsonb_agg(p.permission_code) from user_effective_permissions p where p.user_id = p_user), '[]'::jsonb),
    'supplier', coalesce(
      (select jsonb_build_object('id', s.id, 'status', s.status, 'is_house', s.is_house) from suppliers s where s.user_id = p_user),
      (select jsonb_build_object('id', s.id, 'status', s.status, 'is_house', true) from house_members m join suppliers s on s.is_house where m.user_id = p_user)
    ),
    'citizen', (select jsonb_build_object('id', c.id) from citizens c where c.user_id = p_user),
    'tasks', coalesce((select jsonb_agg(jsonb_build_object('task', t.task, 'project_id', t.project_id)) from user_tasks t where t.user_id = p_user), '[]'::jsonb)
  )
$$;

-- ── a new password signs the old phones out (only for a product account) ──
create or replace function end_house_sessions(p_user uuid) returns void
language sql
security definer
-- the schema this file runs in (public locally, v1 on the live project), fixed at creation
set search_path from current
as $$
  delete from auth.sessions s
  where s.user_id = p_user and exists (select 1 from house_members m where m.user_id = p_user)
$$;

-- ── what shows: the house has no pack and no limit (NULL = unlimited, lib/pack-limits.ts); is_house last ──
create or replace view partner_directory
with (security_invoker = true) as
select
  s.id as supplier_id, s.ref, s.company_name, s.trade, s.presentation, s.governorate_code, s.address, s.website,
  case when p.shows_phone then s.phone end as phone,
  p.code as pack_code, p.name_ar as pack_name_ar, p.name_fr as pack_name_fr,
  p.featured,
  case when not s.is_house then p.max_photos end as max_photos,
  case when not s.is_house then p.max_articles end as max_articles,
  p.sort as pack_sort,
  sub.starts_on, sub.ends_on,
  s.specialties, s.experience_years, s.order_number,
  (select m.id from partner_media m where m.supplier_id = s.id and m.is_logo limit 1) as logo_media_id,
  p.is_free and not s.is_house as is_free,
  s.tagline, s.tags, s.opening_hours, s.maps_url,
  s.company_name_fr, s.tagline_fr, s.presentation_fr,
  s.lat, s.lng, s.perk_label, s.perk_text, s.perk_label_fr, s.perk_text_fr,
  s.mission_types, s.availability, s.supply_mode,
  p.max_catalogs,
  case when not s.is_house then p.max_article_photos end as max_article_photos,
  p.max_ref_projects,
  p.max_collections, p.max_projects, p.max_project_photos,
  s.is_house
from suppliers s
left join lateral (
  select x.pack_code, x.starts_on, x.ends_on
  from partner_subscriptions x
  where x.supplier_id = s.id and x.status = 'active' and current_date >= x.starts_on and current_date < x.ends_on
  order by x.ends_on desc
  limit 1
) sub on true
join packs p on p.code = case
  -- any pack's row carries the house: its limits are lifted above, and it shows even with the free level closed
  when s.is_house then (select f.code from packs f order by f.is_free desc, f.featured, f.sort limit 1)
  else coalesce(
    sub.pack_code,
    (
      select f.code from packs f
      where f.is_free and f.is_active
        and (
          f.audience = 'all'
          or (f.audience = 'architect' and s.trade in ('architecte', 'architecteinterieur'))
          or (f.audience = 'supplier' and s.trade not in ('architecte', 'architecteinterieur'))
        )
      limit 1
    )
  )
end
where s.status = 'active';

revoke all on all tables in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
