-- الأسوام الناقصة من الإنترنت (26/11/2026) — سيف: «كمّل الأسوام الناقصة من الإنترنت» ثمّ «سجل وانشر».
--
-- الملخّص اللي شافو قبل الإدخال: prix-manquants-recap.xlsx. 74 سطر:
-- • 19 مرجع موجود كان «السوم ناقص» ياخو سوم استرشادي (الإسمنت، الحديد، الآجر، بلوك 15، الضخّ، Multicouche…).
-- • 55 مرجع جديد تحت 11 عائلة ما كان عندها حتّى مرجع (46 بسوم، 9 بلا سوم = «السوم ناقص»).
-- القواعد، كيف ملفّ ChatGPT (20270127090000):
-- • السوم «استرشادي» (set_indicative_price) بمصدرو ورابطو في الملاحظة؛ بوحدة البيع، والعبوة في بطاقة السوم
--   ومعامل تحويل للمرجع (مثلاً قضيب Ø12 = 10,656 كغ، القضيب 12 م — اختيار متاعي).
-- • HT/TTC موش مذكور: TTC ومكتوب «à confirmer». زوز أسوام لنفس المرجع: مدى، والديفي ياخو الوسط.
-- • السوم اللي كان في الكاتالوج ما يتبدّلش؛ والمرجع اللي عندو سوم من قبل ما يتمسّش.
-- • Multicouche (MAT-00029-MULTI): الوحدة تولّي ML، كان ما عندوش حتّى سوم وما هوش مستعمل.
-- العائلة تتلقى برقمها في المرجع الشامل (MAT-00001…47) ولّا باسمها (عائلات المرحلة 3، MAT-00048…52).

do $$
declare
  r record;
  v_family materials;
  v_id uuid;
  v_src smallint;
  v_unit text;
begin
  select id into v_src from price_sources where code = 'marche';
  if v_src is null then
    raise exception 'prix_manquants: price source marche not found';
  end if;

  for r in
    select * from (values
    (7, 'CEM2', 'Ciment CEM II 32.5, sac 50 kg', 'SAC', null, null, 16.5, 16.5, 16.5, 'TTC', 'Relevé web du 26/11/2026 — tunisienumerique 10/11/2026 : « ciment ordinaire » 16,500 le sac (ordinaire = CEM II 32.5, hypothèse) — https://ar.tunisienumerique.com/ — HT/TTC non précisé par la source — à confirmer', false),
    (7, 'CEM1', 'Ciment CEM I 42.5, sac 50 kg', 'SAC', null, null, 17.65, 17.65, 17.65, 'TTC', 'Relevé web du 26/11/2026 — tunisienumerique 10/11/2026 : « CPA » 17,650 le sac (CPA = CEM I 42.5, hypothèse) — https://ar.tunisienumerique.com/ — HT/TTC non précisé par la source — à confirmer', false),
    (12, 'D6', 'Acier HA Ø6', 'KG', null, null, 2.7, 2.7, 2.7, 'TTC', 'Relevé web du 26/11/2026 — tunisienumerique 10/11/2026 et tuniscope 12/11/2026 : Ø6 2,700 DT/kg — HT/TTC non précisé par la source — à confirmer', false),
    (12, 'D8', 'Acier HA Ø8', 'U', 4.74, 'KG', 14.0, 13.5, 14.5, 'TTC', 'Relevé web du 26/11/2026 — tuniscope 12/11/2026 13,500 ; tunisienumerique 10/11/2026 14,500 la barre — barre de 12 m supposée (0,395 kg/m) — https://www.tuniscope.com/ar/article/444538/actu-arabe/arabe/materiaux-construction-prix-tunisie-144409 — HT/TTC non précisé par la source — à confirmer', false),
    (12, 'D10', 'Acier HA Ø10', 'U', 7.404, 'KG', 19.25, 19.0, 19.5, 'TTC', 'Relevé web du 26/11/2026 — tuniscope 19,000 ; tunisienumerique 19,500 la barre (11/2026) — barre de 12 m supposée (0,617 kg/m) — HT/TTC non précisé par la source — à confirmer', false),
    (12, 'D12', 'Acier HA Ø12', 'U', 10.656, 'KG', 26.5, 26.5, 26.5, 'TTC', 'Relevé web du 26/11/2026 — tuniscope et tunisienumerique 26,500 la barre (11/2026) — barre de 12 m supposée (0,888 kg/m) — HT/TTC non précisé par la source — à confirmer', false),
    (12, 'D14', 'Acier HA Ø14', 'U', 14.496, 'KG', 37.25, 37.0, 37.5, 'TTC', 'Relevé web du 26/11/2026 — tuniscope 37,000 ; tunisienumerique 37,500 la barre (11/2026) — barre de 12 m supposée (1,208 kg/m) — HT/TTC non précisé par la source — à confirmer', false),
    (12, 'D16', 'Acier HA Ø16', 'U', 18.936, 'KG', 49.25, 48.5, 50.0, 'TTC', 'Relevé web du 26/11/2026 — tuniscope 48,500 ; tunisienumerique 50,000 la barre (11/2026) — barre de 12 m supposée (1,578 kg/m) — HT/TTC non précisé par la source — à confirmer', false),
    (15, 'B6', 'Brique 6 trous', 'U', null, null, 0.276, 0.253, 0.3, 'TTC', 'Relevé web du 26/11/2026 — COMAF « BRIQUE A06 » 0,253 TTC (sur commande, peut-être ancien) ; Medina Construction (guide) ≈ 0,300 — à vérifier — https://www.comaf.tn/briques/23-brique-a06.html — HT/TTC non précisé par la source — à confirmer — à vérifier', false),
    (15, 'B8', 'Brique 8 trous', 'U', null, null, 0.855, 0.85, 0.86, 'TTC', 'Relevé web du 26/11/2026 — tuniscope 12/11/2026 0,850 ; tunisienumerique 10/11/2026 0,860 — HT/TTC non précisé par la source — à confirmer', false),
    (15, 'B12', 'Brique 12 trous', 'U', null, null, 0.965, 0.93, 1.0, 'TTC', 'Relevé web du 26/11/2026 — tuniscope 12/11/2026 0,930 ; tunisienumerique 10/11/2026 1,000 — HT/TTC non précisé par la source — à confirmer', false),
    (16, 'BL15', 'Bloc béton 15 cm', 'U', null, null, 1.3, 1.3, 1.3, 'TTC', 'Relevé web du 26/11/2026 — limmobilier.tn 13/11/2025 (guide) : bloc 15×20×40 ≈ 1,3 — https://limmobilier.tn/article/25/prix-des-materiaux-de-construction-en-tunisie-2025-guide-complet.html — HT/TTC non précisé par la source — à confirmer — à vérifier', false),
    (11, 'POMPE', 'Pompage du béton', 'M3', null, null, 21.5, 18.0, 25.0, 'TTC', 'Relevé web du 26/11/2026 — réf. MAT-00011 (Répertoire et Prix Bâtiment Tunisie v4, 20/11/2026) : pompe à béton +18 à 25 DT/m³ TTC', false),
    (29, 'MULTI', 'IPALPEX Multicouche 16/20/26/32 mm', 'ML', null, null, 6.9, 2.9, 10.9, 'TTC', 'Relevé web du 26/11/2026 — Bricola PEX16 2,95 / PEX20 5,75 / PEX26 10,90 TTC le mètre ; Ben Zahra Ø16 2,900 / Ø20 5,500 — https://www.benzahra.tn/Produits/Article/4247', true),
    (35, 'DISJ', 'Disjoncteur', 'U', null, null, 17.8, 17.1, 18.5, 'TTC', 'Relevé web du 26/11/2026 — Bricola : Siame DPN 2×16 A 17,10 ; Schneider iC60N 1P 18,50 — https://bricola.tn/189-disjoncteur — HT/TTC non précisé par la source — à confirmer', false),
    (35, 'TABLEAU', 'Tableau électrique', 'U', null, null, 99.2, 40.5, 157.9, 'TTC', 'Relevé web du 26/11/2026 — Bricola : coffret 24 modules Somef 40,50 – Hager 2 rangées 157,90 — https://bricola.tn/188-armoire-tableau-et-coffret — HT/TTC non précisé par la source — à confirmer', false),
    (45, 'BAES', 'Bloc autonome d’éclairage de sécurité', 'U', null, null, 57.0, 45.0, 69.0, 'TTC', 'Relevé web du 26/11/2026 — Electroquip Olympia GR-1006 45–62,600 TTC ; Spacenet Nour Avenir NA107 69 TTC — https://spacenet.tn/divers/40359-bloc-de-secours-encastrable-led.html', false),
    (52, 'GOUJON', 'Goujons d’ancrage', 'U', null, null, 1.162, 0.459, 1.865, 'TTC', 'Relevé web du 26/11/2026 — SQES Goujon IMP, au paquet (promo) : 8×115 ×80 36,700 ; 10×120 ×50 35,900 ; 12×95 ×30 24,900 ; 14×145 ×20 37,300 ; 16×125 ×15 27,700 → 0,46–1,86 la pièce — https://www.sqes.tn/products/goujon-acier-imp-fixation-paquet — HT/TTC non précisé par la source — à confirmer', false),
    (48, 'GEO', 'Étude géotechnique (sondages et essais)', 'FORFAIT', null, null, 3250.0, 1500.0, 5000.0, 'TTC', 'Relevé web du 26/11/2026 — Medina Construction (guides d’entreprise, pas un devis de laboratoire) : 1 500–4 000 et 2 000–5 000 par étude — https://www.medina-construction.tn/wiki/prix-construction-des-fondations-tunisie/ — HT/TTC non précisé par la source — à confirmer — à vérifier', false),
    (2, 'BET140', 'Bétonnière électrique 140 L 550 W', 'U', null, null, 870.0, 795.0, 945.0, 'TTC', 'Relevé web du 26/11/2026 — SQES (HCM500, rupture) — https://www.sqes.tn/collections/materiel-construction-briques-ciment-echafaudage — HT/TTC non précisé par la source — à confirmer', false),
    (2, 'BET180', 'Bétonnière électrique 180 L', 'U', null, null, 1107.0, 885.0, 1329.0, 'TTC', 'Relevé web du 26/11/2026 — SQES HCM650 885–1 044 ; Spacenet Emtop ECMX18011 1 329 TTC — https://spacenet.tn/equipements-de-chantier/98868-betonniere-electrique-emtop-ecmx18011-08-kw-rouge-bleu.html — HT/TTC non précisé par la source — à confirmer', false),
    (2, 'BET250', 'Bétonnière électrique 250 L 1100 W', 'U', null, null, 1737.5, 1295.0, 2180.0, 'TTC', 'Relevé web du 26/11/2026 — SQES — https://www.sqes.tn/collections/materiel-construction-briques-ciment-echafaudage — HT/TTC non précisé par la source — à confirmer', false),
    (2, 'BET350', 'Bétonnière 350 L 2200 W', 'U', null, null, 4575.0, 4500.0, 4650.0, 'TTC', 'Relevé web du 26/11/2026 — INGCO CM906-1 — https://ingcobricolagetunisie.tn/categorie-produit/petit-equipement-de-construction/ — HT/TTC non précisé par la source — à confirmer', false),
    (2, 'TREUIL', 'Treuil électrique 400 kg, câble 30 m', 'U', null, null, 700.875, 623.0, 778.75, 'TTC', 'Relevé web du 26/11/2026 — SQES ADEGSO — https://www.sqes.tn/search?q=palan+electrique&type=product — HT/TTC non précisé par la source — à confirmer', false),
    (2, 'LOC-BET', 'Location bétonnière (à la journée)', 'JOUR', null, null, null, null, null, null, 'Sans prix : aucun prix de location publié', false),
    (2, 'LOC-GRUE-TOUR', 'Location grue à tour (forfait mensuel)', 'FORFAIT', null, null, null, null, null, null, 'Sans prix : aucun prix de location publié', false),
    (3, 'AIGUILLE38', 'Aiguille vibrante Ø38 mm × 6 m', 'U', null, null, 305.65, 271.69, 339.61, 'TTC', 'Relevé web du 26/11/2026 — SQES WADFOW WVRP2A38 — https://www.sqes.tn/search?q=vibreur&type=product — HT/TTC non précisé par la source — à confirmer', false),
    (3, 'VIB-ELEC', 'Vibreur à béton électrique 900–1500 W', 'U', null, null, 267.705, 92.44, 442.97, 'TTC', 'Relevé web du 26/11/2026 — SQES ADEGSO 900 W / WADFOW 1500 W — https://www.sqes.tn/search?q=vibreur&type=product — HT/TTC non précisé par la source — à confirmer', false),
    (3, 'VIB-THERM', 'Vibreur à béton thermique 5,5 CV', 'U', null, null, 1087.695, 801.39, 1374.0, 'TTC', 'Relevé web du 26/11/2026 — SQES WADFOW / TOTAL TP630-22 — https://www.sqes.tn/search?q=vibreur&type=product — HT/TTC non précisé par la source — à confirmer', false),
    (3, 'PLAQUE', 'Plaque vibrante thermique 60–90 kg', 'U', null, null, 2742.6, 1600.0, 3885.2, 'TTC', 'Relevé web du 26/11/2026 — INGCO GCP100-2 1 600–1 950 ; SQES TOTAL 2 019–3 885,2 — https://www.sqes.tn/search?q=plaque+vibrante&type=product — HT/TTC non précisé par la source — à confirmer', false),
    (3, 'LOC', 'Location vibreur ou plaque vibrante (à la journée)', 'JOUR', null, null, null, null, null, null, 'Sans prix : aucun prix de location publié', false),
    (4, 'PLANCHE', 'Planche bois blanc 23×100 mm, 4 m', 'U', 4.0, 'ML', 18.9, 18.9, 18.9, 'TTC', 'Relevé web du 26/11/2026 — CONAP (3 m : 12,200) — https://www.conap.tn/coffrage/', false),
    (4, 'MADRIER', 'Madrier bois blanc 60×200 mm, 4 m', 'U', 4.0, 'ML', 79.0, 79.0, 79.0, 'TTC', 'Relevé web du 26/11/2026 — CONAP (3 m : 62,900) — https://www.conap.tn/coffrage/', false),
    (4, 'BASTAING', 'Bastaing bois blanc 60×150 mm, 4 m', 'U', 4.0, 'ML', 61.0, 61.0, 61.0, 'TTC', 'Relevé web du 26/11/2026 — CONAP (3 m : 59,900) — https://www.conap.tn/coffrage/', false),
    (4, 'PANNEAU3P', 'Panneau de coffrage 3 plis 27 mm, 400×50 cm', 'U', 2.0, 'M2', 291.9, 291.9, 291.9, 'TTC', 'Relevé web du 26/11/2026 — CONAP (300×50 : 195) — https://www.conap.tn/coffrage/', false),
    (4, 'ETAI300', 'Étai métallique ECON 300', 'U', null, null, 102.34, 102.34, 102.34, 'TTC', 'Relevé web du 26/11/2026 — COMAF CONDOR — https://www.comaf.tn/92-etaiement-et-accessoires.html', false),
    (4, 'ETAI400', 'Étai métallique ECON 400', 'U', null, null, 131.59, 131.59, 131.59, 'TTC', 'Relevé web du 26/11/2026 — COMAF CONDOR — https://www.comaf.tn/92-etaiement-et-accessoires.html', false),
    (4, 'ECHAF-MOB', 'Échafaudage mobile aluminium 2 m', 'U', null, null, 844.0, 750.0, 938.0, 'TTC', 'Relevé web du 26/11/2026 — SQES LITAN 2×7 (2,5 m : 1 469,5–1 837) — https://www.sqes.tn/search?q=echafaudage&type=product — HT/TTC non précisé par la source — à confirmer', false),
    (4, 'CONTREPLAQUE', 'Contreplaqué de coffrage filmé (panneau)', 'U', null, null, null, null, null, null, 'Sans prix : aucun prix publié', false),
    (4, 'LOC', 'Location étais ou échafaudage', 'JOUR', null, null, null, null, null, null, 'Sans prix : aucun prix de location publié', false),
    (5, 'BROUETTE', 'Brouette de chantier', 'U', null, null, 126.0, 92.0, 160.0, 'TTC', 'Relevé web du 26/11/2026 — Ben Zahra 92 / 150 TTC ; SQES 149–160 — https://www.benzahra.tn/Produits/Catalogue?IdC=90 — HT/TTC non précisé par la source — à confirmer', false),
    (5, 'PELLE', 'Pelle ronde col de cygne', 'U', null, null, 14.675, 13.95, 15.4, 'TTC', 'Relevé web du 26/11/2026 — Bricola ACEM — https://bricola.tn/25-materiel-de-chantier-tunisie — HT/TTC non précisé par la source — à confirmer', false),
    (5, 'PIQUEUR', 'Marteau-piqueur 10 kg, 1100–1500 W', 'U', null, null, 975.4, 900.0, 1050.8, 'TTC', 'Relevé web du 26/11/2026 — Ben Zahra Emtop 900 TTC ; Bricola Bosch GSH500 999–1 050,8 — https://www.benzahra.tn/Produits/Catalogue?IdC=87 — HT/TTC non précisé par la source — à confirmer', false),
    (5, 'MEULEUSE125', 'Meuleuse 125 mm 1100 W', 'U', null, null, 150.0, 150.0, 150.0, 'TTC', 'Relevé web du 26/11/2026 — Ben Zahra Emtop — https://www.benzahra.tn/Produits/Catalogue?IdC=87', false),
    (5, 'MEULEUSE230', 'Meuleuse 230 mm 2600 W', 'U', null, null, 400.0, 400.0, 400.0, 'TTC', 'Relevé web du 26/11/2026 — Ben Zahra Emtop — https://www.benzahra.tn/Produits/Catalogue?IdC=87', false),
    (5, 'LASER', 'Niveau laser (2 à 12 lignes)', 'U', null, null, 519.496, 212.8, 826.193, 'TTC', 'Relevé web du 26/11/2026 — Bricola Bosch GLL 2 / WADFOW 3D ; COMAF Bosch GLL 5-50 X — https://bricola.tn/recherche?order=product.position.desc&s=niveau+laser — HT/TTC non précisé par la source — à confirmer', false),
    (6, 'CASQUE', 'Casque de chantier', 'U', null, null, 14.75, 7.5, 22.0, 'TTC', 'Relevé web du 26/11/2026 — Bricola ACEM 7,5 ; SQES TOTAL 14,9–22 — https://bricola.tn/26-protection-et-equipement — HT/TTC non précisé par la source — à confirmer', false),
    (6, 'CHAUSSURES', 'Chaussures de sécurité S1P / S3 (paire)', 'U', null, null, 112.45, 99.9, 125.0, 'TTC', 'Relevé web du 26/11/2026 — Bricola DS S3 104,8 ; SQES TOTAL S1P 99,9–125 — https://bricola.tn/26-protection-et-equipement — HT/TTC non précisé par la source — à confirmer', false),
    (6, 'GANTS', 'Gants de travail cuir (paire)', 'U', null, null, 16.0, 8.0, 24.0, 'TTC', 'Relevé web du 26/11/2026 — Bricola ACEM 8–22,5 ; Ben Zahra 20–24 TTC — https://bricola.tn/26-protection-et-equipement — HT/TTC non précisé par la source — à confirmer', false),
    (6, 'GILET', 'Gilet haute visibilité', 'U', null, null, 28.515, 25.0, 32.03, 'TTC', 'Relevé web du 26/11/2026 — SQES — https://www.sqes.tn/search?q=gilet+haute+visibilite&type=product — HT/TTC non précisé par la source — à confirmer', false),
    (6, 'BALISE', 'Balise de chantier K5B (1 ou 2 faces)', 'U', null, null, 40.639, 25.218, 56.061, 'TTC', 'Relevé web du 26/11/2026 — COMAF — https://comaf.tn/117-equipements-de-securite.html?page=2', false),
    (6, 'CLOTURE', 'Clôture et panneau de chantier', 'U', null, null, null, null, null, null, 'Sans prix : aucun prix publié', false),
    (14, 'CALES', 'Cales à béton (distanciers)', 'U', null, null, null, null, null, null, 'Sans prix : COMAF : sur commande, sans prix', false),
    (14, 'POLY2', 'Polystyrène 2 cm pour joint de dilatation', 'M2', null, null, 5.302, 5.166, 5.438, 'TTC', 'Relevé web du 26/11/2026 — COMAF 5,166–5,438 ; Ben Zahra 5,250 — https://www.comaf.tn/64-isolation.html', false),
    (14, 'POLY3', 'Polystyrène 3 cm pour joint de dilatation', 'M2', null, null, 7.0, 7.0, 7.0, 'TTC', 'Relevé web du 26/11/2026 — Ben Zahra — https://www.benzahra.tn/Produits/Catalogue?IdC=18', false),
    (17, 'H16', 'Hourdis 16', 'U', null, null, 1.425, 1.4, 1.45, 'TTC', 'Relevé web du 26/11/2026 — tunisienumerique 10/11/2026 (1,450) ; tuniscope 12/11/2026 (1,400) — https://www.tuniscope.com/ar/article/444538/actu-arabe/arabe/materiaux-construction-prix-tunisie-144409 — HT/TTC non précisé par la source — à confirmer', false),
    (17, 'H19', 'Hourdis 19', 'U', null, null, 1.6, 1.55, 1.65, 'TTC', 'Relevé web du 26/11/2026 — tunisienumerique 10/11/2026 (1,650) ; tuniscope 12/11/2026 (1,550) — https://www.tuniscope.com/ar/article/444538/actu-arabe/arabe/materiaux-construction-prix-tunisie-144409 — HT/TTC non précisé par la source — à confirmer', false),
    (17, 'POUTRELLE', 'Poutrelle précontrainte (au mètre)', 'ML', null, null, 12.1, 10.0, 14.2, 'TTC', 'Relevé web du 26/11/2026 — Comptoir GEP 26/08/2025, estimation : 2 m 20–25, 3,5 m 35–45, 5 m 55–65, 6 m 70–85 — https://comptoir-gep.tn/prix-dalle-prefabriquee-tunisie-2026-guide-complet-par-m%C2%B2-gep/ — HT/TTC non précisé par la source — à confirmer — à vérifier', false),
    (18, 'LINTEAU', 'Linteau précontraint (au mètre)', 'ML', null, null, null, null, null, null, 'Sans prix : aucun prix publié', false),
    (21, 'LAINE50', 'Laine de roche ROCKAL KRAFT 50 mm', 'M2', null, null, 18.445, 18.445, 18.445, 'TTC', 'Relevé web du 26/11/2026 — COMAF — https://www.comaf.tn/64-isolation.html', false),
    (21, 'LAINE40', 'Laine de roche ROCKAL 40 mm (paquet de 7,2 m²)', 'LOT', 7.2, 'M2', 121.68, 121.68, 121.68, 'TTC', 'Relevé web du 26/11/2026 — CONAP — https://www.conap.tn/produit/laine-de-roche-rockal-40-mm', false),
    (21, 'XPS40', 'Polystyrène extrudé XPS 40 mm (plaque 1250×600)', 'U', 0.75, 'M2', 30.99, 30.99, 30.99, 'TTC', 'Relevé web du 26/11/2026 — e-record FIBRAN — https://e-record.tn/produit/plaque-xps-125060040-mm/ — HT/TTC non précisé par la source — à confirmer', false),
    (21, 'BILLES', 'Polystyrène concassé (½ m³) pour béton léger', 'LOT', 0.5, 'M3', 45.0, 45.0, 45.0, 'TTC', 'Relevé web du 26/11/2026 — Ben Zahra — https://www.benzahra.tn/Produits/Catalogue?IdC=18', false),
    (21, 'CELLULAIRE', 'Bloc de béton cellulaire', 'U', null, null, null, null, null, null, 'Sans prix : aucun prix publié', false),
    (22, 'MONOCOUCHE', 'Enduit monocouche fibré (sac 25 kg)', 'SAC', 25.0, 'KG', 23.5, 22.0, 25.0, 'TTC', 'Relevé web du 26/11/2026 — SQES Aatik (Derbigum) — https://www.sqes.tn/search?q=enduit&type=product — HT/TTC non précisé par la source — à confirmer', false),
    (22, 'FINITION', 'Enduit de finition IG21 Fassa Bortolo (sac 30 kg)', 'SAC', 30.0, 'KG', 33.154, 30.466, 35.843, 'TTC', 'Relevé web du 26/11/2026 — COMAF — https://comaf.tn/57-enduit-de-ciment.html', false),
    (22, 'TREILLIS-FV', 'Treillis fibre de verre 4×4 mm 160 g (rouleau 1×50 m)', 'ROULEAU', 50.0, 'M2', 242.37, 146.9, 337.841, 'TTC', 'Relevé web du 26/11/2026 — CONAP 146,9 ; COMAF FASSANET 297,3–337,841 — https://conap.tn/produit/grillage-fibre-1m-4x4-160g-50m-exterieur', false),
    (22, 'BAGUETTE', 'Baguette d’angle PVC ou galvanisée (2,5–3 m)', 'U', null, null, 5.016, 3.131, 6.9, 'TTC', 'Relevé web du 26/11/2026 — COMAF AKIFIX 3,131–3,558 ; CONAP 6,550–6,900 — https://www.comaf.tn/jolisearch?s=cornière', false),
    (47, 'PAVE', 'Pavé autobloquant gris 6 cm (Neapolis)', 'M2', null, null, 18.123, 18.123, 18.123, 'TTC', 'Relevé web du 26/11/2026 — COMAF (unité non précisée, ≈ m² ; 115 kg/m²) — https://www.comaf.tn/ciment-et-produits-en-beton/1251-pav%C3%A9-autobloquant-neapolis-gris.html — à vérifier', false),
    (47, 'BORDURE', 'Bordure de trottoir T3', 'ML', null, null, 7.14, 7.14, 7.14, 'TTC', 'Relevé web du 26/11/2026 — COMAF — https://www.comaf.tn/73-ciment-et-produits-en-beton.html', false),
    (47, 'CANIVEAU', 'Caniveau CS2', 'ML', null, null, 7.354, 7.354, 7.354, 'TTC', 'Relevé web du 26/11/2026 — COMAF — https://www.comaf.tn/73-ciment-et-produits-en-beton.html', false),
    (47, 'PROJECTEUR', 'Projecteur LED extérieur 50–200 W', 'U', null, null, 129.0, 71.5, 186.5, 'TTC', 'Relevé web du 26/11/2026 — Bricola — https://bricola.tn/recherche?order=product.position.desc&s=projecteur+led — HT/TTC non précisé par la source — à confirmer', false),
    (47, 'POTELET', 'Potelet LED extérieur 6–9 W', 'U', null, null, 114.85, 105.8, 123.9, 'TTC', 'Relevé web du 26/11/2026 — Bricola — https://bricola.tn/216-poteau-et-potelet-exterieur — HT/TTC non précisé par la source — à confirmer', false),
    (47, 'REGARD', 'Regard avec tampon 40×40 à 60×60', 'U', null, null, 107.5, 60.0, 155.0, 'TTC', 'Relevé web du 26/11/2026 — Ben Zahra EJIM 40×40 : 60, 50×50 : 108, 60×60 : 155 — https://www.benzahra.tn/Produits/Catalogue?IdC=182', false)
    ) as v (fam_n, suffix, name, unit, pack_qty, pack_unit, amount, lo, hi, tax, note, set_unit)
  loop
    v_family := null;
    v_id := null;
    if r.fam_n <= 47 then
      select m.* into v_family from materials m
        join material_specifications s on s.material_id = m.id
       where s.label_fr = 'N° dans le référentiel' and s.value = r.fam_n::text and m.is_family
       order by s.id limit 1;
    else
      select m.* into v_family from materials m
       where m.is_family and m.name_fr = (case r.fam_n when 48 then 'Étude de sol et levé topographique' when 49 then 'Transport et levage' when 50 then 'Essais des réseaux et réception' when 51 then 'Mise à la terre' when 52 then 'Fixations mécaniques et chimiques' end)
       limit 1;
    end if;
    if v_family.id is null then
      raise exception 'prix_manquants: family % not found', r.fam_n;
    end if;

    -- المرجع: موجود ولّا يتزاد
    select id, unit_code into v_id, v_unit from materials where ref = v_family.ref || '-' || r.suffix;
    if v_id is null then
      insert into materials (ref, name_ar, name_fr, category_id, unit_code, description_fr, status, parent_id)
      values (v_family.ref || '-' || r.suffix, r.name, r.name, v_family.category_id, r.unit, 'Référence ajoutée depuis le relevé web du 26/11/2026.', 'validated', v_family.id)
      returning id, unit_code into v_id, v_unit;
    end if;

    -- وحدة المرجع تتبدّل (Multicouche بالمتر): كان ما عندو حتّى سوم برك
    if r.set_unit and v_unit <> r.unit
       and not exists (select 1 from material_prices where material_id = v_id) then
      update materials set unit_code = r.unit where id = v_id;
      v_unit := r.unit;
    end if;

    -- العبوة: معامل تحويل خاصّ بالمرجع (وحدة البيع ← وحدة العبوة)
    if r.pack_qty is not null and r.pack_unit is not null and r.pack_unit <> r.unit
       and not exists (select 1 from unit_conversions where material_id = v_id and from_unit = r.unit and to_unit = r.pack_unit) then
      insert into unit_conversions (material_id, from_unit, to_unit, factor, note, validated_at)
      values (v_id, r.unit, r.pack_unit, r.pack_qty, 'Conditionnement du relevé web du 26/11/2026.', now());
    end if;

    -- وحدة السوم موش وحدة المرجع: لازم معامل تحويل، وإلّا ما يدخلش السوم (ما نخمّنوش)
    if r.amount is not null and r.unit <> v_unit
       and not exists (select 1 from unit_conversions where material_id = v_id
                        and ((from_unit = r.unit and to_unit = v_unit) or (from_unit = v_unit and to_unit = r.unit))) then
      raise exception 'prix_manquants: no conversion % -> % for %', r.unit, v_unit, v_family.ref || '-' || r.suffix;
    end if;

    -- السوم: كان ما عندوش سوم صالح من قبل برك
    if r.amount is not null and not exists (
      select 1 from material_prices p
       where p.material_id = v_id and p.status = 'validated' and p.price_type in ('indicatif', 'verifie')
    ) then
      perform set_indicative_price(
        v_id, null, r.amount, r.lo, r.hi, r.unit, r.tax::tax_mode, v_src, r.note, null,
        case when r.pack_qty is not null then jsonb_build_object('pack_quantity', r.pack_qty, 'pack_unit', r.pack_unit) end
      );
    end if;
  end loop;
end $$;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
