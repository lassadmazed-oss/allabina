-- أسوام الموادّ في الكاتالوج — كلمة صاحب المشروع (20/11/2026): «زيد أسوام الموادّ».
--
-- من ملفّه «Repertoire et Prix Bâtiment Tunisie v4» (نفس أسوام v2 وv3، وv4 أحدثها): لكلّ مادّة من
-- المرجع الشامل لها سومٌ في الملفّ سعرٌ **استرشادي** (indicatif) من … إلى …، **بالأداء (TTC)** كما في
-- الملفّ، لكامل البلاد، مصدره «مسح السوق». السعر المرجعي (المتثبَّت منه) لا يُلمس: يكتبه الفريق.
-- الرقم الأوسط = منتصف المدى (هو ما يقترحه الديفي ما دام لا مرجعي؛ الديفي يحوّله دون أداءات).
--
-- منّا لا منه: تحويل السوم إلى وحدة المادّة حين يعطيه الملفّ بوحدة أخرى (الرولو 10 م²، اللوحة 3 م²،
-- الدلو 20 كغ، القضيب 4 م، البلوك بالقطعة → بالألف)، والمدى الجامع حين تجمع المادّة أكثر من منتوج.
-- الملاحظة بالفرنسية كما في الملفّ: سطرٌ لاتيني لا ينقلب فيه مدى.
-- المادّة تُعرف برقمها في المرجع (المواصفة «N° dans le référentiel»)، لا بمرجعها MAT-…

do $$
declare
  r record;
  v_mat uuid;
  v_src smallint;
begin
  select id into v_src from price_sources where code = 'marche';
  for r in
    select * from (values
      (7,  'T',       265,  340,  'CEM II 32.5 : 13,2–14,5 DT le sac 50 kg ; CEM I 42.5 : 15,2–17 DT le sac (265–340 DT/t).'),
      (8,  'T',       305,  340,  'HRS : 15,2–17 DT le sac 50 kg (305–340 DT/t). Ciment blanc SOTACIB : 27–31 DT le sac 50 kg.'),
      (9,  'SAC',     10.5, 12.8, 'Chaux hydraulique, sac 40/50 kg.'),
      (10, 'M3',      32,   50,   'Sable lavé : 32–48 DT/m³ ; gravier 4/15 ou 15/25 : 35–50 DT/m³. Camion 18–20 m³ livré : 650–950 DT.'),
      (11, 'M3',      195,  235,  'BPE B25 dosé 350 kg/m³. Pompe à béton : +18 à 25 DT/m³.'),
      (12, 'T',       2750, 3050, 'Rond à béton FeE400/500, barres 12 m. Ø8 et Ø10 : +50 à 90 DT/t.'),
      (13, 'U',       52,   115,  'Treillis soudé, panneau 2,40 × 6,00 m (Ø4,5 à Ø8).'),
      (15, 'MILLE',   620,  1050, 'Brique 8 trous : 620–740 DT les 1000 ; 12 trous : 880–1 050 DT les 1000. Transport en sus.'),
      (16, 'MILLE',   1350, 2400, 'Agglos béton vibrés 10/15/20 : 1,35–2,40 DT l’unité (soit 1 350–2 400 DT les 1000).'),
      (19, 'M2',      11.5, 14.5, 'Membrane SP4, rouleau 10 m² : 115–145 DT (soit 11,5–14,5 DT/m²). Posée : 26–36 DT/m².'),
      (20, 'KG',      5.5,  8.75, 'Étanchéité liquide, seau 20 kg : 110–175 DT (soit 5,5–8,75 DT/kg).'),
      (23, 'M2',      7,    12,   'Plaque BA13 de 3 m² : standard 21–26 DT, hydrofuge 29–36 DT (soit 7–12 DT/m²). Faux plafond posé : 38–55 DT/m².'),
      (25, 'M2',      32,   58,   'Grès cérame local 1er choix (60×60). Import ou grand format : 65–130 DT/m². Pose : 15–25 DT/m².'),
      (26, 'M2',      22,   42,   'Faïence locale 1er choix. Modèles importés ou 3D : 48–85 DT/m².'),
      (28, 'M2',      65,   115,  'Marbre Thala/Kadhel, dallage 2 cm. Escalier : 75–130 DT/ml ; quartz/granit cuisine : 260–580 DT/ml.'),
      (29, 'ML',      2.4,  4.2,  'Tube multicouche gainé Ø16/Ø20.'),
      (30, 'ML',      6.5,  9.5,  'Tube PVC Ø110, barre 4 m : 26–38 DT (soit 6,5–9,5 DT/ml).'),
      (31, 'U',       210,  1250, 'Pack WC sur pied : 210–420 DT ; WC suspendu + bâti-support : 680–1 250 DT. Meuble vasque : 380–950 DT.'),
      (32, 'U',       135,  435,  'Mitigeur SOPAL : 135–435 DT. Colonne de douche : 280–780 DT.'),
      (34, 'ROULEAU', 78,   148,  'Bobine 100 m H07V-U : 1,5 mm² 78–92 DT ; 2,5 mm² 125–148 DT.'),
      (35, 'U',       4.5,  95,   'Prise ou interrupteur : 4,5–16 DT ; disjoncteur : 18–95 DT.'),
      (37, 'U',       1250, 2100, 'Climatiseur split inverter 9 000–12 000 BTU.'),
      (38, 'U',       2200, 3400, 'Chauffe-eau solaire 200/300 L (PROSOL).'),
      (39, 'U',       340,  980,  'Porte intérieure complète, série à massif. Porte d’entrée blindée ou tunisienne : 950–4 000 DT.'),
      (40, 'M2',      340,  780,  'Fenêtre alu TPR ou PVC avec volet roulant, posée. Moteur de volet : +190 à 320 DT.'),
      (43, 'SEAU',    85,   245,  'Vinyle 25 kg : 85–155 DT ; satiné 15 L : 145–245 DT ; enduit 25 kg : 28–45 DT.'),
      (44, 'SEAU',    150,  230,  'Peinture façade 25 kg.')
    ) as v (n, unit, lo, hi, note)
    order by n
  loop
    select s.material_id into v_mat
      from material_specifications s
     where s.label_fr = 'N° dans le référentiel' and s.value = r.n::text
     order by s.id
     limit 1;
    if v_mat is null then
      raise exception 'prix_indicatifs: referential row % not found', r.n;
    end if;
    perform set_indicative_price(
      v_mat, null, round((r.lo + r.hi) / 2, 3), r.lo, r.hi, r.unit, 'TTC', v_src,
      'Répertoire et Prix Bâtiment Tunisie v4 (20/11/2026), TTC. ' || r.note, null
    );
  end loop;
end $$;
