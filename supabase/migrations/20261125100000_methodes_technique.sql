-- طريقتا البناء بمصنّعيهما، وثائقهما الفنّية وتاريخهما — طلب صاحب المشروع (19/11/2026).
--
-- كلامه: «بالنسبة للمصنّعين (دريس…) جيبهم، وثائقهم الفنّية وتاريخهم … نستحقّوهم هالطريقتين،
-- نحبّو نورّيو باش ياخذ هذه بسوم وهذه بسوم وينجّم يلقى الفرق … وفمّا حاجة أخرى مهمّة جدّاً: مدّة
-- الإنجاز — البناء بالبلوك أسرع من البناء بالطريقة العادية، تربّحنا وقت وتربّحنا فلوس. وهذوما
-- يظهرو للمواطن باش يختار الطريقة هذه ولّا الطريقة هذه».
--
-- المعطيات منقولة من الموقع القديم (ترحيلاته 0031، 0032، 0050، 0051) كما هي فيه اليوم، بقاعدته:
-- كلّ رقم هو رقم **مصنّع بعينه في وثيقة بعينها** (Avis Technique)، لا رقم «النظام». لذلك
-- تُعلَّق الأرقام على «العرض» (مصنّع × طريقة × جزء من المبنى) وتحمل مرجع وثيقتها.
-- ما نُظّف عند النقل: سطر «entraxe_cm» كان مكرّراً 33 مرّة في القديم (زُرع مع كلّ ترحيل).

-- ── 1. الطريقة: الوقت، التاريخ، والحدود الفنّية ───────────────
alter table construction_methods
  -- «أسرع»: جملة تُعرض للمواطن. والنسبة فارغة إلى أن يعطيها صاحب المشروع («تو بعد نزيدو نحكيو فيها»).
  add column time_note_ar text,
  add column time_note_fr text,
  add column duration_gain_rate numeric(5, 2) check (duration_gain_rate is null or (duration_gain_rate > 0 and duration_gain_rate <= 90)),
  -- محطّات تاريخية: [{year, year_fr, ar, fr, src}] — السنة نصّ لأنّ منها حقبات («الأصل»، «اليوم»)
  add column history jsonb not null default '[]'::jsonb,
  -- حدود تسري في الطريقة (مقاومة الحريق، سماكات الجدران الحاملة، المعايير…)
  add column constraints jsonb not null default '{}'::jsonb;

-- من نصوص الموقع القديم: «بلوك إسمنتي للجدران: إنجاز أسرع» · «أسقف جاهزة تربح الوقت وتضبط الكلفة»
update construction_methods set
  time_note_ar = 'إنجاز أسرع: بلوك معياري للجدران، وسقف بعناصر جاهزة يربح الوقت.',
  time_note_fr = 'Exécution plus rapide : blocs modulaires pour les murs et plancher en éléments préfabriqués qui font gagner du temps.'
where code = 'bloc';

-- ── 2. المصنّعون ────────────────────────────────────────────
create table method_manufacturers (
  code text primary key check (code ~ '^[A-Z0-9]+$'),
  name_ar text not null,
  name_fr text not null,
  governorate_code text references governorates (code),
  address text,
  phone text,
  website text,
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ── 3. العرض: تطبيق مصنّع لطريقة، على جزء من المبنى ─────────
create table method_offerings (
  id int generated always as identity primary key,
  method_code text not null references construction_methods (code) on delete cascade,
  manufacturer_code text references method_manufacturers (code) on delete set null,
  element_scope text not null check (element_scope in ('mur', 'plancher', 'cloture')),
  label_ar text not null,
  -- draft: لم تكتمل وثائقه، لا يُعرض للعموم
  status text not null default 'draft' check (status in ('draft', 'partial', 'published')),
  notes text,
  unique (method_code, manufacturer_code, element_scope)
);

-- ── 4. وثائق العرض ──────────────────────────────────────────
create table method_documents (
  id int generated always as identity primary key,
  offering_id int not null references method_offerings (id) on delete cascade,
  doc_kind text not null check (doc_kind in ('avis_technique', 'plan', 'note_calcul', 'fiche', 'methode', 'autre')),
  ref_code text unique,
  title text not null,
  version text,
  issued_on date,
  -- ملفّ الوثيقة، متى رُفع (المراجع منقولة؛ الملفّات نفسها لم تكن في القديم)
  storage_path text,
  source_url text,
  -- تُسنَد إليها الأرقام
  is_normative boolean not null default true
);

-- ── 5. كتالوج العناصر (بلوكات، poutrelles، entrevous) ───────
create table method_components (
  id int generated always as identity primary key,
  offering_id int not null references method_offerings (id) on delete cascade,
  ref_fabricant text not null,
  name_ar text not null,
  usage_domain text not null check (usage_domain in ('mur', 'plancher', 'cloture')),
  length_mm int,
  width_mm int,
  height_mm int,
  role_ar text,
  -- null = لا ينطبق
  is_load_bearing boolean,
  document_id int references method_documents (id) on delete set null,
  sort int not null default 0,
  unique (offering_id, ref_fabricant)
);

-- ── 6. البحور القصوى: المنصّة تقترح، والمهندس يقرّر التركيبة ──
create table method_span_limits (
  id int generated always as identity primary key,
  offering_id int not null references method_offerings (id) on delete cascade,
  document_id int not null references method_documents (id) on delete restrict,
  usage_code text not null,
  usage_ar text not null,
  load_kn_m2 numeric(5, 2) not null,
  assembly_code text not null,
  span_max_m numeric(5, 2) not null,
  reinforcement text,
  unique (offering_id, usage_code, assembly_code)
);

-- ── 7. كمّيات مسنَدة إلى وثيقة ───────────────────────────────
create table method_quantity_rules (
  id int generated always as identity primary key,
  offering_id int not null references method_offerings (id) on delete cascade,
  document_id int not null references method_documents (id) on delete restrict,
  rule_key text not null,
  variant text,
  value numeric(10, 3) not null,
  unit_ar text not null,
  condition_ar text
);
-- سطر واحد لكلّ قاعدة ومتغيّرها — والمتغيّر الفارغ يُحسب قيمة (في القديم لم يُحسب، فتكرّر السطر)
create unique index method_quantity_rules_key on method_quantity_rules (offering_id, rule_key, coalesce(variant, ''));

alter table method_manufacturers enable row level security;
alter table method_offerings enable row level security;
alter table method_documents enable row level security;
alter table method_components enable row level security;
alter table method_span_limits enable row level security;
alter table method_quantity_rules enable row level security;

-- ── البذرة: منقولة من الموقع القديم كما هي اليوم (جداوله في public) ──
insert into method_manufacturers (code, name_ar, name_fr, governorate_code, address, phone, website, notes) values
  ('DRISS', 'دريس أغلو', 'Driss Agglo', '61', 'صفاقس', null, null, null),
  ('SIREP', 'سيراب بريفا', 'SIREP-PREFA', '61', 'الصخيرة — طريق قابس كم 86 · ص.ب 61 · 3050', null, 'https://www.sirep-prefa.com.tn', null);

insert into method_offerings (method_code, manufacturer_code, element_scope, label_ar, status, notes) values
  ('bloc', 'DRISS', 'cloture', 'سور محدّد بالبلوك — Driss Agglo', 'published', null),
  ('bloc', 'DRISS', 'mur', 'جدران بالبلوك — Driss Agglo', 'published', null),
  ('bloc', 'DRISS', 'plancher', 'سقف poutrelles/entrevous — Driss Agglo', 'published', null),
  ('bloc', 'SIREP', 'mur', 'جدران بالبلوك — SIREP-PREFA', 'draft', null),
  ('bloc', 'SIREP', 'plancher', 'سقف poutrelles/entrevous — SIREP-PREFA', 'draft', null);

insert into method_documents (offering_id, doc_kind, ref_code, title, version, issued_on, is_normative, source_url)
select o.id, v.doc_kind, v.ref_code, v.title, v.version, v.issued_on::date, v.is_normative, v.source_url
from (values
  ('DRISS', 'mur', 'avis_technique', 'DRISS AGGLO-02-OMB/2023', 'Avis Technique — Blocs en béton (ouvrages de maçonnerie)', null, '2023-01-01', true, null),
  ('DRISS', 'plancher', 'avis_technique', 'DRISS AGGLO-01-PPE/2023', 'Avis Technique — Planchers à poutrelles et entrevous', null, '2023-01-01', true, null),
  ('DRISS', 'cloture', 'avis_technique', 'DRISS AGGLO-3-MCT/2023', 'Avis Technique — Mur de clôture', null, '2023-01-01', true, null)
) as v (manufacturer_code, element_scope, doc_kind, ref_code, title, version, issued_on, is_normative, source_url)
join method_offerings o on o.method_code = 'bloc' and o.manufacturer_code = v.manufacturer_code and o.element_scope = v.element_scope;

insert into method_components (offering_id, ref_fabricant, name_ar, usage_domain, length_mm, width_mm, height_mm, role_ar, is_load_bearing, document_id, sort)
select o.id, v.ref_fabricant, v.name_ar, v.usage_domain, v.length_mm, v.width_mm, v.height_mm, v.role_ar, v.is_load_bearing, d.id, v.sort
from (values
  ('DRISS', 'cloture', 'BC20-6N', 'بلوك 20 — 6 نوى', 'cloture', 500::int, 200::int, 200::int, 'جسم السور', null::boolean, 'DRISS AGGLO-3-MCT/2023', 1),
  ('DRISS', 'cloture', 'BC20-6NR', 'بلوك 20 — عمود دائري', 'cloture', 500::int, 200::int, 200::int, 'يُركَّب فوق بعضه فيشكّل عموداً يُصبّ في الموقع لكلّ trame', null::boolean, 'DRISS AGGLO-3-MCT/2023', 2),
  ('DRISS', 'cloture', 'BC20-FU', 'بلوك ربط على شكل U', 'cloture', 500::int, 200::int, 190::int, 'chaînage أفقي', null::boolean, 'DRISS AGGLO-3-MCT/2023', 3),
  ('DRISS', 'cloture', 'BC20-FH', 'بلوك تشكيل على شكل H', 'cloture', 500::int, 200::int, 200::int, 'حديد رأسي وأفقي', null::boolean, 'DRISS AGGLO-3-MCT/2023', 4),
  ('DRISS', 'cloture', 'PO10-AT', 'Poutrelle 10', 'cloture', null::int, null::int, 100::int, '2T10 أسفل · T6 أعلى · zig-zag من D5 بتباعد 20 صم', null::boolean, 'DRISS AGGLO-3-MCT/2023', 5),
  ('DRISS', 'mur', 'BC10-3N', 'بلوك 10 — 3 نوى', 'mur', 500::int, 100::int, 200::int, '3 نوى — قواطع', false::boolean, 'DRISS AGGLO-02-OMB/2023', 1),
  ('DRISS', 'mur', 'BC15-8N', 'بلوك 15 — 8 نوى نصفي', 'mur', 500::int, 150::int, 200::int, '8 نوى، نصفي — قواطع', false::boolean, 'DRISS AGGLO-02-OMB/2023', 2),
  ('DRISS', 'mur', 'BC20-6N', 'بلوك 20 — 6 نوى', 'mur', 500::int, 200::int, 200::int, '6 نوى — بلوك عادي حامل', true::boolean, 'DRISS AGGLO-02-OMB/2023', 3),
  ('DRISS', 'mur', 'BC20-6NR', 'بلوك 20 — عمود دائري', 'mur', 500::int, 200::int, 200::int, 'عمود دائري R 8 صم', true::boolean, 'DRISS AGGLO-02-OMB/2023', 4),
  ('DRISS', 'mur', 'BC20-8N', 'بلوك 20 — 8 نوى نصفي', 'mur', 500::int, 200::int, 200::int, '8 نوى، نصفي', true::boolean, 'DRISS AGGLO-02-OMB/2023', 5),
  ('DRISS', 'mur', 'BC20-8ND', 'بلوك 20 — قابل للتقسيم', 'mur', 500::int, 200::int, 200::int, 'قابل للتقسيم — divisible', true::boolean, 'DRISS AGGLO-02-OMB/2023', 6),
  ('DRISS', 'mur', 'BC20-8NR', 'بلوك 20 — عمود دائري', 'mur', 500::int, 200::int, 200::int, 'عمود دائري R 8 صم', true::boolean, 'DRISS AGGLO-02-OMB/2023', 7),
  ('DRISS', 'mur', 'BC20-8NC', 'بلوك 20 — عمود مربّع', 'mur', 500::int, 200::int, 200::int, 'عمود مربّع A 12 صم', true::boolean, 'DRISS AGGLO-02-OMB/2023', 8),
  ('DRISS', 'mur', 'BC22-9N', 'بلوك 22 — 9 نوى', 'mur', 500::int, 220::int, 200::int, '9 نوى', true::boolean, 'DRISS AGGLO-02-OMB/2023', 9),
  ('DRISS', 'mur', 'BC22-9NC', 'بلوك 22 — عمود مربّع', 'mur', 500::int, 220::int, 200::int, 'عمود مربّع A 12 صم', true::boolean, 'DRISS AGGLO-02-OMB/2023', 10),
  ('DRISS', 'mur', 'BC25-9N', 'بلوك 25 — 9 نوى', 'mur', 500::int, 250::int, 200::int, '9 نوى', true::boolean, 'DRISS AGGLO-02-OMB/2023', 11),
  ('DRISS', 'mur', 'BC25-9NC', 'بلوك 25 — عمود مربّع', 'mur', 500::int, 250::int, 200::int, 'عمود مربّع A 13 صم', true::boolean, 'DRISS AGGLO-02-OMB/2023', 12),
  ('DRISS', 'mur', 'BC20-FU', 'بلوك ربط على شكل U', 'mur', 500::int, 200::int, 190::int, 'مقطعه 14×17 صم — للعتبات (linteaux)، يُملأ جوفه بخرسانة الربط مع حديد التقوية', true::boolean, 'DRISS AGGLO-02-OMB/2023', 13),
  ('DRISS', 'mur', 'BC20-FH', 'بلوك تشكيل على شكل H', 'mur', 500::int, 200::int, 200::int, 'ثلاثة تجاويف بسماكة 3 صم — لإدخال الحديد الرأسي والأفقي، وتُملأ بالخرسانة فتكوّن ما يشبه جداراً مسلّحاً', true::boolean, 'DRISS AGGLO-02-OMB/2023', 14),
  ('DRISS', 'mur', 'BC20-CS', 'بلوك 20 — ارتفاع 25', 'mur', 500::int, 200::int, 250::int, 'ارتفاع 25 صم', true::boolean, 'DRISS AGGLO-02-OMB/2023', 15),
  ('DRISS', 'plancher', 'E07', 'Entrevous 7 مصمت', 'plancher', 520::int, 200::int, 70::int, 'مصمت plein — ثقل موازن جانب الشرفات واستعمالات خاصّة', null::boolean, 'DRISS AGGLO-01-PPE/2023', 1),
  ('DRISS', 'plancher', 'E12', 'Entrevous 12', 'plancher', 520::int, 200::int, 120::int, 'entrevous لسقف 12+4', null::boolean, 'DRISS AGGLO-01-PPE/2023', 2),
  ('DRISS', 'plancher', 'E15', 'Entrevous 15', 'plancher', 520::int, 200::int, 150::int, 'entrevous لسقف 15+5', null::boolean, 'DRISS AGGLO-01-PPE/2023', 3),
  ('DRISS', 'plancher', 'E20', 'Entrevous 20', 'plancher', 520::int, 200::int, 200::int, 'entrevous لسقف 20+6', null::boolean, 'DRISS AGGLO-01-PPE/2023', 4),
  ('DRISS', 'plancher', 'P12-35', 'Poutrelle 12 — 3,50 م', 'plancher', 3500::int, null::int, 120::int, 'ارتفاع 12 صم · بحر 3,50 م', null::boolean, 'DRISS AGGLO-01-PPE/2023', 5),
  ('DRISS', 'plancher', 'P15-42', 'Poutrelle 15 — 4,20 م', 'plancher', 4200::int, null::int, 150::int, 'ارتفاع 15 صم · بحر 4,20 م', null::boolean, 'DRISS AGGLO-01-PPE/2023', 6),
  ('DRISS', 'plancher', 'P20-48', 'Poutrelle 20 — 4,80 م', 'plancher', 4800::int, null::int, 200::int, 'ارتفاع 20 صم · بحر 4,80 م', null::boolean, 'DRISS AGGLO-01-PPE/2023', 7),
  ('DRISS', 'plancher', 'TSP', 'Treillis soudé plan', 'plancher', null::int, null::int, null::int, 'شبكة تسليح لبلاطة الضغط (dalle de compression)', null::boolean, 'DRISS AGGLO-01-PPE/2023', 8)
) as v (manufacturer_code, element_scope, ref_fabricant, name_ar, usage_domain, length_mm, width_mm, height_mm, role_ar, is_load_bearing, doc_ref, sort)
join method_offerings o on o.method_code = 'bloc' and o.manufacturer_code = v.manufacturer_code and o.element_scope = v.element_scope
left join method_documents d on d.ref_code = v.doc_ref;

insert into method_span_limits (offering_id, document_id, usage_code, usage_ar, load_kn_m2, assembly_code, span_max_m, reinforcement)
select o.id, d.id, v.usage_code, v.usage_ar, v.load_kn_m2, v.assembly_code, v.span_max_m, v.reinforcement
from (values
  ('DRISS', 'plancher', 'DRISS AGGLO-01-PPE/2023', 'terrasse_nue', 'سطح بلا تغطية', 1.00, '12+4', 4.30, '2HA12'),
  ('DRISS', 'plancher', 'DRISS AGGLO-01-PPE/2023', 'terrasse_nue', 'سطح بلا تغطية', 1.00, '15+5', 5.10, '2HA12'),
  ('DRISS', 'plancher', 'DRISS AGGLO-01-PPE/2023', 'terrasse_nue', 'سطح بلا تغطية', 1.00, '20+6', 6.00, '2HA12'),
  ('DRISS', 'plancher', 'DRISS AGGLO-01-PPE/2023', 'terrasse', 'سطح', 1.00, '12+4', 3.80, '2HA12'),
  ('DRISS', 'plancher', 'DRISS AGGLO-01-PPE/2023', 'terrasse', 'سطح', 1.00, '15+5', 4.50, '2HA12'),
  ('DRISS', 'plancher', 'DRISS AGGLO-01-PPE/2023', 'terrasse', 'سطح', 1.00, '20+6', 5.20, '2HA12'),
  ('DRISS', 'plancher', 'DRISS AGGLO-01-PPE/2023', 'habitation', 'سكن', 1.50, '12+4', 3.50, '2HA12'),
  ('DRISS', 'plancher', 'DRISS AGGLO-01-PPE/2023', 'habitation', 'سكن', 1.50, '15+5', 4.20, '2HA12'),
  ('DRISS', 'plancher', 'DRISS AGGLO-01-PPE/2023', 'habitation', 'سكن', 1.50, '20+6', 4.80, '2HA12'),
  ('DRISS', 'plancher', 'DRISS AGGLO-01-PPE/2023', 'bureaux', 'مكاتب', 2.50, '12+4', 3.30, '2HA12'),
  ('DRISS', 'plancher', 'DRISS AGGLO-01-PPE/2023', 'bureaux', 'مكاتب', 2.50, '15+5', 4.00, '2HA12'),
  ('DRISS', 'plancher', 'DRISS AGGLO-01-PPE/2023', 'bureaux', 'مكاتب', 2.50, '20+6', 4.60, '2HA12'),
  ('DRISS', 'plancher', 'DRISS AGGLO-01-PPE/2023', 'commerce', 'محلّات تجارية', 5.00, '12+4', 3.00, '2HA12'),
  ('DRISS', 'plancher', 'DRISS AGGLO-01-PPE/2023', 'commerce', 'محلّات تجارية', 5.00, '15+5', 3.60, '2HA12'),
  ('DRISS', 'plancher', 'DRISS AGGLO-01-PPE/2023', 'commerce', 'محلّات تجارية', 5.00, '20+6', 4.10, '2HA12')
) as v (manufacturer_code, element_scope, doc_ref, usage_code, usage_ar, load_kn_m2, assembly_code, span_max_m, reinforcement)
join method_offerings o on o.method_code = 'bloc' and o.manufacturer_code = v.manufacturer_code and o.element_scope = v.element_scope
join method_documents d on d.ref_code = v.doc_ref;

insert into method_quantity_rules (offering_id, document_id, rule_key, variant, value, unit_ar, condition_ar)
select o.id, d.id, v.rule_key, v.variant, v.value, v.unit_ar, v.condition_ar
from (values
  ('DRISS', 'mur', 'DRISS AGGLO-02-OMB/2023', 'units_per_m2', '20', 10.000, 'وحدة / م²', null),
  ('DRISS', 'mur', 'DRISS AGGLO-02-OMB/2023', 'units_per_m2', '22', 10.000, 'وحدة / م²', null),
  ('DRISS', 'mur', 'DRISS AGGLO-02-OMB/2023', 'units_per_m2', '25', 10.000, 'وحدة / م²', null),
  ('DRISS', 'mur', 'DRISS AGGLO-02-OMB/2023', 'mortar_l_per_m2', '20', 25.000, 'لتر / م²', 'مفاصل بسماكة 15 مم'),
  ('DRISS', 'mur', 'DRISS AGGLO-02-OMB/2023', 'mortar_l_per_m2', '22', 30.000, 'لتر / م²', 'مفاصل بسماكة 15 مم'),
  ('DRISS', 'mur', 'DRISS AGGLO-02-OMB/2023', 'mortar_l_per_m2', '25', 35.000, 'لتر / م²', 'مفاصل بسماكة 15 مم'),
  ('DRISS', 'plancher', 'DRISS AGGLO-01-PPE/2023', 'entraxe_cm', null, 60.000, 'صم', 'تباعد محاور الـpoutrelles')
) as v (manufacturer_code, element_scope, doc_ref, rule_key, variant, value, unit_ar, condition_ar)
join method_offerings o on o.method_code = 'bloc' and o.manufacturer_code = v.manufacturer_code and o.element_scope = v.element_scope
join method_documents d on d.ref_code = v.doc_ref;

update construction_methods set history = $json$[
  {
    "ar": "جدران حاملة من الحجر المحلّي بمُلاط الجير، والسقف خشب وقصب أو أقباء. ما زال قائماً في المدن العتيقة وفي دار جربة التقليدية — حجر بحري ومُلاط جير، بلا إسمنت ولا حديد.",
    "fr": "Murs porteurs en moellons de pierre locale au mortier de chaux, planchers en bois et roseaux ou voûtes. Toujours visible dans les médinas et la maison traditionnelle de Djerba — travertin marin et mortier de chaux, sans ciment ni acier.",
    "src": "Maison traditionnelle de Djerba — moellons, mortier de chaux",
    "year": "الأصل",
    "year_fr": "Les origines"
  },
  {
    "ar": "دخلت الخرسانة المسلّحة فتبدّل توزيع الأدوار: الهيكل (أعمدة وجوائز) صار هو الحامل، والآجرّ المجوّف يسدّ بين الأعمدة ولا يحمل، والسقف يُصبّ في الموقع. هذا بالضبط ما تسمّيه الناس اليوم «البناء العادي» — وهو في الحقيقة أحدث من اسمه.",
    "fr": "L'arrivée du béton armé a redistribué les rôles : l'ossature (poteaux et poutres) porte, la brique creuse ne fait que remplir entre les poteaux, et le plancher est coulé sur place. C'est exactement ce que l'on appelle aujourd'hui « la construction ordinaire » — plus récente que son nom ne le laisse croire.",
    "src": null,
    "year": "النقلة",
    "year_fr": "Le basculement"
  },
  {
    "ar": "عدد المساكن في تونس تضاعف أربع مرّات، ومساكن الغرفة الواحدة نزلت من 40,9٪ إلى 2,8٪. هذا التوسّع كلّه تقريباً بُني بهذه الطريقة: اليد العاملة التي تعرفها موجودة في كلّ معتمدية، وهذا سبب انتشارها لا جودتها.",
    "fr": "Le nombre de logements en Tunisie a quadruplé et les logements d'une seule pièce sont passés de 40,9 % à 2,8 %. Presque toute cette expansion a été bâtie ainsi : la main-d'œuvre qui la maîtrise existe dans chaque délégation — c'est la raison de sa diffusion, pas de sa qualité.",
    "src": "Recensement général de la population et de l'habitat (INS)",
    "year": "1975–2024",
    "year_fr": null
  },
  {
    "ar": "99,8٪ من المساكن جدرانها وسقوفها من الحجر والآجرّ والبلاطة والخرسانة. أمّا الجير التقليدي فخرج من الورشة العادية وصار في برامج حفظ التراث (القيروان)، والحجر ما بقاش يُستخرج للبناء اليومي.",
    "fr": "99,8 % des logements ont murs et toitures en pierre, brique, dalle et béton. La chaux traditionnelle, elle, a quitté le chantier courant : elle relève désormais des programmes de sauvegarde (Kairouan), et la pierre n'est plus extraite pour la construction quotidienne.",
    "src": "RGPH (INS) · programmes de sauvegarde de la chaux, Kairouan",
    "year": "اليوم",
    "year_fr": "Aujourd'hui"
  }
]$json$::jsonb, constraints = $json${}$json$::jsonb where code = 'traditionnel';

update construction_methods set history = $json$[
  {
    "ar": "في فرنسا يقترح François Coignet جدراناً من «béton aggloméré» ويقدّمها أرخص من البناء بالحجر. كنيسة Le Vésinet (1855–1864) أوّل شاهد كبير عليها. الفكرة إذن أوروبية وأقدم من البلوك نفسه.",
    "fr": "En France, François Coignet propose des murs en « béton aggloméré », présentés comme moins chers que la maçonnerie de pierre. L'église du Vésinet (1855-1864) en est le premier grand témoin. L'idée est donc européenne, et plus ancienne que le bloc lui-même.",
    "src": "Bertrand Lemoine — AFGC, L'invention du béton",
    "year": "1852",
    "year_fr": null
  },
  {
    "ar": "في Chattanooga بالولايات المتحدة يسجّل Harmon S. Palmer براءة آلة تصنع بلوكاً خرسانياً مصمتاً. المصمت ثقيل ومكلّف، فلم ينتشر.",
    "fr": "À Chattanooga, aux États-Unis, Harmon S. Palmer brevette une machine à fabriquer un bloc de béton plein. Trop lourd et trop coûteux, le bloc plein ne se diffuse pas.",
    "src": "Brevet Palmer, 1889 (US)",
    "year": "1889",
    "year_fr": null
  },
  {
    "ar": "نفس الرجل يسجّل قالباً للبلوك المجوّف (براءة 674,874 سنة 1901). هذه النسخة هي التي نجحت: أخفّ، وأرخص، وتجويفها نفسه هو ما يسمح بتمرير الحديد وصبّ الربط داخله — وهو عين ما نستعمله اليوم.",
    "fr": "Le même homme brevette un moule pour le bloc creux (brevet 674,874, 1901). C'est cette version qui s'imposera : plus légère, moins chère, et dont les alvéoles permettent précisément de passer les armatures et de couler les chaînages — exactement l'usage actuel.",
    "src": "US patent 674,874 (1901)",
    "year": "1899",
    "year_fr": null
  },
  {
    "ar": "في الولايات المتحدة وحدها قرابة ألف صانع بلوك مجوّف: الصناعة انتشرت في أقلّ من عشر سنوات. البلوك لم يكن تجربة، كان جواباً على حاجة إلى بناء سريع ورخيص.",
    "fr": "Aux États-Unis seuls, près d'un millier de fabricants de blocs creux : l'industrie s'est répandue en moins de dix ans. Le bloc n'était pas une expérimentation, mais une réponse au besoin de bâtir vite et à bas coût.",
    "src": "Histoire du bloc béton (CMU)",
    "year": "1907",
    "year_fr": null
  },
  {
    "ar": "في فرنسا تُسجَّل براءة لعنصر سقف يُركَّب بين الـpoutrelles (FR979974A، أولويّتها 1942 ونُشرت 1951). هذا أصل سقف «poutrelles + entrevous»: عناصر تُصنع في المعمل وتُركَّب في الموقع بدل قوالب خشب تُبنى ثمّ تُهدم.",
    "fr": "En France, un brevet porte sur un élément de remplissage posé entre les poutrelles (FR979974A, priorité 1942, publié en 1951). C'est l'origine du plancher « poutrelles + entrevous » : des éléments faits en usine et posés sur place, au lieu d'un coffrage en bois monté puis démonté.",
    "src": "FR979974A — priorité 1942, publié 1951",
    "year": "1942",
    "year_fr": null
  },
  {
    "ar": "الـpoutrelle خرسانة مسبقة الإجهاد (précontrainte par pré-tension)، والبلوك والـentrevous يُصنعان في تونس بـAvis Technique له مرجعه وتاريخه. كلّ رقم في هذه الصفحة — البحور والكمّيات والأبعاد — مأخوذ من تلك الوثائق.",
    "fr": "La poutrelle est en béton précontraint par pré-tension, et blocs comme entrevous sont fabriqués en Tunisie sous Avis Technique référencé et daté. Chaque chiffre de cette page — portées, quantités, dimensions — provient de ces documents.",
    "src": "Avis Technique DRISS AGGLO (2023)",
    "year": "اليوم",
    "year_fr": "Aujourd'hui"
  }
]$json$::jsonb, constraints = $json${
  "standards": [
    "DTU 20.1",
    "DTU 26.1"
  ],
  "wind_check": "case_by_case",
  "excluded_uses": [
    "sous_sol_parking"
  ],
  "excluded_reason_ar": "مقاومة الحريق المطلوبة أعلى من ساعة واحدة — يلزم نظام آخر",
  "enduit_exterieur_mm": 15,
  "fire_reaction_class": "A1",
  "partition_series_cm": [
    10,
    15
  ],
  "raidisseur_spacing_m": 2.5,
  "fire_resistance_hours": 1,
  "load_bearing_series_cm": [
    20,
    22,
    25
  ]
}$json$::jsonb where code = 'bloc';

revoke execute on all functions in schema public from public, anon, authenticated;
