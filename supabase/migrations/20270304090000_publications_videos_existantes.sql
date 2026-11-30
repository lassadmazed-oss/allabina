-- الفيديوات القديمة متاع المونتاج للمنشورات (30/11/2026، «زيد الفيديوات القديمة متاع المونتاج للمنشورات»).
-- 20270223090000 جاب برك الفيديوات النهائية اللي ما تنشرت في حتّى شبكة؛ اللي تنشرت في شبكة وحدة على الأقلّ ما جاتش.
-- هنا: كلّ فيديو نهائي موش منحّى ما عندوش منشور (ولا حتّى مرفوض ولّا تنشر) يجيه منشور «يستنّى المصادقة»،
-- بترتيب تطليعو (الأقدم في الأوّل). الشبكة اللي تنشر فيها قبل من «المونتاج والنشر» تاخذ رابطها وما تتعاودش
-- (lib/social-publish.ts، قبل تيك توك وقبل ربط Meta).
-- بيانات برك: لا دالّة لا جدول.
insert into social_posts (source_kind, video_media_id, created_at)
  select 'video', m.id, now() + (row_number() over (order by m.created_at, m.id)) * interval '1 millisecond'
  from site_media m
  where m.is_final
    and m.discarded_at is null
    and not exists (select 1 from social_posts p where p.video_media_id = m.id)
  on conflict do nothing;
