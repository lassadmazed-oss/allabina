-- أصناف المزوّدين (24/11/2026). قوله: «الحوايج اللي نخدمو بيهم … ماش مزودين. اما بالنسبه للأصناف اللي حكينا
-- عليه … اللي ما عندناش نزيدوهم، كلّ واحد لوحدو». ثمانية وثلاثون صنفاً لشركات تبيع ما يدخل في الدار (الهيكل،
-- العزل والسقف، الماء والكهرباء، الطاقة، الشبابيك والأبواب، الأمان، التشطيب، الداخل، الخارج) — بلا معدّات الحضيرة.
-- كلّها مزوّدون: باكات الكاتالوج، فضاء المزوّد، بلا تليفون الحريف. لا شيء يُمحى: القيدان يتوسّعو وبس.

-- ── 1. الشريك ──
alter table suppliers drop constraint suppliers_trade_check;
alter table suppliers add constraint suppliers_trade_check check (trade in (
  'fournisseur', 'materiaux', 'architecte', 'architecteinterieur', 'menuiserie', 'aluminium', 'vitrerie',
  'peinture', 'revetement', 'eclairage', 'cuisine', 'sanitaire', 'mobilier', 'jardin', 'fer', 'briques',
  'ciment', 'carriere', 'beton', 'prefabrique', 'adjuvants', 'etancheite', 'isolation', 'fauxplafond',
  'couverture', 'tuyauterie', 'pompes', 'assainissement', 'electricite', 'climatisation', 'chauffage',
  'chauffeeau', 'solaire', 'ventilation', 'pvc', 'volets', 'blindees', 'portails', 'gardecorps', 'securite',
  'domotique', 'ascenseur', 'incendie', 'marbre', 'parquet', 'resine', 'decoration', 'dressing',
  'salledebain', 'electromenager', 'piscine', 'clotures', 'banque', 'autre'
));

-- ── 2. «شركات نتّصل بها»، ومعها المهنتان اللي في القائمة هاذي وحدها ──
alter table partner_prospects drop constraint partner_prospects_trade_check;
alter table partner_prospects add constraint partner_prospects_trade_check check (trade is null or trade in (
  'fournisseur', 'materiaux', 'architecte', 'architecteinterieur', 'menuiserie', 'aluminium', 'vitrerie',
  'peinture', 'revetement', 'eclairage', 'cuisine', 'sanitaire', 'mobilier', 'jardin', 'fer', 'briques',
  'ciment', 'carriere', 'beton', 'prefabrique', 'adjuvants', 'etancheite', 'isolation', 'fauxplafond',
  'couverture', 'tuyauterie', 'pompes', 'assainissement', 'electricite', 'climatisation', 'chauffage',
  'chauffeeau', 'solaire', 'ventilation', 'pvc', 'volets', 'blindees', 'portails', 'gardecorps', 'securite',
  'domotique', 'ascenseur', 'incendie', 'marbre', 'parquet', 'resine', 'decoration', 'dressing',
  'salledebain', 'electromenager', 'piscine', 'clotures', 'banque', 'autre',
  'genie_civil', 'topographe'
));
