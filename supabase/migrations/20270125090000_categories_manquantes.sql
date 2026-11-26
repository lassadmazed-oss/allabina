-- الكاتالوج، المرحلة 3: الأصناف الخمسة الناقصة (26/11/2026) — سيف: «كمّل المرحلة 3، سجل وانشر».
--
-- المراجعة: «نزيدوا توا خمسة أصناف ناقصين بوضوح: تحليل تربة ورفع طوبوغرافي (خدمات)، نقل ورفع (خدمات)،
-- مترابطة التأريض (مواد)، مواد تثبيت ميكانيكي وكيميائي (مواد)، واختبارات الشبكات والاستلام (خدمات). هاذم
-- يتسعّروا وحدهم وقت يدخلوا في نطاق الأشغال.»
--
-- 1. صنف رئيسي جديد «خدمات» وتحتو الخدمات الثلاثة؛ التأريض تحت «الكهرباء»، والتثبيت تحت «الأشغال الكبرى».
-- 2. في كلّ صنف عائلة ومراجعها، بلا سوم («السوم ناقص»): يتسعّروا وحدهم وقت يدخلوا في الأشغال.
-- مرّة وحدة برك: الصنف بالرمز، والعائلة بالاسم الفرنسي، والمرجع برمزو.

do $$
declare
  v_services uuid;
  v_parent uuid;
  v_cat uuid;
  v_family materials;
  r record;
  f record;
begin
  -- ── 1. الأصناف ──
  select id into v_services from material_categories where code = 'services';
  if v_services is null then
    insert into material_categories (code, name_ar, name_fr, sort, is_active)
    values ('services', 'خدمات', 'Services', 17, true)
    returning id into v_services;
  end if;

  for r in
    select * from (values
      ('services', 'etudes-sol-topo', 'تحليل التربة والرفع الطوبوغرافي', 'Études de sol et levés topographiques', 1),
      ('services', 'transport-levage', 'النقل والرفع', 'Transport et levage', 2),
      ('services', 'essais-reception', 'اختبارات الشبكات والاستلام', 'Essais des réseaux et réception', 3),
      ('electricite', 'mise-a-la-terre', 'مترابطة التأريض', 'Mise à la terre', 7),
      ('gros-oeuvre', 'fixations', 'التثبيت الميكانيكي والكيميائي', 'Fixations mécaniques et chimiques', 8)
    ) as v (parent_code, code, name_ar, name_fr, sort)
  loop
    if exists (select 1 from material_categories where code = r.code) then
      continue;
    end if;
    select id into v_parent from material_categories where code = r.parent_code;
    if v_parent is null then
      raise exception 'categories_manquantes: parent category % not found', r.parent_code;
    end if;
    insert into material_categories (parent_id, code, name_ar, name_fr, sort, is_active)
    values (v_parent, r.code, r.name_ar, r.name_fr, r.sort, true);
  end loop;

  -- ── 2. عائلة في كلّ صنف، ومراجعها بلا سوم ──
  for f in
    select * from (values
      ('etudes-sol-topo', 'تحليل التربة والرفع الطوبوغرافي', 'Étude de sol et levé topographique', 'FORFAIT', 'Service : se chiffre à part, sur offre du laboratoire ou du géomètre, quand il entre dans les travaux.'),
      ('transport-levage', 'النقل والرفع', 'Transport et levage', 'FORFAIT', 'Service : se chiffre à part, selon le trajet, la durée et le minimum de location.'),
      ('essais-reception', 'اختبارات الشبكات والاستلام', 'Essais des réseaux et réception', 'FORFAIT', 'Service : se chiffre à part, à la fin de chaque réseau et à la réception.'),
      ('mise-a-la-terre', 'مترابطة التأريض', 'Mise à la terre', 'U', 'Matériaux de la prise de terre, chiffrés à part quand ils entrent dans les travaux.'),
      ('fixations', 'موادّ التثبيت الميكانيكي والكيميائي', 'Fixations mécaniques et chimiques', 'U', 'Chevilles, scellements et tiges, chiffrés à part quand ils entrent dans les travaux.')
    ) as v (cat_code, name_ar, name_fr, unit, note)
  loop
    select id into v_cat from material_categories where code = f.cat_code;
    select * into v_family from materials where name_fr = f.name_fr and is_family and category_id = v_cat limit 1;
    if v_family.id is null then
      insert into materials (name_ar, name_fr, category_id, unit_code, description_fr, status, is_family)
      values (f.name_ar, f.name_fr, v_cat, f.unit, f.note, 'validated', true)
      returning * into v_family;
    end if;

    for r in
      select * from (values
        ('etudes-sol-topo', 'GEO', 'دراسة جيوتقنية (سبر وتحاليل)', 'Étude géotechnique (sondages et essais)', 'FORFAIT'),
        ('etudes-sol-topo', 'TOPO', 'رفع طوبوغرافي للقطعة', 'Levé topographique de la parcelle', 'FORFAIT'),
        ('etudes-sol-topo', 'BORNAGE', 'تثبيت الحدود وتخطيط الأرض', 'Bornage et implantation', 'FORFAIT'),
        ('transport-levage', 'CAMION', 'نقل بالشاحنة (للرحلة)', 'Transport par camion (par voyage)', 'U'),
        ('transport-levage', 'GRUE', 'رافعة متنقّلة (بالساعة)', 'Grue mobile (à l’heure)', 'H'),
        ('transport-levage', 'MONTE', 'مصعد حضيرة (باليوم)', 'Monte-charge de chantier (à la journée)', 'JOUR'),
        ('essais-reception', 'PLOMB', 'اختبار ضغط ومحكمية السباكة', 'Essai de pression et d’étanchéité de la plomberie', 'FORFAIT'),
        ('essais-reception', 'ELEC', 'فحص التركيبة الكهربائية وشهادتها', 'Contrôle et attestation de l’installation électrique', 'FORFAIT'),
        ('essais-reception', 'ETANCH', 'اختبار محكمية السطح (تعويم)', 'Essai d’étanchéité de la terrasse (mise en eau)', 'FORFAIT'),
        ('essais-reception', 'RECEP', 'محضر الاستلام', 'Réception des travaux (procès-verbal)', 'FORFAIT'),
        ('mise-a-la-terre', 'PIQUET', 'وتد تأريض نحاسي', 'Piquet de terre cuivré', 'U'),
        ('mise-a-la-terre', 'CABLE', 'كابل تأريض نحاسي عاري 25 مم²', 'Câble de terre cuivre nu 25 mm²', 'ML'),
        ('mise-a-la-terre', 'BARRETTE', 'قاطع قياس التأريض', 'Barrette de coupure', 'U'),
        ('mise-a-la-terre', 'REGARD', 'بالوعة مراقبة التأريض', 'Regard de visite de terre', 'U'),
        ('fixations', 'CHEV', 'شوفيل وبراغي', 'Chevilles et vis', 'U'),
        ('fixations', 'CHIM', 'ختم كيميائي (خرطوشة)', 'Scellement chimique (cartouche)', 'U'),
        ('fixations', 'TIGE', 'قضيب ملولب', 'Tige filetée', 'U'),
        ('fixations', 'GOUJON', 'براغي تثبيت (goujons)', 'Goujons d’ancrage', 'U')
      ) as v (cat_code, suffix, name_ar, name_fr, unit)
      where v.cat_code = f.cat_code
    loop
      if exists (select 1 from materials where ref = v_family.ref || '-' || r.suffix) then
        continue;
      end if;
      insert into materials (ref, name_ar, name_fr, category_id, unit_code, status, parent_id)
      values (v_family.ref || '-' || r.suffix, r.name_ar, r.name_fr, v_cat, r.unit, 'validated', v_family.id);
    end loop;
  end loop;
end $$;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
