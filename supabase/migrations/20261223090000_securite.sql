-- السيكيوريتي (24/11/2026) — «ادرس لي السيكيورتي … خلينا نشوف شنو نعملوا في الرزن»، ثمّ «إيه، ابدا بالخمسة العاجلين».
--
-- رمز الاسترجاع بالإيميل يُحفظ معه العنوان اللي مشالو. قبل هذا، كي الحريف (حساب بلا إيميل) يستعمل الرمز، الإيميل
-- اللي يتسجّل في ملفّو كان يُقرأ من طلب الاسترجاع — والطلب ينجم يكتب فيه أيّ واحد يعرف الرقم، حتّى بعد ما مشى
-- الرمز. توّا: اللي يتسجّل هو العنوان اللي وصلو الرمز فعلاً، والرمز يثبت الصندوق.
alter table account_codes add column if not exists sent_to text;
alter table account_codes drop constraint if exists account_codes_sent_to_check;
alter table account_codes add constraint account_codes_sent_to_check check (sent_to is null or char_length(sent_to) <= 254);
