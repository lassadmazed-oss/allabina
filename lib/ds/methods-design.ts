import { DEFAULT_METHOD, isFaster, type ConstructionMethod, type ElementScope } from '@/lib/construction'
import type { PxPhotoKey } from '@/lib/ds/prix-design'
import { METHOD_ORIGINAL } from '@/lib/ds/methods-original'

/**
 * «طرق البناء» (methodes.html، methode-bloc.html، methode-traditionnel.html): اللي في التصميم وما هوش في القاعدة —
 * الكلام بالدارجة، المراحل الأربعة بتصاورها، عناوين التاريخ وأرقامو، والتصاور. القاعدة تقعد هي المرجع: كي نصّها مازال
 * الأصل (lib/ds/methods-original.ts) يبان كلام التصميم، وكي الإدارة تبدّلو يبان كلامها (designOr).
 *
 * التصاور: CSP (img-src 'self') ما تخلّيش تصاور Unsplash اللي في التصميم — تبدّلو بأقرب تصويرة محلّية (public/ds).
 */

/** [عربي، فرنسي] */
export type T2 = readonly [string, string]

/** القالب: البلوك ولّا التقليدي. طريقة جديدة من الإدارة تاخذ الأقرب: «أسرع» ← قالب البلوك، وإلّا التقليدي */
export type MxKind = 'bloc' | 'traditionnel'
export const mxKind = (m: Pick<ConstructionMethod, 'code' | 'duration_gain_rate' | 'time_note_ar' | 'time_note_fr'>): MxKind =>
  m.code === 'bloc' ? 'bloc' : m.code === DEFAULT_METHOD ? 'traditionnel' : isFaster(m) ? 'bloc' : 'traditionnel'

/** طريقة مرسومة في التصميم (كلامها مكتوب): البلوك والتقليدي. الأخرى بكلام القاعدة وحدو */
export const designed = (code: string): code is MxKind => code === 'bloc' || code === DEFAULT_METHOD

export const originalOf = (code: string) => (designed(code) ? METHOD_ORIGINAL[code] : null)

/** صورة من صور التصميم بالـalt متاعها */
export type MxPhoto = { photo: PxPhotoKey; alt: T2; pos?: string }

// ───────────────────────────────────────────────── methodes.html

export const MT_CARD: Record<MxKind, { icon: string; desc: T2; plus: T2; short: T2; sub: T2 }> = {
  traditionnel: {
    icon: 'wall',
    desc: ['حيوط بالآجر (الطوب)، وسقف بالطريقة التقليدية اللي يعرفها الكلّ.', 'Des murs en briques, et un plancher à l’ancienne que tout le monde connaît.'],
    plus: ['هي المرجع: عليها نحسبو الأسوام الكلّ.', 'C’est la référence : tous nos prix sont calculés sur elle.'],
    short: ['التقليدي', 'Traditionnelle'],
    sub: ['حيوط آجر وسقف تقليدي', 'Murs en briques, plancher traditionnel'],
  },
  bloc: {
    icon: 'bricks',
    desc: ['حيوط ببلوك خرساني معياري، وسقف بعناصر مصنوعة من قبل تتركّب في الورشة.', 'Des murs en blocs béton modulaires, et un plancher fait d’éléments préfabriqués posés sur le chantier.'],
    plus: ['يربح الوقت: البلوك قياس واحد والسقف يجي جاهز.', 'Gain de temps : un seul format de bloc, et le plancher arrive prêt.'],
    short: ['البلوك', 'En blocs'],
    sub: ['حيوط بلوك وسقف جاهز', 'Murs en blocs, plancher préfabriqué'],
  },
}

// ───────────────────────────────────────────────── methode-bloc.html / methode-traditionnel.html

export type MxStep = MxPhoto & { icon: string; t: T2; p: T2 }

/** محطّة في التاريخ كيما رسمها التصميم. `body`: بالدارجة، و{{…}} مقطع لاتيني ولّا رقم (bdi) */
export type MxEvent = {
  title: T2
  body: string
  photo?: MxPhoto
  /** بطاقة أرقام بلاصة التصويرة (التقليدي) */
  stat?: { dark?: boolean; rows: { b: string | readonly [string, string]; s: T2; col?: boolean }[] }
  now?: boolean
}

export type MxCopy = {
  lead: T2
  soft?: T2
  collage: { main: MxPhoto; sm: MxPhoto; cap: T2; capIcon: string; sticker: string }
  how: { title: T2; lede: T2; steps: MxStep[] }
  spec: { photo: MxPhoto; title: T2; lede: T2 }
  docs: { title: T2; lede: T2 }
  hist: { kick: T2; title: T2; lede: T2; events: Record<string, MxEvent> }
  /** «قريباً» كي ما فمّاش قصّة منشورة بعد */
  soon: { t: T2; p: T2 }
  /** بطاقتها في «الطريقة الأخرى» من صفحة الطريقة الأخرى */
  other: { p: T2; photo: PxPhotoKey }
  cta: { title: T2; p: T2; go: T2 }
}

export const MX: Record<MxKind, MxCopy> = {
  bloc: {
    lead: [
      'حيوط ببلوك خرساني بقياس موحّد، وسقف بعناصر تتصنع في المعمل وتتركّب في الحضيرة. تخلّص كيف التقليدي بالضبط، والخدمة توفى قبل.',
      'Des murs en blocs béton au format unique, et un plancher fabriqué en usine puis posé sur le chantier. Vous payez exactement comme en traditionnel, et le chantier finit plus tôt.',
    ],
    collage: {
      main: { photo: 'projExtension', alt: ['توسعة دار بحيوط من البلوك الخرساني، والسقالة مازالت قدّامها', 'Extension de maison en blocs béton, l’échafaudage encore devant'] },
      sm: { photo: 'calcHaykal', alt: ['راس عمود خرسانة يخرج منه الحديد', 'Tête de poteau en béton d’où sortent les armatures'] },
      cap: ['حيوط بالبلوك الخرساني', 'Murs en blocs béton'],
      capIcon: 'bricks',
      sticker: 'stopwatch',
    },
    how: {
      title: ['من المعمل للحضيرة، في أربعة مراحل', 'De l’usine au chantier, en quatre étapes'],
      lede: ['البلوك والسقف يجيو مصنوعين بالقياس، والحضيرة تركّب وتكمّل. هذا وين يتربح الوقت.', 'Blocs et plancher arrivent fabriqués sur mesure ; le chantier pose et complète. C’est là que se gagne le temps.'],
      steps: [
        {
          photo: 'projRenovation',
          pos: 'center 20%',
          alt: ['دار بطابق فوقاني حيوطو بالبلوك الخرساني المجوّف', 'Maison dont l’étage est monté en blocs béton creux'],
          icon: 'brick-grey',
          t: ['بلوك مجوّف بقياس واحد', 'Un bloc creux, un seul format'],
          p: ['الحيط يطلع ببلوك خرساني مجوّف متاع معمل: فيه البلوك العادي، وفيه أنواع خاصّة للربط والتقوية.', 'Le mur monte en blocs béton creux d’usine : des blocs courants, et des blocs spéciaux de chaînage et de renfort.'],
        },
        {
          photo: 'calcHaykal',
          alt: ['حديد يخرج من خرسانة تصبّت في الحضيرة', 'Armatures sortant d’un béton coulé sur le chantier'],
          icon: 'hardhat',
          t: ['خرسانة في قلب البلوك', 'Du béton au cœur du bloc'],
          p: ['في بلايص محسوبة نعدّيو الحديد في تجاويف البلوك ونعمّروها بخرسانة تتصبّ في الحضيرة، فالحيط يتشدّ.', 'À des endroits calculés, on passe l’acier dans les alvéoles et on les remplit de béton coulé sur place : le mur se raidit.'],
        },
        {
          photo: 'chantier3',
          alt: ['خدّامة فوق سقف بالبوتريل والانتروفو قبل الصبّة', 'Ouvriers sur un plancher poutrelles-entrevous avant le coulage'],
          icon: 'floor',
          t: ['سقف يجي جاهز', 'Un plancher qui arrive prêt'],
          p: ['البوتريل والانتروفو يتصنعو في المعمل ويتركّبو في البلاصة، بلا قوالب خشب تتبنى وبعد تتهدّ.', 'Poutrelles et entrevous sont faits en usine et posés sur place, sans coffrage en bois à monter puis démonter.'],
        },
        {
          photo: 'concretePour',
          pos: 'center 40%',
          alt: ['خدّام يسوّي الخرسانة بعد الصبّة', 'Ouvrier lissant le béton après le coulage'],
          icon: 'blueprint',
          t: ['تسليح وصبّة كيما الدراسة', 'Ferraillage et dalle selon l’étude'],
          p: ['بعد التركيب نكمّلو حديد السقف والصبّة متاعو، كيما قرّر المهندس في الدراسة الفنّية متاع مشروعك.', 'Après la pose, on complète l’acier et la dalle de compression, comme l’a décidé l’ingénieur dans l’étude technique de votre projet.'],
        },
      ],
    },
    spec: {
      photo: { photo: 'projRenovation', pos: 'center 25%', alt: ['حيط من البلوك الخرساني الرمادي', 'Mur en blocs béton gris'] },
      title: ['الأرقام اللي يلزمك تعرفها', 'Les chiffres à connaître'],
      lede: ['من الوثائق الفنّية متاع المصنّع: سماكة الحيوط، النار، اللّياسة والمعايير.', 'Tirés des documents techniques du fabricant : épaisseur des murs, feu, enduit et normes.'],
    },
    docs: {
      title: ['آراء فنّية تونسية، بمراجعها', 'Des avis techniques tunisiens, avec leurs références'],
      lede: ['كل عنصر عندو Avis Technique بمرجع وتاريخ. المنصّة تعرض أرقامها، والمهندس هو اللي يقرّر في كل مشروع.', 'Chaque élément a son Avis Technique, référencé et daté. La plateforme affiche ses chiffres ; l’ingénieur décide pour chaque projet.'],
    },
    hist: {
      kick: ['من وين جا', 'D’où il vient'],
      title: ['البلوك عمرو أكثر من قرن', 'Le bloc a plus d’un siècle'],
      lede: ['فكرة أوروبية، صناعة أمريكية، وسقف فرنسي. واليوم يتصنع في تونس.', 'Une idée européenne, une industrie américaine, un plancher français. Et aujourd’hui, il est fabriqué en Tunisie.'],
      events: {
        '1852': {
          title: ['الفكرة تبدا في فرنسا', 'L’idée naît en France'],
          body: '{{François Coignet}} يقترح حيوط بـ«{{béton aggloméré}}» أرخص من الحجر. كنيسة {{Le Vésinet}} ({{1855–1864}}) أوّل شاهد كبير عليها.',
        },
        '1889': {
          title: ['أوّل بلوك… مصمت', 'Le premier bloc… plein'],
          body: 'في {{Chattanooga}} الأمريكية، {{Harmon S. Palmer}} ياخذ براءة على ماكينة تصنع بلوك خرسانة مصمت. تقيل وغالي، فما مشاش.',
        },
        '1899': {
          title: ['التجويف اللي بدّل كلّ شي', 'L’alvéole qui a tout changé'],
          body: 'نفس الراجل يعمل قالب البلوك المجوّف (براءة {{674,874}} في {{1901}}): أخفّ وأرخص، والتجويف يعدّي الحديد ويتعمّر بالخرسانة. هو بيدو اللي نخدمو بيه اليوم.',
        },
        '1907': {
          title: ['ولّات صناعة', 'Une vraie industrie'],
          body: 'في أمريكا وحدها قريب ألف صانع بلوك مجوّف، في أقلّ من عشرة سنين. ما كانتش تجربة: كانت جواب على حاجة لبناء سريع وبسوم أقلّ.',
        },
        '1942': {
          title: ['السقف يولّي جاهز', 'Le plancher arrive prêt'],
          body: 'براءة فرنسية لعنصر سقف يتركّب بين الـ{{poutrelles}} ({{FR979974A}}، تنشرت في {{1951}}). من غادي جا سقف البوتريل والانتروفو: يتصنع في المعمل، بلا قوالب خشب.',
        },
        اليوم: {
          now: true,
          photo: { photo: 'projRenovation', pos: 'center 30%', alt: ['طابق فوقاني يطلع بالبلوك الخرساني', 'Un étage qui monte en blocs béton'] },
          title: ['يتصنع في تونس', 'Fabriqué en Tunisie'],
          body: 'البوتريل خرسانة مسبقة الإجهاد ({{pré-tension}})، والبلوك والانتروفو يتصنعو في تونس بآراء فنّية عندها مراجع وتواريخ.',
        },
      },
    },
    soon: {
      t: ['حضاير بالبلوك، بالصور', 'Des chantiers en blocs, en photos'],
      p: ['قريب تلقى هنا حضاير اللّبنة بالبلوك، بالصور والفيديو، مرحلة بمرحلة.', 'Bientôt ici : les chantiers Al Labina en blocs, en photos et en vidéo, étape par étape.'],
    },
    other: { p: ['نفس الكلفة، والخدمة أسرع: بلوك خرساني بقياس واحد وسقف يجي جاهز من المعمل.', 'Même coût, chantier plus rapide : un bloc béton au format unique et un plancher qui arrive prêt de l’usine.'], photo: 'projExtension' },
    cta: {
      title: ['قدّاش تتكلّف دارك بالبلوك؟', 'Combien coûte votre maison en blocs ?'],
      p: ['حطّ المساحة والطوابق في السيمولاتور، واختار البلوك في خطوة الهيكل.', 'Indiquez la surface et les étages dans le simulateur, et choisissez les blocs à l’étape de la structure.'],
      go: ['احسب بالبلوك', 'Calculer en blocs'],
    },
  },
  traditionnel: {
    lead: [
      'هيكل بالخرسانة المسلّحة، حيوط بالآجر، وسقف يتصبّ في البلاصة. هي الطريقة اللي يعرفها كل صنايعي، وعليها نحسبو الأسوام الكلّ.',
      'Une ossature en béton armé, des murs en briques et un plancher coulé sur place. C’est la méthode que connaît chaque artisan, et tous nos prix sont calculés sur elle.',
    ],
    soft: ['الأكثر انتشاراً', 'La plus répandue'],
    collage: {
      main: { photo: 'chantierHero', alt: ['دار في طور البناء: هيكل خرسانة وخدّامة في الحضيرة', 'Maison en construction : ossature en béton et ouvriers sur le chantier'] },
      sm: { photo: 'chantier2', pos: 'center 30%', alt: ['يد صنايعي تبني حيط بالآجر الأحمر', 'La main d’un maçon qui monte un mur en briques rouges'] },
      cap: ['هيكل خرسانة وحيوط آجر', 'Ossature béton, murs en briques'],
      capIcon: 'wall',
      sticker: 'bricks',
    },
    how: {
      title: ['الهيكل يهزّ، والآجر يسدّ', 'L’ossature porte, la brique ferme'],
      lede: ['أكثر طريقة منتشرة في تونس، والسبب بسيط: الصنايعية والموادّ موجودين في كل بلاصة.', 'La méthode la plus répandue en Tunisie, pour une raison simple : artisans et matériaux sont partout.'],
      steps: [
        {
          photo: 'phaseStructure',
          alt: ['هيكل عمارة بالخرسانة والآجر يعمّر بين الأعمدة', 'Ossature en béton, la brique remplit entre les poteaux'],
          icon: 'crane',
          t: ['هيكل بالخرسانة المسلّحة', 'Une ossature en béton armé'],
          p: ['الأعمدة والجوائز هوما اللي يحملو الدار. يتصبّو في البلاصة بالحديد والخرسانة.', 'Poteaux et poutres portent la maison. Ils sont coulés sur place, acier et béton.'],
        },
        {
          photo: 'chantier1',
          alt: ['صنايعي في بيت حيوطها بالآجر', 'Un artisan dans une pièce aux murs en briques'],
          icon: 'brick-yellow',
          t: ['حيوط بالآجر', 'Des murs en briques'],
          p: ['الآجر المجوّف يعمّر بين الأعمدة: يسكّر ويقسم البيوت، أمّا الحمل فعلى الهيكل.', 'La brique creuse remplit entre les poteaux : elle ferme et cloisonne, la charge reste sur l’ossature.'],
        },
        {
          photo: 'chantier3',
          alt: ['خدّامة يصبّو في سقف دار', 'Ouvriers coulant le plancher d’une maison'],
          icon: 'floor',
          t: ['سقف يتصبّ في البلاصة', 'Un plancher coulé sur place'],
          p: ['السقف يتحضّر ويتصبّ في الحضيرة، في نفس الدار، كيما تعوّد الصنايعية.', 'Le plancher est préparé et coulé sur le chantier, dans la maison même, comme en ont l’habitude les artisans.'],
        },
        {
          photo: 'apropos',
          alt: ['مهندس وصنايعي يراجعو البلان في الحضيرة', 'Un ingénieur et un artisan relisent le plan sur le chantier'],
          icon: 'handshake',
          t: ['صنايعية وموادّ في كل بلاصة', 'Artisans et matériaux partout'],
          p: ['اليد العاملة موجودة في كل معتمدية، والموادّ تشريها من أيّ نقطة بيع قريبة منك.', 'La main-d’œuvre se trouve dans chaque délégation, et les matériaux s’achètent dans n’importe quel point de vente proche.'],
        },
      ],
    },
    spec: {
      photo: { photo: 'chantier2', pos: 'center 30%', alt: ['حيط بالآجر الأحمر', 'Mur en briques rouges'] },
      title: ['الأرقام اللي يلزمك تعرفها', 'Les chiffres à connaître'],
      lede: ['من الوثائق الفنّية متاع المصنّع.', 'Tirés des documents techniques du fabricant.'],
    },
    docs: {
      title: ['وثائق المصنّع، بمراجعها', 'Les documents du fabricant, avec leurs références'],
      lede: ['المنصّة تعرض أرقامها، والمهندس هو اللي يقرّر في كل مشروع.', 'La plateforme affiche leurs chiffres ; l’ingénieur décide pour chaque projet.'],
    },
    hist: {
      kick: ['من وين جات', 'D’où elle vient'],
      title: ['«البناء العادي» أحدث من اسمو', '« La construction ordinaire » est plus récente que son nom'],
      lede: ['من حيوط الحجر والجير، للهيكل والآجر اللي يبني بيه الناس اليوم.', 'Des murs de pierre et de chaux à l’ossature et la brique d’aujourd’hui.'],
      events: {
        الأصل: {
          photo: { photo: 'tilesTrad', alt: ['مدخل دار قديمة بجليز تقليدي', 'Entrée d’une maison ancienne aux carreaux traditionnels'] },
          title: ['حجر وجير', 'Pierre et chaux'],
          body: 'حيوط حاملة بالحجر المحلّي وملاط الجير، والسقف خشب وقصب ولّا أقباء. مازالت واقفة في المدن العتيقة وفي دار جربة: حجر بحري وجير، بلا إسمنت وبلا حديد.',
        },
        النقلة: {
          photo: { photo: 'calcHaykal', alt: ['راس عمود خرسانة مسلّحة يخرج منه الحديد', 'Tête de poteau en béton armé d’où sortent les armatures'] },
          title: ['الخرسانة تبدّل الأدوار', 'Le béton redistribue les rôles'],
          body: 'مع الخرسانة المسلّحة ولّى الهيكل (أعمدة وجوائز) هو اللي يحمل، والآجر المجوّف يسدّ بين الأعمدة، والسقف يتصبّ في البلاصة. هذا اللي نسمّيوه اليوم «البناء العادي».',
        },
        '1975–2024': {
          stat: {
            rows: [
              { b: '×4', s: ['عدد المساكن في تونس', 'logements en Tunisie'] },
              { b: ['40,9٪', '2,8٪'], s: ['مساكن بيت وحدة', 'logements d’une seule pièce'], col: true },
            ],
          },
          title: ['التوسّع الكبير', 'La grande expansion'],
          body: 'تقريباً الكلّ تبنى بالطريقة هاذي، خاطر الصنايعية اللي يعرفوها موجودين في كل معتمدية. هذا سبب انتشارها، موش جودتها.',
        },
        اليوم: {
          stat: { dark: true, rows: [{ b: '99,8٪', s: ['من المساكن حيوطها وسقوفها بالحجر والآجر والبلاطة والخرسانة', 'des logements ont murs et toitures en pierre, brique, dalle et béton'], col: true }] },
          title: ['الجير ولّى تراث', 'La chaux devient patrimoine'],
          body: 'الجير التقليدي خرج من الحضيرة العادية وولّى في برامج حفظ التراث (القيروان)، والحجر ما عادش يتقصّ للبناء اليومي.',
        },
      },
    },
    soon: {
      t: ['حضاير بالتقليدي، بالصور', 'Des chantiers traditionnels, en photos'],
      p: ['قريب تلقى هنا حضاير اللّبنة بالطريقة التقليدية، بالصور والفيديو، مرحلة بمرحلة.', 'Bientôt ici : les chantiers Al Labina en traditionnel, en photos et en vidéo, étape par étape.'],
    },
    other: { p: ['هيكل خرسانة، حيوط بالآجر وسقف يتصبّ في البلاصة: الطريقة اللي بنات أغلب ديار تونس.', 'Ossature en béton, murs en briques et plancher coulé sur place : la méthode qui a bâti la plupart des maisons tunisiennes.'], photo: 'phaseStructure' },
    cta: {
      title: ['قدّاش تتكلّف دارك بالتقليدي؟', 'Combien coûte votre maison en traditionnel ?'],
      p: ['حطّ المساحة والطوابق في السيمولاتور، والتقليدي هو الاختيار الأوّل في خطوة الهيكل.', 'Indiquez la surface et les étages dans le simulateur : le traditionnel est le premier choix à l’étape de la structure.'],
      go: ['احسب بالتقليدي', 'Calculer en traditionnel'],
    },
  },
}

/** اسم العنصر كيما كتبو التصميم (بالدارجة: «الحيوط» موش «الجدران») */
export const MX_SCOPE: Record<ElementScope, { t: T2; icon: string; made: T2 }> = {
  cloture: { t: ['السور', 'Clôture'], icon: 'house', made: ['البلوك', 'des blocs'] },
  mur: { t: ['الحيوط', 'Murs'], icon: 'wall', made: ['البلوك', 'des blocs'] },
  plancher: { t: ['السقف', 'Plancher'], icon: 'floor', made: ['السقف', 'du plancher'] },
}

/** «DRISS AGGLO-3-MCT/2023» ← [«DRISS AGGLO»، «3-MCT/2023»] كيما في بطاقة التصميم */
export function splitRef(ref: string): string[] {
  const i = ref.indexOf('-')
  return i > 0 ? [ref.slice(0, i), ref.slice(i + 1)] : [ref]
}

/** «2023-01-01» ← «01/01/2023» */
export const dmy = (iso: string): string => iso.slice(0, 10).split('-').reverse().join('/')

/** «البناء بالبلوك» ← [«البناء»، «بالبلوك»]: الكلمة الأولى، والباقي بالذهبي كيما h1 التصميم */
export function splitName(name: string): [string, string] {
  const i = name.indexOf(' ')
  return i > 0 ? [name.slice(0, i + 1), name.slice(i + 1)] : ['', name]
}

/** مقاطع النصّ: {{…}} ← bdi (لاتيني ولّا رقم في جملة عربية) */
export function richRuns(text: string): { text: string; bdi: boolean }[] {
  return text
    .split(/(\{\{[^}]+\}\})/)
    .filter(Boolean)
    .map((s) => (s.startsWith('{{') ? { text: s.slice(2, -2), bdi: true } : { text: s, bdi: false }))
}
