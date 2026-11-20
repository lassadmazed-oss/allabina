-- «شركات نتّصل بها» — أرقام الهاتف والعناوين (20/11/2026): ملفّ صاحب المشروع
-- «Repertoire et Prix Bâtiment Tunisie v4» («Édition vérifiée sur le web — adresses exactes, numéros
-- fixes & mobiles»). الملفّ مصنوع آليّاً: الأرقام تُكتب كما جاءت في خانة «التواصل حسب المصدر» وتُعرض
-- «غير مؤكَّدة»؛ خانة الهاتف تبقى للفريق، يكتب فيها الرقم بعد أن يتّصل ويتثبّت.
--
-- 1. خانة جديدة: التواصل كما في المصدر.
-- 2. الشركات التي في القائمة: عنوانها الدقيق (للشركة الواحدة) وأرقامها (لكلّ شركة في السطر المجمَّع).
-- 3. الشركات الجديدة في الملفّ: المزوّدون والموزّعون وقاعات العرض وحدهم. لا تُزاد: «اللَّبنة» نفسها،
--    المقاولات (Soroubat، SBF، Ben Mohamed، SIRP)، ولا أشغال الهياكل المعدنية (Sotuca، GTI).

alter table partner_prospects
  add column source_contact text check (source_contact is null or length(source_contact) <= 600);

-- ── 2. الموجودة ──────────────────────────────────────────────
update partner_prospects p set
  address = coalesce(v.address, p.address),
  source_contact = v.contact
from (values
  ('SOPAL (Sfax)', 'Route de Gabès Km 1.5, 3003 Sfax', 'Tél : 74 468 900 · SAV : 97 700 000'),
  ('SANIMED & Idéal Sanitaire', null, 'SANIMED (Route de Gremda / Gabès Km 10.5, Sfax) : 74 658 777 · Idéal Sanitaire (PGH, GP1 Km 12, Ezzahra) : 70 020 520'),
  ('Carthago Ceramic, Sotemail & SOMOCER', null, 'Carthago Ceramic (PGH, GP1 Km 12, Ezzahra) : 70 020 520 · SOMOCER (Menzel Hayet, Monastir) : 73 410 416 · bureau Tunis : 71 903 562 · SOTEMAIL (Route de Sfax, Menzel Hayet) : 73 410 416 · 73 410 417'),
  ('COMAF & Marbreries Régionales', null, 'COMAF siège (33 Av. de l''Environnement, 2080 Ariana) : 36 225 000 · 71 690 123 · Sfax (Route de Teniour Km 2.5) : 74 259 240 · 74 259 260 · Sousse (Rue Hamid El Ghazeli, Bouhsina) : 29 613 196'),
  ('CNT Bois & Pôles Menuiserie Sfax/Tunis', null, 'CNT siège Tunis : 71 206 460 · Sfax (Route de Gabès Km 1.5) : 74 467 500 · Akouda, Sousse (Route de Tunis Km 6.5) : 73 343 200'),
  ('Polychimie (Sfax)', 'Zone Industrielle / Route de Gabès, 3000 Sfax', 'Tél : 74 460 422'),
  ('Panobois · Meublatex & STIBois', null, 'PANOBOIS (Route de Tunis, 4011 Hammam Sousse) : 73 308 777'),
  ('AMS', 'Boulevard Ibn Khaldoun BP 63, 4018 Sousse', 'Tél : 73 383 118 · 73 382 032 · 73 322 118'),
  ('Astral Tunisie · (AkzoNobel)', 'GP1 Route de Sousse Km 5.5 / Z.I. Sidi Rézig, 2033 Mégrine', 'Tél : 71 434 700 · 71 433 073'),
  ('Chimicouleurs', 'Zone Industrielle Bir El Kassaa, 2059 Ben Arous', 'Tél : 79 391 610'),
  ('Sika Tunisie', 'Zone Industrielle, 2086 Douar Hicher (Manouba)', 'Tél : 70 022 700'),
  ('Derbigum Afrique', 'Route Chebedda Z.I., 1135 Naâssen (Ben Arous)', 'Tél : 79 307 200 · 79 101 100 · 36 032 222'),
  ('TPR (Tunisie Profilés Aluminium)', 'Rue des Usines, Z.I. Sidi Rézig, 2033 Mégrine', 'Tél : 71 433 299'),
  ('Cimenteries Nationales & SOTACIB', null, 'Carthage Cement : 71 190 301 · 71 964 593 · SCE (Enfidha) : 71 238 200 · SCB (Bizerte) : 71 449 324 · SCG (usine Gabès) : 75 350 063 · 75 350 822 · siège : 71 950 952 · SOTACIB Kairouan : 70 020 500 · Feriana : 77 440 100 · Tunis : 71 966 145 · CJO (Zaghouan) : 72 679 965'),
  ('Knauf Tunisie, Briqueteries & Centrales BPE', null, 'KNAUF Plâtres (Z.I. Mghira, 2082 Fouchana) : 71 409 444'),
  ('Chakira Câble, Tunisie Câbles & CVC', null, 'CHAKIRA (40 Rue 18 Janvier 1952, 1000 Tunis) : 71 339 614'),
  ('El Fouladh, Intermetal & CNT Fer', null, 'EL FOULADH (Route de Tunis Km 3, 7050 Menzel Bourguiba) : 72 473 222 · 72 473 054')
) as v (company_name, address, contact)
where p.company_name = v.company_name;

-- ── 3. الجديدة ───────────────────────────────────────────────
insert into partner_prospects (company_name, trade, speciality, address, source_contact, source)
select v.company_name, v.trade, v.speciality, v.address, v.contact, 'ملفّ Repertoire et Prix Bâtiment Tunisie v4 (20/11/2026)'
from (values
  (1,  'SICERAM — Showroom Sfax', 'revetement', 'Revêtements sols et murs, faïence, grès cérame et équipements salle de bain.', 'Route de Menzel Chaker Km 2.5, Sfax', 'GSM : 29 982 003'),
  (2,  'Ets JMAL (جمال لمواد البناء)', 'materiaux', 'Sanitaire, carrelage, robinetterie, outillage, quincaillerie et matériaux second œuvre.', 'Zone Industrielle Poudrière II, 3000 Sfax', 'Tél : 36 031 840 · 36 031 838'),
  (3,  'COMAB Sfax', 'materiaux', 'Ciment, brique, hourdis, fer à béton, sable/gravier et matériaux gros œuvre.', 'Route de Gabès Km 3.5, Cité El Habib, 3052 Sfax', 'Tél : 74 469 015 · GSM : 20 410 616'),
  (4,  'SUD BÉTON', 'materiaux', 'Béton prêt à l''emploi B25/B30/HRS : fabrication, camion malaxeur et pompage.', 'Route de Gabès Km 9, BP 61, 3083 Thyna, Sfax', 'Tél : 74 289 881 · 74 289 885 · 74 289 814'),
  (5,  'ROYAL BÉTON', 'materiaux', 'Béton prêt à l''emploi pour villas, immeubles et dallages industriels, livraison toupie.', 'Route de Tunis Km 13 / Route Matar Km 15, Sfax', 'Tél / WhatsApp : 27 385 104'),
  (6,  'CSVM (Comptoir Sfaxien de Verrerie et Miroiterie)', 'vitrerie', 'Découpe verre bâtiment, double vitrage isolant, verre trempé Sécurit et miroirs.', 'Z.I. Poudrière I, 3000 Sfax', 'Tél : 74 286 287 · 74 286 841'),
  (7,  'MAS (Menuiserie Aluminium du Sud)', 'aluminium', 'Fenêtres, portes coulissantes, volets roulants et façades vitrées en aluminium.', 'Route de Gabès Km 4, Cité El Habib, 3052 Sfax', 'Tél : 74 453 217'),
  (8,  'SMA (Sud Métal Aluminium) & SMTM Moalla', 'aluminium', 'Menuiserie aluminium et métallique : portes, fenêtres et cloisons.', 'SMA : Route de Gabès Km 1.5 · SMTM : Z.I. Oued Chaabouni, 3071 Sfax', 'SMA : 74 468 811 · SMTM : 74 680 452'),
  (9,  'Alpha Alu / 2M Alu / MGM / Walha Alu / Ste Abbes', 'aluminium', 'Ateliers PME : fenêtres alu/PVC sur mesure, volets roulants, garde-corps.', 'Oued Chaabouni · Route Aéroport · Route Gremda Km 3 · Route Mahdia Km 6 · El Aïn (Sfax)', 'Alpha : 55 000 999 · 2M : 28 787 870 · MGM : 58 332 325 · Walha : 74 252 979 · Ste Abbes : 74 631 561'),
  (10, 'MAB (Menuiserie Aluminium et Bois)', 'menuiserie', 'Portes bois intérieures/extérieures, fenêtres aluminium, volets roulants, murs-rideaux.', 'Route de Mahdia Km 10, Sfax', 'Tél : 36 444 466 · GSM : 29 595 005'),
  (11, 'SOGAB (Ste Ghattassi Bois)', 'menuiserie', 'Bois de menuiserie, panneaux dérivés, portes et aménagements bois.', 'Route de Gremda Km 9, Merkez Sahnoun, 3012 Sfax', 'Tél : 74 658 116'),
  (12, 'SMS (Société Marbrerie de Sfax)', 'revetement', 'Sciage et façonnage marbre local et importé : dallage, escaliers, cuisines.', 'Route de Gabès Km 5 / 5.5, 3083 Thyna, Sfax', 'Tél : 74 454 814 · 74 454 592 · 74 454 368'),
  (13, 'MASUD (Marbrerie et Matériaux du Sud)', 'revetement', 'Transformation marbre, granit, pierres naturelles et matériaux de revêtement.', 'Route de Gabès Km 4, 3052 Sfax', 'Tél : 74 453 207'),
  (14, 'AMILECS / COSUT / CODIPEM / Electro Besbès', 'eclairage', 'Matériel électrique : câbles, tableaux, disjoncteurs, prises et éclairage.', 'Rue Rabat · Rue A. Aloulou · Rue M. Krichen · Av. 5 Août, Sfax Ville', 'Amilecs : 74 225 022 · Cosut : 74 401 744 · Codipem : 74 225 325 · Besbès : 74 212 835'),
  (15, 'OMEGA Électricité & Lighting Tour', 'eclairage', 'Éclairage LED architectural, lustrerie, appareillage électrique et automatisme.', 'Av. Majida Boulila · Route de Tunis Imm. Aïcha, Sfax', 'Omega : 74 244 108 · Lighting : 74 233 078'),
  (16, 'Briqueterie de Jemmel', 'materiaux', 'Briques rouges 8 et 12 trous, briques plâtrières, hourdis terre cuite.', 'Z.I. Route de Zéramdine, 5020 Jemmel (Monastir)', 'Tél : 73 590 119 · GSM : 58 402 036'),
  (17, 'SOMACO (Ste El Mehdi Matériaux)', 'materiaux', 'Vente gros et détail de ciment, fer, briques, agrégats et matériaux BTP.', '68 Av. Hédi Nouira, Route de Monastir, 4000 Sousse', 'Tél : 73 226 654'),
  (18, 'Comptoir Général de Bâtiment & CRC Détail', 'materiaux', 'Bois de construction, ciment, acier, étanchéité et fournitures chantier.', '121 Av. Hédi Nouira & Av. Hédi Nouira, Sousse Médina', 'CGB : 73 225 471 · CRC : 73 229 470'),
  (19, 'Ets Letaief Slah', 'materiaux', 'Matériaux gros œuvre et second œuvre pour chantiers.', 'Route de la Ceinture, 4011 Hammam Sousse', 'GSM : 98 401 955 · 26 056 000'),
  (20, 'SOBIG (Béton Industrialisé Gloulou) & Bitumes Sousse', 'materiaux', 'Agglomérés béton vibrés, hourdis préfabriqués et produits bitumineux.', 'Route de Sousse & Av. Hédi Nouira, Sousse', 'SOBIG : 73 257 633 · Bitumes : 73 215 328'),
  (21, 'GBK (General Bâtiment Khelifi)', 'materiaux', 'Négoce de matériaux de construction gros œuvre et second œuvre.', 'Av. Abou Kacem Chebbi, 6032 Teboulbou, Gabès', 'Tél : 75 292 200 · 75 292 100'),
  (22, 'Comptoir Général Matériaux (Gabès)', 'materiaux', 'Bois de construction, ciment, acier et fournitures bâtiment.', '2 Avenue Mongi Slim, Gabès Médina', 'Tél : 75 283 034'),
  (23, 'Aluminium Sud (Gabès)', 'aluminium', 'Portes, fenêtres, volets roulants et vitrines aluminium.', '36 Av. Jamel Abdennasser, 6000 Gabès', 'Tél : 75 222 800 · GSM : 23 587 560'),
  (24, 'SSB Construction (Ste Sat Bâtiment — Djerba)', 'materiaux', 'Distribution de matériaux de construction et de finition, showroom 7j/7.', 'Rue Maghraoua, 4116 Djerba Midoun', 'Tél / WhatsApp : 52 160 999'),
  (25, 'Sani Décor Plus & COBAM Group (Djerba)', 'sanitaire', 'Showrooms sanitaire, carrelage, pierre architecturale et décoration villas/hôtels.', 'Z.I. Houmt Souk 4180 & Av. Liberté Midoun 4116, Djerba', 'Sani Décor : 75 651 719 · 75 730 812 · Cobam : 26 833 110')
) as v (n, company_name, trade, speciality, address, contact)
where not exists (select 1 from partner_prospects p where lower(p.company_name) = lower(v.company_name))
order by v.n;
