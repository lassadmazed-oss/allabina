/**
 * نصوص طرق البناء كيما جات مع البرنامج (supabase/migrations/20261125100000_methodes_technique.sql). كي النصّ في القاعدة
 * مازال هو هذا، الصفحة تورّي كلام التصميم بالدارجة (lib/ds/methods-design.ts)؛ كي الإدارة تبدّلو، يبان كلامها هي.
 * مولّد من القاعدة المحلّية، ما تبدّلوش باليد.
 */
export type MethodOriginal = {
  summary_ar: string
  summary_fr: string
  time_note_ar: string | null
  time_note_fr: string | null
  principle_ar: string
  principle_fr: string
  excluded_ar: string | null
  excluded_fr: string | null
  /** السنة ← النصّ العربي */
  history: Record<string, string>
}

export const METHOD_ORIGINAL: Record<'traditionnel' | 'bloc', MethodOriginal> = {
  traditionnel: {
    summary_ar: 'بناء بالطوب (الآجرّ) والنظام التقليدي للسقف.',
    summary_fr: 'Maçonnerie en briques et plancher traditionnel.',
    time_note_ar: null,
    time_note_fr: null,
    principle_ar: 'الطريقة الأكثر انتشاراً في تونس: هيكل خرساني، جدران بالآجرّ وسقف يُصبّ في الموقع. اليد العاملة متوفّرة في كلّ معتمدية، والموادّ تُشترى من أيّ نقطة بيع.',
    principle_fr: 'La méthode la plus répandue en Tunisie : ossature en béton armé, murs en briques et plancher coulé sur place. La main-d’œuvre se trouve dans chaque délégation et les matériaux s’achètent dans n’importe quel comptoir.',
    excluded_ar: null,
    excluded_fr: null,
    history: {
      'الأصل': 'جدران حاملة من الحجر المحلّي بمُلاط الجير، والسقف خشب وقصب أو أقباء. ما زال قائماً في المدن العتيقة وفي دار جربة التقليدية — حجر بحري ومُلاط جير، بلا إسمنت ولا حديد.',
      'النقلة': 'دخلت الخرسانة المسلّحة فتبدّل توزيع الأدوار: الهيكل (أعمدة وجوائز) صار هو الحامل، والآجرّ المجوّف يسدّ بين الأعمدة ولا يحمل، والسقف يُصبّ في الموقع. هذا بالضبط ما تسمّيه الناس اليوم «البناء العادي» — وهو في الحقيقة أحدث من اسمه.',
      '1975–2024': 'عدد المساكن في تونس تضاعف أربع مرّات، ومساكن الغرفة الواحدة نزلت من 40,9٪ إلى 2,8٪. هذا التوسّع كلّه تقريباً بُني بهذه الطريقة: اليد العاملة التي تعرفها موجودة في كلّ معتمدية، وهذا سبب انتشارها لا جودتها.',
      'اليوم': '99,8٪ من المساكن جدرانها وسقوفها من الحجر والآجرّ والبلاطة والخرسانة. أمّا الجير التقليدي فخرج من الورشة العادية وصار في برامج حفظ التراث (القيروان)، والحجر ما بقاش يُستخرج للبناء اليومي.',
    },
  },
  bloc: {
    summary_ar: 'جدران ببلوك خرساني معياري، وسقف بعناصر مسبقة الصنع تُركَّب في الموقع.',
    summary_fr: 'Murs en blocs béton modulaires et plancher en éléments préfabriqués posés sur place.',
    time_note_ar: 'إنجاز أسرع: بلوك معياري للجدران، وسقف بعناصر جاهزة يربح الوقت.',
    time_note_fr: 'Exécution plus rapide : blocs modulaires pour les murs et plancher en éléments préfabriqués qui font gagner du temps.',
    principle_ar: 'نظام يعتمد بلوكات خرسانية معيارية مجوّفة، مع بلوكات عادية وأخرى خاصّة بالربط والتقوية. تُملأ بعض التجاويف بخرسانة تُصبّ في الموقع. السقف عناصر مسبقة الصنع تُركَّب ثمّ يُستكمل التسليح والصبّة حسب الدراسة الفنّية. الإنجاز أسرع، والأشغال الكبرى أقلّ كلفة من البناء التقليدي.',
    principle_fr: 'Un système de blocs béton modulaires creux, avec des blocs courants et des blocs spéciaux de chaînage et de renfort. Certaines alvéoles sont remplies de béton coulé sur place. Le plancher est fait d’éléments préfabriqués posés puis complétés par le ferraillage et la dalle de compression, selon l’étude technique. L’exécution est plus rapide, et le gros œuvre coûte moins cher que la construction traditionnelle.',
    excluded_ar: 'مقاومة الحريق المطلوبة أعلى من ساعة واحدة — يلزم نظام آخر',
    excluded_fr: 'Résistance au feu exigée supérieure à une heure — il faut un autre système',
    history: {
      '1852': 'في فرنسا يقترح François Coignet جدراناً من «béton aggloméré» ويقدّمها أرخص من البناء بالحجر. كنيسة Le Vésinet (1855–1864) أوّل شاهد كبير عليها. الفكرة إذن أوروبية وأقدم من البلوك نفسه.',
      '1889': 'في Chattanooga بالولايات المتحدة يسجّل Harmon S. Palmer براءة آلة تصنع بلوكاً خرسانياً مصمتاً. المصمت ثقيل ومكلّف، فلم ينتشر.',
      '1899': 'نفس الرجل يسجّل قالباً للبلوك المجوّف (براءة 674,874 سنة 1901). هذه النسخة هي التي نجحت: أخفّ، وأرخص، وتجويفها نفسه هو ما يسمح بتمرير الحديد وصبّ الربط داخله — وهو عين ما نستعمله اليوم.',
      '1907': 'في الولايات المتحدة وحدها قرابة ألف صانع بلوك مجوّف: الصناعة انتشرت في أقلّ من عشر سنوات. البلوك لم يكن تجربة، كان جواباً على حاجة إلى بناء سريع ورخيص.',
      '1942': 'في فرنسا تُسجَّل براءة لعنصر سقف يُركَّب بين الـpoutrelles (FR979974A، أولويّتها 1942 ونُشرت 1951). هذا أصل سقف «poutrelles + entrevous»: عناصر تُصنع في المعمل وتُركَّب في الموقع بدل قوالب خشب تُبنى ثمّ تُهدم.',
      'اليوم': 'الـpoutrelle خرسانة مسبقة الإجهاد (précontrainte par pré-tension)، والبلوك والـentrevous يُصنعان في تونس بـAvis Technique له مرجعه وتاريخه. كلّ رقم في هذه الصفحة — البحور والكمّيات والأبعاد — مأخوذ من تلك الوثائق.',
    },
  },
}
