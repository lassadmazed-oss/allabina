-- أسوام السلعة «مؤقّتة» (26/11/2026) — سيف: «جيب أسوام من الإنترنت ونكتب عليها مؤقّت».
--
-- 1. في مكتبة البنود: علامة «مؤقّت» على سوم السلعة اللي جا من الإنترنت، ومن وين جا (supply_note).
--    العلامة تتنحّى من الشاشة كي الفريق يبدّل في سوم السلعة.
-- 2. في سطور الديفي: نفس العلامة، تتبع السوم من المكتبة، وتتنحّى كي يتبدّل السوم في السطر.
-- 3. الأسوام الستّة اللي جات من الويب يوم 20/11 («non vérifié») تولّي «مؤقّتة» هي زادة:
--    ملاحظتها كانت مخبّية (المصدر يبدا بـ«Bordereau»).
-- ما نكتبو فوق حتّى سوم كتبو الفريق.

alter table work_items
  add column supply_provisional boolean not null default false,
  add column supply_note text check (supply_note is null or length(supply_note) <= 1000);

alter table estimate_items
  add column supply_provisional boolean not null default false;

-- ── الستّة متاع 20/11: نفس المدى اللي تحطّ يومها، والسوم المعتمد فارغ ──
update work_items w
   set supply_provisional = true, supply_note = v.note
  from (values
    ('3.3', 28, 65, 'web 20/11/2026, non vérifié — marbre local 28–65 DT/m2 (chemtoumarbre.com)'),
    ('3.5', 22.9, 70, 'web 20/11/2026, non vérifié — faïence 22,90–70 DT/m2 (sanitech.com.tn, limmobilier.tn)'),
    ('3.10', 22.9, 30.9, 'web 20/11/2026, non vérifié — faïence 22,90–30,90 DT/m2 (sanitech.com.tn)'),
    ('7.1', 350, 1200, 'web 20/11/2026, non vérifié — porte intérieure 350–1 200 DT selon modèle (limmobilier.tn, aissaoui.tn, comaf.tn, saradeco.tn)'),
    ('7.3', 800, 4500, 'web 20/11/2026, non vérifié — porte bois massif 800–1 500, porte blindée 2 200–4 500 DT (limmobilier.tn, comaf.tn, aissaoui.tn)'),
    ('10.2', 18, 48, 'web 20/11/2026, non vérifié — pavé autobloquant ≈ 18 DT/m2 TTC (comaf.tn), dalles 20–48 DT/m2 HT (miyado-deco.tn)')
  ) as v(code, smin, smax, note)
 where w.code = v.code
   and w.supply_rate is null
   and w.supply_min = v.smin and w.supply_max = v.smax;

-- ── أسوام السلعة «مؤقّتة» من الإنترنت (26/11/2026) ──
-- مدى دون أداءات (TTC ÷ 1,19) لكلّ بند: استهلاك البند في الوحدة (ملفّ 20/11) × سوم السلعة
-- (قائمة 20/11 «réf. MAT-…» قبل، ثمّ الإنترنت). كلّ سطر فيه من وين جا.
-- ما لقيناش سوم: 3.4 (ponçage), 5.3 (peinture décorative), 7.2 (façades de placard), 9.2 (grilles de protection) — يقعدو فارغين.
-- ما يتكتبش كان على بند ما عندو حتّى سوم سلعة (لا مدى ولا معتمد). v_new_supply
update work_items w
   set supply_min = v.smin, supply_max = v.smax, supply_provisional = true, supply_note = v.note
  from (values
    ('1.1', 0.5, 1.5, 'web 26/11/2026, non vérifié — tractopelle 0,01–0,03 h/m2. HT = TTC ÷ 1,19. Prix : tractopelle 50 DT/h HT (réf. MAT-00001, vérifié).'),
    ('1.2', 0, 0, 'web 26/11/2026, non vérifié — fouille à la main : pas de fourniture. HT = TTC ÷ 1,19.'),
    ('1.3', 0, 0, 'web 26/11/2026, non vérifié — remblai avec la terre du site ; tout-venant apporté : prix non trouvé. HT = TTC ÷ 1,19.'),
    ('1.4', 80.94, 118.85, 'web 26/11/2026, non vérifié — béton dosé 150 : ciment + granulats, pertes 8 %. HT = TTC ÷ 1,19. Prix : ciment 16,500–17,650 DT le sac de 50 kg (tunisienumerique 10/11/2026) ; sable/gravier 32–50 DT/m3 (réf. MAT-00010) à 60 (limmobilier.tn 2026).'),
    ('1.5', 110.89, 150.88, 'web 26/11/2026, non vérifié — béton dosé 250, pertes 8 %. HT = TTC ÷ 1,19. Prix : ciment 16,500–17,650 DT le sac de 50 kg (tunisienumerique 10/11/2026) ; sable/gravier 32–50 DT/m3 (réf. MAT-00010) à 60 (limmobilier.tn 2026).'),
    ('1.6', 250.98, 468.96, 'web 26/11/2026, non vérifié — béton 350 HRS + acier 40–80 kg/m3 + coffrage 3–8 m2/m3, pertes 7 %. HT = TTC ÷ 1,19. Prix : ciment HRS 16,250 le sac (medina-construction) ; CPA 17,650 (tunisienumerique 11/2026) ; sable/gravier 32–50 DT/m3 (réf. MAT-00010) à 60 (limmobilier.tn 2026) ; acier 2,700 DT/kg (tunisienumerique 11/2026) – 3 050 DT/t (réf. MAT-00012) ; planche 23×100 de 4 m 18,900 (conap.tn) ≈ 47 DT/m2, réemployée 5 à 8 fois.'),
    ('1.7', 16.7, 26.9, 'web 26/11/2026, non vérifié — dallage 10–13 cm dosé 350 + treillis 1,10 m2/m2 ; SANS les pierres du hérisson (prix non trouvé). HT = TTC ÷ 1,19. Prix : ciment 16,500–17,650 DT le sac de 50 kg (tunisienumerique 10/11/2026) ; sable/gravier 32–50 DT/m3 (réf. MAT-00010) à 60 (limmobilier.tn 2026) ; treillis 3,10–3,26 DT/m2 (comaf.tn) ; panneau 7,2 m2 28 DT (tuniscope 11/2026).'),
    ('1.8', 424.75, 695.1, 'web 26/11/2026, non vérifié — béton 350 + acier 100–150 kg/m3 + coffrage 8–12 m2/m3, pertes 7 %. HT = TTC ÷ 1,19. Prix : ciment 16,500–17,650 DT le sac de 50 kg (tunisienumerique 10/11/2026) ; sable/gravier 32–50 DT/m3 (réf. MAT-00010) à 60 (limmobilier.tn 2026) ; acier 2,700 DT/kg (tunisienumerique 11/2026) – 3 050 DT/t (réf. MAT-00012) ; planche 23×100 de 4 m 18,900 (conap.tn) ≈ 47 DT/m2, réemployée 5 à 8 fois.'),
    ('1.9', 47.23, 69.97, 'web 26/11/2026, non vérifié — 8–8,5 hourdis + 2,4–2,6 ml de poutrelles + dalle de compression + treillis + chapeaux (entraxe à confirmer). HT = TTC ÷ 1,19. Prix : hourdis 16 1,400–1,450 (tunisienumerique, tuniscope 11/2026) ; poutrelle 2–6 m ≈ 10–14 DT/ml (comptoir-gep.tn 08/2025) ; ciment 16,500–17,650 DT le sac de 50 kg (tunisienumerique 10/11/2026) ; sable/gravier 32–50 DT/m3 (réf. MAT-00010) à 60 (limmobilier.tn 2026) ; treillis 3,10–3,26 DT/m2 (comaf.tn) ; panneau 7,2 m2 28 DT (tuniscope 11/2026) ; acier 2,700 DT/kg (tunisienumerique 11/2026) – 3 050 DT/t (réf. MAT-00012).'),
    ('1.10', 69.15, 104.41, 'web 26/11/2026, non vérifié — dalle 15–20 cm dosée 350 + acier 18–22 kg/m2 + coffrage. HT = TTC ÷ 1,19. Prix : ciment 16,500–17,650 DT le sac de 50 kg (tunisienumerique 10/11/2026) ; sable/gravier 32–50 DT/m3 (réf. MAT-00010) à 60 (limmobilier.tn 2026) ; acier 2,700 DT/kg (tunisienumerique 11/2026) – 3 050 DT/t (réf. MAT-00012) ; planche 23×100 de 4 m 18,900 (conap.tn) ≈ 47 DT/m2, réemployée 5 à 8 fois.'),
    ('1.11', 30.48, 33.86, 'web 26/11/2026, non vérifié — 17 briques 12 trous + 17 briques 8 trous + mortier 0,025 m3 par m2. HT = TTC ÷ 1,19. Prix : brique 12 trous 0,930–1,000 (tunisienumerique, tuniscope 11/2026) ; brique 8 trous 0,820–0,860 (tunisienumerique, tuniscope 11/2026) ; ciment 16,500–17,650 DT le sac de 50 kg (tunisienumerique 10/11/2026) ; sable/gravier 32–50 DT/m3 (réf. MAT-00010) à 60 (limmobilier.tn 2026).'),
    ('1.12', 14.13, 15.29, 'web 26/11/2026, non vérifié — 17 briques 8 trous + mortier 0,010 m3 par m2. HT = TTC ÷ 1,19. Prix : brique 8 trous 0,820–0,860 (tunisienumerique, tuniscope 11/2026) ; ciment 16,500–17,650 DT le sac de 50 kg (tunisienumerique 10/11/2026) ; sable/gravier 32–50 DT/m3 (réf. MAT-00010) à 60 (limmobilier.tn 2026).'),
    ('1.13', 14.59, 19.38, 'web 26/11/2026, non vérifié — acrotère 0,60 m : briques + mortier + chaperon béton + enduit deux faces. HT = TTC ÷ 1,19. Prix : brique 8 trous 0,820–0,860 (tunisienumerique, tuniscope 11/2026) ; ciment 16,500–17,650 DT le sac de 50 kg (tunisienumerique 10/11/2026) ; sable/gravier 32–50 DT/m3 (réf. MAT-00010) à 60 (limmobilier.tn 2026) ; chaux 10,500–12,800 le sac de 20–25 kg (réf. MAT-00009).'),
    ('2.1', 3.99, 5.38, 'web 26/11/2026, non vérifié — 6,5 kg ciment + 2,4 kg chaux + 0,025 m3 sable par m2, pertes 20 %. HT = TTC ÷ 1,19. Prix : ciment 16,500–17,650 DT le sac de 50 kg (tunisienumerique 10/11/2026) ; chaux 10,500–12,800 le sac de 20–25 kg (réf. MAT-00009) ; sable/gravier 32–50 DT/m3 (réf. MAT-00010) à 60 (limmobilier.tn 2026).'),
    ('2.2', 4.91, 6.67, 'web 26/11/2026, non vérifié — 7,25 kg ciment + 4 kg chaux + 0,025 m3 sable par m2, pertes 20 %. HT = TTC ÷ 1,19. Prix : ciment 16,500–17,650 DT le sac de 50 kg (tunisienumerique 10/11/2026) ; chaux 10,500–12,800 le sac de 20–25 kg (réf. MAT-00009) ; sable/gravier 32–50 DT/m3 (réf. MAT-00010) à 60 (limmobilier.tn 2026).'),
    ('2.3', 4.85, 9.53, 'web 26/11/2026, non vérifié — staff coulé : 25–30 kg de plâtre par m2, hors filasse. HT = TTC ÷ 1,19. Prix : plâtre Unistaff 40 kg 8,850 (benzahra.tn) – Knauf MP2 30 kg 10,900 (conap.tn).'),
    ('2.4', 1.63, 4.99, 'web 26/11/2026, non vérifié — corniche ou gorge : 8–15 kg de plâtre par ml (estimation), hors filasse. HT = TTC ÷ 1,19. Prix : plâtre Unistaff 40 kg 8,850 (benzahra.tn) – Knauf MP2 30 kg 10,900 (conap.tn).'),
    ('2.5', 12.11, 12.95, 'web 26/11/2026, non vérifié — plaque 1,05 m2 + fourrure 1,9 ml ; hors suspentes, vis et bandes (prix non trouvés). HT = TTC ÷ 1,19. Prix : BA13 Knauf 3,6 m2 29,000 (conap.tn) – 32,259 (comaf.tn) ; fourrure F47 Knauf 3 m 8,300 (conap.tn).'),
    ('3.1', 3.33, 5.25, 'web 26/11/2026, non vérifié — sable 4 cm + mortier 2 cm. HT = TTC ÷ 1,19. Prix : sable/gravier 32–50 DT/m3 (réf. MAT-00010) à 60 (limmobilier.tn 2026) ; ciment 16,500–17,650 DT le sac de 50 kg (tunisienumerique 10/11/2026).'),
    ('3.2', 30.19, 59.26, 'web 26/11/2026, non vérifié — carreaux 1,05 m2 + colle 3,5–7 kg + joint ; remplacé par le choix du client. HT = TTC ÷ 1,19. Prix : grès cérame 32–58 DT/m2 (réf. MAT-00025) ; colle 25 kg 11,875 (Ecofix) – 28,762 (Ceramix 200W) (comaf.tn) ; joint Fassafill 4,168–4,736 DT/kg (comaf.tn).'),
    ('3.6', 2.6, 4.58, 'web 26/11/2026, non vérifié — plinthe 1,05 ml + mortier. HT = TTC ÷ 1,19. Prix : plinthe découpée dans le carrelage : 0,08 m2/ml × 32–58 DT/m2 (réf. MAT-00025) ; ciment 16,500–17,650 DT le sac de 50 kg (tunisienumerique 10/11/2026) ; sable/gravier 32–50 DT/m3 (réf. MAT-00010) à 60 (limmobilier.tn 2026).'),
    ('3.7', 28.18, 54.13, 'web 26/11/2026, non vérifié — marche 3 cm + contremarche 2 cm ≈ 0,45–0,50 m2 par ml + mortier. HT = TTC ÷ 1,19. Prix : marbre pour marches 65–115 DT/m2 (réf. MAT-00028) ; ciment 16,500–17,650 DT le sac de 50 kg (tunisienumerique 10/11/2026) ; sable/gravier 32–50 DT/m3 (réf. MAT-00010) à 60 (limmobilier.tn 2026).'),
    ('3.8', 5.53, 15.19, 'web 26/11/2026, non vérifié — seuil de 20–25 cm ≈ 0,20–0,25 m2 par ml + mortier. HT = TTC ÷ 1,19. Prix : marbre local 28–65 DT/m2 (chemtoumarbre.com 03/2025) ; ciment 16,500–17,650 DT le sac de 50 kg (tunisienumerique 10/11/2026) ; sable/gravier 32–50 DT/m3 (réf. MAT-00010) à 60 (limmobilier.tn 2026).'),
    ('3.9', 6.77, 18.06, 'web 26/11/2026, non vérifié — appui de 25–30 cm ≈ 0,25–0,30 m2 par ml + mortier. HT = TTC ÷ 1,19. Prix : marbre local 28–65 DT/m2 (chemtoumarbre.com 03/2025) ; ciment 16,500–17,650 DT le sac de 50 kg (tunisienumerique 10/11/2026) ; sable/gravier 32–50 DT/m3 (réf. MAT-00010) à 60 (limmobilier.tn 2026).'),
    ('4.1', 8.42, 17.29, 'web 26/11/2026, non vérifié — béton maigre 200–250 kg sur 6–10 cm + chape de lissage 2 cm. HT = TTC ÷ 1,19. Prix : ciment 16,500–17,650 DT le sac de 50 kg (tunisienumerique 10/11/2026) ; sable/gravier 32–50 DT/m3 (réf. MAT-00010) à 60 (limmobilier.tn 2026).'),
    ('4.2', 37.13, 45.52, 'web 26/11/2026, non vérifié — 1re couche + 2e couche autoprotégée (1,10 m2 chacune) + primaire 0,30 kg/m2. HT = TTC ÷ 1,19. Prix : Derbigum EP2 149 – NVR4 185 DT le rouleau de 10 m2 (sqes.tn, à vérifier) ; Derbigum EP4 alu 239 – SP4 290 DT le rouleau de 10 m2 (sqes.tn, à vérifier) ; Derbicote 18 kg 90 / 5 kg 32 (benzahra.tn).'),
    ('4.3', 5.55, 16.11, 'web 26/11/2026, non vérifié — résine 1,20–1,35 kg/m2 (deux couches). HT = TTC ÷ 1,19. Prix : étanchéité liquide 5,50–8,75 DT/kg (réf. MAT-00020) à Etalastic V 20 kg 283,696 (comaf.tn).'),
    ('5.1', 2.12, 3.5, 'web 26/11/2026, non vérifié — peinture 0,20 L (0,28 kg) + enduit de lissage 0,67–1 kg + impression 0,10 L par m2. HT = TTC ÷ 1,19. Prix : Vinylastral mat 40 kg 99 – 10 kg 37 (spacenet.tn) ; enduit Toufait 25 kg 37 – Astralatex 25 kg 55 (spacenet.tn) ; Astralatex Prim 18 L 129 / 4 L 29 (spacenet.tn).'),
    ('5.2', 1.37, 2.24, 'web 26/11/2026, non vérifié — peinture 0,20 L (0,28 kg) + impression 0,10–0,20 L par m2. HT = TTC ÷ 1,19. Prix : Astralatex mat int./ext. 40 kg 120 – 23 kg 88,90 (spacenet.tn) ; Astralatex Prim 18 L 129 / 4 L 29 (spacenet.tn).'),
    ('6.1', 21.43, 45.16, 'web 26/11/2026, non vérifié — 10–15 m de fil + 10–15 m de gaine + appareillage + boîte par point. HT = TTC ÷ 1,19. Prix : fil 1,5 mm2 79,50 – 2,5 mm2 souple 143,50 le rouleau de 100 m (bricola.tn) ; tube Stiplast Ø11 107,40 le rouleau de 100 m (bricola.tn) ; mécanisme 2,40–5,90 + plaque 1,80–2,65 + monture 0,68–2,50 (bricola.tn) ; boîte d’encastrement 0,72–2,50 (bricola.tn).'),
    ('6.2', 220.34, 451.01, 'web 26/11/2026, non vérifié — coffret + 8–12 disjoncteurs + différentiel 30 mA. HT = TTC ÷ 1,19. Prix : coffret 24 modules 40,50 (Somef) – 157,90 (Hager) (bricola.tn) ; disjoncteur 17,10–18,50 (bricola.tn) ; différentiel 30 mA 84,90–156,80 (bricola.tn).'),
    ('6.3', 24.18, 84.26, 'web 26/11/2026, non vérifié — tube 6–10 ml + PVC 2–4 ml par point, hors raccords. HT = TTC ÷ 1,19. Prix : tube 2,40–4,20 DT/ml (réf. MAT-00029) ; multicouche 5,75/m (bricola.tn) ; PVC 6,50–9,50 DT/ml (réf. MAT-00030) ; Ø110 4 m 30,122 (comaf.tn).'),
    ('6.4', 152.52, 567.9, 'web 26/11/2026, non vérifié — par équipement : du receveur au WC suspendu. HT = TTC ÷ 1,19. Prix : receveur 181,54 (comaf.tn) … WC suspendu 675,80 (sanitech.com.tn) ; lavabo 198–358, chauffe-eau 359–455 (bricola.tn).'),
    ('8.1', 342.86, 983.19, 'web 26/11/2026, non vérifié — fenêtre ≈ 1,2–1,5 m2 × aluminium au m2. HT = TTC ÷ 1,19. Prix : menuiserie aluminium 340–780 DT/m2 (réf. MAT-00040).'),
    ('8.2', 1142.86, 3605.04, 'web 26/11/2026, non vérifié — baie ≈ 4–5,5 m2 × aluminium au m2. HT = TTC ÷ 1,19. Prix : menuiserie aluminium 340–780 DT/m2 (réf. MAT-00040).'),
    ('9.1', 126.05, 210.08, 'web 26/11/2026, non vérifié — fourni-posé (la bibliothèque n’a pas de main-d’œuvre pour ce poste). HT = TTC ÷ 1,19. Prix : garde-corps fer forgé standard 150–250 DT/ml fourni-posé (protunisie.com, source faible).'),
    ('9.3', 1008.4, 2521.01, 'web 26/11/2026, non vérifié — portail métallique par unité. HT = TTC ÷ 1,19. Prix : portail métallique à partir de 1 200 (maison216.tn) – 3 000 (protunisie.com, source faible).'),
    ('10.1', 88.25, 128.93, 'web 26/11/2026, non vérifié — mur de 2 m : briques 12 trous + mortier + semelle et poteaux béton + acier + enduit deux faces. HT = TTC ÷ 1,19. Prix : brique 12 trous 0,930–1,000 (tunisienumerique, tuniscope 11/2026) ; ciment 16,500–17,650 DT le sac de 50 kg (tunisienumerique 10/11/2026) ; sable/gravier 32–50 DT/m3 (réf. MAT-00010) à 60 (limmobilier.tn 2026) ; acier 2,700 DT/kg (tunisienumerique 11/2026) – 3 050 DT/t (réf. MAT-00012) ; chaux 10,500–12,800 le sac de 20–25 kg (réf. MAT-00009).')
  ) as v(code, smin, smax, note)
 where w.code = v.code
   and w.supply_min is null and w.supply_max is null and w.supply_rate is null;

-- ── إصدار جديد من الديفي: ينسخ العلامة زادة (نفس الدالّة متاع 20261211090000، زائد العمود) ──
create or replace function new_estimate_version(p_from uuid, p_actor uuid) returns uuid
language plpgsql as $$
declare
  src estimate_versions;
  v_new uuid;
  v_item uuid;
  r estimate_items;
begin
  select * into src from estimate_versions where id = p_from for update;
  if not found then
    raise exception 'version not found';
  end if;
  if exists (
    select 1 from estimate_versions
    where estimate_id = src.estimate_id and status in ('draft', 'in_preparation', 'pending_validation')
  ) then
    raise exception 'an open version already exists';
  end if;

  insert into estimate_versions (
    estimate_id, version_no, status, tax_mode, vat_rate, indirect_rate, reserve_rate, margin_rate, choice_margin_rate, notes, created_by
  ) values (
    src.estimate_id,
    (select max(version_no) + 1 from estimate_versions where estimate_id = src.estimate_id),
    'in_preparation', src.tax_mode, src.vat_rate, src.indirect_rate, src.reserve_rate, src.margin_rate, src.choice_margin_rate, src.notes, p_actor
  ) returning id into v_new;

  for r in select * from estimate_items where version_id = p_from order by sort, created_at loop
    insert into estimate_items (
      version_id, work_category_id, sort, designation, labor_category_id, labor_unit, labor_quantity, labor_rate, supply_rate, supply_provisional,
      equipment_rate_id, equipment_label, equipment_quantity, equipment_rate, transport_cost, note
    ) values (
      v_new, r.work_category_id, r.sort, r.designation, r.labor_category_id, r.labor_unit, r.labor_quantity, r.labor_rate, r.supply_rate, r.supply_provisional,
      r.equipment_rate_id, r.equipment_label, r.equipment_quantity, r.equipment_rate, r.transport_cost, r.note
    ) returning id into v_item;

    insert into estimate_item_materials (
      item_id, material_id, label, article_id, unit_code, quantity, waste_rate, unit_price, price_origin, price_ref_id, sort
    )
    select v_item, m.material_id, m.label, m.article_id, m.unit_code, m.quantity, m.waste_rate, m.unit_price, m.price_origin, m.price_ref_id, m.sort
    from estimate_item_materials m where m.item_id = r.id;
  end loop;

  return v_new;
end $$;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
