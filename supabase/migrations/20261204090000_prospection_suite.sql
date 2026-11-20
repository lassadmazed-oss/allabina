-- «شركات نتّصل بها» — الدفعة الثانية (20/11/2026): ملخّص «Repertoire_Intervenants_Batiment_Tunisie»
-- الذي لصقه صاحب المشروع (قائمة المتدخّلين حسب كلّ قسط). تُزاد المصنّعة والموزّعة التي لم تكن في
-- القائمة وحدها: ما ذُكر في سطرٍ قائم (الإسمنت، Knauf، Derbigum/Technochim، Idéal، CNT…) لا يتكرّر.
--
-- لا تُزاد: مكاتب الدراسات والمراقبة ومخابر التربة والمقاولات العامّة والحرفيون — ليسوا من أهل الباكات
-- (المزوّدون، المعماريون، المعماريون الداخليون، البنوك). المعلومات من ملخّص آليّ: غير مؤكَّدة، بلا هاتف.
-- المهنة اجتهادٌ منّا («autre» لما لا مهنة له في الدليل: التكييف، الطاقة الشمسية، المصاعد، المحوّلات).

insert into partner_prospects (company_name, trade, speciality, address, source)
select v.company_name, v.trade, v.speciality, v.address, 'ملخّص Repertoire Intervenants Bâtiment Tunisie (20/11/2026)'
from (values
  (1, 'Tunisacier',                          'materiaux',  'الحديد والفولاذ والشبكة الملحومة',              null),
  (2, 'SODAP / Weber',                       'materiaux',  'لصاق الجليز ومرطوب الواجهات',                   'بئر مشارقة'),
  (3, 'Méditerranéenne des Peintures (MDP)', 'peinture',   'الدهن والطلاء والبرنيق',                        'المغيرة وصفاقس'),
  (4, 'SADVEL',                              'peinture',   'الدهن والطلاء والبرنيق',                        'الشرقية، بن عروس'),
  (5, 'AMS',                                 'sanitaire',  'الحنفيات والأطقم الصحّية',                       'سوسة'),
  (6, 'Afrique Tuyaux',                      'sanitaire',  'أنابيب PPR وMulticouche',                       null),
  (7, 'Winfen / Plastival',                  'aluminium',  'بروفيلات الـ PVC',                               'أوتيك والمغيرة'),
  (8, 'Somfy Tunisie',                       'menuiserie', 'محرّكات الستائر والأبواب الآلية',                'ضفاف البحيرة'),
  (9, 'Stramiflex',                          'menuiserie', 'الأبواب',                                       'منزل بورقيبة'),
  (10, 'SFT',                                 'menuiserie', 'الأبواب المعدنية والمضادّة للحريق',              null),
  (11, 'SACEM Industries',                    'autre',      'المحوّلات الكهربائية',                           null),
  (12, 'Montblanc / Coala',                   'autre',      'التكييف والطاقة الشمسية',                        null),
  (13, 'Biome Solar',                         'autre',      'الطاقة الشمسية (برنامج PROSOL)',                null),
  (14, 'Simes',                               'autre',      'التكييف والطاقة الشمسية',                        null),
  (15, 'Cesot',                               'autre',      'التكييف والطاقة الشمسية',                        null),
  (16, 'Otis',                                'autre',      'المصاعد: تمثيلية العلامة، التركيب والصيانة',      null),
  (17, 'Schindler',                           'autre',      'المصاعد: تمثيلية العلامة، التركيب والصيانة',      null),
  (18, 'Kone',                                'autre',      'المصاعد: تمثيلية العلامة، التركيب والصيانة',      null),
  (19, 'Orona',                               'autre',      'المصاعد: تمثيلية العلامة، التركيب والصيانة',      null)
) as v (n, company_name, trade, speciality, address)
where not exists (select 1 from partner_prospects p where lower(p.company_name) = lower(v.company_name))
order by v.n;
