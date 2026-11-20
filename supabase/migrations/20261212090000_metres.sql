-- من البلان إلى الديفي — المرحلة الأولى، نصف آلية (صاحب المشروع، 20/11/2026: «ابدا ابني البروسيس
-- متاع البلان للديفي»؛ وقبلها: «المسؤول التقني، نصف آلي … ديما نرجعو للإدارة في كلّ قرار» ·
-- «نعطيوه دوفي أبروكسيماتيف على الأوّل … ما نعطيوش ديفينيتيف كان بعد ما يجيب البلانات ومكتب الدراسات»).
--
-- الميتري: كمّية لكلّ بند من مكتبة البنود، مع كيف حُسبت ومن أين جاءت (مقيس من البلان، مقروء من
-- قياساته، تقدير، افتراض، أو من مكتب الدراسات). تُكتب باليد أو تُلصق من جدول (الميتري الذي يُخرَج من
-- البلان خارج المنصّة). المسؤول التقني يصادق عليه فيتجمّد، ثمّ يولّد منه ديفي: سطر لكلّ بند، بسعر
-- اليد وسعر السلعة من المكتبة، ونسب ربح الشركة من الإعدادات. الديفي يُكمَّل ويُصادق عليه كأيّ ديفي.
-- البلان نفسه وثيقة من وثائق المشروع (project_documents، النوع plan).

create sequence metre_ref_seq;
create table metres (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default 'MET-' || lpad(nextval('metre_ref_seq')::text, 5, '0'),
  project_id uuid not null references projects (id) on delete restrict,
  title text not null check (length(trim(title)) between 2 and 160),
  -- تقريبي: من بلان المعماري ونسب الهيكل · نهائي: بعد بلانات مكتب الدراسات وميتريه
  kind text not null default 'approximatif' check (kind in ('approximatif', 'definitif')),
  -- draft: يُكتب · validated: صادق عليه المسؤول التقني، متجمّد · archived: انتهى
  status text not null default 'draft' check (status in ('draft', 'validated', 'archived')),
  plan_document_id uuid references project_documents (id) on delete set null,
  notes text check (notes is null or length(notes) <= 1000),
  -- الديفي الذي وُلّد منه (مرّة واحدة)
  estimate_id uuid references cost_estimates (id) on delete set null,
  created_by uuid references users (id),
  validated_by uuid references users (id),
  validated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index metres_project_idx on metres (project_id, created_at desc);
create trigger metres_updated before update on metres
  for each row execute function set_updated_at();

create table metre_lines (
  id uuid primary key default gen_random_uuid(),
  metre_id uuid not null references metres (id) on delete cascade,
  -- البند في المكتبة (يُنسخ رقمه وتسميته ولوطه ووحدته يوم يُضاف)
  work_item_id uuid references work_items (id) on delete set null,
  work_category_id uuid not null references work_categories (id) on delete restrict,
  code text check (code is null or length(code) <= 20),
  designation text not null check (length(trim(designation)) between 2 and 200),
  unit text not null check (unit in ('jour', 'heure', 'm2', 'm3', 'ml', 'u', 'forfait')),
  quantity numeric(14, 3) not null check (quantity >= 0),
  -- كيف حُسبت: «8,60 × 14,50 + avancées»
  detail text check (detail is null or length(detail) <= 500),
  -- mesure: مقيس من البلان · lu: مقروء من قياساته · estime: تقدير · hypothese: افتراض · bet: مكتب الدراسات
  source text not null default 'estime' check (source in ('mesure', 'lu', 'estime', 'hypothese', 'bet')),
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index metre_lines_metre_idx on metre_lines (metre_id, sort);
create unique index metre_lines_code_once on metre_lines (metre_id, code) where code is not null;
create trigger metre_lines_updated before update on metre_lines
  for each row execute function set_updated_at();

-- سطور الميتري لا تتبدّل إلّا وهو مسودّة
create function metre_lines_guard() returns trigger
language plpgsql as $$
declare
  v_status text;
begin
  select status into v_status from metres where id = coalesce(new.metre_id, old.metre_id);
  if v_status is distinct from 'draft' then
    raise exception 'metre is frozen';
  end if;
  if tg_op = 'UPDATE' and new.metre_id is distinct from old.metre_id then
    raise exception 'a metre line cannot move';
  end if;
  return coalesce(new, old);
end $$;
create trigger metre_lines_guard_trg before insert or update or delete on metre_lines
  for each row execute function metre_lines_guard();

-- الميتري المصادَق عليه متجمّد: لا يتبدّل فيه إلّا ربطه بديفيه (مرّة) وأرشفته
create function metres_guard() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    if old.status <> 'draft' then
      raise exception 'metre is frozen';
    end if;
    return old;
  end if;
  if old.status = 'draft' then
    return new;
  end if;
  if (to_jsonb(new) - 'status' - 'estimate_id' - 'updated_at') is distinct from (to_jsonb(old) - 'status' - 'estimate_id' - 'updated_at')
     or (old.estimate_id is not null and new.estimate_id is distinct from old.estimate_id)
     or (new.status <> old.status and not (old.status = 'validated' and new.status = 'archived')) then
    raise exception 'metre is frozen';
  end if;
  return new;
end $$;
create trigger metres_guard_trg before update or delete on metres
  for each row execute function metres_guard();

alter table metres enable row level security;
alter table metre_lines enable row level security;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
