-- نماذج المساكن القديمة للمنشورات (30/11/2026، «زيد نماذج المساكن القديمة للمنشورات»).
-- 20270220090000 جاب برك النماذج المنشورة في الثلاث أيّام اللي قبلو (العشرة متاع البلّار)؛ القدم ما جاوش.
-- هنا: كلّ نموذج منشور ما عندوش منشور (ولا حتّى مرفوض ولّا تنشر) يجيه منشور «يستنّى المصادقة»،
-- بترتيب نشرو (الأقدم في الأوّل، كيما صفّ المصادقة). النصّ يقول «صور توضيحية» كيما العادة.
-- بيانات برك: لا دالّة لا جدول.
insert into social_posts (source_kind, model_id, created_at)
  select 'model', h.id, now() + (row_number() over (order by h.published_at nulls first, h.created_at, h.id)) * interval '1 millisecond'
  from house_models h
  where h.status = 'published'
    and not exists (select 1 from social_posts p where p.model_id = h.id)
  on conflict do nothing;
