-- الكاتالوج: العائلات والمراجع (26/11/2026) — المراجعة اللي بعثها سيف، والمرحلة 1 بكلمتو «ابدا بالمرحلة 1 … سجل وانشر».
--
-- «الـ47 سطر ينفعوا كعائلات للكاتالوج، أمّا برشا منهم ما ينفعوش كبنود تسعير في الديفي … الحلّ: نخلّيو
-- الكود القديم عائلة، ونفتحو تحته مراجع مفصّلة. كل مرجع عنده مواصفة ووحدة وسومه الخاص.»
--
-- 1. materials.is_family + parent_id: الـ47 متاع المرجع الشامل (20/11) يولّيو عائلات؛ المرجع ابن عائلة،
--    ومرجعو «MAT-00023-STD». مستوى واحد: العائلة ما عندهاش أمّ، والأمّ لازم تكون عائلة.
-- 2. سوم العائلة يقعد في التاريخ أمّا ما يتعبّاش وحدو في الديفي (الكود: resolveUnitPrice).
-- 3. المراجع الأولى والأسوام اللي في المراجعة (استرشادية، TTC، مصدرها مكتوب). الباقي بلا سوم: «ناقص».

alter table materials
  add column is_family boolean not null default false,
  add column parent_id uuid references materials (id) on delete restrict,
  add constraint materials_parent_not_self check (parent_id is null or parent_id <> id),
  add constraint materials_family_has_no_parent check (not (is_family and parent_id is not null));

create index materials_parent_idx on materials (parent_id) where parent_id is not null;

create or replace function materials_parent_is_family() returns trigger
language plpgsql as $$
begin
  if new.parent_id is not null and not exists (select 1 from materials where id = new.parent_id and is_family) then
    raise exception 'materials: parent must be a family';
  end if;
  return new;
end $$;

create trigger materials_parent_is_family
  before insert or update of parent_id, is_family on materials
  for each row execute function materials_parent_is_family();

-- العائلة اللي عندها أولاد ما ترجعش مرجع
create or replace function materials_family_keeps_children() returns trigger
language plpgsql as $$
begin
  if old.is_family and not new.is_family and exists (select 1 from materials where parent_id = old.id) then
    raise exception 'materials: family still has references';
  end if;
  return new;
end $$;

create trigger materials_family_keeps_children
  before update of is_family on materials
  for each row execute function materials_family_keeps_children();

-- ── 1. الـ47 متاع المرجع الشامل: عائلات ──
update materials m
   set is_family = true
 where exists (
   select 1 from material_specifications s
    where s.material_id = m.id and s.label_fr = 'N° dans le référentiel'
 );

-- ── 2. المراجع الأولى (المراجعة: «الأسعار اللي نجموا نصلحوها أو نزيدوها توا») ──
do $$
declare
  r record;
  v_family materials;
  v_id uuid;
  v_src smallint;
begin
  select id into v_src from price_sources where code = 'marche';

  for r in
    select * from (values
      -- (رقم العائلة في المرجع، اللاحقة، بالعربية، بالفرنسية، الوحدة، مواصفة، سوم أدنى، سوم أعلى، تحويل للمتري: الوحدة، المعامل، ملاحظة السوم)
      (23, 'STD', 'لوح جبس BA13 عادي (Knauf، 3 × 1,20 م)', 'Plaque BA13 standard Knauf 3000 × 1200', 'U', 'Plaque 3,6 m², bord aminci.', 29.000, 29.643, 'M2', 3.6,
        'Relevé du 26/11/2026, indicatif TTC : CONAP 29,000 DT la plaque (8,056 DT/m²) ; DariPro 29,643 DT (8,234 DT/m²). Le prix est à la plaque ; le m² est une conversion pour le métré.'),
      (23, 'HYD', 'لوح جبس BA13 مقاوم للرطوبة (3 × 1,20 م)', 'Plaque BA13 hydrofuge 3000 × 1200', 'U', 'Plaque 3,6 m², hydrofuge (H1).', 45.900, 45.900, 'M2', 3.6,
        'Relevé du 26/11/2026, indicatif TTC : CONAP 45,900 DT la plaque (12,750 DT/m²).'),
      (23, 'FEU', 'لوح جبس BA13 مقاوم للحريق (3 × 1,20 م)', 'Plaque BA13 coupe-feu 3000 × 1200', 'U', 'Plaque 3,6 m², coupe-feu.', 49.500, 49.500, 'M2', 3.6,
        'Relevé du 26/11/2026, indicatif TTC : CONAP 49,500 DT la plaque (13,750 DT/m²).'),
      (27, 'TB400', 'سيمون كول TB 400 (كيس 25 كغ)', 'Mortier-colle TB 400, sac 25 kg', 'SAC', 'Sac 25 kg.', 15.233, 15.233, 'KG', 25,
        'Promo – indicatif : CGC (Compagnie Générale de Construction) 15,233 DT le sac, relevé du 26/11/2026. HT ou TTC à confirmer avant d’entrer dans un coût.'),
      (27, 'FM2000', 'سيمون كول FM2000 داخلي وخارجي (كيس 25 كغ)', 'Mortier-colle FM2000 intérieur/extérieur, sac 25 kg', 'SAC', 'Sac 25 kg, intérieur et extérieur.', 24.000, 24.000, 'KG', 25,
        'Promo – indicatif : CGC (Compagnie Générale de Construction) 24,000 DT le sac, relevé du 26/11/2026. HT ou TTC à confirmer avant d’entrer dans un coût.'),
      -- بلا سوم حتّى نعرفو لأيّ صنف يرجع السوم وهل النقل داخل
      (7, 'CEM2', 'إسمنت CEM II 32.5 (كيس 50 كغ)', 'Ciment CEM II 32.5, sac 50 kg', 'SAC', 'Sac 50 kg.', null, null, 'KG', 50, null),
      (7, 'CEM1', 'إسمنت CEM I 42.5 (كيس 50 كغ)', 'Ciment CEM I 42.5, sac 50 kg', 'SAC', 'Sac 50 kg.', null, null, 'KG', 50, null),
      (12, 'D6', 'حديد Ø6', 'Acier HA Ø6', 'KG', 'Rond à béton Ø6.', null, null, null, null, null),
      (12, 'D8', 'حديد Ø8', 'Acier HA Ø8', 'KG', 'Rond à béton Ø8.', null, null, null, null, null),
      (12, 'D10', 'حديد Ø10', 'Acier HA Ø10', 'KG', 'Rond à béton Ø10.', null, null, null, null, null),
      (12, 'D12', 'حديد Ø12', 'Acier HA Ø12', 'KG', 'Rond à béton Ø12.', null, null, null, null, null),
      (12, 'D14', 'حديد Ø14', 'Acier HA Ø14', 'KG', 'Rond à béton Ø14.', null, null, null, null, null),
      (12, 'D16', 'حديد Ø16', 'Acier HA Ø16', 'KG', 'Rond à béton Ø16.', null, null, null, null, null),
      (15, 'B6', 'آجرّة 6 نقبات', 'Brique 6 trous', 'U', 'Brique creuse 6 trous.', null, null, null, null, null),
      (15, 'B8', 'آجرّة 8 نقبات', 'Brique 8 trous', 'U', 'Brique creuse 8 trous (30 × 20 × 10).', null, null, null, null, null),
      (15, 'B12', 'آجرّة 12 نقبة', 'Brique 12 trous', 'U', 'Brique creuse 12 trous (30 × 20 × 15).', null, null, null, null, null),
      (16, 'BL10', 'بلوك 10 صم', 'Bloc béton 10 cm', 'U', 'Agglo creux 10 cm.', null, null, null, null, null),
      (16, 'BL15', 'بلوك 15 صم', 'Bloc béton 15 cm', 'U', 'Agglo creux 15 cm.', null, null, null, null, null),
      (16, 'BL20', 'بلوك 20 صم', 'Bloc béton 20 cm', 'U', 'Agglo creux 20 cm.', null, null, null, null, null),
      (11, 'POMPE', 'ضخّ الخرسانة', 'Pompage du béton', 'M3', 'Ligne séparée : ne pas compter deux fois si le prix du béton inclut déjà la pompe.', null, null, null, null, null),
      (1, 'PELLE', 'بوكلين', 'Pelle hydraulique', 'H', 'Location à l’heure ; opérateur, transport et minimum de location à préciser.', null, null, null, null, null),
      (1, 'TRAX', 'تراكس', 'Chargeuse (trax)', 'H', 'Location à l’heure ; opérateur, transport et minimum de location à préciser.', null, null, null, null, null),
      (1, 'TRACT', 'تراكتور', 'Tracteur', 'H', 'Location à l’heure ; opérateur, transport et minimum de location à préciser.', null, null, null, null, null),
      (35, 'TABLEAU', 'لوحة كهرباء', 'Tableau électrique', 'U', 'Coffret selon le nombre de rangées et de modules.', null, null, null, null, null),
      (35, 'DISJ', 'ديجونكتور', 'Disjoncteur', 'U', 'Selon le calibre et le nombre de pôles.', null, null, null, null, null),
      (35, 'PRISE', 'بريزة', 'Prise de courant', 'U', 'Mécanisme, plaque et support.', null, null, null, null, null)
    ) as v (n, suffix, name_ar, name_fr, unit, spec, lo, hi, conv_unit, conv_factor, note)
  loop
    select m.* into v_family
      from materials m
      join material_specifications s on s.material_id = m.id
     where s.label_fr = 'N° dans le référentiel' and s.value = r.n::text
     order by s.id
     limit 1;
    if v_family.id is null then
      raise exception 'familles_references: referential row % not found', r.n;
    end if;
    -- مرّة وحدة برك
    if exists (select 1 from materials where ref = v_family.ref || '-' || r.suffix) then
      continue;
    end if;

    insert into materials (ref, name_ar, name_fr, category_id, unit_code, description_fr, status, parent_id)
    values (v_family.ref || '-' || r.suffix, r.name_ar, r.name_fr, v_family.category_id, r.unit, r.spec, 'validated', v_family.id)
    returning id into v_id;

    if r.conv_unit is not null then
      insert into unit_conversions (material_id, from_unit, to_unit, factor, note, validated_at)
      values (v_id, r.unit, r.conv_unit, r.conv_factor, 'Conditionnement du référentiel (26/11/2026).', now());
    end if;

    if r.lo is not null then
      perform set_indicative_price(v_id, null, round((r.lo + r.hi) / 2, 3), r.lo, r.hi, r.unit, 'TTC', v_src, r.note, null);
    end if;
  end loop;
end $$;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
