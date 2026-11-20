-- دليلا المعماريين والمكاتب الفنّية — ملفّات صاحب المشروع (20/11/2026):
--   «Annuaire Architectes et Design Intérieur Tunisie» (v1 ثمّ v2 الموسّعة، v2 تحوي v1 كلّها)
--   «Annuaire Topographes et Génie Civil Tunisie»
-- ملفّات مصنوعة آليّاً («vérifiés sur le web»): الأرقام تُكتب «حسب المصدر، غير مؤكَّدة»، وخانة الهاتف
-- تبقى للفريق يكتبها بعد أن يتّصل.
--
-- 1. المعماريون والمعماريون الداخليون من أهل الباكات (المزوّدون، المعماريون، المعماريون الداخليون،
--    البنوك) ← «شركات نتّصل بها». المهنة من الاختصاص المكتوب: «داخلية/ديكور» وحدها ← معماري داخلي،
--    وكلّ ما فيه «معمارية» ← معماري. AJ Design مذكور مرّتين (صفاقس وتونس) ← سطر واحد بالعنوانين.
-- 2. مكاتب دراسات الهندسة المدنية، المخبران، والطوبوغرافيون يخدمون مشاريع الشركة ← القائمة الفنّية
--    (كانت «مخابر ومكاتب مراقبة»): نوعان جديدان. ما تكرّر بين الملفّين سطرٌ واحد.
-- لا يُزاد: الهيئات الرسمية (OAT، OIT، وزارة التجهيز، ديوان قيس الأراضي)، ومكتب قابس بلا اسم ولا هاتف.

-- ── 1. المعماريون ← شركات نتّصل بها ─────────────────────────
insert into partner_prospects (company_name, trade, speciality, address, source_contact, source)
select v.name, v.trade, v.speciality, v.address, v.contact, 'ملفّ Annuaire Architectes et Design Intérieur Tunisie v2 (20/11/2026)'
from (values
  (1, 'WAHiD TAYARi ARCHiTECTE', 'architecte', 'هندسة معمارية وداخلية', 'صفاقس 3027', 'Tél : 53 826 420'),
  (2, 'Aspecto Architects (M. Neifar & D. Bouzid)', 'architecte', 'هندسة معمارية', 'عمارة التوفيق الطابق 4 مكتب 42، شارع مجيدة بوليلة، صفاقس', 'Tél : 53 154 474'),
  (3, 'Architecte Slah DRISS', 'architecte', 'هندسة معمارية', '133 نهج الشريف الإدريسي، طريق تونس كم 7، صفاقس 3021', 'Tél : 24 274 111'),
  (4, 'Societé Borchani d''Architecture', 'architecte', 'هندسة معمارية', 'شارع قرطاج، صفاقس 3027', 'Tél : 56 176 792'),
  (5, 'ZHFarchitecture', 'architecte', 'هندسة معمارية', 'طريق العين، صفاقس', 'Tél : 27 155 365'),
  (6, 'atelier d''architecture Helmi ABID', 'architecte', 'هندسة معمارية', 'عمارة خليفة، نهج ابن الجزار، صفاقس 3027', 'Tél : 23 410 440'),
  (7, 'line''art architecture studio', 'architecte', 'هندسة معمارية وداخلية', 'شارع 5 أوت، إقامة سهير، الطابق 4 شقة 20، صفاقس', 'Tél : 21 765 643'),
  (8, 'Söul Design', 'architecteinterieur', 'هندسة داخلية وديكور', 'صفاقس 3027', 'Tél : 52 782 634'),
  (9, 'AJ Design — Amira Jarraya', 'architecteinterieur', 'هندسة داخلية', 'طريق تونس كم 1.5، عمارة أريانة بالاس مغازة 2، صفاقس 3003 · 113 شارع المغرب العربي الكبير، سكرة 2036 أريانة', 'Tél : 74 440 202 · 26 301 555 · Tél : 70 694 354 · 26 240 555'),
  (10, 'BI DESIGN AGENCY', 'architecteinterieur', 'هندسة داخلية وتصميم', 'صفاقس', 'Tél : 24 787 995'),
  (11, 'Inside Design Sfax', 'architecteinterieur', 'هندسة داخلية وديكور', 'صفاقس', 'Tél : 44 306 901'),
  (12, 'Amine Rebai Décoration', 'architecteinterieur', 'هندسة داخلية', 'نهج أحمد الصقلي، عمارة الخليج مكتب 201، صفاقس 3027', 'Tél : 22 643 516'),
  (13, 'Arké Architecture', 'architecte', 'هندسة معمارية', '26 نهج ابن عتاب، المنزه 1، تونس 1004', 'Tél : 71 234 927'),
  (14, 'ARK-architecture', 'architecte', 'هندسة معمارية', '10 نهج جزيرة جربة، Titanium Building B31، البحيرة 2، تونس 1053 (ضفاف البحيرة 2 (تونس))', 'Tél : 70 037 256'),
  (15, 'A+M Architecture', 'architecte', 'هندسة معمارية وداخلية', '16 شارع الاستقلال شقة 3، المرسى 2070', 'Tél : 52 089 327'),
  (16, 'Diseño Architecture', 'architecte', 'هندسة معمارية وداخلية', 'عمارة التجاري بنك، نهج عبد العزيز الشتيوي، المرسى 2070', 'Tél : 29 490 600'),
  (17, 'HDA Architects - Architecture & Décoration', 'architecte', 'هندسة معمارية وديكور', '23 نهج الشيخ الطيب سيالة، المرسى 2070', 'Tél : 28 705 230'),
  (18, 'Marz Architecture', 'architecte', 'هندسة معمارية', 'إقامة القبة MBB1، شارع الهادي نويرة، النصر 2، أريانة 2037', 'Tél : 50 465 907'),
  (19, 'Limitless Architecture', 'architecte', 'هندسة معمارية', '57 شارع 14 جانفي 2011، بن عروس 2013', 'Tél : 55 185 501'),
  (20, 'Prisma concept Architecture d’intérieur', 'architecteinterieur', 'هندسة داخلية', 'Yasmine Tower, B1-5، تونس', 'Tél : 29 759 616'),
  (21, 'INSIDE architecture d''intérieur et décoration', 'architecteinterieur', 'هندسة داخلية وديكور', '8 نهج مروان بن الحكم، منوبة 2010', 'Tél : 97 273 273'),
  (22, 'Aquarelle Studio', 'architecteinterieur', 'هندسة داخلية', 'ضفاف البحيرة 2، تونس', 'Tél : 54 024 003'),
  (23, 'I-Archi (Architecture d''intérieur)', 'architecteinterieur', 'هندسة داخلية وفنادق', 'تونس العاصمة', 'Tél : 97 684 740'),
  (24, 'Lumos Studio Design', 'architecte', 'هندسة معمارية وداخلية', 'تونس العاصمة', 'Tél : 23 849 499'),
  (25, 'DrawLife Interior', 'architecteinterieur', 'تصميم داخلي', 'أريانة', 'Tél : 20 896 081'),
  (26, 'chachia interiors', 'architecteinterieur', 'هندسة داخلية مستدامة', 'برج السدرية', 'Tél : 29 634 101'),
  (27, 'INO architecture — Wafa Dhouib (ENAU)', 'architecte', 'هندسة معمارية', 'حي R4، عمارة كلثوم، شارع الهادي شاكر، المنستير 5000', 'Tél : 53 717 290'),
  (28, 'ICONIK Architecture — Hamza Khelil', 'architecte', 'هندسة معمارية', 'عمارة أسماء الطابق 3 مكتب C2، شارع 14 جانفي، المنستير 5000', 'Tél : 55 132 546'),
  (29, 'H architecture — Hana Bel Hadj Youssef', 'architecte', 'هندسة معمارية', 'عمارة فطوم، شارع المجاهد الأكبر، المنستير 5000', 'Tél : 50 788 240'),
  (30, 'H2 Architecture', 'architecte', 'هندسة معمارية', 'شارع الجمهورية، المنستير 5000', 'Tél : 22 966 617'),
  (31, 'ALLIANCE Architecture', 'architecte', 'هندسة معمارية', 'شارع الحبيب بورقيبة، قصيبة المديوني 5031', 'Tél : 55 445 004'),
  (32, 'A&D Cabinet d''architecture — Asma Dermech', 'architecte', 'هندسة معمارية وديكور', 'مكتب 1 الطابق الأرضي، نهج ابن الهيثم، المهدية 5100', 'Tél : 97 562 808'),
  (33, 'Enova Studio - Architecture d''intérieur', 'architecteinterieur', 'هندسة داخلية', 'الطابق 1، حي الأندلس عمارة A، المهدية 5100', 'Tél : 56 108 153'),
  (34, 'AR Architecture', 'architecte', 'هندسة معمارية', 'شارع البشير صفر، المهدية 5100', 'Tél : 52 654 000'),
  (35, 'boa studio - Architecture & Déco', 'architecte', 'هندسة معمارية وديكور', 'مكتب 3 نهج علي بالحارث، المهدية 5100', 'Tél : 48 053 054'),
  (36, 'M.S architecture', 'architecte', 'هندسة معمارية', 'شارع علي البلهوان، المهدية 5100', 'Tél : 55 229 911'),
  (37, 'AZ ARCHITECTE & DESIGN - Zakaria Albouchi', 'architecte', 'هندسة معمارية وتصميم', 'عمارة دويك الطابق 1 مكتب N23، شارع ابن الجزار، سوسة 4000', 'Tél : 20 443 043'),
  (38, 'Oumayma ATA architecte', 'architecte', 'هندسة معمارية', '31 شارع ليوبولد سنغور، طريق تونس، سوسة 4000', 'Tél : 92 444 836'),
  (39, 'Yassine ABBES Architecte', 'architecte', 'هندسة معمارية', 'عمارة تروكاديرو، شارع الأخت جوزفين، سوسة 4000', 'Tél : 73 226 437'),
  (40, 'Lab architects', 'architecte', 'هندسة معمارية', 'طريق تونس، عمارة الياسمين الطابق 6 مكتب 32، حمام سوسة 4011', 'Tél : 73 366 096'),
  (41, 'souheil laarif architecte d''interieur', 'architecteinterieur', 'هندسة داخلية', 'شارع ابن الجزار، سوسة 4000', 'Tél : 54 097 008'),
  (42, 'KHANFAR Med Amine', 'architecteinterieur', 'هندسة داخلية وديكور', 'مكتب 63 عمارة Diagonale Selten، شارع ليوبولد سنغور، سوسة 4000', 'Tél : 26 701 701'),
  (43, 'mc design — Mohamed Chtioui', 'architecteinterieur', 'هندسة داخلية', 'سوسة', 'Tél : 21 022 077'),
  (44, 'Oussama Ammar architecte d''intérieur', 'architecteinterieur', 'هندسة داخلية', 'نهج أفغانستان، حمام سوسة 4011', 'Tél : 98 627 860'),
  (45, 'Oussama Benzineb - Interior Design', 'architecteinterieur', 'تصميم وهندسة داخلية', 'شارع حسن العياشي، سوسة', 'Tél : 52 055 017'),
  (46, 'Wessim Mahjoub - WM architecture & déco', 'architecte', 'هندسة معمارية وديكور', 'عمارة البوراوي الطابق 5 مكتب B509، 2 شارع الطاهر صفر، سوسة 4000', 'Tél : 21 562 205'),
  (47, 'KD ARCHITECTURE ET DESIGN', 'architecte', 'هندسة معمارية وتصميم', 'نهج 8 جانفي، بنزرت 7000', 'Tél : 22 872 286'),
  (48, 'Arpic Architectes', 'architecte', 'هندسة معمارية', '58 عمارة تورينغ الطابق 2، نهج إسبانيا، بنزرت 7000', 'Tél : 50 402 475'),
  (49, 'KBK Architecture — كريم بن خليفة', 'architecte', 'هندسة معمارية', 'نهج صالح بن يوسف، منزل عبد الرحمان، بنزرت 7035', 'Tél : 95 580 891'),
  (50, 'هند مخلوقة وهاجر بن حميدة', 'architecte', 'هندسة معمارية', '06 نهج 1 ماي، بنزرت 7000', 'Tél : 50 948 048'),
  (51, 'IMS ARCHITECTES suarl', 'architecte', 'هندسة معمارية', 'شارع 15 أكتوبر، سيدي سالم، بنزرت 7003', 'Tél : 26 333 886'),
  (52, 'Architecte Hadi Zayed', 'architecte', 'هندسة معمارية', 'عمارة أرجوانة، شارع الهادي شاكر، نابل 8062', 'Tél : 55 110 299'),
  (53, 'ABA Architecture', 'architecte', 'هندسة معمارية', 'شارع الهادي نويرة، نابل 8000', 'Tél : 95 353 352'),
  (54, 'The Inside Concept — Roukaya Bahri', 'architecteinterieur', 'هندسة داخلية', 'شارع الدكتور محمد السويسي، دار شعبان الفهري', 'Tél : 51 011 427'),
  (55, 'Archimomi', 'architecte', 'هندسة معمارية وداخلية', 'قليبية', 'Tél : 23 123 143'),
  (56, 'GMG architects — Mustapha Garouia', 'architecte', 'هندسة معمارية', '10 نهج علي البلهوان، القيروان 3100', 'Tél : 22 753 367'),
  (57, 'Architecte Safouan Ghariani', 'architecte', 'هندسة معمارية', 'نهج سكينة بنت الحسين، القيروان 3100', 'Tél : 25 236 422'),
  (58, 'IDA Bureau d''architecture — Iheb Dhouibi', 'architecte', 'هندسة معمارية', 'عمارة البركة الطابق 4، 2 شارع تلمسان، القيروان 3100', 'Tél : 21 740 130'),
  (59, 'ARCHITECTE ZEINEB SOLTANE HMILA', 'architecte', 'هندسة معمارية', 'نهج فاس، القيروان 3100', 'Tél : 99 489 388'),
  (60, 'Amel Hamdi Architecte', 'architecte', 'هندسة معمارية', 'عمارة قيدار، قفصة 2100', 'Tél : 93 957 230'),
  (61, 'Architecte et expert Ramzi Abdelkader', 'architecte', 'هندسة معمارية واختبار', 'عمارة عبيد، نهج محمد علي الحامي، قفصة 2100', 'Tél : 53 084 251'),
  (62, 'MANSOUR GAROUI — مهندس معماري وخبير عدلي', 'architecte', 'هندسة معمارية واختبار عدلي', 'شارع حسين بوزيان، قفصة 2100', 'Tél : 96 712 351'),
  (63, 'Bureau d''ARCHITECTURE SAAI Yassine', 'architecte', 'هندسة معمارية', 'نهج أبو القاسم الشابي، قفصة 2100', 'Tél : 97 573 900'),
  (64, 'Architecte walid bourogaa', 'architecte', 'هندسة معمارية', 'قابس', 'Tél : 20 600 298'),
  (65, 'ARCHIBUILDING', 'architecte', 'هندسة معمارية', 'شارع فرحات حشاد، قابس 6000', 'Tél : 97 215 520'),
  (66, 'Imagine Architecture & Design', 'architecte', 'هندسة معمارية وتصميم', 'شارع الحبيب بورقيبة، قابس 6000', 'Tél : 75 220 642'),
  (67, 'Architecte Heykel Bouabdellah', 'architecte', 'هندسة معمارية', 'نهج مصباح الجربوعي، قابس 6000', 'Tél : 99 505 050'),
  (68, 'Djerba Architecture', 'architecte', 'هندسة معمارية', '117 شارع عبد الحميد القاضي، حومة السوق 4180 (جربة (حومة السوق))', 'Tél : 97 202 228'),
  (69, 'FL Architecture (Fatma Louati)', 'architecte', 'هندسة معمارية', 'شارع فرحات حشاد، جربة', 'Tél : 58 727 265'),
  (70, 'design with me', 'architecteinterieur', 'هندسة داخلية', 'جرجيس', 'Tél : 95 638 439'),
  (71, 'GB Concept (Agencement Intérieur)', 'architecteinterieur', 'تهيئة داخلية وتصميم', 'تطاوين', 'Tél : 23 241 888')
) as v (n, name, trade, speciality, address, contact)
where not exists (select 1 from partner_prospects p where lower(p.company_name) = lower(v.name))
order by v.n;

-- ── 2. القائمة الفنّية: نوعان جديدان، والتواصل حسب المصدر ────────
alter table service_providers drop constraint service_providers_kind_check;
alter table service_providers add constraint service_providers_kind_check
  check (kind in ('labo_sol', 'controle', 'etudes', 'topographe'));
alter table service_providers
  add column source_contact text check (source_contact is null or length(source_contact) <= 600);

insert into service_providers (kind, name, speciality, address, source_contact, source)
select v.kind, v.name, v.speciality, v.address, v.contact, 'ملفّا Annuaire (Architectes v2 · Topographes et Génie Civil) (20/11/2026)'
from (values
  (1, 'etudes', 'Bureau D''etudes Nord-Sud (BNS)', 'مكتب دراسات هندسة مدنية', 'الطابق 1 عمارة الانطلاقة ESC-B2، صفاقس 3000', 'Tél : 74 200 613'),
  (2, 'etudes', 'Civil Engineering And Consulting (CEC)', 'هندسة مدنية واستشارات', 'نهج الطاهر كمون، صفاقس 3027', 'Tél : 74 401 096'),
  (3, 'etudes', 'Ingénieur béton Bouzid Hassan', 'مهندس خرسانة مسلحة', 'صفاقس', 'Tél : 44 620 813'),
  (4, 'etudes', 'ICR Bureau d''Études', 'دراسات هندسية', 'عمارة الإتقان الطابق 3، شارع 14 جانفي، صفاقس 3027', 'Tél : 74 408 632'),
  (5, 'labo_sol', 'EXPATLABO', 'مخبر تربة وتجارب خرسانة', 'حي بورقيبة طريق سيدي منصور كم 4، صفاقس 3094', 'Tél : 74 873 372'),
  (6, 'etudes', 'AFEC Génie Civil & Sécurité Incendie', 'هندسة مدنية وسلامة حرائق', 'صفاقس', 'Tél : 97 760 754'),
  (7, 'etudes', 'PRO-ING (Amine Ben A.)', 'خرسانة مسلحة وهياكل و VRD', 'صفاقس', 'Tél : 55 009 321'),
  (8, 'etudes', 'Slim Gharieni Ingénieur Conseil', 'دراسات خرسانة وهياكل معدنية', 'صفاقس', 'Tél : 53 069 484'),
  (9, 'etudes', 'SOGEP Bâtiment - Bureau d''études', 'مكتب دراسات بناء وهندسة', 'إقامة تونس قرطاج شقة D42، أريانة 2000', 'Tél : 92 543 017'),
  (10, 'etudes', 'ETUREM : Bureau d''études de Génie civil', 'مكتب دراسات هندسة مدنية', '1 نهج إبراهيم جفال، المنزه 4 المهرجان، تونس 1082', 'Tél : 71 231 791'),
  (11, 'etudes', 'Bureau d''études génie civil & béton armé', 'مهندس مدني وخرسانة مسلحة', '10 مكرر نهج 10667 حي ابن سينا، تونس 2066', 'Tél : 22 632 118'),
  (12, 'etudes', 'Bureau d''étude ingénieur en génie civil', 'مهندس مدني وهياكل', 'بن عروس', 'Tél : 26 597 810'),
  (13, 'etudes', 'B.I.C — Becem Haffar Ingénieur Conseil', 'مهندس مستشار هندسة مدنية', 'عمارة مالك سنتر شقة A1.4، المركز العمراني الشمالي 1082 تونس', 'Tél : 50 703 533 · 71 947 008'),
  (14, 'etudes', 'Sigma Engineering', 'مكتب دراسات ومتابعة مشاريع', 'ضفاف البحيرة 2، تونس', 'Tél : 70 734 093 · 22 480 765'),
  (15, 'etudes', 'CYLI Project Engineering', 'دراسات وإدارة مشاريع بناء', 'تونس العاصمة', 'Tél : 94 342 422'),
  (16, 'etudes', 'CivCo Engineering', 'مهندس مستشار هياكل و VRD', 'تونس العاصمة', 'Tél : 97 668 069'),
  (17, 'etudes', 'Mahmoud Khalfallah (Génie Fluide)', 'دراسات التكييف والسباكة والحرائق', 'سوسة', 'Tél : 58 406 216'),
  (18, 'etudes', 'QA/QC Ingénierie', 'هندسة مدنية وهياكل معدنية', 'الحمامات', 'Tél : 72 265 001'),
  (19, 'etudes', 'START Engineering', 'دراسات فنية وهندسة المباني', 'قابس', 'Tél : 20 900 272'),
  (20, 'etudes', 'GCEC INTERNATIONAL', 'هندسة واستشارات وشبكات مائية', 'قبلي', 'Tél : 75 499 182'),
  (21, 'etudes', 'مكتب الهندسة والدراسات الفنية وسام موسى', 'هندسة ودراسات فنية', '15 نهج محمد علي الحامي، قفصة', 'Tél : 98 939 317'),
  (22, 'etudes', 'Ingénieur béton Mohamed kallel', 'مهندس خرسانة مسلحة وهياكل', 'صفاقس', 'Tél : 24 993 551'),
  (23, 'etudes', 'Tesla Construction (Ingénierie & BTP)', 'دراسات هندسة مدنية وإنجاز', 'طريق قرمدة كم 6.5، عمارة التوليب طابق 6 شقة 2، صفاقس 3062', 'Tél : 29 287 631'),
  (24, 'labo_sol', 'L2MGC Sfax', 'مخبر وهندسة المواد والهندسة المدنية', 'طريق قابس كم 6.5، صفاقس', 'Tél : 74 665 583'),
  (25, 'etudes', 'EDC CIVIL ENGINEERING & BIM OFFICE', 'هندسة مدنية ونمذجة BIM', '162 شارع المغرب العربي الكبير، أريانة', 'Tél : 70 946 545'),
  (26, 'etudes', 'OPTIMISATION BTP — Expertise Structure', 'خبرة هياكل وهندسة مدنية', 'تونس (تونس الكبرى)', 'Tél : 98 166 307'),
  (27, 'etudes', 'Bureau tunisien des études', 'مكتب دراسات فنية وهندسية', 'أريانة', null),
  (28, 'etudes', 'Marwa Zouari, Ingénieur Conseil Agréé GC', 'مهندسة مستشارة مصادق عليها في الهندسة المدنية', 'سوسة 4000', 'Tél : 99 797 299'),
  (29, 'etudes', 'Structura Engineering (Randa BEN NASR)', 'مكتب دراسات هياكل وهندسة مدنية', 'شارع ابن الجزار، سوسة 4000', 'Tél : 24 922 780'),
  (30, 'etudes', 'BATICONSULT', 'مكتب دراسات واستشارات هندسة مدنية', 'شارع أبو حامد الغزالي، عمارة الأمان شقة 03، سوسة 4000', 'Tél : 20 565 625'),
  (31, 'etudes', 'Bureau d''études 2S Ingénierie', 'مكتب دراسات هندسة مدنية', 'سوسة 4000', 'Tél : 21 002 801'),
  (32, 'etudes', 'Amen Allah Mahmoud ingénieur conseil agréé', 'مهندس مستشار مصادق عليه', 'رصيف طارق بن زياد، بنزرت 7000', 'Tél : 72 424 458'),
  (33, 'etudes', 'EGC Gabes (Etudes de Génie Civil)', 'مكتب دراسات هندسة مدنية', '142 شارع الحبيب بورقيبة، قابس', 'Tél : 98 420 539'),
  (34, 'etudes', 'Ingénieur Conseil - Mohamed Amine Zine El Abidine', 'مهندس مستشار هندسة مدنية', 'قابس', 'Tél : 55 167 712'),
  (35, 'etudes', 'CET-Engineering (Centre d''Etudes Techniques)', 'مركز دراسات فنية وهندسة مدنية', 'الطابق 1 مكتب 1، 062 نهج علي ذيب، قابس 6000', 'Tél : 75 271 716'),
  (36, 'etudes', 'ETIP GABES', 'مكتب دراسات فنية وهندسية', 'شنني النحال، قابس', 'Tél : 75 277 744'),
  (37, 'topographe', 'Géomètre-topographe expert Ahmed Krichen', 'خبير قيس أراضي وطوبوغرافيا', 'نهج سيدي محمد الكراي، عمارة درة 1، صفاقس 3079', 'Tél : 23 928 070'),
  (38, 'topographe', 'wael Trichili Ingénieur géomètre topographe expert', 'مهندس خبير قيس أراضي', 'عمارة رامية، طريق تنيور كم 1.5، صفاقس 3000', 'Tél : 56 208 840'),
  (39, 'topographe', 'Géomètre Expert maher sfaihi', 'خبير قيس أراضي وطوبوغرافيا', 'نهج العربي زروق، صفاقس 3000', 'Tél : 58 425 202'),
  (40, 'topographe', 'géomètre expert Mohsen Bouzid', 'خبير قيس أراضي ومسح عقاري', 'مكتب 2، عمارة Le Pneu مدخل A، نهج علي باش حامبة، صفاقس 3000', 'Tél : 74 212 817'),
  (41, 'topographe', 'Géomètre _ topographe expert sfaihi Mohamed', 'خبير قيس أراضي وطوبوغرافيا', 'عمارة الهلال الأحمر، صفاقس', null),
  (42, 'topographe', 'Bureau de l''expert en Topographie Mouadh Messaoud', 'مكتب خبير في الطوبوغرافيا وقيس الأراضي', 'معتمدية قرقنة ص.ب 112، قرقنة 3070', 'Tél : 92 176 167'),
  (43, 'topographe', 'Géomètre Expert Topographe Mohamed Akram Dhahak', 'مهندس خبير قيس أراضي', 'أريانة 2080', 'Tél : 96 504 132'),
  (44, 'topographe', 'Horizon Topo قيس أراضي Topographe', 'مكتب طوبوغرافيا وقيس أراضي', 'شارع الحبيب بورقيبة، الزهراء 2034', 'Tél : 79 484 605'),
  (45, 'topographe', 'ALPHATOPO (Liste A)', 'قيس أراضي وشؤون عقارية', 'الزهراء، بن عروس', 'Tél : 55 185 401'),
  (46, 'topographe', 'CARTAGIS (Topographie & GIS - Liste A84)', 'مكتب دراسات طوبوغرافية ونظم معلومات', 'المروج، بن عروس', 'Tél : 97 608 603'),
  (47, 'topographe', 'Techniques TOPO - Amine Ben Ammar', 'مهندس وخبير قيس أراضي', 'شارع الحكيم قرول، سوسة 4000', 'Tél : 73 224 294'),
  (48, 'topographe', 'Ingénieur Géomètre expert hamdi bezzine SBTAF', 'مهندس خبير قيس أراضي وشؤون عقارية', 'عمارة تارتلا، شارع الزعيم ياسر عرفات، سوسة 4053', 'Tél : 58 044 001'),
  (49, 'topographe', 'Maher Lagha ingénieur géomètre expert liste A', 'مهندس خبير قيس أراضي (قائمة أ)', 'شارع فيكتور هوغو، سوسة', 'Tél : 56 361 636'),
  (50, 'topographe', 'B-GEO Belkhiria (عرفات بلخيرية)', 'خبير في قيس الأراضي', 'نهج نيس تروكاديرو، سوسة 4000', 'Tél : 20 852 467'),
  (51, 'topographe', 'BIG: Bureau d''ingénieur Géomètre Chouikha', 'مكتب مهندس قيس أراضي', 'ساحة المغرب العربي، سوسة 4000', 'Tél : 73 211 111'),
  (52, 'topographe', 'TOPOMAP — Abdelhalim Skhiri', 'خبير قيس أراضي وطوبوغرافيا مصادق عليه', 'صقانس للأثاث، المنستير 5000', 'Tél : 50 075 713'),
  (53, 'topographe', 'Alaeddine Ben Younes — GeoXpertSolutions (Liste A)', 'خبير عدلي في الطوبوغرافيا والقسمة العقارية', 'عمارة عليوة طابق 1 مكتب 2، نهج 1 ماي، بنزرت 7000', 'Tél : 22 520 404'),
  (54, 'topographe', 'GS-TOPO', 'مكتب قيس أراضي وطوبوغرافيا', '73 شارع الحبيب بورقيبة، بنزرت 7000', 'Tél : 92 032 022'),
  (55, 'topographe', 'Géomètre-Topographe (El Mejri Youssef)', 'مكتب دراسات وأشغال طوبوغرافية', '10 نهج غانا، الرياض، سليمان 8020', 'Tél : 28 853 985'),
  (56, 'topographe', 'Chiheb Mnasri Expert Géomètre Topographe', 'خبير قيس أراضي وطوبوغرافيا', 'نهج حسن العبدلي، بني خلاد', 'Tél : 97 492 537'),
  (57, 'topographe', 'MBMTOPO (Topographie & Drone)', 'طوبوغرافيا ومسح جوي بالدرون', 'ولاية قبلي', 'Tél : 97 159 022'),
  (58, 'topographe', 'Benaissa Aouadi Géomètre', 'قيس أراضي واستشارات عقارية', 'الكاف الشرقية', 'Tél : 97 047 575')
) as v (n, kind, name, speciality, address, contact)
where not exists (select 1 from service_providers p where lower(p.name) = lower(v.name))
order by v.n;
