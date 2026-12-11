-- «عون تجاري» = الشركات برك (11/12/2026، Saif: «لاجون دو بروسبكسيون عنده اكسيسيبيليتي يشوف لي فورنيسور … اما لي فاكتور ولي
-- ريفوني مشوفهمش … باش يعمل لنا حاجة واحدة … الفاكتور وحاجات تهم الكونتابيليتي ما تهمش الكوميرسيال»).
--
-- الدور يقعد بـ«يشوف الشركاء» (suppliers.read) وحدها: لوحة «الشركاء المحتملون»، المزوّدون، الباكات، وباب الزيارة (T3).
-- يتنحّاو منّو: الحرفاء (الاطّلاع، التسجيل، المطالب، الدخول، الإيميل، النماذج، وفلوس الحريف)، المشاريع، والكاتالوج.
-- الفواتير وطلبات الباكات والمداخيل يحرسهم الكود (lib/partner-office.ts): «يشوف الشركاء» وحدها ما عادش تحلّهم.
--
-- الحقوق اللي زادها المدير لشخص بعينو (بطاقة صلاحيات الشخص) ما تتمسّش. الحرفاء يقعدو عند المدير العامّ والمدير.
-- الرجوع: نفس الأسطر بـinsert (catalog.read, projects.read, citizens.read, citizens.register, citizens.requests,
-- citizens.access, citizens.email, citizens.models, citizens.finance).

delete from role_permissions rp
using roles r
where rp.role_id = r.id
  and r.code = 'agent_commercial'
  and rp.permission_code <> 'suppliers.read';

insert into role_permissions (role_id, permission_code)
select r.id, 'suppliers.read'
from roles r
where r.code = 'agent_commercial'
on conflict do nothing;
