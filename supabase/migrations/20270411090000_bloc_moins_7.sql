-- البناء بالبلوك: الأشغال الكبرى أقلّ بـ7 % من التقليدي، والإنجاز أسرع (08/12/2026). صاحب المشروع: «أقل بالبلوك أقل ب7%».
-- كان «نفس الكلفة · أسرع» من 05/12/2026 (20270319090000_bloc_meme_cout.sql)، وقبلها 15 %.
--
-- النسبة تنقص من الأشغال الكبرى برك (الهيكل في الحاسبة الذكية)، كيما قالها على الـ15 %: «الباقي الكلّ كيف كيف».
-- تبقى إعداد في «المحاكي ← طرق البناء». وجملة «بنفس كلفة البناء التقليدي» في «كيفاش تخدم» تتبدّل.
-- replace() يبدّل الجملة كان لقاها برك: كان النصّ تبدّل من اللوحة يبقى كيما هو.

update construction_methods set
  discount_rate = 7,
  principle_ar = replace(principle_ar, 'الإنجاز أسرع، بنفس كلفة البناء التقليدي.', 'الإنجاز أسرع، والأشغال الكبرى أقلّ كلفة من البناء التقليدي.'),
  principle_fr = replace(principle_fr, 'L’exécution est plus rapide, pour le même coût que la construction traditionnelle.', 'L’exécution est plus rapide, et le gros œuvre coûte moins cher que la construction traditionnelle.')
where code = 'bloc';
