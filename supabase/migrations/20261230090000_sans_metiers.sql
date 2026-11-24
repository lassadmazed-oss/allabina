-- المهن: نرجعو للقائمة اللي قبل، التسجيل بلا مهنة، والباكات بلا مهنة (24/11/2026).
-- قوله، ساعة بعد ما تنشرو الثلاثين مهنة: «شوف راهو نحي المهنة، خلي كاين مزود، فهمت؟ كانك زدت حاجة في
-- المهن نحيها.» ثمّ اختار الثلاثة: نحّي الثلاثين مهنة، الباكات بلا مهنة، والتسجيل بلا مهنة.
-- لا شيء يُمحى: شريكٌ ولّا شركة تسجّلت بمهنة من الثلاثين تولّي «مزوّد» (fournisseur)، وعمود
-- packs.trades يقعد فارغ.

-- ── 0. نسخة من اللي يتبدّل، قبل ما يتبدّل ──
-- النشر تمّ بلا نسخة احتياطية كاملة (مفاتيح تشفير النسخ ما تولّدوش بعد): المهنة متاع كلّ شريك وكلّ شركة،
-- وقائمة المهن متاع كلّ باك، تتحفظ هنا كيما كانت. الرجوع سطر بسطر من الجدولين هاذوما.
create table sauvegarde_metiers as
  select 'suppliers'::text as table_name, id::text as row_id, trade from suppliers
  union all
  select 'partner_prospects'::text, id::text, trade from partner_prospects;
create table sauvegarde_packs_trades as select code, trades from packs;
-- مغلقان كبقيّة الجداول: لا يُقرآن بالمفتاح العمومي
alter table sauvegarde_metiers enable row level security;
alter table sauvegarde_packs_trades enable row level security;

-- ── 1. الشريك: القائمة اللي قبل، ومعها «مزوّد» للّي يسجّل من غير ما يختار صنف ──
update suppliers set trade = 'fournisseur' where trade = any (array[
  'entreprise', 'promotion', 'bureauetudes', 'maconnerie', 'terrassement', 'demolition', 'beton', 'metallique',
  'charpente', 'couverture', 'etancheite', 'isolation', 'acoustique', 'fauxplafond', 'plomberie', 'electricite',
  'climatisation', 'solaire', 'alarme', 'ascenseur', 'assainissement', 'debouchage', 'ferronnerie', 'serrurerie',
  'ebenisterie', 'piscine', 'echafaudage', 'signalisation', 'literie', 'renovation'
]);
alter table suppliers drop constraint suppliers_trade_check;
alter table suppliers add constraint suppliers_trade_check check (trade in (
  'fournisseur', 'materiaux', 'architecte', 'architecteinterieur', 'menuiserie', 'aluminium', 'vitrerie',
  'peinture', 'revetement', 'eclairage', 'cuisine', 'sanitaire', 'mobilier', 'jardin', 'banque', 'autre'
));

-- ── 2. نفس الشيء في «شركات نتّصل بها»، والمهنتان اللي في القائمة هاذي وحدها ──
update partner_prospects set trade = 'fournisseur' where trade = any (array[
  'entreprise', 'promotion', 'bureauetudes', 'maconnerie', 'terrassement', 'demolition', 'beton', 'metallique',
  'charpente', 'couverture', 'etancheite', 'isolation', 'acoustique', 'fauxplafond', 'plomberie', 'electricite',
  'climatisation', 'solaire', 'alarme', 'ascenseur', 'assainissement', 'debouchage', 'ferronnerie', 'serrurerie',
  'ebenisterie', 'piscine', 'echafaudage', 'signalisation', 'literie', 'renovation'
]);
alter table partner_prospects drop constraint partner_prospects_trade_check;
alter table partner_prospects add constraint partner_prospects_trade_check check (trade is null or trade in (
  'fournisseur', 'materiaux', 'architecte', 'architecteinterieur', 'menuiserie', 'aluminium', 'vitrerie',
  'peinture', 'revetement', 'eclairage', 'cuisine', 'sanitaire', 'mobilier', 'jardin', 'banque', 'autre',
  'genie_civil', 'topographe'
));

-- ── 3. الباكات بلا مهنة: كلّ باك لكلّ المهن، والإدارة ما عادش تخصّص ──
update packs set trades = null where trades is not null;
alter table packs drop constraint packs_trades_check;
alter table packs add constraint packs_trades_check check (trades is null);
