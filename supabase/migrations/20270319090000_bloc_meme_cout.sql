-- البناء بالبلوك: نفس كلفة التقليدي، أسرع (05/12/2026). صاحب المشروع: «دونك فرد فيهم هو البناء التقليدي، اما هو
-- اسرع … نحي لي الاشغال الكبرى اقل ب 15%، خليه لي فرد تكلفه اما اسرع وبرا».
--
-- النسبة تولّي صفر (تبقى إعداد في «المحاكي ← طرق البناء» كيف قبل)، وجملة «الكلفة أقلّ» في «كيفاش تخدم» تتبدّل.
-- replace() يبدّل الجملة كان لقاها برك: كان النصّ تبدّل من اللوحة يبقى كيما هو.

update construction_methods set
  discount_rate = 0,
  principle_ar = replace(principle_ar, 'الإنجاز أسرع، والكلفة أقلّ.', 'الإنجاز أسرع، بنفس كلفة البناء التقليدي.'),
  principle_fr = replace(principle_fr, 'L’exécution est plus rapide et le coût plus bas.', 'L’exécution est plus rapide, pour le même coût que la construction traditionnelle.')
where code = 'bloc';
