-- البنود الناقصة في مكتبة البنود — صاحب المشروع (20/11/2026، بعد تجربة الميتري على بلان فيلا):
-- «البنود هذوما اللي في النجارة ولا الألمنيوم والحديد تزيدهم انت … والسور والدالاج برّا والعتبات
-- و[الأبوي] نتاع الشبابك والكريدونس والفو بلافون: فمّا جبس وفمّا بلاكو. زيدهم ومن بعد نزيدك
-- الأسوام نتاعهم، ولا شوف إذا كان لقيت أسوام موجودة حتى على الويب دخّلهم، وانتوما من بعد
-- ترجعوهم وتصحّحوهم».
--
-- المكتبة أسعار يد عاملة وحدها (labor_min / labor_max). من الويب لم يُكتب في المدى إلّا ما وُجد
-- «pose seule» وبنفس الوحدة؛ ما وُجد «fourniture et pose» أو بوحدة أخرى بقي في نصّ المصدر للعلم،
-- والمدى فارغ. كلّ ما جاء من الويب «غير مؤكَّد» في المصدر، وتاريخ القراءة 20/11/2026.
-- لا شيء هنا يمسّ البنود الـ34 ولا سعراً معتمداً كتبته الإدارة.

insert into work_categories (code, name_ar, name_fr, sort) values
  ('aluminium', 'الألمنيوم', 'Menuiserie aluminium', 105),
  ('ferronnerie', 'الحدادة', 'Ferronnerie', 107)
on conflict (code) do nothing;

insert into work_items (code, work_category_id, name_ar, name_fr, unit, labor_min, labor_max, source, sort)
select v.code, c.id, v.name_ar, v.name_fr, v.unit, v.labor_min, v.labor_max, v.source, v.sort
from (values
  ('2.5',  'enduits',     'سقف مستعار من ألواح الجبس المقوّى (بلاكو) على هيكل معدني',
           'Faux plafond en plaques de plâtre (placo BA13) sur ossature métallique', 'm2', 20, 35,
           'Web 20/11/2026, non vérifié — pose seule 20–35 DT/m² ; fourniture et pose 35–70 DT/m² (pièces humides 55–110) : medina-construction.tn', 350),
  ('3.8',  'revetements', 'تركيب عتبات الأبواب من الرخام',
           'Pose de seuils de portes en marbre', 'ml', null, null,
           'À compléter par l’entreprise — aucun prix au ml trouvé sur le web (20/11/2026)', 480),
  ('3.9',  'revetements', 'تركيب حواف الشبابيك (أبوي) من الرخام',
           'Pose d''appuis de fenêtres en marbre', 'ml', null, null,
           'À compléter par l’entreprise — aucun prix au ml trouvé sur le web (20/11/2026)', 490),
  ('3.10', 'revetements', 'تركيب واجهة المطبخ (كريدونس) بالفايونس أو الرخام',
           'Pose de crédence de cuisine (faïence ou marbre)', 'm2', null, null,
           'À compléter par l’entreprise — web 20/11/2026, non vérifié : faïence fourniture 22,90–30,90 DT/m² (sanitech.com.tn)', 495),
  ('7.1',  'menuiserie',  'تركيب الأبواب الداخلية من الخشب (إطار ومصراع)',
           'Pose de blocs-portes intérieurs en bois', 'u', 120, 380,
           'Web 20/11/2026, non vérifié — pose seule d’une porte 120–380 DT : protunisie.com ; fourniture 350–1 200 DT selon modèle (limmobilier.tn, aissaoui.tn, comaf.tn)', 810),
  ('7.2',  'menuiserie',  'تركيب واجهات الخزائن الحائطية (بلاكار)',
           'Pose de façades de placards', 'm2', null, null,
           'À compléter par l’entreprise — web 20/11/2026 : seulement des dressings complets 400–1 000 DT/m² (boutika.tn)', 820),
  ('7.3',  'menuiserie',  'تركيب باب المدخل',
           'Pose de porte d''entrée', 'u', 120, 380,
           'Web 20/11/2026, non vérifié — pose seule d’une porte 120–380 DT : protunisie.com ; porte blindée fourniture 2 200–4 500 DT (comaf.tn, aissaoui.tn)', 830),
  ('8.1',  'aluminium',   'تركيب شبابيك الألمنيوم',
           'Pose de fenêtres en aluminium', 'u', 110, 260,
           'Web 20/11/2026, non vérifié — pose seule d’une fenêtre 110–260 DT : protunisie.com ; fourniture et pose 350–500 DT/m² (alusystem.tn)', 860),
  ('8.2',  'aluminium',   'تركيب البيّات المنزلقة من الألمنيوم',
           'Pose de baies coulissantes en aluminium', 'u', null, null,
           'À compléter — web 20/11/2026, non vérifié : installation d’une porte-fenêtre ≈ 370 DT (protunisie.com) ; fourniture et pose 450–700 DT/m² (alusystem.tn)', 870),
  ('9.1',  'ferronnerie', 'حاجز حديدي (فير فورجي) للتراس والمدارج',
           'Garde-corps métallique (fer forgé)', 'ml', null, null,
           'À compléter — web 20/11/2026, non vérifié : fabrication et pose 150–250 DT/ml standard, 300–400 sur mesure (protunisie.com)', 910),
  ('9.2',  'ferronnerie', 'شبابيك حماية حديدية',
           'Grilles de protection de fenêtres', 'm2', null, null,
           'À compléter par l’entreprise — aucun prix trouvé sur le web (20/11/2026)', 920),
  ('9.3',  'ferronnerie', 'باب حوش حديدي (بورتاي)',
           'Portail métallique', 'u', 310, 890,
           'Web 20/11/2026, non vérifié — pose seule d’un portail 310–890 DT (Tunis) : protunisie.com ; portail posé 2 500–8 950 DT', 930),
  ('10.1', 'exterieurs',  'سور (بناء وتلبيس)',
           'Mur de clôture (maçonnerie et enduit)', 'ml', null, null,
           'À compléter — web 20/11/2026, non vérifié : « clôture et portail » 200–500 DT/ml main-d’œuvre comprise (medina-construction.tn) ; simulateur : 95 DT/ml (chiffre de l’entreprise)', 1010),
  ('10.2', 'exterieurs',  'دالاج خارجي (بافي أو بلاط خارجي)',
           'Dallage extérieur (pavés autobloquants ou dalles)', 'm2', null, null,
           'À compléter — web 20/11/2026, non vérifié : fourniture seule, pavé autobloquant ≈ 18 DT/m² TTC (comaf.tn), dalles 20–48 DT/m² HT (miyado-deco.tn)', 1020)
) as v (code, lot, name_ar, name_fr, unit, labor_min, labor_max, source, sort)
join work_categories c on c.code = v.lot
on conflict (code) do nothing;
