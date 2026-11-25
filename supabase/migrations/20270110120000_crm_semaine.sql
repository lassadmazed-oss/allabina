-- الـCRM متاع الشركاء، الدفعة الثانية (25/11/2026): أدوات الأسبوع الأوّل في خطّته — «المنسّق يوزّع القوائم»،
-- «الفريق التجاري يحضّر أول قائمة صفاقس»، «دعوة للفضاء → متابعة التفعيل»، و«التقرير اللي يهمّك» نهار الجمعة.
--
-- الدعوة: رابط تسجيل خاصّ بالجهة (`invite_token`). اللي يسجّل منّو يتربط حسابو بالبطاقة وحدو، والبطاقة تولّي
-- «بيانات قيد المراجعة». الرابط ما يخدمش كي البطاقة مربوطة ولّا مرفوضة. إضافي: لا شيء قديم يتبدّل.

alter table partner_prospects
  add column invite_token text,
  add column invited_at timestamptz;

-- الرابط عشوائي (18 بايت، base64url = 24 حرف): يتلقى بيه وحدو، فلازمو يكون وحيد
create unique index partner_prospects_invite_token_key on partner_prospects (invite_token) where invite_token is not null;
alter table partner_prospects add constraint partner_prospects_invite_token_shape check (invite_token is null or invite_token ~ '^[A-Za-z0-9_-]{24}$');

-- «قائمة صفاقس 1»: كلّ دفعة مدخلة من Excel تحمل اسمها في المصدر، والقائمة والتقرير يفلترو بيه
create index partner_prospects_source_idx on partner_prospects (source);
