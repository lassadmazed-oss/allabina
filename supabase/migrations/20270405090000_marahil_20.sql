-- المراحل العشرين كيما «استوديو التصميم» (07/12/2026، كلمتو: «20 مرحلة كيما الاقتراح»).
-- نفس العشرين متاع «لبنة بلبنة» (lib/lbina-defaults.json · lib/ds/brique-design.ts)، باش الموقع يحكي بنفس الكلام.
--
-- الرموز الثمانية القديمة تقعد كيما هي: عليها تقدّم المشاريع، التقارير، المهام، الطلبات والتصاور. كلّ رمز قديم ياخذ
-- بلاصة المرحلة اللي تعني نفس الشيء (etudes = القيس والتربة، gros-oeuvre = صبّان الدالّة، reception = المفتاح…)،
-- والـ12 الجداد يتزادو بيناتهم. لا مسح ولا تبديل رمز: كلّ مرجع قديم يقعد صحيح، و`reception` يقعد «التسليم».
-- تتعاود بلا ضرر (on conflict).
insert into project_phases (code, name_ar, name_fr, sort) values
  ('etudes',                'قيس الأرض، الحدود ودراسة التربة', 'Bornage et étude de sol',           1),
  ('autorisations',         'المثال، دراسة الخرسانة والرخصة',  'Plans, béton armé et permis',       2),
  ('preparation',           'الحفر وخرسانة النظافة',            'Terrassement et béton de propreté', 3),
  ('fondations',            'القواعد بإسمنت ضدّ الملح (HRS)',   'Semelles HRS',                      4),
  ('longrines',             'الميدة والفرشة المسلّحة',          'Longrines et dallage armé',         5),
  ('poteaux',               'الأعمدة',                          'Poteaux',                           6),
  ('murs',                  'الحيوط وتقسيم البيوت',             'Murs et cloisons',                  7),
  ('gros-oeuvre',           'صبّان الدالّة',                    'Coulage de la dalle',               8),
  ('acrotere',              'السترة وميول السطح',               'Acrotère et pentes de la terrasse', 9),
  ('etancheite',            'عزل السطح والحمّامات',             'Étanchéité',                        10),
  ('second-oeuvre',         'قنوات الماء والصرف',               'Plomberie',                         11),
  ('electricite',           'الكهرباء والكوابل',                'Électricité',                       12),
  ('enduit-interieur',      'اللياسة من داخل',                  'Enduit intérieur',                  13),
  ('facade',                'الواجهة من برّا',                  'Façade',                            14),
  ('menuiserie-exterieure', 'الباب الكبير والشبابيك',           'Porte d’entrée et fenêtres',        15),
  ('finitions',             'الجليز، الفايونس والرخام',         'Carrelage, faïence et marbre',      16),
  ('faux-plafonds',         'الجبس والأندوي',                   'Faux plafonds et enduit de lissage', 17),
  ('menuiserie-interieure', 'الأبواب الداخلية والكوجينة',       'Portes intérieures et cuisine',     18),
  ('sanitaires-eclairage',  'الصحّي، الضو والبريزات',           'Sanitaires et éclairage',           19),
  ('reception',             'الدهن، التنظيف والمفتاح',          'Peinture, nettoyage et remise des clés', 20)
on conflict (code) do update set name_ar = excluded.name_ar, name_fr = excluded.name_fr, sort = excluded.sort;
