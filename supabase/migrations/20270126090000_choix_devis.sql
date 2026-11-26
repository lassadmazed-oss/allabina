-- الاختيارات في نفس الديفي (26/11/2026).
--
-- مراجعة صاحب المشروع للكرّاس: «الـmétré والكاتالوج يصبّوا في نفس الديفي … وخلي القطعة المختارة تعوّض
-- مرجع المادة في بندها. بيّن هل التركيب داخل السعر أو في سطر وحده» · «إذا الحريف زاد جليز لشطر التشطيب،
-- المادة والتركيب يظهروا كل واحد مرّة واحدة». ثمّ: «باهي كمّل الاختيارات في نفس الديفي».
--
-- كلّ صنف اختيارات يتربط ببند من مكتبة البنود: البند يعطي التركيب (اليد العاملة)، والقطعة اللي اختارها
-- الحريف تعوّض سلعتو. صنف بلا بند (الإضاءة، المطبخ، الأثاث، الحديقة) يدخل سطر وحدو، بلا تركيب محسوب.
-- الربط الأوّل من عندنا، يتبدّل من «كاتالوج الاختيارات».

alter table choice_categories
  add column work_item_code text references work_items (code) on update cascade on delete set null;

comment on column choice_categories.work_item_code is 'بند المكتبة اللي يعطي التركيب، والقطعة تعوّض سلعتو؛ null = سطر وحدو بلا تركيب';

update choice_categories c
   set work_item_code = m.item
  from (values
    ('peinture', '5.1'),
    ('revetement-sol', '3.2'),
    ('faience', '3.5'),
    ('portes', '7.1'),
    ('fenetres', '8.1'),
    ('sanitaire', '6.4')
  ) as m (category, item)
 where c.code = m.category
   and exists (select 1 from work_items w where w.code = m.item);

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
