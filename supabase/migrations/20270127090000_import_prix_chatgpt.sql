-- أسوام ملفّ ChatGPT في الكاتالوج (26/11/2026) — سيف: «إيه نزّلو وابدا» ثمّ «سجل وانشر، 8 ساعات باهي».
--
-- الملفّ «AL LABINA Prix Materiaux Tunisie 2026-11-26» (ورقة «Références et sources»، 124 سطر). الملخّص اللي شافو
-- قبل الإدخال: import-prix-chatgpt-recap.xlsx. القواعد:
-- • المرجع المفصّل يتزاد تحت عائلتو كان ما كانش (رمز العائلة + اللاحقة متاع الملفّ).
-- • السوم «استرشادي» (set_indicative_price) بمصدرو ورابطو في الملاحظة؛ بوحدة البيع، والعبوة في بطاقة السوم
--   ومعامل تحويل للمرجع (مثلاً علبة = 200 قطعة).
-- • «على عرض» و«سعر غير مكتمل»: المرجع بلا سوم («السوم ناقص»).
-- • HT/TTC موش مذكور: TTC ومكتوب «à confirmer». زوز أسوام لنفس المرجع: مدى، والديفي ياخو الوسط.
-- • السوم اللي كان في الكاتالوج ما يتبدّلش؛ والمرجع اللي عندو سوم من قبل ما يتمسّش.
-- • البوكلين والتراكس: السوم بالنهار، والمرجع بالساعة ← «1 يوم = 8 ساعات» (كلمتو).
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

  for r in
    select * from (values
    (48, 'TOPO', 'Levé topographique d’une petite parcelle', 'FORFAIT', null, null, 650.0, 300.0, 1000.0, 'TTC', 'ChatGPT 26/11/2026 (فورشة تقديرية) | HT/TTC non précisé par la source — à confirmer | Trouver.tn – صفاقس : 300–1000 DT / مهمّة — دليل خدمات، حسب المساحة والتضاريس؛ المصاريف الإدارية منفصلة. — افتح المصدر'),
    (48, 'BORNAGE', 'Bornage ou délimitation avec plan', 'FORFAIT', null, null, 1250.0, 500.0, 2000.0, 'TTC', 'ChatGPT 26/11/2026 (فورشة تقديرية) | HT/TTC non précisé par la source — à confirmer | Trouver.tn – صفاقس : 500–2000 DT / مهمّة — دليل خدمات؛ ما يتخلطش مع معلوم نسخة البلان ولا إعادة الحدود لدى OTC. — افتح المصدر'),
    (49, 'CAMION', 'Camion 3,5–7 t avec chauffeur، رحلة داخل الجهة', 'U', null, null, 140.0, 80.0, 200.0, 'TTC', 'ChatGPT 26/11/2026 (فورشة تقديرية) | HT/TTC non précisé par la source — à confirmer | Trouver.tn – صفاقس : 80–200 DT / رحلة — ثبّت الحمولة الصافية والتحميل والانتظار. — افتح المصدر'),
    (49, 'BENNE-GRAVATS', 'Camion benne لإجلاء الردم', 'U', null, null, 200.0, 100.0, 300.0, 'TTC', 'ChatGPT 26/11/2026 (فورشة تقديرية) | HT/TTC non précisé par la source — à confirmer | Trouver.tn – صفاقس : 100–300 DT / رحلة — مرجع مقارن لإجلاء الردم فقط، موش شحن مواد جديدة. — افتح المصدر'),
    (50, 'ASSIST-RECEP', 'Assistance externe à la réception', 'FORFAIT', null, null, null, null, null, null, 'Sans prix : على عرض'),
    (51, 'PIQUET', 'Piquet acier cuivré 1,5 m + cosse، Bricola', 'U', null, null, 17.8, 17.8, 17.8, 'TTC', 'ChatGPT 26/11/2026 (بديل منشور) | HT/TTC non précisé par la source — à confirmer | Bricola : 17.8 DT / قطعة — هذا فولاذ مكسوّ بالنحاس؛ إذا المطلوب نحاس صلب خذ عرض مطابق. الصفحة تبيّن Rupture. — افتح المصدر'),
    (51, 'PIQUET-CUIVRE', 'Piquet cuivré، خيار 1 م أو 1,5 م', 'U', null, null, 29.154, 25.5, 32.807, 'TTC', 'ChatGPT 26/11/2026 (فورشة منتج) | Electroquip : 25.5–32.807 DT / قطعة — السوم مربوط بالطول؛ ثبّت التفصيل بالقطعة قبل الاعتماد. — افتح المصدر'),
    (51, 'CABLE', 'Cuivre nu recuit 25 mm²، Chakira Cable', 'ML', null, null, 15.367, 15.367, 15.367, 'HT', 'ChatGPT 26/11/2026 (تعريفة قديمة) | CCME / Chakira Cable : 15367 DT / كم — تعريفة 30/10/2024؛ القيمة المحوّلة 15,367 د.ت HT/م. موش سوم محيّن. — افتح المصدر'),
    (51, 'REGARD', 'Regard de terre plastique 40 × 40 سم', 'U', null, null, 35.8, 35.6, 36.0, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | HT/TTC non précisé par la source — à confirmer | Electroquip : 35.6 DT / قطعة — صندوق فقط، دون الوتد والتركيب. — افتح المصدر | Celectronix : 36 DT / قطعة — مرجع مقارنة لنفس المقاس، ثبّت الأداءات. — افتح المصدر'),
    (52, 'CHEV', 'AKIFIX، cheville à frapper + vis 6 × 38 مم', 'LOT', 200.0, 'U', 31.9, 31.9, 31.9, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | CONAP : 31.9 DT / علبة 200 — ثبّت نوع الحائط والاستعمال. البيع بالعلبة. — افتح المصدر'),
    (52, 'CHEV-NYLON', 'Knauf، cheville nylon + vis 6 × 33 مم', 'LOT', 100.0, 'U', 15.9, 15.9, 15.9, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | CONAP : 15.9 DT / علبة 100 — مرجع آخر لتثبيت في الألواح؛ ما يتعوّضوش آليًا. — افتح المصدر'),
    (52, 'CHIM', 'Somafix S700 polyester، 300 مل', 'U', null, null, 26.9, 26.9, 26.9, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | Brico Direct : 26.9 DT / خرطوشة — الخرطوشة وحدها؛ ثبّت الراتنج حسب الاستعمال. — افتح المصدر'),
    (52, 'CHIM-SIKA', 'Sika AnchorFix، 300 مل', 'U', null, null, 59.0, 59.0, 59.0, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | HT/TTC non précisé par la source — à confirmer | Big Depot : 59 DT / خرطوشة — ثبّت طراز AnchorFix والأداءات والستوك. — افتح المصدر'),
    (52, 'TIGE', 'Tige filetée galvanisée M10 × 1 م', 'U', 1.0, 'ML', 3.4, 3.4, 3.4, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | HT/TTC non précisé par la source — à confirmer | Bricola : 3.4 DT / قطعة 1 م — مجلفن؛ لا يشمل صواميل أو rondelles ما لم ينصّ العرض. — افتح المصدر'),
    (52, 'GOUJON-ALT', 'Cheville charge lourde TECF 10 × 80 مم', 'U', null, null, 1.7, 1.7, 1.7, 'TTC', 'ChatGPT 26/11/2026 (بديل منشور) | HT/TTC non précisé par la source — à confirmer | Bricola : 1.7 DT / قطعة — بديل مقارنة بالمقاس المحدّد؛ يلزم تثبيت توافقه مع المواصفة. — افتح المصدر'),
    (24, 'FOURRURE', 'Fourrure F47 Profilmetallo 3 م', 'U', 3.0, 'ML', 6.5, 6.5, 6.5, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | CONAP : 6.5 DT / قضيب 3 م — افتح المصدر'),
    (24, 'RAIL', 'Rail R48 Profilmetallo 3 م', 'U', 3.0, 'ML', 7.2, 7.2, 7.2, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | CONAP : 7.2 DT / قضيب 3 م — افتح المصدر'),
    (24, 'MONTANT', 'Montant 70 Profilmetallo 3 م', 'U', 3.0, 'ML', 10.3, 10.3, 10.3, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | CONAP : 10.3 DT / قضيب 3 م — ما يعوّضش montant 48 في نظام يتطلّب مقاس آخر. — افتح المصدر'),
    (24, 'CORNIERE', 'Cornière galvanisée Profilmetallo 3 م', 'U', 3.0, 'ML', 4.05, 4.05, 4.05, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | CONAP : 4.05 DT / قضيب 3 م — افتح المصدر'),
    (24, 'VIS', 'Vis autoperceuse 25 × 3,5 مم', 'LOT', 1000.0, 'U', 57.9, 57.9, 57.9, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | CONAP : 57.9 DT / علبة 1000 — افتح المصدر'),
    (24, 'BANDE', 'Bande à joint papier Knauf 150 م', 'ROULEAU', 150.0, 'ML', 21.9, 21.9, 21.9, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | CONAP : 21.9 DT / رولو 150 م — افتح المصدر'),
    (25, 'GRES-MARFIL', 'Somocer Marfil beige clair 60 × 60 سم', 'M2', null, null, 52.817, 52.817, 52.817, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | COMAF : 52.817 DT / م² — Promo حسب السعر بالم²؛ ثبّت الكرتونة والستوك. — افتح المصدر'),
    (25, 'GRES-AVENUE', 'Somocer Avenue grège 60 × 60 سم', 'M2', null, null, 51.446, 51.446, 51.446, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | COMAF : 51.446 DT / م² — Promo؛ التبليط واللصاق موش داخلين. — افتح المصدر'),
    (25, 'PARQUET', 'Egger EPL047 stratifié 8 مم CL32 AQUA', 'LOT', 1.993, 'M2', 96.195, 96.195, 96.195, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | COMAF : 96.195 DT / باكو 1,993 م² — Promo؛ stratifié موش باركي خشب massif. — افتح المصدر'),
    (26, 'FAIENCE', 'Somocer Cimento Ivoire 25 × 40 سم', 'M2', null, null, 22.9, 22.9, 22.9, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | HT/TTC non précisé par la source — à confirmer | Sanitech : 22.9 DT / م² — سعر عرض بالمتر المربّع. — افتح المصدر'),
    (26, 'FAIENCE-KORTOBA', 'Somocer Kortoba beige foncé 25 × 60 سم', 'M2', null, null, 23.353, 23.353, 23.353, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | COMAF : 23.353 DT / م² — Promo. — افتح المصدر'),
    (26, 'SAGON', 'Somocer Sagon M1 Gris effet mosaïque 25 × 60 سم', 'M2', null, null, 27.408, 27.408, 27.408, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | COMAF : 27.408 DT / م² — فايونس effet mosaïque؛ موش موزاييك دوش. — افتح المصدر'),
    (27, 'JOINT', 'FASSAFILL SMALL Anthracite، 5 كغ', 'SAC', 5.0, 'KG', 20.839, 20.839, 20.839, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | COMAF : 20.839 DT / كيس 5 كغ — Promo؛ joint 0–5 مم حسب fiche. — افتح المصدر'),
    (28, 'MARBRE-LOCAL', 'Marbre de Chemtou، توريد فقط', 'M2', null, null, 50.0, 35.0, 65.0, 'TTC', 'ChatGPT 26/11/2026 (فورشة تقديرية) | HT/TTC non précisé par la source — à confirmer | Chemtou Marbre : 35–65 DT / م² — دليل 2025؛ يلزم تثبيت السّماكة والقصّ والنقل لصفاقس. — افتح المصدر'),
    (28, 'POSE-MARCHE', 'تركيب marche + contremarche فقط', 'U', null, null, 24.0, 18.0, 30.0, 'TTC', 'ChatGPT 26/11/2026 (فورشة تقديرية) | HT/TTC non précisé par la source — à confirmer | Chemtou Marbre : 18–30 DT / درجة — يد عاملة تقديرية منشورة 2025؛ لا تشمل توريد الرخام. — افتح المصدر'),
    (28, 'POSE-CUISINE', 'تركيب Plan de travail cuisine مع découpe évier', 'ML', null, null, 160.0, 120.0, 200.0, 'TTC', 'ChatGPT 26/11/2026 (فورشة تقديرية) | HT/TTC non précisé par la source — à confirmer | Chemtou Marbre : 120–200 DT / م ط — مصدر 2025 يضع البند في جدول تكلفة التركيب؛ لا تستعمله كسعر توريد غرانيت أو كوارتز. — افتح المصدر'),
    (29, 'COLLECTEUR', 'Collecteur multicouche 20/27، 2 sorties، réf. 2061', 'U', null, null, 47.5, 47.5, 47.5, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | HT/TTC non précisé par la source — à confirmer | Ben Zahra : 47.5 DT / قطعة — الرقم من جدول المقاسات؛ ثبّت وضع الأداءات. — افتح المصدر'),
    (29, 'PPR20', 'STPC PPRTEC SDR7.4 fibre Ø20', 'U', null, null, null, null, null, null, 'Sans prix : سعر غير مكتمل'),
    (29, 'PPR25', 'STPC PPRTEC SDR7.4 fibre Ø25', 'U', null, null, null, null, null, null, 'Sans prix : سعر غير مكتمل'),
    (29, 'MULTI', 'IPALPEX Multicouche 16/20/26/32 مم', 'U', null, null, null, null, null, null, 'Sans prix : سعر غير مكتمل'),
    (30, 'PVC40', 'PVC Ø40 × 3 مم، PC0035', 'U', 4.0, 'ML', 13.0, 13.0, 13.0, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | HT/TTC non précisé par la source — à confirmer | Ben Zahra : 13 DT / قضيب 4 م — جدول المقاسات؛ ثبّت الأداءات للمرجع. — افتح المصدر'),
    (30, 'PVC50', 'PVC Ø50 × 3 مم، PC0014', 'U', 4.0, 'ML', 17.0, 17.0, 17.0, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | HT/TTC non précisé par la source — à confirmer | Ben Zahra : 17 DT / قضيب 4 م — افتح المصدر'),
    (30, 'PVC75', 'PVC Ø75 × 3 مم، PC0018', 'U', 4.0, 'ML', 24.0, 24.0, 24.0, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | HT/TTC non précisé par la source — à confirmer | Ben Zahra : 24 DT / قضيب 4 م — افتح المصدر'),
    (30, 'PVC100', 'PVC Ø100 × 3 مم، PC0034', 'U', 4.0, 'ML', 28.0, 28.0, 28.0, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | HT/TTC non précisé par la source — à confirmer | Ben Zahra : 28 DT / قضيب 4 م — افتح المصدر'),
    (30, 'PVC125', 'PVC Ø125 × 3 مم، PC0033', 'U', 4.0, 'ML', 44.0, 44.0, 44.0, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | HT/TTC non précisé par la source — à confirmer | Ben Zahra : 44 DT / قضيب 4 م — افتح المصدر'),
    (30, 'PVC160', 'PVC Ø160 × 3 مم، PC0030', 'U', 4.0, 'ML', 48.0, 48.0, 48.0, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | HT/TTC non précisé par la source — à confirmer | Ben Zahra : 48 DT / قضيب 4 م — افتح المصدر'),
    (30, 'SIPHON', 'Siphon de sol plastique blanc، حسب الشكل', 'U', null, null, 21.0, 12.0, 30.0, 'TTC', 'ChatGPT 26/11/2026 (فورشة منتج) | Brico Bouhlel : 12–30 DT / قطعة — حسب المتغيّر؛ ثبّت القطر والشكل والسعر الحالي. — افتح المصدر'),
    (1, 'TRAX', 'Engin de terrassement، صنف مقارن للتراكس', 'JOUR', null, null, 650.0, 400.0, 900.0, 'TTC', 'ChatGPT 26/11/2026 (فورشة مقارِنة) | HT/TTC non précisé par la source — à confirmer | Trouver.tn – صفاقس الغربية : 400–900 DT / نهار — دليل للفئة؛ موش سعر تراكس معيّن. ما يتحوّلش للساعة بلا عدد الساعات والفورفي. — افتح المصدر'),
    (31, 'WC-POSER', 'Sanimed Azur blanc، cuvette sortie arrière', 'U', null, null, 149.0, 149.0, 149.0, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | HT/TTC non précisé par la source — à confirmer | Sanitech : 149 DT / قطعة — الكرسي وحده؛ الخزّان والإكسسوارات منفصلة حسب الباك. — افتح المصدر'),
    (31, 'WC-SUSP', 'Sanimed Azur suspendue، cuvette seule', 'U', null, null, 239.0, 239.0, 239.0, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | HT/TTC non précisé par la source — à confirmer | Sanitech : 239 DT / قطعة — دون bâti-support. — افتح المصدر'),
    (31, 'BATI', 'Geberit PACK-ALPHA50، bâti-support + réservoir + plaque', 'U', null, null, 803.289, 803.289, 803.289, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | EDIFIS Sud : 803.289 DT / باك — Promo؛ التوفّر يتثبّت، دون cuvette. — افتح المصدر'),
    (31, 'LAVABO', 'Lavabo Sanimed Olympia Blanc', 'U', null, null, 169.0, 169.0, 169.0, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | HT/TTC non précisé par la source — à confirmer | Sanitech : 169 DT / قطعة — لافابو وحده؛ العمود/الحنفية منفصلين. — افتح المصدر'),
    (31, 'VASQUE', 'Vasque à poser Sanimed Iceberg Blanc', 'U', null, null, 109.0, 109.0, 109.0, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | HT/TTC non précisé par la source — à confirmer | Sanitech : 109 DT / قطعة — افتح المصدر'),
    (31, 'MEUBLE', 'Meuble Bella 60 سم + vasque + miroir', 'U', null, null, 599.0, 599.0, 599.0, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | HT/TTC non précisé par la source — à confirmer | Sanitech : 599 DT / باك — عرض ترويجي على المجموعة المحدّدة. — افتح المصدر'),
    (32, 'RECEVEUR', 'Sanindusa Moraira 80 × 80 سم', 'U', null, null, 180.0, 180.0, 180.0, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | Ben Zahra : 180 DT / قطعة — الروسوفوار وحده؛ ثبّت vidage والباروا والتركيب. — افتح المصدر'),
    (32, 'MITIGEUR', 'Mitigeur de douche SOPAL Nabeul', 'U', null, null, 350.663, 350.663, 350.663, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | COMAF : 350.663 DT / قطعة — Promo، مرجع لميتيجور مستقلّ. — افتح المصدر'),
    (32, 'COLONNE', 'Colonne de douche DUXXA Norma chrome', 'U', null, null, 169.0, 169.0, 169.0, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | HT/TTC non précisé par la source — à confirmer | Sanitech : 169 DT / قطعة — سعر ظاهر على بطاقة المنتج المرتبطة. — افتح المصدر'),
    (32, 'EVIER', 'Évier Sanimed Iceberg Blanc 120 × 60 سم', 'U', null, null, 349.0, 349.0, 349.0, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | HT/TTC non précisé par la source — à confirmer | Sanitech : 349 DT / قطعة — افتح المصدر'),
    (33, 'BOITE-4M', 'Boîte d’encastrement SOMEF 4 modules', 'U', null, null, 1.55, 1.55, 1.55, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | HT/TTC non précisé par la source — à confirmer | Bohouse : 1.55 DT / قطعة — 4 modules، موش 4 أمتار. — افتح المصدر'),
    (33, 'BOITE-RONDE', 'Boîte d’encastrement ronde bleue STIEL réf. 500', 'U', null, null, 0.25, 0.25, 0.25, 'HT', 'ChatGPT 26/11/2026 (تعريفة قديمة) | CCME / STIEL : 0.25 DT / قطعة — تعريفة 2024؛ للإستئناس فقط. — افتح المصدر'),
    (33, 'GAINE-50', 'Tube gorgé rouge Ø50 مم، GORGE50', 'U', null, null, null, null, null, null, 'Sans prix : سعر غير مكتمل'),
    (34, 'FIL-25', 'Fil rigide 2,5 mm² H07V-U Super Câble', 'ROULEAU', 100.0, 'ML', 123.1, 123.1, 123.1, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | Electroquip : 123.1 DT / رولو 100 م — افتح المصدر'),
    (34, 'FIL-4', 'Fil souple Chakira 1 × 4 mm²', 'ROULEAU', 100.0, 'ML', 253.8, 253.8, 253.8, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | Electroquip : 253.8 DT / رولو 100 م — منتج 4 مم²، حتى لو الصورة المقترحة توري مرجع مختلف. — افتح المصدر'),
    (34, 'FIL-15', 'Fil rigide 1,5 mm²، 100 م', 'ROULEAU', 100.0, 'ML', 69.5, 69.5, 69.5, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | HT/TTC non précisé par la source — à confirmer | BTMT Electric : 69.5 DT / رولو 100 م — اختار اللون والمرجع قبل الشراء. — افتح المصدر'),
    (34, 'FIL-6', 'Fil souple H07VK 6 mm² noir، 100 م', 'ROULEAU', 100.0, 'ML', 336.5, 336.5, 336.5, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور – نفد) | HT/TTC non précisé par la source — à confirmer | Bricola : 336.5 DT / رولو 100 م — Rupture؛ للمقارنة فقط. — افتح المصدر'),
    (35, 'COFFRET12', 'Coffret apparent Horoz، 12 modules', 'U', null, null, 33.5, 33.5, 33.5, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | Electroquip : 33.5 DT / قطعة — فارغ من القواطع. — افتح المصدر'),
    (35, 'DIFF40-4P', 'Différentiel SOMEF 4P، 40A / 30 mA', 'U', null, null, 120.3, 120.3, 120.3, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | HT/TTC non précisé par la source — à confirmer | Bricola : 120.3 DT / قطعة — مواصفة 4P؛ لا تعمّم على 2P أو على الديجونكتور الفرعي. — افتح المصدر'),
    (35, 'PRISE', 'Prise 2P+T blanche SOMEF', 'U', null, null, 2.55, 2.55, 2.55, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | HT/TTC non précisé par la source — à confirmer | Bricoland : 2.55 DT / قطعة — Promo. — افتح المصدر'),
    (35, 'INTERRUPTEUR', 'Interrupteur simple blanc SOMEF، 16A', 'U', null, null, 1.99, 1.99, 1.99, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | HT/TTC non précisé par la source — à confirmer | Bricoland : 1.99 DT / قطعة — Promo. — افتح المصدر'),
    (35, 'DPN16', 'Disjoncteur monobloc SOMEF DPN 1P+N، 16 A', 'U', null, null, 13.9, 13.9, 13.9, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | HT/TTC non précisé par la source — à confirmer | Bricola : 13.9 DT / قطعة — افتح المصدر'),
    (36, 'SPOT-7', 'Spot panel LED Ecolink rond blanc 7 W', 'U', null, null, 6.8, 6.8, 6.8, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور – نفد) | HT/TTC non précisé par la source — à confirmer | Bricola : 6.8 DT / قطعة — Rupture؛ للمقارنة فقط. — افتح المصدر'),
    (36, 'RUBAN', 'Ruban LED EKOLED 220 V، blanc 2835/120', 'ML', null, null, 10.6, 10.6, 10.6, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | HT/TTC non précisé par la source — à confirmer | Bricola : 10.6 DT / م ط — المرجع بطول متر؛ ملحقات الربط حسب المنتج. — افتح المصدر'),
    (36, 'RJ45', 'Câble réseau Cat 6 UTP', 'ROULEAU', 305.0, 'ML', 169.0, 169.0, 169.0, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | Tunisianet : 169 DT / رولو 305 م — الثمن للرولو، موش للفيشة RJ45. — افتح المصدر'),
    (37, 'CLIM', 'Condor 12 000 BTU inverter chaud/froid، CS12-ALX4T3', 'U', null, null, 1579.0, 1579.0, 1579.0, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | HT/TTC non précisé par la source — à confirmer | Mytek : 1579 DT / جهاز — قائمة جهاز محدّد؛ ثبّت هل التركيب داخل العرض. — افتح المصدر'),
    (37, 'CLIM-GREE', 'GREE 12 000 BTU inverter chaud/froid، CL12ALC-INVT-SMART', 'U', null, null, 1659.0, 1659.0, 1659.0, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | HT/TTC non précisé par la source — à confirmer | Mytek : 1659 DT / جهاز — افتح المصدر'),
    (37, 'PREINST', 'Kit cuivre pré-isolé 1/4 + 3/8، 5 م، 12 000 BTU', 'U', null, null, 190.0, 190.0, 190.0, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | SQES : 190 DT / Kit 5 م — سعر الـkit؛ الدفن واليد العاملة وحسب التركيبة منفصلين. — افتح المصدر'),
    (37, 'EXTRACTEUR', 'Extracteur Horoz Ø100 مم، 100 م³/ساعة', 'U', null, null, 28.5, 28.5, 28.5, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | HT/TTC non précisé par la source — à confirmer | Bricola : 28.5 DT / قطعة — جهاز حمّام/تهوئة، موش hotte مطبخ ولا VMC كاملة. — افتح المصدر'),
    (38, 'CHAUDIERE', 'Chaudière Chaffoteaux Alixia mixte ventouse 24 kW', 'U', null, null, 1635.0, 1635.0, 1635.0, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | HT/TTC non précisé par la source — à confirmer | Arkan : 1635 DT / جهاز — سعر جهاز مصنّف؛ ثبّت لوازم التركيب. — افتح المصدر'),
    (38, 'CHAUFFEBAIN', 'Chauffe-eau gaz Mega Star 10 L/min', 'U', null, null, 359.0, 359.0, 359.0, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | HT/TTC non précisé par la source — à confirmer | SEF Makni : 359 DT / جهاز — ثبّت gaz bouteille أو réseau قبل الشراء. — افتح المصدر'),
    (38, 'RADIATEUR', 'Élément aluminium Alliance Faral H50', 'U', null, null, 41.0, 41.0, 41.0, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | HT/TTC non précisé par la source — à confirmer | Bohouse : 41 DT / عنصر — Promo، للعنصر وحده موش للـradiateur كامل. — افتح المصدر'),
    (38, 'SOLAIRE', 'Chauffe-eau solaire، حسب capacité 200 أو 300 L والتكنولوجيا', 'U', null, null, 1700.0, 1200.0, 2200.0, 'TTC', 'ChatGPT 26/11/2026 (فورشة تقديرية) | HT/TTC non précisé par la source — à confirmer | Smart-Z : 1200–2200 DT / تجهيز — فورشة قبل الدعم؛ ما تتسجّلش كسعر ثابت لـ200 لتر. ثبّت شمول التركيب والاستحقاق في العرض. — افتح المصدر'),
    (39, 'INTERIEURE', 'Porte intérieure PVC Élégance Linea', 'U', null, null, 730.0, 680.0, 780.0, 'TTC', 'ChatGPT 26/11/2026 (فورشة منتج) | HT/TTC non précisé par la source — à confirmer | Aissaoui & Frères : 680–780 DT / قطعة — الفورشة حسب خيار المنتج؛ ثبّت العتاد والتركيب. — افتح المصدر'),
    (39, 'INTERIEURE-VISION', 'Porte intérieure Carreau Vision', 'U', null, null, 900.0, 900.0, 900.0, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | HT/TTC non précisé par la source — à confirmer | Aissaoui & Frères : 900 DT / قطعة — افتح المصدر'),
    (39, 'BLINDEE', 'Porte blindée réf. 2014', 'U', null, null, 2350.0, 2100.0, 2600.0, 'TTC', 'ChatGPT 26/11/2026 (فورشة منتج) | HT/TTC non précisé par la source — à confirmer | Aissaoui & Frères : 2100–2600 DT / قطعة — المدخل المصفّح موش نفس المرجع كالباب الداخلي. — افتح المصدر'),
    (39, 'PLACARD', 'Placard sur mesure، حسب حجم العمل', 'ML', null, null, 800.0, 400.0, 1200.0, 'TTC', 'ChatGPT 26/11/2026 (فورشة تقديرية) | HT/TTC non précisé par la source — à confirmer | Trouver.tn – دليل تونس : 400–1200 DT / م ط — أبعاد، خامة، عتاد وتركيب يتثبتوا بالعرض. — افتح المصدر'),
    (40, 'ALU-BATT', 'Fenêtre aluminium battante standard', 'M2', null, null, 425.0, 350.0, 500.0, 'TTC', 'ChatGPT 26/11/2026 (فورشة تقديرية) | HT/TTC non précisé par la source — à confirmer | AluSystem : 350–500 DT / م² — الفورشة للنافذة standard؛ شمول pose والـdouble vitrage يتثبّت. — افتح المصدر'),
    (40, 'ALU-COUL', 'Baie coulissante aluminium', 'M2', null, null, 575.0, 450.0, 700.0, 'TTC', 'ChatGPT 26/11/2026 (فورشة تقديرية) | HT/TTC non précisé par la source — à confirmer | AluSystem : 450–700 DT / م² — افتح المصدر'),
    (40, 'PVC', 'Fenêtre battante PVC 60 × 80 سم، fourniture + pose', 'U', null, null, 250.0, 250.0, 250.0, 'TTC', 'ChatGPT 26/11/2026 (سعر يبدأ من) | AluSystem : 250 DT / فتحة — مثال rénovation: توريد يبدأ 180 وتركيب يبدأ 70؛ مش سعر ثابت لصفاقس. — افتح المصدر'),
    (40, 'RIDEAU', 'Surcoût pour volet roulant intégré', 'U', null, null, 375.0, 250.0, 500.0, 'TTC', 'ChatGPT 26/11/2026 (فورشة تقديرية) | HT/TTC non précisé par la source — à confirmer | AluSystem : 250–500 DT / فتحة — الموتور موش مذكور كجزء مضمون؛ حدّد نوع التشغيل. — افتح المصدر'),
    (40, 'VITRAGE', 'Double vitrage، حسب التركيبة', 'M2', null, null, null, null, null, null, 'Sans prix : على عرض'),
    (41, 'POIGNEE', 'Poignée STAP Versailles avec trou cylindre', 'U', null, null, 15.4, 15.4, 15.4, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | HT/TTC non précisé par la source — à confirmer | Bricola : 15.4 DT / قطعة — مقبض فقط؛ ما نعوّضوش سعر القفل. — افتح المصدر'),
    (41, 'SERRURE', 'Serrure encastrable à cylindre B40 MTS', 'U', null, null, 19.3, 19.3, 19.3, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | HT/TTC non précisé par la source — à confirmer | Bricola : 19.3 DT / قطعة — ثبّت هل السيلاندر داخل. — افتح المصدر'),
    (41, 'PAUMELLE', 'Paumelle à souder AMC 100 × Ø20 مم', 'U', null, null, 3.15, 3.15, 3.15, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | HT/TTC non précisé par la source — à confirmer | Bricola : 3.15 DT / قطعة — افتح المصدر'),
    (1, 'PELLE', 'Mini-pelle / engin de terrassement في صفاقس الغربية', 'JOUR', null, null, 650.0, 400.0, 900.0, 'TTC', 'ChatGPT 26/11/2026 (فورشة تقديرية) | HT/TTC non précisé par la source — à confirmer | Trouver.tn – صفاقس الغربية : 400–900 DT / نهار — فورشة من دليل، غالبًا مع سائق؛ لا تنطبق تلقائيًا على حفّارة كبيرة. — افتح المصدر'),
    (42, 'GARAGE', 'Porte sectionnelle COMETA 2,50 × 2,12 م + kit Move', 'U', null, null, 2199.0, 2199.0, 2199.0, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | COMETA : 2199 DT / طقم — Promo حسب الستوك؛ ثبّت التركيب والنقل. — افتح المصدر'),
    (42, 'GRILLE', 'Grille de fenêtre fer forgé', 'M2', null, null, 250.0, 150.0, 350.0, 'TTC', 'ChatGPT 26/11/2026 (فورشة تقديرية) | HT/TTC non précisé par la source — à confirmer | Trouver.tn – صفاقس الجنوبية : 150–350 DT / م² — دليل خدمات؛ حدّد طريقة الدهان أو الجلفنة. — افتح المصدر'),
    (42, 'GARDE-CORPS', 'Garde-corps inox avec barreaux، posé', 'ML', null, null, 425.0, 250.0, 600.0, 'TTC', 'ChatGPT 26/11/2026 (فورشة تقديرية) | HT/TTC non précisé par la source — à confirmer | Trouver.tn – صفاقس : 250–600 DT / م ط — fourniture/pose حسب الوصف؛ درجة inox والمواصفة تتثبت. — افتح المصدر'),
    (43, 'PEINTURE', 'Flasch Classique blanc، 20 كغ', 'SEAU', 20.0, 'KG', 42.0, 42.0, 42.0, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | SpaceNet : 42 DT / سطل 20 كغ — دهان اقتصادي للصفقة المحددة؛ ما يدخلش معاه primaire وenduit. — افتح المصدر'),
    (43, 'PRIMAIRE', 'Astralatex Prim blanc، 18 لتر', 'SEAU', 18.0, 'L', 129.0, 129.0, 129.0, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | SpaceNet : 129 DT / سطل 18 لتر — Promo؛ طبقة أساس، موش دهن نهائي. — افتح المصدر'),
    (43, 'ENDUIT', 'Enduit Sterihane Plastex، 20 كغ', 'SEAU', 20.0, 'KG', 46.0, 46.0, 46.0, 'TTC', 'ChatGPT 26/11/2026 (سعر مفهرس) | HT/TTC non précisé par la source — à confirmer | Sterihane : 46 DT / سطل 20 كغ — السعر من عرض مفهرس من المصنع؛ تعذّرت قراءة الصفحة مباشرة في التحقق، ثبّت قبل الاعتماد. — افتح المصدر'),
    (44, 'FACADE', 'Astral Étanche، peinture imperméable élastique 20 كغ', 'SEAU', 20.0, 'KG', 155.0, 155.0, 155.0, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | SQES : 155 DT / سطل 20 كغ — Promo لدهان عازل محدّد؛ موش نفس مرجع البرنيق أو الكريبي. — افتح المصدر'),
    (44, 'HYDROFUGE', 'Sikagard Conservado SP hydrofuge façades، 20 لتر', 'SEAU', 20.0, 'L', 102.0, 102.0, 102.0, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور – نفد) | SQES : 102 DT / سطل 20 لتر — شفّاف طارد للمياه؛ ما يعوّضش دهن خارجي. الصفحة تظهر «Épuisé». — افتح المصدر'),
    (45, 'EXT6', 'طفاية OZDIStra مسحوق ABC، 6 كغ', 'U', null, null, 99.0, 99.0, 99.0, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | OZDIStra : 99 DT / قطعة — سعر عرض للطفاية؛ ثبّت الحامل والختم والتسليم. — افتح المصدر'),
    (45, 'PORTE-CF', 'Porte coupe-feu COMETA، عرض عام', 'U', null, null, 885.0, 885.0, 885.0, 'TTC', 'ChatGPT 26/11/2026 (سعر يبدأ من) | COMETA : 885 DT / قطعة — الكلاس، المقاس، العتاد والتوفر على عرض؛ الرقم وحده لا يكفي للديفي. — افتح المصدر'),
    (45, 'ASC-R1', 'Ascenseur villa R+1 hydraulique 250 كغ، 2 arrêts', 'U', null, null, 45000.0, 45000.0, 45000.0, 'HT', 'ChatGPT 26/11/2026 (سعر يبدأ من) | Lift FM : 45000 DT / تركيبة — توريد وتركيب؛ هندسة مدنية، حفرة وتغذية مستثناة حسب المصدر. — افتح المصدر'),
    (45, 'BAES', 'Bloc autonome d’éclairage de sécurité', 'U', null, null, null, null, null, null, 'Sans prix : على عرض'),
    (46, 'SURPRESSEUR', 'Surpresseur Ingco 750 W، 24 L', 'U', null, null, 490.0, 490.0, 490.0, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور – نفد) | HT/TTC non précisé par la source — à confirmer | Ingco Tunisie : 490 DT / قطعة — السعر موجود لكن ما ثماش stock في صفحة العرض. يراجع قبل التوريد. — افتح المصدر'),
    (46, 'COFFRET-STEG', 'Coffret compteur STEG، Bohouse', 'U', null, null, 155.0, 155.0, 155.0, 'TTC', 'ChatGPT 26/11/2026 (سعر منشور) | HT/TTC non précisé par la source — à confirmer | Bohouse : 155 DT / قطعة — خزانة فقط؛ المقاس والمطابقة والتركيب حسب المشروع. — افتح المصدر'),
    (46, 'CITERNE-COMP', 'Citerne verticale Sétif CV1000، 1000 L، فوق الأرض', 'U', null, null, 510.0, 510.0, 510.0, 'TTC', 'ChatGPT 26/11/2026 (بديل منشور) | HT/TTC non précisé par la source — à confirmer | 3adili : 510 DT / قطعة — نافدة وقت العرض؛ فقط للمقارنة. غير صالحة كبديل سعر لخزان مدفون. — افتح المصدر'),
    (46, 'BACHE-ENTERREE', 'خزان ماء مدفون أو bâche à eau في الموقع', 'U', null, null, null, null, null, null, 'Sans prix : على عرض')
    ) as v (fam_n, suffix, name, unit, pack_qty, pack_unit, amount, lo, hi, tax, note)
  loop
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
      raise exception 'import_prix: family % not found', r.fam_n;
    end if;

    -- المرجع: موجود ولّا يتزاد
    select id, unit_code into v_id, v_unit from materials where ref = v_family.ref || '-' || r.suffix;
    if v_id is null then
      insert into materials (ref, name_ar, name_fr, category_id, unit_code, description_fr, status, parent_id)
      values (v_family.ref || '-' || r.suffix, r.name, r.name, v_family.category_id, r.unit, 'Référence ajoutée depuis le relevé ChatGPT du 26/11/2026.', 'validated', v_family.id)
      returning id, unit_code into v_id, v_unit;
    end if;

    -- العبوة: معامل تحويل خاصّ بالمرجع (وحدة البيع ← وحدة العبوة)
    if r.pack_qty is not null and r.pack_unit is not null and r.pack_unit <> r.unit
       and not exists (select 1 from unit_conversions where material_id = v_id and from_unit = r.unit and to_unit = r.pack_unit) then
      insert into unit_conversions (material_id, from_unit, to_unit, factor, note, validated_at)
      values (v_id, r.unit, r.pack_unit, r.pack_qty, 'Conditionnement du relevé du 26/11/2026.', now());
    end if;

    -- وحدة السوم موش وحدة المرجع (علبة الشوفيل، نهار البوكلين): معامل تحويل
    if r.amount is not null and r.unit <> v_unit
       and not exists (select 1 from unit_conversions where material_id = v_id and from_unit = r.unit and to_unit = v_unit) then
      insert into unit_conversions (material_id, from_unit, to_unit, factor, note, validated_at)
      values (
        v_id, r.unit, v_unit,
        case when r.unit = 'JOUR' and v_unit = 'H' then 8 else r.pack_qty end,
        case when r.unit = 'JOUR' and v_unit = 'H' then '1 jour = 8 heures (décision du 26/11/2026).' else 'Conditionnement du relevé du 26/11/2026.' end,
        now()
      );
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
