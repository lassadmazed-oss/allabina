-- مسح جداول النسخ القديمة (أوديت 05/12/2026 العشية، المشكل 10). صاحب المشروع: «امسح جداول النسخ القديمة، سجل وانشر».
--
-- الثلاثة تعملو كنسخ قبل تبديلات قديمة تمّت وتثبّتت:
--   sauvegarde_metiers و sauvegarde_packs_trades ← 20261230090000_sans_metiers (مهنة كلّ شريك وقائمة مهن كلّ باك قبل)
--   sauvegarde_prospects_statuts                  ← 20270108120000_crm_partenaires (حالة كلّ شركة قبل المراحل الجديدة)
-- على الإنتاج 219 + 4 + 189 = 412 سطر، 80 KB، وحتّى view ولا دالّة ولا مفتاح ما يرجع ليهم. ما يقراهم حتّى كود.
-- قبل هذا الترحيل نسخة احتياطية كاملة للقاعدة (app1/backups) فيها الثلاثة كيف ما كانو.
--
-- restrict: كان شيء يرجع ليهم، الترحيل يطيح وما يتمحى شيء.

drop table if exists sauvegarde_metiers restrict;
drop table if exists sauvegarde_packs_trades restrict;
drop table if exists sauvegarde_prospects_statuts restrict;
