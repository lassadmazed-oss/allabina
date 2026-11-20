-- «شركات نتّصلو بيها» — اختيار صاحب المشروع (20/11/2026): الشركات المصنّعة في ملفّه
-- «Repertoire et Prix Bâtiment Tunisie v2» قائمةٌ في الإدارة نتّصل بها ونعرض عليها باكاً. من تسجّل
-- منها تصير شريكاً ظاهراً بحقّ (حسابها وباكها)؛ قبل ذلك لا يظهر منها شيء للعموم.
--
-- لم تطلب أيّ منها الانتساب: هذه ليست طلبات ولا مزوّدين. التلفونات في الملفّ ناقصة (المفتاح وحده)
-- فلم تُكتب؛ المواقع والأسوام كما في الملفّ، غير مؤكَّدة. المهنة اجتهادٌ منّا.

create sequence partner_prospect_ref_seq;
create table partner_prospects (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default 'PRS-' || lpad(nextval('partner_prospect_ref_seq')::text, 4, '0'),
  company_name text not null check (length(trim(company_name)) between 2 and 160),
  -- نفس مهن دليل الشركاء
  trade text check (trade is null or trade in (
    'materiaux', 'architecte', 'architecteinterieur', 'menuiserie', 'aluminium', 'vitrerie', 'peinture', 'revetement',
    'eclairage', 'cuisine', 'sanitaire', 'mobilier', 'jardin', 'banque', 'autre'
  )),
  speciality text check (speciality is null or length(speciality) <= 600),
  address text check (address is null or length(address) <= 300),
  website text check (website is null or length(website) <= 200),
  phone text check (phone is null or phone ~ '^[0-9]{8}$'),
  -- مستوى الأسعار كما في المصدر، للعلم: لا يُنسخ إلى كاتالوج ولا إلى صفحة
  market_note text check (market_note is null or length(market_note) <= 400),
  source text check (source is null or length(source) <= 160),
  -- new: لم نتّصل بعد · contacted: اتّصلنا · interested: مهتمّة · refused: لا تهمّها · signed: سجّلت وصارت شريكاً
  status text not null default 'new' check (status in ('new', 'contacted', 'interested', 'refused', 'signed')),
  note text check (note is null or length(note) <= 500),
  created_by uuid references users (id),
  updated_by uuid references users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index partner_prospects_status_idx on partner_prospects (status, created_at);
create trigger partner_prospects_updated before update on partner_prospects
  for each row execute function set_updated_at();
alter table partner_prospects enable row level security;

-- الشركات الثماني عشرة كما في الملفّ (سطرٌ لكلّ سطر من جداوله الأربعة)
insert into partner_prospects (company_name, trade, speciality, address, website, market_note) values
  ('Astral Tunisie · (AkzoNobel)', 'peinture', 'Peintures bâtiment, façades, enduits, vernis bois et systèmes teintométriques.', 'Z.I. Saint-Gobain, 2014 Mégrine (Ben Arous) + Agences Sfax, Sousse & 24 gouv.', 'www.astral.tn', 'Moyen à Haut Standing · Vinyle 25kg : 125–160 DT · Satiné 15L : 175–250 DT'),
  ('Chimicouleurs', 'peinture', 'Peintures à l''eau, glycéro, enduits de lissage, peintures décoratives et vernis.', 'Z.I. Bir El Kassaa, 2013 Ben Arous + Distribution nationale.', 'chimicouleurs.com.tn', 'Bon Rapport Qualité/Prix · Enduit 25kg : 28–38 DT · Vinyle 25kg : 90–135 DT'),
  ('Polychimie (Sfax)', 'peinture', 'Peintures bâtiment, vernis menuiserie, résines, diluants adaptés au climat côtier/sud.', 'Route de Gabès · Zone Industrielle, 3000 Sfax + Sud & Sahel.', null, 'Économique à Pro · Vinyle 25kg : 85–125 DT · Remises chantiers importantes'),
  ('Sika Tunisie', 'materiaux', 'Adjuvants béton, mortiers-colles carrelage, étanchéité liquide toitures/SDB, Sikaflex.', 'Z.I. Douar Hicher, 2086 Manouba + Antennes Sfax & Sousse.', 'tun.sika.com', 'Gamme Technique Pro · Colle C2 25kg : 20–28 DT · Résine 20kg : 135–185 DT'),
  ('Derbigum Afrique', 'materiaux', 'Membranes d''étanchéité bitumineuses SP4 · APP, vernis d''imprégnation.', 'Z.I. Chebedda, Naâssen, 1135 Ben Arous + Réseau 24 gouvernorats.', 'derbigum.com.tn', 'Référence Étanchéité · Rouleau 10m² : 120–145 DT · Posé : 28–36 DT/m²'),
  ('TPR (Tunisie Profilés Aluminium)', 'aluminium', 'Profilés aluminium fenêtres, coulissants, murs-rideaux, volets (Série 40, 67, Prestige).', 'Z.I. Sidi Rézig, 2033 Mégrine + Transformateurs 24 gouvernorats.', 'www.tpr.com.tn', 'Standard à Haut Standing · Fenêtre posée : 340–780 DT/m² selon vitrage'),
  ('Sotumiver & Technoverre', 'vitrerie', 'Verre trempé Sécurit, feuilleté, double vitrage isolant thermique/acoustique.', 'Bir Mcherga (Zaghouan) & Z.I. Mghira (Ben Arous) + Miroiteries Sfax.', 'sotumiver.com', 'Double vitrage : 95–145 DT/m² · Sécurit 8–10mm : 160–260 DT/m²'),
  ('Panobois · Meublatex & STIBois', 'menuiserie', 'Portes intérieures en série (isoplanes, mélaminées, stratifiées, laquées), dressings & cuisines.', 'Hammam Sousse (Panobois) & Ben Arous (STIBois) + Showrooms nationaux.', 'meublatex.com', 'Porte intérieure complète : · 340–580 DT (Série) · 650–980 DT (Haut standing)'),
  ('CNT Bois & Pôles Menuiserie Sfax/Tunis', 'menuiserie', 'Négoce bois rouge/blanc/MDF (CNT) + Ateliers portes massives, blindées & portes tunisiennes.', 'Av. Carthage (Tunis), Rte Madagascar/Mahdia/Gremda (Sfax), Nabeul.', 'www.cnt.com.tn', 'Porte blindée : 950–2 200 DT · Porte tunisienne : 1 800–4 200 DT'),
  ('SOPAL (Sfax)', 'sanitaire', 'Leader robinetterie sanitaire (mitigeurs), colonnes douche, raccords laiton/PPR/multicouche, siphons.', 'Route de Gabès Km 1.5, 3003 Sfax + Showroom Lac Tunis & 24 gouv.', 'www.sopal.com', 'Moyen & Haut Standing · Mitigeur : 135–290 DT · Colonne : 280–780 DT'),
  ('SANIMED & Idéal Sanitaire', 'sanitaire', 'Porcelaine sanitaire : cuvettes WC sur pied/suspendues, vasques, lavabos, receveurs extra-plats.', 'Z.I. Thyna Rte Gabès Km 10.5 (Sfax) · El Agba & Bizerte (PGH).', 'sanimed.com.tn', 'Pack WC pied : 210–420 DT · Vasque design : 120–320 DT · Receveur : 190–450 DT'),
  ('Carthago Ceramic, Sotemail & SOMOCER', 'revetement', 'Carrelage, faïence murale, grès cérame émaillé/rectifié imitation marbre, bois et pierre.', 'Djebel Oust (Carthago), Bouhjar & Monastir (Sotemail/Somocer) + Showrooms.', 'carthagoceramic.com.tn · sotemail.com.tn · somocer.com.tn', 'Faïence : 22–42 DT/m² · Grès 60x60 : 32–58 DT/m² · Grand format : 60–95 DT/m²'),
  ('SOTICI & Alpha Pipe · Polyplast', 'sanitaire', 'Tubes PVC évacuation/pression, PEHD, PPR et tubes multicouches eau chaude/froide.', 'Djebel Oust, Z.I. Mghira, Sousse et Route de Gabès · Agareb (Sfax).', 'www.sotici.com.tn', 'Multicouche : 2,4–4,2 DT/m · PVC Ø110 (4m) : 26–38 DT · Remises gros chantiers'),
  ('COMAF & Marbreries Régionales', 'revetement', 'Showrooms sanitaire/carrelage multimarques + Usines sciage marbre Thala, Kadhel & import.', 'Charguia/Soukra (Tunis), Sousse, Rte Teniour & Rte Gabès (Sfax), Thala, Nabeul.', 'www.comaf.tn', 'Marbre Thala sol : 65–115 DT/m² · Quartz/Granit : 260–580 DT/ml'),
  ('Cimenteries Nationales & SOTACIB', 'materiaux', 'Carthage Cement, Ciments de Gabès (HRS), Enfidha, Bizerte, CJO, CAT + SOTACIB (Blanc).', 'Mornag, Gabès, Enfidha, Bizerte, Zaghouan, Feriana (Couverture 24 gouv.).', 'carthagecement.com.tn · cimentsdegabes.com.tn · sotacib.com', 'CEM II 32.5 : 13,2–14,5 DT/sac · CEM I · HRS : 15,2–17 DT/sac · Blanc 50kg : 27–31 DT'),
  ('El Fouladh, Intermetal & CNT Fer', 'materiaux', 'Rond à béton FeE400/500, treillis soudés, poutrelles acier (IPN/IPE/HEA), tôles.', 'Menzel Bourguiba (Bizerte), Ben Arous, Dépôts CNT (Tunis, Sfax, Sousse, Gabès).', 'elfouladh.com.tn · cnt.com.tn', 'Rond à béton : · 2 750 – 3 050 DT · Tonne · Treillis : 52–115 DT/panneau'),
  ('Knauf Tunisie, Briqueteries & Centrales BPE', 'materiaux', 'Plaques BA13 & plâtre (Maknassy/Tataouine), Briqueteries (Jammel/Sfax), Béton toupie & Blocs.', '24 gouvernorats (Centrales BPE et usines d''agglos dans chaque Z.I. régionale).', 'www.knauf.tn', 'BA13 : 21–36 DT/plaque · Brique 12T : 880–1 050 DT/1000 · Béton B25 : 195–235 DT/m³'),
  ('Chakira Câble, Tunisie Câbles & CVC', 'materiaux', 'Câbles électriques bâtiment/STEG, appareillage électrique, climatisation & solaire PROSOL.', 'Sedjoumi/Mghira (Tunis), Grombalia (Nabeul) + Grossistes Tunis, Sfax, Sousse.', 'chakira.com · tunisiecables.com.tn', 'Fil 1,5mm² : 78–92 DT/100m · Fil 2,5mm² : 125–148 DT/100m · Clim 12000 : 1 350–2 100 DT');

update partner_prospects set source = 'ملفّ Repertoire et Prix Bâtiment Tunisie v2 (20/11/2026)' where source is null;
