-- التقارير القديمة متاع الحضيرة للمنشورات (30/11/2026، «زيد التقارير القديمة متاع الحضيرة للمنشورات»).
-- المشغّل متاع 20270226090000 يجيب منشور «تقدّم الأشغال» كي يتصادق التقرير؛ اللي تصادقو قبلو ما جابوش.
-- هنا: كلّ تقرير مصادق عليه وفيه تصويرة موش منحّاة، وما عندوش منشور، يجيه منشور «يستنّى المصادقة»،
-- بترتيب نهار التقرير (الأقدم في الأوّل، كيما صفّ المصادقة). نفس شرط المشغّل بالضبط.
-- التصاور تقعد مسكّرة على العموم حتّى يتصادق على المنشور.
-- بيانات برك: لا دالّة لا جدول.
insert into social_posts (source_kind, report_id, created_at)
  select 'progress', r.id, now() + (row_number() over (order by r.report_date, r.created_at, r.id)) * interval '1 millisecond'
  from site_reports r
  where r.status = 'validated'
    and exists (select 1 from site_media m where m.report_id = r.id and m.kind = 'photo' and m.discarded_at is null)
    and not exists (select 1 from social_posts p where p.report_id = r.id)
  on conflict do nothing;
