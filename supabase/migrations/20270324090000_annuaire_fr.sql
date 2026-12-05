-- «دليل الشركات» بالفرنسي (قرار صاحب المشروع بعد أوديت 05/12/2026: «نكتبوهم بالفرنسي»)، و«الرائد» على SOPAL يتنحّى.
-- يزيد برك: خانتين جداد، ونعبّيو الشركات اللي جات من ملفّو (33) كان عنوانها العربي ما تبدّلش من الإدارة.

-- ── 1. الاسم والعنوان بالفرنسي ──
-- null = الصفحة الفرنسية تكتب الولاية بالفرنسي برك (موش العنوان العربي)، والاسم العمومي كيما هو.
alter table partner_prospects
  add column if not exists directory_name_fr text check (directory_name_fr is null or char_length(directory_name_fr) between 2 and 120),
  add column if not exists directory_address_fr text check (directory_address_fr is null or char_length(directory_address_fr) <= 300);

-- الشركة تتعرف بالاسم العمومي والعنوان العربي كيما تزادو (20270320090000_hasiba): كان الفريق بدّل العنوان، ما نكتبوش
-- ترجمة عنوان قديم — تقعد فارغة وتتكتب من بطاقة الشركة.
update partner_prospects p
set directory_name_fr = coalesce(p.directory_name_fr, t.name_fr),
    directory_address_fr = coalesce(p.directory_address_fr, t.address_fr)
from (values
    ('royal-beton', 'Royal Béton', 'ساقية الزيت، طريق تونس كم 13 / طريق المطار كم 15، صفاقس', null, 'Sakiet Ezzit, route de Tunis km 13 / route de l''aéroport km 15, Sfax'),
    ('syphax-beton', 'SYPHAX BETON', 'المنطقة الصناعية عقارب كم 21، صفاقس 3030', null, 'Zone industrielle d''Agareb km 21, 3030 Sfax'),
    ('sud-beton', 'Sud Béton', 'طريق قابس كم 9، 3083 طينة، صفاقس', null, 'Route de Gabès km 9, 3083 Thyna, Sfax'),
    ('magic-beton', 'Magic Beton', 'المروج / المنطقة الصناعية بن عروس، تونس الكبرى', null, 'El Mourouj / zone industrielle de Ben Arous, Grand Tunis'),
    ('sobig', 'SOBIG (Béton Gloulou)', 'الطريق الوطنية رقم 1 (GP1)، مساكن 4070، سوسة', null, 'Route nationale 1 (GP1), 4070 Msaken, Sousse'),
    ('sirep-beton', 'SIREP BETON', 'GP1 كم 6، غنوش 6021، قابس', null, 'GP1 km 6, 6021 Ghannouch, Gabès'),
    ('zarzis-beton', 'Zarzis Béton', 'جرجيس 4170 وفرع جزيرة جربة، مدنين', null, '4170 Zarzis et agence à Djerba, Médenine'),
    ('scg', 'إسمنت قابس (SCG)', 'طريق الحامة كم 10، 6000 قابس', 'Ciments de Gabès (SCG)', 'Route d''El Hamma km 10, 6000 Gabès'),
    ('carthage-cement', 'Carthage Cement', 'حدائق البحيرة 2 تونس / مصنع جبل الرصاص مرناق', null, 'Les Jardins du Lac 2, Tunis / usine de Djebel Ressas, Mornag'),
    ('el-fouladh', 'الفولاذ (EL FOULADH)', 'طريق تونس كم 3، 7050 منزل بورقيبة، بنزرت', 'EL FOULADH', 'Route de Tunis km 3, 7050 Menzel Bourguiba, Bizerte'),
    ('cnt', 'CNT', 'طريق قابس كم 1.5، 3003 صفاقس (+ فروع وطنية)', null, 'Route de Gabès km 1,5, 3003 Sfax (+ agences dans tout le pays)'),
    ('sopal', 'SOPAL', 'طريق قابس كم 1.5، 3003 صفاقس (+ قاعة عرض تونس)', null, 'Route de Gabès km 1,5, 3003 Sfax (+ showroom à Tunis)'),
    ('sanimed', 'SANIMED', 'طريق قابس كم 10.5، طينة، صفاقس', null, 'Route de Gabès km 10,5, Thyna, Sfax'),
    ('comaf', 'COMAF', 'طريق تنيور كم 2.5 صفاقس / أريانة / الزهراء / سوسة', null, 'Route de Teniour km 2,5, Sfax / Ariana / Ezzahra / Sousse'),
    ('jmal', 'مؤسسة جمال (Ets JMAL)', 'المنطقة الصناعية البودريار 2، 3000 صفاقس', 'Ets JMAL', 'Zone industrielle Poudrière 2, 3000 Sfax'),
    ('somocer', 'SOMOCER & SOTEMAIL', 'منزل حياة / بوحجر، ولاية المنستير', null, 'Menzel Hayet / Bouhjar, gouvernorat de Monastir'),
    ('astral', 'ASTRAL Tunisie', 'المنطقة الصناعية سيدي رزيق، 2033 مقرين (+ فروع)', null, 'Zone industrielle de Sidi Rezig, 2033 Mégrine (+ agences)'),
    ('polychimie', 'Général Polychimie', 'المنطقة الصناعية طريق قابس، 3000 صفاقس', null, 'Zone industrielle route de Gabès, 3000 Sfax'),
    ('sika', 'SIKA Tunisie', 'دوار هيشر، منوبة', null, 'Douar Hicher, Manouba'),
    ('derbigum', 'Derbigum', 'نعسان، بن عروس', null, 'Naassen, Ben Arous'),
    ('knauf', 'Knauf Plâtres Tunisie', 'المنطقة الصناعية المغيرة، 2082 فوشانة، بن عروس', null, 'Zone industrielle El Mghira, 2082 Fouchana, Ben Arous'),
    ('ssb-djerba', 'SSB Construction Djerba', 'نهج مغراوة، 4116 جربة ميدون', null, 'Rue Maghraoua, 4116 Midoun, Djerba'),
    ('tpr', 'TPR', 'المنطقة الصناعية سيدي رزيق، 2033 مقرين', null, 'Zone industrielle de Sidi Rezig, 2033 Mégrine'),
    ('panobois', 'PANOBOIS (Meublatex)', 'طريق تونس كم 5، 4011 حمام سوسة', null, 'Route de Tunis km 5, 4011 Hammam Sousse'),
    ('csvm', 'CSVM', 'المنطقة الصناعية البودريار 1، 3000 صفاقس', null, 'Zone industrielle Poudrière 1, 3000 Sfax'),
    ('mab-mas', 'MAB & MAS', 'طريق المهدية كم 10 (MAB) & طريق قابس كم 4 (MAS)', null, 'Route de Mahdia km 10 (MAB) & route de Gabès km 4 (MAS)'),
    ('sms-marbre', 'SMS — مرمر ورخام صفاقس', 'طريق قابس كم 5، 3083 طينة، صفاقس', 'SMS — Marbres de Sfax', 'Route de Gabès km 5, 3083 Thyna, Sfax'),
    ('aspecto', 'Aspecto Architects', 'صفاقس 3027 & شارع مجيدة بوليلة عمارة التوفيق', null, '3027 Sfax & avenue Majida Boulila, immeuble Ettaoufik'),
    ('cec', 'CEC', 'نهج الطاهر كمون وصفاقس 3027', null, 'Rue Tahar Kammoun, 3027 Sfax'),
    ('expatlabo', 'EXPATLABO', 'طريق سيدي منصور كم 4، حي بورقيبة، صفاقس', null, 'Route de Sidi Mansour km 4, cité Bourguiba, Sfax'),
    ('edc', 'EDC BIM', 'شارع المغرب العربي الكبير، أريانة', null, 'Avenue de l''Union du Maghreb Arabe, Ariana'),
    ('sogep', 'SOGEP Bâtiment', 'إقامة تونس قرطاج، أريانة', null, 'Résidence Tunis Carthage, Ariana'),
    ('geoxpert', 'GeoXpert Solutions', 'عمارة عليوة، نهج 1 ماي، بنزرت 7000', null, 'Immeuble Alioua, rue du 1er Mai, 7000 Bizerte')
) as t(key, name, address, name_fr, address_fr)
where p.in_directory
  and p.directory_name = t.name
  and p.directory_address = t.address;

-- ── 2. SOPAL: «الرائد في الحنفيات والسباكة» ← «حنفيات وسباكة» (نقولو على شركة أخرى إنّها الرائدة بلا ما نعرفو) ──
-- كان الفريق كتب نشاط آخر، ما يتبدّلش.
update partner_prospects
set directory_badge_ar = 'حنفيات وسباكة'
where directory_badge_ar = 'الرائد في الحنفيات والسباكة';
