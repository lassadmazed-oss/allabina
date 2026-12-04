-- الخصم من المورد على فاتورة الباك (04/12/2026، سيف على الفاتورة FAC-2026-00005: «فما حاجة احنا عندنا 1% نتاع التاج … زيدها»).
-- الحريف يقتطعه من الخلاص ويسلّم شهادته من منصّة «تاج». الفاتورة تزيد سطرين تحت المجموع بالأداء: الخصم والصافي للخلاص.
-- النسبة 1 % (كانت 1,5 % قبل قانون المالية 2021) على المجموع بالأداء، كي يوصل السقف (1000 د بالأداء) ولّا أكثر.
-- يتبدّلو الزوز من إعدادات الباكات؛ النسبة صفر = بلا سطر. مبالغ الفاتورة المحفوظة ما تتبدّلش: الخصم يتحسب في العرض.
alter table pack_settings
  add column if not exists withholding_rate numeric(5, 2) not null default 1 check (withholding_rate between 0 and 100),
  add column if not exists withholding_threshold numeric(12, 3) not null default 1000 check (withholding_threshold between 0 and 1000000);
