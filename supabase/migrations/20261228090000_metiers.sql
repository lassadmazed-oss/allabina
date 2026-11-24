-- مهن جديدة في دليل الشركاء (24/11/2026) — قائمة صاحب المشروع: «زيد لي زارتيكل هكوما اللي ديجا افيشيو
-- كعملتهم لك انا بالفير، كيما دي زارتيكل اخرين زيدهم» (قائمة elbatima.tn اللي بعثها نهار 23/11، مدموجة
-- مع اللي عندنا). ثلاثون مهنة، والمتشابه تزاد على اسم موجود (بايساجيسم ← حدائق، شبابيك ← ألومنيوم،
-- مطابخ مهنية ← مطابخ، جيوممبران ← العزل المائي، ديموساج ← التسقيف، طاقة متجدّدة ← الطاقة الشمسية).
-- لا شيء يُمحى: القيود تتوسّع وبس.

-- ── 1. المهن المقبولة للشريك ──
alter table suppliers drop constraint suppliers_trade_check;
alter table suppliers add constraint suppliers_trade_check check (trade in (
  'materiaux', 'architecte', 'architecteinterieur', 'menuiserie', 'aluminium', 'vitrerie', 'peinture',
  'revetement', 'eclairage', 'cuisine', 'sanitaire', 'mobilier', 'jardin', 'entreprise', 'promotion',
  'bureauetudes', 'maconnerie', 'terrassement', 'demolition', 'beton', 'metallique', 'charpente',
  'couverture', 'etancheite', 'isolation', 'acoustique', 'fauxplafond', 'plomberie', 'electricite',
  'climatisation', 'solaire', 'alarme', 'ascenseur', 'assainissement', 'debouchage', 'ferronnerie',
  'serrurerie', 'ebenisterie', 'piscine', 'echafaudage', 'signalisation', 'literie', 'renovation', 'banque',
  'autre'
));

-- ── 2. نفس المهن في «شركات نتّصل بها»، ومعها المهنتان اللي في القائمة هاذي وحدها ──
alter table partner_prospects drop constraint partner_prospects_trade_check;
alter table partner_prospects add constraint partner_prospects_trade_check check (trade is null or trade in (
  'materiaux', 'architecte', 'architecteinterieur', 'menuiserie', 'aluminium', 'vitrerie', 'peinture',
  'revetement', 'eclairage', 'cuisine', 'sanitaire', 'mobilier', 'jardin', 'entreprise', 'promotion',
  'bureauetudes', 'maconnerie', 'terrassement', 'demolition', 'beton', 'metallique', 'charpente',
  'couverture', 'etancheite', 'isolation', 'acoustique', 'fauxplafond', 'plomberie', 'electricite',
  'climatisation', 'solaire', 'alarme', 'ascenseur', 'assainissement', 'debouchage', 'ferronnerie',
  'serrurerie', 'ebenisterie', 'piscine', 'echafaudage', 'signalisation', 'literie', 'renovation', 'banque',
  'autre',
  'genie_civil', 'topographe'
));

-- ── 3. الباك المخصّص لمهن معيّنة: حتّى ستّين مهنة (كان عشرين، والقائمة ولّات خمسة وأربعين) ──
alter table packs drop constraint packs_trades_check;
alter table packs add constraint packs_trades_check check (trades is null or cardinality(trades) between 1 and 60);
