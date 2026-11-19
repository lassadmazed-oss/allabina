-- متابعة الحضيرة وقصّة النجاح — طلب صاحب المشروع (18/11/2026).
--
-- كلامه: «احنا des applicateurs، باش ننفّذو: عندنا équipe وعندنا des chefs de projet يعملولنا
-- des rapports، عندنا مصروف خدّامة … كلّ واحد يكون عندو انترفاس يعمل فيها شنوّا عمل: المسؤول
-- على الخدّامة، الأرشيتكت، الأرشيتكت انتيريور، ليزانجينيور … باش تجي للإدارة معلومات واضحة
-- ويتكوّن دوسي بالإيتاب نتاعو بتصاورو من أوّل نهار … نسمّيوها السكسس ستوري: كلّ بناء نعملوه
-- قصّة نجاح … المصروفات، وتبدا تجربة سهلة ياسر، كلّ شيء مفصّل جاهز … رابور كلّ نهار».
--
-- فوق ما هو موجود: المشاريع، مراحلها وتقدّمها، دفتر المصاريف. الجديد: من يشتغل في كلّ
-- حضيرة، مهامّه، تقرير اليوم (ما أُنجز، خدّامة اليوم ومصاريفه، الصور)، ثمّ الصفحة العمومية.
-- مصروف اليوم لا يدخل الدفتر إلّا بعد مصادقة: قواعد المال كما هي.

-- ── 1. أدوار الميدان وصلاحيتا الحضيرة ───────────────────────
insert into roles (code, name_ar, name_fr, kind, sort) values
  ('chef_projet',          'رئيس مشروع',     'Chef de projet',          'staff', 10),
  ('chef_chantier',        'رئيس حضيرة',     'Chef de chantier',        'staff', 11),
  ('architecte',           'معماري',         'Architecte',              'staff', 12),
  ('architecte_interieur', 'معماري داخلي',   'Architecte d’intérieur',  'staff', 13)
on conflict (code) do nothing;

insert into permissions (code, module, label_ar, label_fr) values
  ('sites.work',   'sites', 'العمل في الحضائر المسنَدة إليه: المهامّ، تقرير اليوم والصور', 'Travailler sur ses chantiers : tâches, rapport du jour et photos'),
  ('sites.manage', 'sites', 'إدارة الحضائر كلّها: الفريق، المهامّ وتحضير قصّة النجاح', 'Gérer tous les chantiers : équipe, tâches et préparation de la success story'),
  ('sites.validate', 'sites', 'المصادقة على تقرير اليوم (مصاريفه تدخل الدفتر) ونشر قصّة النجاح', 'Valider le rapport du jour (ses frais entrent au livre) et publier la success story')
on conflict (code) do nothing;

insert into role_permissions (role_id, permission_code)
select r.id, p.code
from (values
  ('super_admin', 'sites.work'), ('super_admin', 'sites.manage'), ('super_admin', 'sites.validate'),
  ('admin', 'sites.work'), ('admin', 'sites.manage'), ('admin', 'sites.validate'),
  ('resp_technique', 'sites.work'), ('resp_technique', 'sites.manage'), ('resp_technique', 'sites.validate'),
  ('ingenieur', 'sites.work'),

  ('chef_projet', 'sites.work'), ('chef_projet', 'sites.manage'),
  ('chef_chantier', 'sites.work'),
  ('architecte', 'sites.work'),
  ('architecte_interieur', 'sites.work')
) as m (role_code, permission_code)
join roles r on r.code = m.role_code
join permissions p on p.code = m.permission_code
on conflict do nothing;

-- ── 2. فريق الحضيرة: من يشتغل في أيّ مشروع، وبأيّ صفة ──────
create table project_members (
  project_id uuid not null references projects (id) on delete cascade,
  user_id uuid not null references users (id) on delete cascade,
  site_role text not null check (site_role in ('chef_projet', 'chef_chantier', 'architecte', 'architecte_interieur', 'ingenieur', 'autre')),
  added_by uuid references users (id),
  added_at timestamptz not null default now(),
  primary key (project_id, user_id)
);
create index project_members_user_idx on project_members (user_id);

-- ── 3. المهامّ ───────────────────────────────────────────────
-- «كلّ شيء مفصّل جاهز، تختار»: مهامّ كلّ مرحلة مكتوبة مسبقاً، تُحمَّل بضغطة ثمّ تُسنَد.
create table site_task_templates (
  id uuid primary key default gen_random_uuid(),
  phase_code text not null references project_phases (code),
  title_ar text not null check (length(trim(title_ar)) >= 2),
  title_fr text not null check (length(trim(title_fr)) >= 2),
  sort smallint not null default 0,
  is_active boolean not null default true,
  unique (phase_code, title_fr)
);

insert into site_task_templates (phase_code, title_ar, title_fr, sort) values
  ('etudes', 'الرفع الطوبوغرافي للأرض', 'Levé topographique du terrain', 1),
  ('etudes', 'دراسة التربة', 'Étude de sol', 2),
  ('etudes', 'المخطّطات المعمارية', 'Plans d’architecture', 3),
  ('etudes', 'مخطّطات الخرسانة المسلّحة', 'Plans de béton armé', 4),
  ('etudes', 'مخطّطات الكهرباء والماء', 'Plans d’électricité et de plomberie', 5),
  ('autorisations', 'إيداع ملفّ رخصة البناء', 'Dépôt du dossier de permis de bâtir', 1),
  ('autorisations', 'استلام رخصة البناء', 'Obtention du permis de bâtir', 2),
  ('autorisations', 'تعليق لوحة الحضيرة', 'Pose du panneau de chantier', 3),
  ('preparation', 'تنظيف الأرض وتسويتها', 'Nettoyage et nivellement du terrain', 1),
  ('preparation', 'تسييج الحضيرة', 'Clôture du chantier', 2),
  ('preparation', 'ربط الماء والكهرباء المؤقّت', 'Raccordement provisoire eau et électricité', 3),
  ('preparation', 'تخطيط المحاور على الأرض', 'Implantation des axes', 4),
  ('fondations', 'الحفر', 'Fouilles', 1),
  ('fondations', 'خرسانة النظافة', 'Béton de propreté', 2),
  ('fondations', 'تسليح القواعد', 'Ferraillage des semelles', 3),
  ('fondations', 'صبّ القواعد', 'Coulage des semelles', 4),
  ('fondations', 'الكمرات الأرضية', 'Longrines', 5),
  ('fondations', 'الردم وبلاطة الأرضية', 'Remblai et dallage', 6),
  ('gros-oeuvre', 'الأعمدة', 'Poteaux', 1),
  ('gros-oeuvre', 'الكمرات والسقف: خشبه وحديده', 'Poutres et dalle : coffrage et ferraillage', 2),
  ('gros-oeuvre', 'صبّ السقف', 'Coulage de la dalle', 3),
  ('gros-oeuvre', 'بناء الجدران', 'Maçonnerie des murs', 4),
  ('gros-oeuvre', 'الدرج', 'Escalier', 5),
  ('gros-oeuvre', 'عزل السطح', 'Étanchéité de la toiture', 6),
  ('second-oeuvre', 'تمديدات الكهرباء', 'Gaines et câblage électriques', 1),
  ('second-oeuvre', 'تمديدات الماء والصرف', 'Plomberie et évacuations', 2),
  ('second-oeuvre', 'اللياقة الداخلية', 'Enduits intérieurs', 3),
  ('second-oeuvre', 'اللياقة الخارجية', 'Enduits extérieurs', 4),
  ('second-oeuvre', 'إطارات الأبواب والشبابيك', 'Cadres des portes et fenêtres', 5),
  ('finitions', 'الجليز والأرضيات', 'Carrelage et revêtements de sol', 1),
  ('finitions', 'الجبس والأسقف المعلّقة', 'Plâtre et faux plafonds', 2),
  ('finitions', 'الدهن', 'Peinture', 3),
  ('finitions', 'تركيب الأبواب والشبابيك', 'Pose des portes et fenêtres', 4),
  ('finitions', 'الأجهزة الصحّية', 'Appareils sanitaires', 5),
  ('finitions', 'المفاتيح والإنارة', 'Appareillage électrique et éclairage', 6),
  ('finitions', 'المطبخ', 'Cuisine', 7),
  ('reception', 'تنظيف نهاية الأشغال', 'Nettoyage de fin de chantier', 1),
  ('reception', 'معاينة مع الحريف وقائمة التحفّظات', 'Visite avec le client et liste des réserves', 2),
  ('reception', 'رفع التحفّظات', 'Levée des réserves', 3),
  ('reception', 'تسليم المفاتيح', 'Remise des clés', 4);

create table site_tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects (id) on delete cascade,
  phase_code text references project_phases (code),
  template_id uuid references site_task_templates (id) on delete set null,
  title text not null check (length(trim(title)) >= 2),
  details text,
  assigned_to uuid references users (id) on delete set null,
  due_date date,
  status text not null default 'todo' check (status in ('todo', 'doing', 'done')),
  done_at timestamptz,
  done_by uuid references users (id),
  done_note text,
  created_by uuid references users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status = 'done') = (done_at is not null))
);
create index site_tasks_project_idx on site_tasks (project_id, status, due_date);
create index site_tasks_assignee_idx on site_tasks (assigned_to, status);
-- مهمّة جاهزة لا تُحمَّل مرّتين في نفس الحضيرة
create unique index site_tasks_template_idx on site_tasks (project_id, template_id) where template_id is not null;
create trigger site_tasks_updated before update on site_tasks
  for each row execute function set_updated_at();

-- ── 4. تقرير اليوم: واحد لكلّ حضيرة في اليوم ────────────────
create sequence site_report_ref_seq;
create table site_reports (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default 'RAP-' || lpad(nextval('site_report_ref_seq')::text, 5, '0'),
  project_id uuid not null references projects (id) on delete restrict,
  report_date date not null,
  phase_code text references project_phases (code),
  -- اللوط الذي تُحسب عليه مصاريف اليوم (فارغ = عامّ)
  work_category_id uuid references work_categories (id) on delete restrict,
  weather text check (weather is null or weather in ('beau', 'nuageux', 'pluie', 'vent', 'chaleur')),
  -- draft: يُكتب · submitted: ينتظر المصادقة · validated: مصاريفه دخلت الدفتر، ولا يتبدّل
  status text not null default 'draft' check (status in ('draft', 'submitted', 'validated')),
  submitted_by uuid references users (id),
  submitted_at timestamptz,
  -- لماذا رُدّ للتصحيح (يُمحى عند الإرسال من جديد)
  return_note text,
  validated_by uuid references users (id),
  validated_at timestamptz,
  created_by uuid references users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, report_date),
  check (report_date <= current_date + 1)
);
create index site_reports_project_idx on site_reports (project_id, report_date desc);
create trigger site_reports_updated before update on site_reports
  for each row execute function set_updated_at();

-- «كلّ واحد يعمل فيها شنوّا عمل»: سطرٌ لكلّ عضو في تقرير اليوم
create table site_report_entries (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references site_reports (id) on delete cascade,
  author_id uuid not null references users (id),
  -- بأيّ صفة كتب (تُنسخ من فريق الحضيرة يوم الكتابة)
  site_role text,
  body text not null check (length(trim(body)) >= 2),
  -- مشكل أو حاجة ناقصة: ما يجب أن تعرفه الإدارة
  issues text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (report_id, author_id)
);

-- مصاريف اليوم: خدّامة (عدد × أجر اليوم) وغيرها. المبلغ = الكمّية × ثمن الوحدة، كما دُفع.
create table site_report_costs (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references site_reports (id) on delete cascade,
  kind text not null check (kind in ('labor', 'materials', 'equipment', 'transport', 'other')),
  labor_category_id uuid references labor_categories (id) on delete restrict,
  label text not null check (length(trim(label)) >= 2),
  -- الخدّامة باليوم (عدد × أجر اليوم) أو بالمتر المربّع المنجَز؛ غيرها مبلغٌ واحد
  unit text not null default 'forfait' check (unit in ('jour', 'm2', 'forfait')),
  quantity numeric(10, 2) not null default 1 check (quantity > 0 and quantity <= 100000),
  unit_amount numeric(14, 3) not null check (unit_amount >= 0),
  vat_rate numeric(5, 2) not null default 0 check (vat_rate between 0 and 100),
  amount numeric(16, 3) generated always as (round(quantity * unit_amount, 3)) stored,
  -- المصروف الذي فُتح في الدفتر يوم المصادقة
  expense_id uuid references actual_expenses (id) on delete restrict,
  created_by uuid references users (id),
  created_at timestamptz not null default now(),
  check ((kind = 'labor') or labor_category_id is null)
);
create index site_report_costs_report_idx on site_report_costs (report_id, created_at);
-- سطرٌ واحد لكلّ صنف يد عاملة في تقرير اليوم
create unique index site_report_costs_labor_idx on site_report_costs (report_id, labor_category_id) where labor_category_id is not null;

-- ── 5. الصور وروابط الفيديو ─────────────────────────────────
create table site_media (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects (id) on delete cascade,
  report_id uuid references site_reports (id) on delete set null,
  phase_code text references project_phases (code),
  kind text not null check (kind in ('photo', 'video')),
  storage_path text unique,
  mime text check (mime is null or mime in ('image/jpeg', 'image/png', 'image/webp')),
  size_bytes int check (size_bytes is null or size_bytes > 0),
  -- الفيديو رابطٌ إلى حيث نُشر (فيسبوك، انستغرام، يوتيوب…)
  video_url text check (video_url is null or (video_url ~ '^https://[^[:space:]]+$' and length(video_url) between 14 and 300)),
  caption text,
  taken_on date not null default current_date,
  -- تظهر في قصّة النجاح العمومية
  in_story boolean not null default false,
  uploaded_by uuid references users (id),
  created_at timestamptz not null default now(),
  check ((kind = 'photo') = (storage_path is not null)),
  check ((kind = 'video') = (video_url is not null))
);
create index site_media_project_idx on site_media (project_id, taken_on, created_at);
create index site_media_report_idx on site_media (report_id) where report_id is not null;

-- ── 6. قصّة النجاح: الصفحة العمومية للمشروع ─────────────────
create table success_stories (
  project_id uuid primary key references projects (id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title_ar text not null check (length(trim(title_ar)) >= 2),
  title_fr text not null check (length(trim(title_fr)) >= 2),
  summary_ar text,
  summary_fr text,
  -- صورة الغلاف: من صور القصّة
  cover_media_id uuid references site_media (id) on delete set null,
  status text not null default 'draft' check (status in ('draft', 'published')),
  published_at timestamptz,
  created_by uuid references users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status = 'published') = (published_at is not null))
);
create trigger success_stories_updated before update on success_stories
  for each row execute function set_updated_at();

-- ── 7. تقريرٌ صودق عليه لا يتبدّل: مصاريفه دخلت دفتر المال ──
create function site_report_frozen() returns trigger
language plpgsql as $$
declare
  v_status text;
begin
  if tg_table_name = 'site_reports' then
    if tg_op = 'DELETE' then
      if old.status <> 'draft' then
        raise exception 'site_reports: only a draft can be removed';
      end if;
      return old;
    end if;
    if old.status = 'validated' then
      raise exception 'site_reports: a validated report is frozen';
    end if;
    return new;
  end if;
  select status into v_status from site_reports where id = coalesce(new.report_id, old.report_id);
  if v_status = 'validated' and coalesce(current_setting('labina.report_validation', true), '') <> 'on' then
    raise exception '%: the report is validated', tg_table_name;
  end if;
  return coalesce(new, old);
end $$;
create trigger site_reports_frozen_trg before update or delete on site_reports
  for each row execute function site_report_frozen();
create trigger site_report_costs_frozen_trg before insert or update or delete on site_report_costs
  for each row execute function site_report_frozen();
create trigger site_report_entries_frozen_trg before insert or update or delete on site_report_entries
  for each row execute function site_report_frozen();

-- ── 8. المصادقة: مصاريف اليوم تدخل الدفتر، سطراً سطراً، في عملية واحدة ──
create function validate_site_report(p_report uuid, p_actor uuid) returns int
language plpgsql as $$
declare
  rep site_reports;
  c site_report_costs;
  v_expense uuid;
  v_count int := 0;
begin
  select * into rep from site_reports where id = p_report for update;
  if not found then
    raise exception 'report not found';
  end if;
  if rep.status <> 'submitted' then
    raise exception 'only a submitted report is validated';
  end if;

  perform set_config('labina.report_validation', 'on', true);
  for c in select * from site_report_costs where report_id = p_report and expense_id is null and amount > 0 order by created_at loop
    insert into actual_expenses (
      project_id, work_category_id, kind, label, amount, vat_rate, expense_date, source, created_by
    ) values (
      rep.project_id, rep.work_category_id, c.kind, c.label, c.amount, c.vat_rate, rep.report_date, rep.ref, p_actor
    ) returning id into v_expense;
    update site_report_costs set expense_id = v_expense where id = c.id;
    v_count := v_count + 1;
  end loop;

  update site_reports set status = 'validated', validated_by = p_actor, validated_at = now() where id = p_report;
  return v_count;
end $$;

alter table project_members enable row level security;
alter table site_task_templates enable row level security;
alter table site_tasks enable row level security;
alter table site_reports enable row level security;
alter table site_report_entries enable row level security;
alter table site_report_costs enable row level security;
alter table site_media enable row level security;
alter table success_stories enable row level security;

revoke execute on all functions in schema public from public, anon, authenticated;
