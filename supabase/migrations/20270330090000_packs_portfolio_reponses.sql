-- المرحلة 1 — تطوير الباكات، ملفّ أعمال المعماري، كاتالوغ المزوّد، والردود الأربعة على الطلبات (06/12/2026)
--
-- 1. الباكات:
--    · سعة المزوّدين: الأساسي 59 (2 كاتالوغ، 25 منتوج، 4 صور/منتوج، 3 مشاريع مرجعية)،
--      المهني 119 (5 كاتالوغات، 120 منتوج، 6 صور/منتوج، 10 مشاريع مرجعية)،
--      المميّز 199 (12 كاتالوغ، بلا سقف منتوجات، 10 صور/منتوج، 25 مشروع مرجعي) + نصّ الخدمة المضافة.
--    · باقات المعماريين: بروفايل مجّاني (مفعّل تلقائياً للمعماري المقبول: 6 مشاريع، 8 صور/مشروع، مجموعتين)،
--      Studio اللّبنة (20 مشروع، 15 صورة، 5 مجموعات، سعر يُثبّت بعد تجربة صفاقس)،
--      Bureau للمكاتب (50 مشروع، 20 صورة، 10 مجموعات — غير مفعّل افتراضياً حتى التجربة).
-- 2. ملفّ أعمال المعماري (للمعماري والمعماري الداخلي): مجموعات + مشاريع + دور المعماري + خدمات المعماري.
-- 3. كاتالوغ المزوّد: كاتالوغات + مشاريع مرجعية + توريد وحدو/مع تركيب + توفّر + توصيل + مرحلة البناء.
-- 4. الردود الأربعة على طلبات المزوّد (نقدّم عرض · نطلب تفاصيل · نقترح بديل · نعتذر) وتوجيه الطلب لبديل،
--    وردود المعماري على المهمّة (طلب معطيات · عرض/أجل/أتعاب · قبول مبدئي · اعتذار).

-- ── 1. الباكات حسب الجمهور والسعات الجديدة ───────────────────────────────────

alter table packs
  add column if not exists audience text not null default 'supplier',
  add column if not exists max_catalogs smallint not null default 0,
  add column if not exists max_article_photos smallint not null default 4,
  add column if not exists max_ref_projects smallint not null default 0,
  add column if not exists max_collections smallint not null default 0,
  add column if not exists max_projects smallint not null default 0,
  add column if not exists max_project_photos smallint not null default 8,
  add column if not exists service_ar text,
  add column if not exists service_fr text,
  add column if not exists price_on_request boolean not null default false;

alter table packs drop constraint if exists packs_audience_check;
alter table packs add constraint packs_audience_check check (audience in ('supplier', 'architect', 'all'));
alter table packs drop constraint if exists packs_max_catalogs_check;
alter table packs add constraint packs_max_catalogs_check check (max_catalogs between 0 and 200);
alter table packs drop constraint if exists packs_max_article_photos_check;
alter table packs add constraint packs_max_article_photos_check check (max_article_photos between 1 and 30);
alter table packs drop constraint if exists packs_max_ref_projects_check;
alter table packs add constraint packs_max_ref_projects_check check (max_ref_projects between 0 and 200);
alter table packs drop constraint if exists packs_max_collections_check;
alter table packs add constraint packs_max_collections_check check (max_collections between 0 and 50);
alter table packs drop constraint if exists packs_max_projects_check;
alter table packs add constraint packs_max_projects_check check (max_projects between 0 and 200);
alter table packs drop constraint if exists packs_max_project_photos_check;
alter table packs add constraint packs_max_project_photos_check check (max_project_photos between 1 and 50);
alter table packs drop constraint if exists packs_service_ar_check;
alter table packs add constraint packs_service_ar_check check (service_ar is null or char_length(service_ar) <= 400);
alter table packs drop constraint if exists packs_service_fr_check;
alter table packs add constraint packs_service_fr_check check (service_fr is null or char_length(service_fr) <= 400);

-- مستوى مجّاني واحد لكلّ جمهور (المزوّد يبقي مجّانيه معطّلاً، والمعماري له بروفايله المجّاني المفعّل)
drop index if exists packs_one_free_idx;
create unique index if not exists packs_one_free_per_audience_idx on packs (audience) where is_free;

-- تحديث باقات المزوّدين الموجودة بالسعات والخدمات المرجعية (الأسعار 59 / 119 / 199 تبقى كما هي)
update packs
set
  audience = 'supplier',
  max_articles = 25,
  max_catalogs = 2,
  max_article_photos = 4,
  max_ref_projects = 3,
  service_ar = 'نجهّزوا معاه أوّل 5 بطاقات ونربطوهم بمراحل البناء',
  service_fr = 'Préparation des 5 premières fiches et liaison aux étapes de construction'
where code = 'essentiel';

update packs
set
  audience = 'supplier',
  max_articles = 120,
  max_catalogs = 5,
  max_article_photos = 6,
  max_ref_projects = 10,
  service_ar = 'إدخال من Excel، تحديث الأسعار والتوفّر، متابعة الطلبات وتقرير شهري',
  service_fr = 'Import Excel, mise à jour des prix et disponibilités, suivi des demandes et rapport mensuel'
where code = 'pro';

update packs
set
  audience = 'supplier',
  max_articles = 5000,
  max_catalogs = 12,
  max_article_photos = 10,
  max_ref_projects = 25,
  service_ar = 'إدارة الفروع ومناطق التوصيل، وحملة لمنتوج حسب الجهة والمرحلة مع تقرير نتائجها',
  service_fr = 'Gestion des succursales et zones de livraison, campagne produit par région et étape avec rapport'
where code = 'premium';

update packs set audience = 'supplier' where code = 'gratuit';

-- باقات المعماريين: بروفايل مجّاني (مفعّل)، Studio اللّبنة (يُثبّت سعره بعد تجربة صفاقس)، وBureau للمكاتب (مؤجّل)
insert into packs (
  code, name_ar, name_fr, monthly_price, annual_price, sells_monthly, sells_annual,
  max_photos, max_articles, max_catalogs, max_article_photos, max_ref_projects,
  max_collections, max_projects, max_project_photos,
  shows_phone, featured, has_banner, is_free, is_active, audience, price_on_request, sort,
  service_ar, service_fr
) values
(
  'architect-free', 'بروفايل مجّاني', 'Profil gratuit', 0, null, true, true,
  12, 0, 0, 4, 0,
  2, 6, 8,
  true, false, false, true, true, 'architect', false, 0,
  'صفحة أعمال برابط خاص، وطلبات لقاء من الحرفاء',
  'Page portfolio avec lien dédié et demandes de rendez-vous clients'
),
(
  'architect-studio', 'Studio اللّبنة', 'Studio Al Labina', 0, null, true, true,
  40, 0, 0, 4, 0,
  5, 20, 15,
  true, true, true, false, true, 'architect', true, 10,
  'دراسات حالة، ملفّ أعمال PDF باسمو، رزنامة توفّر وتقرير على التواصل',
  'Études de cas, portfolio PDF à son nom, calendrier de disponibilité et rapport de contacts'
),
(
  'architect-bureau', 'Bureau — للمكاتب', 'Bureau — Cabinets', 0, null, true, true,
  80, 0, 0, 4, 0,
  10, 50, 20,
  true, true, true, false, false, 'architect', true, 11,
  'حسابات للفريق وتوزيع المطالب والمهمّات داخل المكتب',
  'Comptes équipe et répartition des demandes et missions au sein du cabinet'
)
on conflict (code) do update set
  audience = excluded.audience,
  max_collections = excluded.max_collections,
  max_projects = excluded.max_projects,
  max_project_photos = excluded.max_project_photos,
  service_ar = excluded.service_ar,
  service_fr = excluded.service_fr;

-- ── 2. توسيع خدمات المعماري وطريقة التوريد لدى المزوّد ─────────────────────────

alter table suppliers
  add column if not exists supply_mode text not null default 'supply_only';

alter table suppliers drop constraint if exists suppliers_supply_mode_check;
alter table suppliers add constraint suppliers_supply_mode_check
  check (supply_mode in ('supply_only', 'supply_install', 'both'));

alter table suppliers drop constraint if exists suppliers_mission_types_check;
alter table suppliers add constraint suppliers_mission_types_check
  check (mission_types <@ array['avant_projet', 'etude', 'design_interieur', 'coordination', 'suivi']::text[]);

-- ── 3. ملفّ أعمال المعماري (مجموعات + مشاريع) وكاتالوغات ومشاريع المزوّد ─────

create table if not exists architect_collections (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references suppliers (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 2 and 80),
  name_fr text check (name_fr is null or char_length(trim(name_fr)) between 2 and 80),
  category text not null default 'maisons' check (category in ('maisons', 'villas', 'commerces', 'renovation', 'immeubles', 'interieur', 'autre')),
  sort smallint not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists architect_collections_supplier_idx on architect_collections (supplier_id, sort, created_at);
alter table architect_collections enable row level security;

create table if not exists supplier_catalogs (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references suppliers (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 2 and 80),
  name_fr text check (name_fr is null or char_length(trim(name_fr)) between 2 and 80),
  description text check (description is null or char_length(description) <= 400),
  sort smallint not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists supplier_catalogs_supplier_idx on supplier_catalogs (supplier_id, sort, created_at);
alter table supplier_catalogs enable row level security;

create table if not exists partner_projects (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references suppliers (id) on delete cascade,
  kind text not null check (kind in ('portfolio', 'reference')),
  collection_id uuid references architect_collections (id) on delete set null,
  title text not null check (char_length(trim(title)) between 2 and 120),
  title_fr text check (title_fr is null or char_length(trim(title_fr)) between 2 and 120),
  summary text check (summary is null or char_length(summary) <= 1200),
  summary_fr text check (summary_fr is null or char_length(summary_fr) <= 1200),
  governorate_code text references governorates (code),
  year smallint check (year is null or year between 1980 and 2035),
  area_m2 integer check (area_m2 is null or area_m2 between 10 and 100000),
  -- دور المعماري في المشروع (للمعماري والمعماري الداخلي)
  roles text[] not null default '{}' check (roles <@ array['avant_projet', 'etude', 'permis', 'execution', 'design_interieur', 'suivi']::text[]),
  -- نوع التدخّل للمزوّد في المشروع المرجعي (توريد وحدو / توريد مع تركيب)
  supply_mode text check (supply_mode is null or supply_mode in ('supply_only', 'supply_install')),
  sort smallint not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists partner_projects_supplier_idx on partner_projects (supplier_id, kind, sort, created_at desc);
alter table partner_projects enable row level security;

-- ربط صور المشاريع بجدول partner_media الموجود (نفس التخزين والحماية والتصغير التلقائي)
alter table partner_media
  add column if not exists project_id uuid references partner_projects (id) on delete cascade;

alter table partner_media drop constraint if exists partner_media_single_owner_check;
alter table partner_media add constraint partner_media_single_owner_check
  check (not (article_id is not null and project_id is not null));
alter table partner_media drop constraint if exists partner_media_logo_project_check;
alter table partner_media add constraint partner_media_logo_project_check
  check (not (is_logo and project_id is not null));
create index if not exists partner_media_project_idx on partner_media (project_id, sort, created_at) where project_id is not null;

-- ── 4. تطوير بطاقة منتوج المزوّد (كاتالوغ، توريد/تركيب، توفّر، توصيل، مرحلة) ──

alter table partner_articles
  add column if not exists catalog_id uuid references supplier_catalogs (id) on delete set null,
  add column if not exists supply_mode text not null default 'supply_only',
  add column if not exists availability text not null default 'in_stock',
  add column if not exists delivery_note text,
  add column if not exists stage_code text;

alter table partner_articles drop constraint if exists partner_articles_supply_mode_check;
alter table partner_articles add constraint partner_articles_supply_mode_check
  check (supply_mode in ('supply_only', 'supply_install', 'both'));
alter table partner_articles drop constraint if exists partner_articles_availability_check;
alter table partner_articles add constraint partner_articles_availability_check
  check (availability in ('in_stock', 'on_order', 'unavailable'));
alter table partner_articles drop constraint if exists partner_articles_delivery_note_check;
alter table partner_articles add constraint partner_articles_delivery_note_check
  check (delivery_note is null or char_length(delivery_note) <= 160);
alter table partner_articles drop constraint if exists partner_articles_stage_code_check;
alter table partner_articles add constraint partner_articles_stage_code_check
  check (stage_code is null or stage_code in ('gros_oeuvre', 'second_oeuvre', 'finitions', 'equipements', 'amenagement'));

-- تحديث النظرة partner_directory (نفس الأعمدة السابقة بالترتيب + الأعمدة الجديدة في الآخر)
create or replace view partner_directory
with (security_invoker = true) as
select
  s.id as supplier_id, s.ref, s.company_name, s.trade, s.presentation, s.governorate_code, s.address, s.website,
  case when p.shows_phone then s.phone end as phone,
  p.code as pack_code, p.name_ar as pack_name_ar, p.name_fr as pack_name_fr,
  p.featured, p.max_photos, p.max_articles, p.sort as pack_sort,
  sub.starts_on, sub.ends_on,
  s.specialties, s.experience_years, s.order_number,
  (select m.id from partner_media m where m.supplier_id = s.id and m.is_logo limit 1) as logo_media_id,
  p.is_free,
  s.tagline, s.tags, s.opening_hours, s.maps_url,
  s.company_name_fr, s.tagline_fr, s.presentation_fr,
  s.lat, s.lng, s.perk_label, s.perk_text, s.perk_label_fr, s.perk_text_fr,
  s.mission_types, s.availability, s.supply_mode,
  p.max_catalogs, p.max_article_photos, p.max_ref_projects,
  p.max_collections, p.max_projects, p.max_project_photos
from suppliers s
left join lateral (
  select x.pack_code, x.starts_on, x.ends_on
  from partner_subscriptions x
  where x.supplier_id = s.id and x.status = 'active' and current_date >= x.starts_on and current_date < x.ends_on
  order by x.ends_on desc
  limit 1
) sub on true
join packs p on p.code = coalesce(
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
where s.status = 'active';

-- تحديث النظرة choice_catalogue (نفس الأعمدة السابقة + الجديدة في الآخر)
create or replace view choice_catalogue
with (security_invoker = true) as
select
  x.article_id, x.ref, x.category_code, x.name, x.description, x.price, x.created_at,
  x.quantity_mode, x.area_factor, x.count_per_100m2, x.category_sort,
  x.supplier_id, x.partner_ref, x.company_name, x.trade, x.featured, x.pack_sort,
  x.family, x.logo_media_id,
  x.name_fr, x.description_fr, x.company_name_fr,
  x.catalog_id, x.supply_mode, x.availability, x.delivery_note, x.stage_code
from (
  select
    a.id as article_id, a.ref, a.category_code, a.name, a.description, a.price, a.created_at,
    c.quantity_mode, c.area_factor, c.count_per_100m2, c.sort as category_sort,
    d.supplier_id, d.ref as partner_ref, d.company_name, d.trade, d.featured, d.pack_sort,
    a.family, d.logo_media_id,
    d.max_articles,
    row_number() over (partition by a.supplier_id order by a.created_at, a.id) as rank_in_partner,
    a.name_fr, a.description_fr, d.company_name_fr,
    a.catalog_id, a.supply_mode, a.availability, a.delivery_note, a.stage_code
  from partner_articles a
  join choice_categories c on c.code = a.category_code and c.is_active
  join partner_directory d on d.supplier_id = a.supplier_id
  where a.status = 'published'
) x
where x.rank_in_partner <= x.max_articles;

-- ── 5. الردود الأربعة للمزوّد على طلبات التسعيرة + توجيه الطلب لمزوّد بديل ───

alter table purchase_request_suppliers
  add column if not exists response_kind text not null default 'pending',
  add column if not exists response_note text,
  add column if not exists responded_at timestamptz,
  add column if not exists responded_by uuid references users (id),
  add column if not exists supply_mode text,
  add column if not exists invited_at timestamptz not null default now();

alter table purchase_request_suppliers drop constraint if exists prs_response_kind_check;
alter table purchase_request_suppliers add constraint prs_response_kind_check
  check (response_kind in ('pending', 'quote', 'details', 'alternative', 'declined'));
alter table purchase_request_suppliers drop constraint if exists prs_response_note_check;
alter table purchase_request_suppliers add constraint prs_response_note_check
  check (response_note is null or char_length(response_note) <= 1000);
alter table purchase_request_suppliers drop constraint if exists prs_supply_mode_check;
alter table purchase_request_suppliers add constraint prs_supply_mode_check
  check (supply_mode is null or supply_mode in ('supply_only', 'supply_install'));

alter table supplier_quotes
  add column if not exists response_kind text not null default 'quote',
  add column if not exists supply_mode text not null default 'supply_only';

alter table supplier_quotes drop constraint if exists sq_response_kind_check;
alter table supplier_quotes add constraint sq_response_kind_check
  check (response_kind in ('quote', 'alternative'));
alter table supplier_quotes drop constraint if exists sq_supply_mode_check;
alter table supplier_quotes add constraint sq_supply_mode_check
  check (supply_mode in ('supply_only', 'supply_install'));

alter table supplier_quote_items
  add column if not exists alternative_text text;
alter table supplier_quote_items drop constraint if exists sqi_alternative_text_check;
alter table supplier_quote_items add constraint sqi_alternative_text_check
  check (alternative_text is null or char_length(alternative_text) <= 300);

-- رسائل التوضيح بين المزوّد والفريق على طلب التسعيرة
create table if not exists rfq_messages (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references purchase_requests (id) on delete cascade,
  supplier_id uuid not null references suppliers (id) on delete cascade,
  sender_kind text not null check (sender_kind in ('supplier', 'team')),
  sender_id uuid references users (id),
  body text not null check (char_length(trim(body)) between 2 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists rfq_messages_pair_idx on rfq_messages (request_id, supplier_id, created_at);
alter table rfq_messages enable row level security;

-- السماح بتوجيه الطلب لمزوّد بديل وتسجيل ردّ المزوّد ما دام المطلب مفتوحاً (submitted / validated)
create or replace function purchase_request_suppliers_guard() returns trigger
language plpgsql as $$
declare
  v_request uuid;
  v_status purchase_request_status;
begin
  if tg_op = 'DELETE' then
    v_request := old.request_id;
    select status into v_status from purchase_requests where id = v_request;
    if v_status is not null and v_status <> 'draft' then
      raise exception 'purchase request is locked — only a draft is edited';
    end if;
    return old;
  end if;

  v_request := new.request_id;
  select status into v_status from purchase_requests where id = v_request;
  if v_status is not null and v_status not in ('draft', 'submitted', 'validated') then
    raise exception 'purchase request is closed';
  end if;
  return new;
end $$;

drop trigger if exists purchase_request_suppliers_guard_trg on purchase_request_suppliers;
create trigger purchase_request_suppliers_guard_trg
  before insert or update or delete on purchase_request_suppliers
  for each row execute function purchase_request_suppliers_guard();

-- توجيه الطلب لمزوّد بديل بعد الإرسال ← يبعثلو إشعار طلب سعر تلقائياً
create or replace function on_purchase_request_supplier_added() returns trigger
language plpgsql as $$
declare
  r purchase_requests;
  v_user uuid;
  v_status supplier_status;
begin
  select * into r from purchase_requests where id = new.request_id;
  if found and r.status in ('submitted', 'validated') then
    select user_id, status into v_user, v_status from suppliers where id = new.supplier_id;
    if v_user is not null and v_status = 'active' then
      insert into notifications (user_id, kind, payload)
      values (v_user, 'rfq', jsonb_build_object('ref', r.ref, 'request', r.id));
    end if;
  end if;
  return new;
end $$;

drop trigger if exists purchase_request_supplier_added_trg on purchase_request_suppliers;
create trigger purchase_request_supplier_added_trg
  after insert on purchase_request_suppliers
  for each row execute function on_purchase_request_supplier_added();

-- تحديث submit_supplier_quote لدعم اقتراح بديل على السطر ونوع التوريد (توريد وحدو / مع تركيب) مع الحفاظ على التوافق السابق
create or replace function submit_supplier_quote(
  p_request uuid, p_supplier uuid, p_delivery_days smallint, p_valid_until date,
  p_payment_terms text, p_note text, p_lines jsonb, p_actor uuid,
  p_response_kind text default 'quote', p_supply_mode text default 'supply_only'
) returns uuid
language plpgsql as $$
declare
  r purchase_requests;
  s suppliers;
  q supplier_quotes;
  v_quote uuid;
  v_count int;
  v_kind text := case when p_response_kind = 'alternative' then 'alternative' else 'quote' end;
  v_mode text := case when p_supply_mode = 'supply_install' then 'supply_install' else 'supply_only' end;
begin
  select * into r from purchase_requests where id = p_request for update;
  if not found then
    raise exception 'request not found';
  end if;
  if not exists (select 1 from purchase_request_suppliers where request_id = p_request and supplier_id = p_supplier) then
    raise exception 'request not found';
  end if;
  if r.status not in ('submitted', 'validated') then
    raise exception 'request is closed';
  end if;
  select * into s from suppliers where id = p_supplier;
  if not found or s.status <> 'active' then
    raise exception 'supplier is not active';
  end if;

  select * into q from supplier_quotes where request_id = p_request and supplier_id = p_supplier for update;
  if found then
    if q.status <> 'submitted' then
      raise exception 'quote is decided';
    end if;
    update supplier_quotes
       set delivery_days = p_delivery_days, valid_until = p_valid_until,
           payment_terms = nullif(trim(coalesce(p_payment_terms, '')), ''),
           note = nullif(trim(coalesce(p_note, '')), ''),
           response_kind = v_kind,
           supply_mode = v_mode,
           submitted_by = p_actor, updated_at = now()
     where id = q.id;
    v_quote := q.id;
    delete from supplier_quote_items where quote_id = v_quote;
  else
    insert into supplier_quotes (request_id, supplier_id, delivery_days, valid_until, payment_terms, note, response_kind, supply_mode, submitted_by)
    values (p_request, p_supplier, p_delivery_days, p_valid_until,
            nullif(trim(coalesce(p_payment_terms, '')), ''), nullif(trim(coalesce(p_note, '')), ''),
            v_kind, v_mode, p_actor)
    returning id into v_quote;
  end if;

  insert into supplier_quote_items (quote_id, request_item_id, unit_price, alternative_text)
  select v_quote, i.id, (x->>'price')::numeric, nullif(trim(coalesce(x->>'alternative', '')), '')
  from jsonb_array_elements(p_lines) x
  join purchase_request_items i on i.id = (x->>'item')::uuid and i.request_id = p_request
  where (x->>'price')::numeric > 0;

  get diagnostics v_count = row_count;
  if v_count = 0 then
    raise exception 'quote is empty';
  end if;

  -- تحديث حالة ردّ المزوّد على المطلب
  update purchase_request_suppliers
     set response_kind = v_kind,
         response_note = nullif(trim(coalesce(p_note, '')), ''),
         supply_mode = v_mode,
         responded_at = now(),
         responded_by = p_actor
   where request_id = p_request and supplier_id = p_supplier;

  return v_quote;
end $$;

-- ── 6. ردود المعماري الأربعة على المهمّة (طلب معطيات + قبول مبدئي + عرض + اعتذار) ──

alter table architect_missions drop constraint if exists architect_missions_kind_check;
alter table architect_missions add constraint architect_missions_kind_check
  check (kind in ('avant_projet', 'etude', 'design_interieur', 'coordination', 'suivi'));

alter table architect_missions drop constraint if exists architect_missions_status_check;
alter table architect_missions add constraint architect_missions_status_check
  check (status in ('sent', 'clarification', 'provisional', 'offered', 'accepted', 'delivered', 'done', 'declined', 'refused', 'cancelled'));

alter table architect_missions drop constraint if exists architect_missions_offer_complete;
alter table architect_missions add constraint architect_missions_offer_complete
  check (status in ('sent', 'clarification', 'provisional', 'declined', 'cancelled') or (offer_due is not null and offer_fee_ht is not null and offered_at is not null));

create table if not exists mission_messages (
  id uuid primary key default gen_random_uuid(),
  mission_id uuid not null references architect_missions (id) on delete cascade,
  sender_kind text not null check (sender_kind in ('architect', 'team')),
  sender_id uuid references users (id),
  body text not null check (char_length(trim(body)) between 2 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists mission_messages_mission_idx on mission_messages (mission_id, created_at);
alter table mission_messages enable row level security;

-- ── 7. الإشعارات ─────────────────────────────────────────────────────────────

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
    'client_site_report',
    'staff.site_advance_request', 'site_advance_refused',
    'staff.site_worker_no_rate', 'staff.site_no_report', 'site_pay_day', 'site_worker_rate_changed',
    'site_worker_paid_office', 'site_float_returned',
    'staff.consultation',
    'staff.rfq_response', 'rfq_team_reply'
  ));

insert into notification_routes (kind, permission_code) values ('staff.rfq_response', 'purchases.request')
on conflict (kind) do nothing;

-- ── 8. الصلاحيات: القراءة والكتابة من الخادم فقط ─────────────────────────────

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
