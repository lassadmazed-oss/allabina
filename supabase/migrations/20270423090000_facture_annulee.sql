-- «ألغي الفاتورة» حتّى المخلّصة (Saif 11/12/2026: «خلصت 12 شهر وهو حب يخلص الشهر … نحب نفسخ الفاكتور … مشيت بالغلط»،
-- ثمّ «ابنيها، الهديّة تمشي مع الشهر، وبلا خبر للشركة»).
--
-- قبل: فاتورة «تخلّصت» ما تتلغاش، والقاعدة تفرض (status = 'paid') = (paid_on is not null)، يعني الملغاة ما تنجمش تحفظ
-- نهار الخلاص. توّا: الفاتورة الملغاة تحفظ نهار الخلاص وطريقتو كتاريخ (تبان في الورقة وفي الـCSV)، وما تتحسبش في الفلوس
-- (كلّ الحسابات تقرا status = 'paid'). النمرة، الأرقام والسطر يقعدو: pack_invoices_guard ما تبدّلش (لا فسخ، لا تبديل
-- أرقام، لا رجوع من «ملغاة»). الخبر للشركة يخرج كان على 'paid' (on_pack_invoice_paid): الإلغاء ما يبعث شيء.

-- القيد القديم بلا اسم (اسمو يتولّد): يتلقى بالتعريف متاعو
do $$
declare
  c text;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'pack_invoices'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) like '%(status = ''paid''::text) = (paid_on IS NOT NULL)%'
  loop
    execute format('alter table pack_invoices drop constraint %I', c);
  end loop;
end $$;

alter table pack_invoices add constraint pack_invoices_paid_on_check check (
  (status = 'paid' and paid_on is not null)
  or (status = 'issued' and paid_on is null)
  or status = 'cancelled'
);
