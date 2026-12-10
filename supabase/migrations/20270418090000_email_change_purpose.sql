-- تبديل إيميل الدخول بكود يمشي للإيميل الجديد (صاحب المشروع 10/12/2026: «يبدّلو … الإيميل … كيما الحريف، نظيف»).
-- نعيد استعمال جدول account_codes متاع الاسترجاع، ونزيدو purpose = 'email_change' برك. إضافة محضة: توسيع قيد CHECK،
-- ما تخسّرش ولا تمسّ أيّ سطر موجود. الإيميل الجديد يُحفظ في العمود sent_to (موجود من ميقراسيون الاسترجاع).
alter table account_codes drop constraint if exists account_codes_purpose_check;
alter table account_codes add constraint account_codes_purpose_check check (purpose in ('activation', 'reset', 'email_change'));
