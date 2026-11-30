-- الشركاء الموجودين للمنشورات (30/11/2026، «زيد الشركاء الموجودين توّا للمنشورات»).
-- المشغّل متاع 20270226090000 يجيب منشوراً كي يولّي الشريك فعّال؛ اللي كانو فعّالين قبلو ما جابوش.
-- هنا: كلّ شريك فعّال (موش «مثال») ما عندوش منشور يجيه منشور «يستنّى المصادقة»، بنفس ترتيب دخولو
-- (الأقدم في الأوّل، كيما صفّ المصادقة). اللي ما عندوش باك يخدم يقعد «موش ظاهر» حتّى يتفعّل باكو.
-- بيانات برك: لا دالّة لا جدول.
insert into social_posts (source_kind, supplier_id, created_at)
  select 'partner', s.id, now() + (row_number() over (order by s.created_at, s.id)) * interval '1 millisecond'
  from suppliers s
  where s.status = 'active'
    and s.company_name not like '%(مثال)'
    and not exists (select 1 from social_posts p where p.supplier_id = s.id)
  on conflict do nothing;
