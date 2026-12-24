-- التقسيط: تسبقة 30 % برك في الموقع الكلّ، بلا 40 % (سيف 24/12/2026: «in the website only the offre of 30 percent only no
-- 40 … in the whole website»، ثمّ «ابدا»). الموقع يقرا الدفعات من هنا (lib/facilite.ts)، فالجملة «تدفع 30 % في الأوّل،
-- والباقي على 18 شهر، بلا زيادة» والأمثلة والمحاكي والديفي المطبوع يتبعوها وحدهم.
-- كي الإدارة تكون بدّلت الدفعات لحاجة أخرى غير 30 و40، ما نمسّوهاش.
alter table simulator_settings alter column facilite_downs set default '{30}';
update simulator_settings
   set facilite_downs = '{30}', updated_at = now()
 where facilite_downs = '{30,40}';
