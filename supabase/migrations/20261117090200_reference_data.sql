-- ============================================================
-- البيانات المرجعية: الأدوار، الصلاحيات، الوحدات، الولايات، الأصناف
-- ============================================================
-- كلّ شيء هنا «on conflict do nothing»: الترحيل يزرع، ولا يكتب فوق ما
-- عدّلته الإدارة من اللوحة. ومصفوفة الأدوار نفسها في lib/rbac.ts —
-- واختبار tests/rbac.test.ts يحرس تطابقهما.
-- ============================================================

-- ── الأدوار (§11.1) ─────────────────────────────────────────
insert into roles (code, name_ar, name_fr, kind, sort) values
  ('super_admin',      'مدير عامّ للمنصّة',   'Super Admin',            'staff',    1),
  ('admin',            'مدير',                'Administrateur',         'staff',    2),
  ('resp_financier',   'مسؤول مالي',          'Responsable financier',  'staff',    3),
  ('resp_technique',   'مسؤول تقني',          'Responsable technique',  'staff',    4),
  ('ingenieur',        'مهندس',               'Ingénieur',              'staff',    5),
  ('resp_achats',      'مسؤول مشتريات',       'Responsable achats',     'staff',    6),
  ('agent_commercial', 'عون تجاري',           'Agent commercial',       'staff',    7),
  ('fournisseur',      'مزوّد',               'Fournisseur',            'supplier', 8),
  ('citoyen',          'مواطن',               'Citoyen',                'citizen',  9)
on conflict (code) do nothing;

-- ── الصلاحيات ───────────────────────────────────────────────
insert into permissions (code, module, label_ar, label_fr) values
  ('catalog.read',     'catalog',   'الاطّلاع على الكاتالوج',                 'Consulter le catalogue'),
  ('catalog.manage',   'catalog',   'إدارة الأصناف والموادّ والوحدات',         'Gérer catégories, matériaux et unités'),
  ('prices.read',      'prices',    'الاطّلاع على الأسعار وتاريخها',           'Consulter les prix et leur historique'),
  ('prices.manage',    'prices',    'تسجيل الأسعار الاسترشادية',               'Saisir les prix indicatifs'),
  ('prices.validate',  'prices',    'المصادقة على الأسعار وتثبيت المرجعي',     'Valider les prix et fixer le prix de référence'),
  ('suppliers.read',   'suppliers', 'الاطّلاع على المزوّدين',                  'Consulter les fournisseurs'),
  ('suppliers.manage', 'suppliers', 'إدارة المزوّدين وتفعيل حساباتهم',         'Gérer les fournisseurs et leurs comptes'),
  ('users.manage',     'access',    'إدارة الحسابات والأدوار',                 'Gérer les comptes et les rôles'),
  ('audit.read',       'access',    'الاطّلاع على سجلّ التدقيق',               'Consulter le journal des actions'),
  ('supplier.self',    'supplier',  'فضاء المزوّد: شركته ومنتجاته وأسعاره',    'Espace fournisseur : société, produits, prix')
on conflict (code) do nothing;

insert into role_permissions (role_id, permission_code)
select r.id, p.code
from (values
  ('super_admin', 'catalog.read'), ('super_admin', 'catalog.manage'),
  ('super_admin', 'prices.read'), ('super_admin', 'prices.manage'), ('super_admin', 'prices.validate'),
  ('super_admin', 'suppliers.read'), ('super_admin', 'suppliers.manage'),
  ('super_admin', 'users.manage'), ('super_admin', 'audit.read'),

  ('admin', 'catalog.read'), ('admin', 'catalog.manage'),
  ('admin', 'prices.read'), ('admin', 'prices.manage'), ('admin', 'prices.validate'),
  ('admin', 'suppliers.read'), ('admin', 'suppliers.manage'),
  ('admin', 'audit.read'),

  ('resp_financier', 'catalog.read'), ('resp_financier', 'prices.read'),
  ('resp_financier', 'suppliers.read'), ('resp_financier', 'audit.read'),

  ('resp_technique', 'catalog.read'), ('resp_technique', 'catalog.manage'),
  ('resp_technique', 'prices.read'), ('resp_technique', 'prices.manage'),
  ('resp_technique', 'suppliers.read'),

  ('ingenieur', 'catalog.read'), ('ingenieur', 'prices.read'), ('ingenieur', 'suppliers.read'),

  ('resp_achats', 'catalog.read'),
  ('resp_achats', 'prices.read'), ('resp_achats', 'prices.manage'), ('resp_achats', 'prices.validate'),
  ('resp_achats', 'suppliers.read'), ('resp_achats', 'suppliers.manage'),

  ('agent_commercial', 'catalog.read'), ('agent_commercial', 'suppliers.read'),

  ('fournisseur', 'supplier.self')
) as m (role_code, permission_code)
join roles r on r.code = m.role_code
join permissions p on p.code = m.permission_code
on conflict do nothing;

-- ── وحدات القيس (§3.4) ──────────────────────────────────────
insert into material_units (code, name_ar, name_fr, symbol, dimension, sort) values
  ('U',       'قطعة',        'Pièce',           'U',    'count',   1),
  ('KG',      'كيلوغرام',    'Kilogramme',      'kg',   'mass',    2),
  ('T',       'طنّ',         'Tonne',           't',    'mass',    3),
  ('SAC',     'كيس',         'Sac',             'sac',  'package', 4),
  ('ML',      'متر طولي',    'Mètre linéaire',  'ml',   'length',  5),
  ('M2',      'متر مربّع',   'Mètre carré',     'm²',   'area',    6),
  ('M3',      'متر مكعّب',   'Mètre cube',      'm³',   'volume',  7),
  ('L',       'لتر',         'Litre',           'l',    'volume',  8),
  ('LOT',     'لوط',         'Lot',             'lot',  'lump',    9),
  ('FORFAIT', 'جملة',        'Forfait',         'ff',   'lump',    10)
on conflict (code) do nothing;

-- تحويلان عامّان فقط، من نفس البُعد: طنّ ↔ كغ. كلّ ما عداهما يُعرَّف لمادّة بعينها.
insert into unit_conversions (material_id, from_unit, to_unit, factor, note, validated_at) values
  (null, 'T', 'KG', 1000, 'تحويل عامّ', now())
on conflict do nothing;

-- ── مصادر الأسعار ───────────────────────────────────────────
insert into price_sources (code, name_ar, name_fr) values
  ('marche',      'مسح السوق',        'Relevé de marché'),
  ('fournisseur', 'عرض مزوّد',        'Offre fournisseur'),
  ('officiel',    'تسعيرة رسمية',     'Tarif officiel'),
  ('interne',     'تقدير داخلي',      'Estimation interne'),
  ('autre',       'مصدر آخر',         'Autre source')
on conflict (code) do nothing;

-- ── الولايات الأربع والعشرون ────────────────────────────────
insert into governorates (code, name_ar, name_fr, sort) values
  ('11', 'تونس',        'Tunis',        1),
  ('12', 'أريانة',      'Ariana',       2),
  ('13', 'بن عروس',     'Ben Arous',    3),
  ('14', 'منوبة',       'Manouba',      4),
  ('21', 'نابل',        'Nabeul',       5),
  ('22', 'زغوان',       'Zaghouan',     6),
  ('23', 'بنزرت',       'Bizerte',      7),
  ('31', 'باجة',        'Béja',         8),
  ('32', 'جندوبة',      'Jendouba',     9),
  ('33', 'الكاف',       'Le Kef',       10),
  ('34', 'سليانة',      'Siliana',      11),
  ('41', 'القيروان',    'Kairouan',     12),
  ('42', 'القصرين',     'Kasserine',    13),
  ('43', 'سيدي بوزيد',  'Sidi Bouzid',  14),
  ('51', 'سوسة',        'Sousse',       15),
  ('52', 'المنستير',    'Monastir',     16),
  ('53', 'المهدية',     'Mahdia',       17),
  ('61', 'صفاقس',       'Sfax',         18),
  ('71', 'قفصة',        'Gafsa',        19),
  ('72', 'توزر',        'Tozeur',       20),
  ('73', 'قبلي',        'Kébili',       21),
  ('81', 'قابس',        'Gabès',        22),
  ('82', 'مدنين',       'Médenine',     23),
  ('83', 'تطاوين',      'Tataouine',    24)
on conflict (code) do nothing;

-- ── الأصناف الأربعة عشر (§3.2) وفروعها ──────────────────────
insert into material_categories (code, name_ar, name_fr, sort) values
  ('gros-oeuvre',  'الأشغال الكبرى',     'Gros œuvre',   1),
  ('beton',        'الخرسانة',           'Béton',        2),
  ('fondations',   'الأساسات',           'Fondations',   3),
  ('etancheite',   'الإحكام والعزل',     'Étanchéité',   4),
  ('cloisons',     'القواطع',            'Cloisons',     5),
  ('enduits',      'التلبيس',            'Enduits',      6),
  ('electricite',  'الكهرباء',           'Électricité',  7),
  ('plomberie',    'السباكة',            'Plomberie',    8),
  ('menuiserie',   'النجارة',            'Menuiserie',   9),
  ('revetements',  'التغطية والبلاط',    'Revêtements',  10),
  ('peinture',     'الدهن',              'Peinture',     11),
  ('sanitaires',   'الصحّيات',           'Sanitaires',   12),
  ('finitions',    'التشطيبات',          'Finitions',    13),
  ('equipements',  'التجهيزات',          'Équipements',  14)
on conflict (code) do nothing;

insert into material_categories (parent_id, code, name_ar, name_fr, sort)
select p.id, c.code, c.name_ar, c.name_fr, c.sort
from (values
  ('gros-oeuvre', 'ciment',                 'إسمنت',              'Ciment',                  1),
  ('gros-oeuvre', 'acier',                  'حديد التسليح',       'Acier',                   2),
  ('gros-oeuvre', 'briques',                'آجرّ',               'Briques',                 3),
  ('gros-oeuvre', 'sable',                  'رمل',                'Sable',                   4),
  ('gros-oeuvre', 'gravier',                'حصى',                'Gravier',                 5),
  ('beton',       'beton-pret',             'خرسانة جاهزة',       'Béton prêt à l''emploi',  1),
  ('beton',       'beton-arme',             'خرسانة مسلّحة',      'Béton armé',              2),
  ('fondations',  'produits-fondation',     'موادّ الأساسات',     'Produits de fondation',   1),
  ('etancheite',  'produits-etancheite',    'موادّ الإحكام',      'Produits d''étanchéité',  1),
  ('etancheite',  'isolation',              'العزل',              'Isolation',               2),
  ('cloisons',    'briques-cloison',        'آجرّ القواطع',       'Briques de cloison',      1),
  ('cloisons',    'blocs',                  'بلوك',               'Blocs',                   2),
  ('cloisons',    'plaques',                'ألواح',              'Plaques',                 3),
  ('enduits',     'platre',                 'جبس',                'Plâtre',                  1),
  ('enduits',     'mortier',                'ملاط',               'Mortier',                 2),
  ('enduits',     'enduit',                 'تلبيس',              'Enduit',                  3),
  ('electricite', 'cables',                 'كوابل',              'Câbles',                  1),
  ('electricite', 'prises',                 'مآخذ',               'Prises',                  2),
  ('electricite', 'interrupteurs',          'مفاتيح',             'Interrupteurs',           3),
  ('electricite', 'tableaux',               'لوحات كهربائية',     'Tableaux',                4),
  ('plomberie',   'tubes',                  'أنابيب',             'Tubes',                   1),
  ('plomberie',   'raccords',               'وصلات',              'Raccords',                2),
  ('plomberie',   'robinetterie',           'حنفيات',             'Robinetterie',            3),
  ('menuiserie',  'portes',                 'أبواب',              'Portes',                  1),
  ('menuiserie',  'fenetres',               'نوافذ',              'Fenêtres',                2),
  ('menuiserie',  'aluminium',              'ألمنيوم',            'Aluminium',               3),
  ('revetements', 'carrelage',              'جليز',               'Carrelage',               1),
  ('revetements', 'marbre',                 'رخام',               'Marbre',                  2),
  ('revetements', 'faience',                'فايونس',             'Faïence',                 3),
  ('peinture',    'peintures',              'دهانات',             'Peintures',               1),
  ('peinture',    'enduits-peinture',       'معجون',              'Enduits de peinture',     2),
  ('peinture',    'accessoires-peinture',   'لوازم الدهن',        'Accessoires',             3),
  ('sanitaires',  'lavabos',                'أحواض',              'Lavabos',                 1),
  ('sanitaires',  'wc',                     'مراحيض',             'WC',                      2),
  ('sanitaires',  'douches',                'دوشات',              'Douches',                 3),
  ('finitions',   'accessoires',            'لوازم',              'Accessoires',             1),
  ('finitions',   'decoration',             'ديكور',              'Décoration',              2),
  ('equipements', 'pompes',                 'مضخّات',             'Pompes',                  1),
  ('equipements', 'chauffe-eau',            'سخّانات الماء',      'Chauffe-eau',             2),
  ('equipements', 'equipements-techniques', 'تجهيزات تقنية',      'Équipements techniques',  3)
) as c (parent_code, code, name_ar, name_fr, sort)
join material_categories p on p.code = c.parent_code
on conflict (code) do nothing;

grant execute on all functions in schema public to service_role;
