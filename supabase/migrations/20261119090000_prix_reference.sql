-- ============================================================
-- قوائم أسعار صاحب المشروع — من الأرشيف إلى المنصّة الجديدة
-- مكتبة البنود (يد عاملة) · كلفة المتر المربّع حسب مستوى التشطيب
-- ============================================================
-- طلب صاحب المشروع (17/11/2026): «عندنا ليستة متاع أسعار في اللي خبّيناها،
-- نجيبوها. ومن بعد الكلّ في الإدارة: ندخّل المعطيات ولا نعطيك تحدّثها».
--
-- القائمتان الموجودتان في الأرشيف:
--
-- 1. «Bordereau des prix unitaires — main-d'œuvre seule» (15/11/2026):
--    38 بنداً في ستّة لوطات، لكلّ بند مدى السوق التونسية (أدنى – أقصى)
--    بالدينار، لليد العاملة وحدها بلا موادّ. تدخل هنا كما هي في مكتبة
--    البنود. «السعر المعتمَد» يبقى فارغاً كما في القائمة: تكتبه الإدارة،
--    وما دام فارغاً يُقترح منتصف المدى ويُعرض المدى بجانبه.
--
-- 2. «مرجع الأسعار بالمتر المربّع» (كرّاس 2026)، دون احتساب الأداءات:
--    Économique 1 200 · Standard 1 400 · Confort 1 600 · Supérieur 1 800 ·
--    Premium 2 000، مع توزيع كلّ سعر على عشرين لوطاً. مستويات V1 ثلاثة
--    بنفس الأسماء: اقتصادي ← 1 200 · متوسّط (Standard) ← 1 400 ·
--    رفيع (Supérieur) ← 1 800.
--
--    سطور المحاكي الخمسة (§6.2) مجموعُ لوطات ذلك التوزيع:
--      الأشغال الكبرى   = حفر + أساسات + هيكل + بناء
--      الأشغال الثانوية = تلبيس + عزل + سباكة + كهرباء + ألمنيوم + نجارة + حدادة + تكييف
--      التشطيبات        = فرش + دهن + مطبخ + سقف مستعار + واجهة + تهيئة خارجية
--      مصاريف تكميلية   = دراسات وتحضير + تنظيف وتسليم
--    واليد العاملة تُفصل من كلّ سطر بحصّتها في الكالكيلاتير القديم المعايَر
--    على القائمة الأولى: 29 % من الأشغال الكبرى، 60 % من الثانوية، 37 % من
--    التشطيبات. هذا الفصل اشتقاق لا رقم من صاحب المشروع: يُراجَع من الإدارة.
--
-- لا شيء هنا يدهس ما كتبته الإدارة: الأسعار تُملأ حيث السطر ما زال صفراً،
-- والمحاكي لا يُنشر من ترحيل — النشر قرار يُؤخذ من اللوحة بعد المراجعة.
-- ============================================================

-- ── مكتبة البنود (§5.3 «postes») ─────────────────────────────
create table work_items (
  id uuid primary key default gen_random_uuid(),
  -- رقم البند في القائمة («1.6»)، أو رمز تختاره الإدارة
  code text not null unique check (code ~ '^[A-Za-z0-9]+([.-][A-Za-z0-9]+)*$'),
  work_category_id uuid not null references work_categories (id) on delete restrict,
  name_ar text not null check (length(trim(name_ar)) >= 2),
  name_fr text not null check (length(trim(name_fr)) >= 2),
  unit text not null check (unit in ('jour', 'heure', 'm2', 'm3', 'ml', 'u', 'forfait')),
  -- مدى السوق لليد العاملة وحدها (بلا موادّ)، بالدينار
  labor_min numeric(14, 3) check (labor_min is null or labor_min >= 0),
  labor_max numeric(14, 3) check (labor_max is null or labor_max >= 0),
  -- السعر المعتمَد عند اللَّبنة. فارغ = يُقترح منتصف المدى
  labor_rate numeric(14, 3) check (labor_rate is null or labor_rate >= 0),
  source text,
  sort int not null default 0,
  is_active boolean not null default true,
  updated_by uuid references users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (labor_min is null or labor_max is null or labor_max >= labor_min)
);
create index work_items_category_idx on work_items (work_category_id, sort);
create trigger work_items_updated before update on work_items
  for each row execute function set_updated_at();

-- البند المختار من المكتبة يُنسخ في الديفي (تسمية، وحدة، سعر) ولا يُربط بها:
-- تعديل المكتبة غداً لا يبدّل ديفي الأمس.

insert into work_items (code, work_category_id, name_ar, name_fr, unit, labor_min, labor_max, source, sort)
select v.code, c.id, v.name_ar, v.name_fr, v.unit, v.labor_min, v.labor_max,
       'Bordereau main-d''œuvre — marché tunisien (15/11/2026)', v.sort
from (values
  ('1.1',  'terrassement', 'تخطيط الأرض، تقشير التربة النباتية وتسويتها',                              'Implantation, décapage de terre végétale et nivellement du terrain',                       'm2',      2.5,   4.5,  110),
  ('1.2',  'terrassement', 'حفر الأساسات يدوياً (خنادق أو آبار)',                                       'Fouilles en tranchées ou en puits pour fondations (terrassement manuel)',                  'm3',      15,    25,   120),
  ('1.3',  'terrassement', 'ردم ودكّ على طبقات مع الرشّ',                                               'Remblaiement et compactage par couches successives avec arrosage',                         'm3',      8,     14,   130),
  ('1.4',  'fondations',   'خرسانة النظافة (150 كغ/م³): صبّ وتسوية',                                    'Béton de propreté dosé à 150 kg/m³ (mise en œuvre et réglage)',                            'm3',      30,    45,   140),
  ('1.5',  'fondations',   'خرسانة كبيرة لتعديل المستوى تحت القواعد',                                   'Gros béton pour rattrapage de niveau sous semelles',                                       'm3',      35,    50,   150),
  ('1.6',  'fondations',   'خرسانة مسلّحة للأساسات (قواعد، جسور ربط، بدايات الأعمدة): قالب، تسليح وصبّ', 'Béton armé en fondations (semelles, longrines, amorces poteaux) : coffrage, ferraillage et coulage', 'm3', 110, 150, 160),
  ('1.7',  'fondations',   'فرشة حجر جافّ (سمك 20 صم) وبلاطة أرضية مسلّحة',                              'Hérissonnage en pierres sèches (ép. 20 cm) et forme de dallage en béton armé (chape)',     'm2',      14,    22,   170),
  ('1.8',  'structure',    'خرسانة مسلّحة للهيكل (أعمدة، جسور، عتبات، جدران، مدارج): قالب، تسليح وصبّ',  'Béton armé en élévation (poteaux, poutres, linteaux, voiles, escaliers) : coffrage, ferraillage et coulage', 'm3', 125, 165, 180),
  ('1.9',  'structure',    'سقف هوردي (16+5 أو 19+6): تركيب العوارض والهوردي والشبك وصبّ البلاطة',       'Plancher en corps creux (hourdis 16+5 ou 19+6) : pose poutrelles, hourdis, treillis soudé et coulage dalle', 'm2', 25, 35, 190),
  ('1.10', 'structure',    'بلاطة مصمتة من الخرسانة المسلّحة: قالب، تسليح وصبّ',                         'Dalle pleine en béton armé (coffrage, ferraillage et coulage)',                            'm2',      32,    45,   200),
  ('1.11', 'maconnerie',   'بناء جدار مزدوج بالآجرّ (12 و8 ثقوب مع فراغ هوائي)',                         'Maçonnerie en double cloison (briques de 12 et 8 trous avec lame d''air)',                 'm2',      16,    22,   210),
  ('1.12', 'maconnerie',   'بناء قاطع بسيط بالآجرّ المثقوب (8 أو 12 ثقباً)',                             'Maçonnerie en simple cloison (briques creuses de 8 ou 12 trous)',                          'm2',      10,    15,   220),
  ('1.13', 'maconnerie',   'حاجز السطح (أكروتير) بالخرسانة المسلّحة أو البناء',                          'Acrotère en béton armé ou maçonnerie en périphérie de terrasse',                           'ml',      18,    28,   230),
  ('2.1',  'enduits',      'تلبيس داخلي بالإسمنت على ثلاث طبقات (جدران وأسقف)',                          'Enduit intérieur au mortier de ciment en 3 couches sur murs et plafonds',                  'm2',      10,    15,   310),
  ('2.2',  'enduits',      'تلبيس خارجي للواجهات بالإسمنت (السقالة ضمنه)',                               'Enduit extérieur sur façades au mortier de ciment (y compris échafaudage)',                'm2',      14,    22,   320),
  ('2.3',  'enduits',      'سقف مستعار أملس من الجبس (ستاف) مع التعليق والفواصل',                        'Faux plafond lisse en plâtre (staff) avec suspentes et joints',                            'm2',      18,    28,   330),
  ('2.4',  'enduits',      'حلوق مضيئة، صناديق زخرفية أو كرانيش من الجبس',                               'Gorges lumineuses, caissons décoratifs ou corniches en staff',                             'ml',      14,    25,   340),
  ('3.1',  'revetements',  'طبقة تسوية بالإسمنت قبل الفرش',                                              'Chape de dressage au mortier de ciment avant pose de revêtement',                          'm2',      7,     11,   410),
  ('3.2',  'revetements',  'تركيب جليز الأرضية (غراس أو بورسلان) مع الفواصل',                            'Pose de carrelage au sol (grès dans la masse ou porcelaine) avec joints',                  'm2',      15,    24,   420),
  ('3.3',  'revetements',  'تركيب رخام محلّي (تالة، كذّال) أو غرانيت للأرضية — بلا صقل',                  'Pose de marbre local (Thala, Kadhel) ou granit au sol (pose seule, hors ponçage)',         'm2',      22,    35,   430),
  ('3.4',  'revetements',  'صقل وتلميع آلي للرخام أو الجليز',                                            'Ponçage et lustrage mécanique du marbre ou carrelage',                                     'm2',      10,    16,   440),
  ('3.5',  'revetements',  'تركيب فايونس الجدران (مطبخ، بيت استحمام)',                                   'Pose de faïence murale (cuisine, salle de bain, salle d''eau)',                            'm2',      18,    28,   450),
  ('3.6',  'revetements',  'تركيب الوزرة (بلانت) من الجليز أو الرخام',                                   'Pose de plinthes droites ou rampantes en carrelage ou marbre',                             'ml',      4,     7,    460),
  ('3.7',  'revetements',  'تلبيس المدارج (القائمة والنائمة) بالرخام أو الغراس',                         'Habillage d''escaliers (marches et contremarches en marbre ou grès)',                      'ml',      22,    35,   470),
  ('4.1',  'etancheite',   'ميول السطح بخرسانة خفيفة مع طبقة تمليس',                                     'Forme de pente en béton léger sur terrasse avec chape de lissage',                         'm2',      10,    15,   510),
  ('4.2',  'etancheite',   'عزل مائي بطبقتين من اللفائف الإسفلتية الملحومة (مع رفع الحواشي)',            'Étanchéité bicouche en membrane bitumineuse soudée au chalumeau (y compris relevés d''acrotère)', 'm2', 12, 18, 520),
  ('4.3',  'etancheite',   'عزل سائل (راتنج) تحت جليز بيوت الاستحمام',                                   'Étanchéité liquide (résine) sous carrelage pour salles de bain et douches',                'm2',      8,     14,   530),
  ('5.1',  'peinture',     'دهن داخلي كامل: كشط، طبقتا معجون، صنفرة وطبقتا دهن',                         'Peinture intérieure complète : grattage, 2 couches d''enduit, ponçage et 2 couches de peinture', 'm2', 8,   14,   610),
  ('5.2',  'peinture',     'دهن الواجهات: تنظيف، مثبّت وطبقتا دهن (السقالة ضمنه)',                        'Peinture extérieure sur façades : brossage, fixateur et 2 couches (y compris échafaudage)', 'm2',     9,     15,   620),
  ('5.3',  'peinture',     'دهن زخرفي (ستوكو، رملي، مظهر خرسانة)',                                       'Peinture décorative (stucco vénitien, sablé, effet béton)',                                'm2',      18,    30,   630),
  ('6.1',  'electricite',  'تمديدات كهربائية كاملة — بالنقطة (مقبس، مفتاح، نقطة إنارة)',                 'Installation électrique complète — par point (prises, interrupteurs, points lumineux)',    'u',       25,    40,   710),
  ('6.2',  'electricite',  'تركيب وتوصيل اللوحة الكهربائية العامّة',                                     'Installation et câblage du tableau électrique général',                                    'forfait', 250,   450,  720),
  ('6.3',  'plomberie',    'سباكة صحّية كاملة — بالنقطة (تغذية ساخن وبارد وصرف)',                        'Plomberie sanitaire complète — par point (alimentation eau chaude/froide et évacuation)',  'u',       80,    130,  730),
  ('6.4',  'sanitaires',   'تركيب وربط التجهيزات الصحّية (مرحاض، مغسل، حوض دوش، حنفيات، سخّان)',          'Pose et raccordement des équipements sanitaires (WC, lavabo, receveur, robinetterie, chauffe-eau)', 'u', 45, 90, 740)
) as v (code, lot, name_ar, name_fr, unit, labor_min, labor_max, sort)
join work_categories c on c.code = v.lot
on conflict (code) do nothing;

-- ── المحاكي: المصاريف التكميلية مبلغٌ للمتر لكلّ مستوى ───────
-- كانت نسبة واحدة لكلّ المستويات. مرجع الأسعار يعطيها مبلغاً لكلّ مستوى،
-- فتصير سطراً خامساً بجانب الأربعة: مجموع السطر = سعر المتر المعلَن.
alter table simulator_rates add column extras_m2 numeric(14, 3) not null default 0 check (extras_m2 >= 0);
alter table simulator_settings drop column extras_rate;
-- الأرقام المكتوبة: دون احتساب الأداء (HT) أو بالأداء (TTC) — تُقال للمواطن
alter table simulator_settings add column tax_mode text not null default 'ht' check (tax_mode in ('ht', 'ttc'));

-- مرجع الأسعار بالمتر المربّع، دون احتساب الأداءات. حيث السطر ما زال صفراً.
update simulator_rates r
   set gros_oeuvre_m2 = v.gros_oeuvre, second_oeuvre_m2 = v.second_oeuvre, finitions_m2 = v.finitions,
       labor_m2 = v.labor, extras_m2 = v.extras, updated_at = now()
  from (values
    -- الكبرى · الثانوية · التشطيبات · اليد العاملة · التكميلية        = سعر المتر
    ('economique', 341, 158, 166, 475, 60),                       -- 1 200
    ('standard',   357, 189, 227, 563, 64),                       -- 1 400
    ('superieur',  379, 263, 336, 748, 74)                        -- 1 800
  ) as v (code, gros_oeuvre, second_oeuvre, finitions, labor, extras)
 where r.finishing_level_code = v.code
   and r.gros_oeuvre_m2 = 0 and r.second_oeuvre_m2 = 0 and r.finitions_m2 = 0 and r.labor_m2 = 0;

-- ── مغلق على المفتاح العمومي، مفتوح للخادم ──────────────────
alter table work_items enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
