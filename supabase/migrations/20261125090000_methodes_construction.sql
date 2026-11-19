-- طريقة البناء: التقليدي والبلوك — طلب صاحب المشروع (19/11/2026).
--
-- كلامه: «عندنا حاجة مهمّة برشا اللي هي البناء بالبلوك. عندنا زوز طرق في البناء: البناء
-- التقليدي والبناء بالبلوك. اعمل البناء بالبلوك أقلّ من البناء العادي بـ15% … موجود كلّ شيء
-- في المشروع القديم، تنجّم تستوردو … دي طريقة البناء: عندنا زوز طرق بناء».
--
-- النصوص (الاسم، ما يراه المواطن، المبدأ) منقولة من المشروع القديم (ترحيله 0031: النظامان
-- TRAD و BLOC_PPE). الجديد هنا رقم واحد: كم تنقص الكلفة عن التقليدي. هو إعدادٌ يُبدَّل من
-- لوحة المحاكي، لا رقم مكتوب في الشفرة. والجدول يقبل طريقة ثالثة بلا برمجة.

create table construction_methods (
  code text primary key check (code ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name_ar text not null check (length(trim(name_ar)) >= 2),
  name_fr text not null check (length(trim(name_fr)) >= 2),
  -- ما يراه المواطن: جملة أو جملتان، بلا هندسة
  summary_ar text not null,
  summary_fr text not null,
  -- «اكتشف طريقة البناء»
  principle_ar text,
  principle_fr text,
  -- كم تنقص كلفة البناء بهذه الطريقة عن التقليدي، بالمئة. صفر للتقليدي نفسه.
  discount_rate numeric(5, 2) not null default 0 check (discount_rate >= 0 and discount_rate <= 60),
  sort smallint not null default 0,
  is_active boolean not null default true,
  updated_by uuid references users (id),
  updated_at timestamptz not null default now()
);

insert into construction_methods (code, name_ar, name_fr, summary_ar, summary_fr, principle_ar, principle_fr, discount_rate, sort) values
  (
    'traditionnel', 'البناء التقليدي', 'Construction traditionnelle',
    'بناء بالطوب (الآجرّ) والنظام التقليدي للسقف.',
    'Maçonnerie en briques et plancher traditionnel.',
    'الطريقة الأكثر انتشاراً في تونس: هيكل خرساني، جدران بالآجرّ وسقف يُصبّ في الموقع. اليد العاملة متوفّرة في كلّ معتمدية، والموادّ تُشترى من أيّ نقطة بيع.',
    'La méthode la plus répandue en Tunisie : ossature en béton armé, murs en briques et plancher coulé sur place. La main-d’œuvre se trouve dans chaque délégation et les matériaux s’achètent dans n’importe quel comptoir.',
    0, 1
  ),
  (
    'bloc', 'البناء بالبلوك', 'Construction en blocs',
    'جدران ببلوك خرساني معياري، وسقف بعناصر مسبقة الصنع تُركَّب في الموقع.',
    'Murs en blocs béton modulaires et plancher en éléments préfabriqués posés sur place.',
    'نظام يعتمد بلوكات خرسانية معيارية مجوّفة، مع بلوكات عادية وأخرى خاصّة بالربط والتقوية. تُملأ بعض التجاويف بخرسانة تُصبّ في الموقع. السقف عناصر مسبقة الصنع تُركَّب ثمّ يُستكمل التسليح والصبّة حسب الدراسة الفنّية. الإنجاز أسرع، والكلفة أقلّ.',
    'Un système de blocs béton modulaires creux, avec des blocs courants et des blocs spéciaux de chaînage et de renfort. Certaines alvéoles sont remplies de béton coulé sur place. Le plancher est fait d’éléments préfabriqués posés puis complétés par le ferraillage et la dalle de compression, selon l’étude technique. L’exécution est plus rapide et le coût plus bas.',
    15, 2
  );

-- ── الطريقة تُحفظ مع ما يُحسب بها وما يُبنى بها ──────────────
alter table housing_simulations
  add column construction_method text not null default 'traditionnel' references construction_methods (code);
alter table client_projects
  add column construction_method text not null default 'traditionnel' references construction_methods (code);
alter table projects
  add column construction_method text not null default 'traditionnel' references construction_methods (code);

alter table construction_methods enable row level security;

revoke execute on all functions in schema public from public, anon, authenticated;
