-- «مشروعي» — لوحة الحريف. المرحلة 3 من وجهة صاحب المشروع (18/11/2026).
--
-- كلامه: «كلّ كليون عندو انترفاس ينجّم يقعد هو ومرتو يديفلوبي ويختار … يختار الدهن،
-- يختار شكون الأرشيتكت … عجبو البلان هذا يبدا يديفلوبي عليه … البوردرو حسب اختياراتو» ·
-- «يشوف السوم ويختار، ويتزادلو ويشوف الأثر على المجموع» · «اللَّبنة هي اللي تعمل الإكزيكيسيون».
--
-- لوحة واحدة قيد التحضير لكلّ حريف: معطيات الدار، اختياراته من الكاتالوج، ومعماريه.
-- تُشارَك برابط للقراءة. حين يبعثها للَّبنة تتجمّد، ويُفتح بها مطلب عادي يتابعه كغيره.
-- التقدير لا يُحفظ هنا: يُحسب عند كلّ قراءة من أثمان اليوم — ويُنسخ مرّة واحدة يوم البعث.

create table client_projects (
  id uuid primary key default gen_random_uuid(),
  citizen_id uuid not null references citizens (id) on delete cascade,
  housing_type text not null check (housing_type in ('maison', 'villa', 'duplex', 'appartement', 'autre')),
  area_m2 numeric(10, 2) not null check (area_m2 >= 20 and area_m2 <= 30000),
  floors smallint not null check (floors between 1 and 10),
  -- النموذج الذي انطلق منه، إن انطلق من واحد
  model_id uuid references house_models (id) on delete set null,
  -- المعماري الذي اختاره: شريكٌ مهنته «معماري»
  architect_id uuid references suppliers (id) on delete set null,
  -- رابط القراءة: من عنده الرابط يرى اللوحة، بلا حساب
  share_token text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  status text not null default 'draft' check (status in ('draft', 'sent')),
  sent_at timestamptz,
  request_id uuid references housing_requests (id) on delete set null,
  -- ما حُسب يوم البعث: الأثمان تتبدّل بعده، وهذا ما رآه الحريف
  sent_snapshot jsonb,
  -- الديفي الذي فتحه الفريق من هذه الاختيارات (المرحلة 4)
  estimate_id uuid references cost_estimates (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status = 'sent') = (sent_at is not null))
);
create unique index client_projects_one_draft on client_projects (citizen_id) where status = 'draft';
create index client_projects_request_idx on client_projects (request_id) where request_id is not null;
create trigger client_projects_updated before update on client_projects
  for each row execute function set_updated_at();

-- اختيار: قطعة من الكاتالوج بكمّيتها. عدّة قطع من نفس الصنف ممكنة (ثريّة وسبوت…).
create table client_project_choices (
  project_id uuid not null references client_projects (id) on delete cascade,
  article_id uuid not null references partner_articles (id) on delete cascade,
  quantity numeric(12, 2) not null check (quantity > 0 and quantity <= 100000),
  created_at timestamptz not null default now(),
  primary key (project_id, article_id)
);

-- لوحةٌ بُعثت لا تتبدّل: لا معطيات الدار، ولا الاختيارات
create function client_project_frozen() returns trigger
language plpgsql as $$
declare
  v_status text;
begin
  if tg_table_name = 'client_projects' then
    if old.status = 'sent' and (
      new.housing_type is distinct from old.housing_type or new.area_m2 is distinct from old.area_m2
      or new.floors is distinct from old.floors or new.model_id is distinct from old.model_id
      or new.architect_id is distinct from old.architect_id or new.status is distinct from old.status
      or new.sent_snapshot is distinct from old.sent_snapshot or new.citizen_id is distinct from old.citizen_id
    ) then
      raise exception 'client_projects: a sent project is frozen';
    end if;
    return new;
  end if;
  select status into v_status from client_projects where id = coalesce(new.project_id, old.project_id);
  if v_status = 'sent' then
    raise exception 'client_project_choices: a sent project is frozen';
  end if;
  return coalesce(new, old);
end $$;
create trigger client_projects_frozen_trg before update on client_projects
  for each row execute function client_project_frozen();
create trigger client_project_choices_frozen_trg before insert or update or delete on client_project_choices
  for each row execute function client_project_frozen();

alter table client_projects enable row level security;
alter table client_project_choices enable row level security;

revoke execute on all functions in schema public from public, anon, authenticated;
