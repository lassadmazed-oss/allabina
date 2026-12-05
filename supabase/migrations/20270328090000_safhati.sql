-- «صفحتي للعموم» كيما بعثها صاحب المشروع (05/12/2026، ملفّو al_labina (2).html)
--
-- الشريك يعمّر صفحتو، وفي الآخر يختار الباك ويقول كيفاش يحبّ يخلّص: تحويل بنكي، شيك، ولّا عند استلام
-- الفاتورة. الخلاص يقعد خارج المنصّة؛ هذي الخانة تقول للفريق برك شنوّة يحضّر قبل ما يتّصل بيه.
--
-- تتكتب مع طلب الباك (requested_pack) وتتفسّخ معاه (قبول ولّا تنحية). فارغة = ما قالش.
-- يزيد برك: ولا خانة تتنحّى، والنسخة القديمة من الموقع ما تقراهاش وما تتأثّرش.

alter table suppliers add column if not exists requested_payment text;

alter table suppliers drop constraint if exists suppliers_requested_payment_check;
alter table suppliers add constraint suppliers_requested_payment_check check (requested_payment is null or requested_payment in ('transfer', 'cheque', 'invoice'));
