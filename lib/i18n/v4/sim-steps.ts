import type { Locale } from '@/lib/i18n'

/**
 * المحاكي في 9 خطوات (المسبح والخلاص وحدهم من 22/12/2026) (agent 3; owner 08/12/2026: «a FULL REDESIGN, chopped into many steps, next next next, simple, 3–5
 * questions, and the simulator starts at 0, cleanly, on the side», then «Yes, 7 steps»): the words of
 * components/ds/wizard/SimWizard.tsx that the dictionary did not have — each step's title, each question's short label, the
 * short names on the cards (windows, doors: their full names stay in t.hasiba and show under the choice), the estimate before
 * any answer, and the phone bar. Option names, hints and the estimate's lines stay in t.hasiba / t.sim, the same as the
 * result page. Arabic (derja) and French, same keys (tests/sim-steps.test.ts). Read it with simStepsText(locale).
 */
export const v4simStepsAr = {
  /** عنوان كلّ خطوة (الحاسبة الذكية) */
  s: {
    project: 'شنوّة تبني، ووين؟',
    size: 'قدّاش الكبر؟',
    // «الحيوط» مشات مع الطريقة في سؤال واحد (owner 09/12/2026)؛ هنا الأساسات والخرسانة الجاهزة
    build: 'الأساسات والخرسانة',
    method: 'كيفاش تتبنى؟',
    equip: 'السباكة والزيادات',
    pool: 'تحبّ مسبح؟',
    finish: 'التشطيب',
    end: 'النوافذ، الأبواب، ووين يوصل',
    basicMethod: 'الطريقة والمرحلة',
    shop: 'المحلّ',
  },
  /** السؤال الصغير داخل الخطوة */
  q: {
    type: 'النوع',
    wilaya: 'الولاية',
    area: 'المساحة المغطّاة',
    floors: 'الطوابق',
    method: 'طريقة البناء',
    way: 'الطريقة والحيوط',
    bpe: 'الخرسانة جاهزة بالمضخّة؟',
    sanitary: 'السباكة والأطقم الصحّية',
    extras: 'زيد على دارك',
    standing: 'مستوى التشطيب',
    flooring: 'الأرضيات',
    alu: 'النوافذ والبلّار',
    door: 'الأبواب',
    stage: 'وين يوصل البناء؟',
    stageBasic: 'شنوّة يدخل في التقدير؟',
    options: 'زيد على مشروعك',
    length: 'قدّاش طول السور؟',
    espace: 'شنوّة باش يكون المحلّ؟',
    surface: 'المساحة',
  },
  /** أسامي قصيرة على البطاقات؛ الاسم الكامل يبان تحت الاختيار */
  short: {
    foundation: { semelles: 'منعزلة (Isolées)', filante: 'شريطية (Filante)', radier: 'فرش كامل (Radier)' },
    alu: { alu40: 'سيري 40', alu67: 'سيري 67 · PVC', prestige: 'Prestige' },
    door: { std: 'مصفّح عادي', massif: 'رفيع وخشب', tunisien: 'تونسي تقليدي' },
  },
  /** «كيفاش تتبنى؟»: بطاقة الطريقة بحيوطها — قدّاش من كعبة للحيوط، وزيادة الآجور كي الإدارة تحطّها */
  way: {
    count: 'قرابة {n} كعبة للحيوط ({m} في المتر المربّع)',
    perM2: '{m} كعبة للحيوط في المتر المربّع',
    extra: 'الآجور يزيد {n} د.ت في المتر المربّع على الهيكل',
    /** الطريقة الأخرى مسكّرة من الإدارة */
    only: 'هاذي الطريقة الوحيدة المتاحة توّا.',
  },
  hint: {
    area: 'كلّ الطوابق مع بعضها.',
    standing: 'يختار معاه الأرضيات، النوافذ والأبواب اللي تناسبو، وتنجم تبدّلهم.',
    pool: 'اختياري. كان ما تحبّش، انزل على «التالي».',
    length: 'الطول الجملي للسور.',
  },
  /** أجزاء التقدير (الشريط الرقيق) */
  parts: { p1: 'الهيكل', p2: 'التجهيز', p3: 'التشطيب' },
  typeIn: 'اكتب الرقم',
  optional: 'اختياري',
  of: 'من',
  // «السؤال 1 من 7»: the questions inside «المعطيات», not the five stages of the bar above (audit 17/12/2026)
  step: 'السؤال',
  fromModel: 'ابدأ من نموذج',
  modelsTitle: 'نماذج جاهزة',
  modelsHint: 'يعبّي الأجوبة ويمشي للخطوة الأخيرة، وتنجم تبدّل أيّ جواب.',
  floorsLess: 'طابق أقلّ',
  floorsMore: 'طابق زيادة',
  floorsPick: 'اضغط +',
  offer: 'دار صحيحة: البلوك ونصف جاهز مختارين من قبل. تنجّم تبدّلهم.',
  offerFac: 'دار صحيحة: البلوك ونصف جاهز وبالتقسيط مختارين من قبل. تنجّم تبدّلهم.',
  answerFirst: 'جاوب على أسئلة الخطوة باش تكمّل.',
  zero: 'جاوب وتشوف الثمن يكبر',
  zeroCloture: 'اكتب طول السور ويبان الثمن.',
  standard: 'الأسئلة اللي ما جاوبتش عليها محسوبة بالاختيار العادي.',
  details: 'التفاصيل',
  close: 'سكّر',
  restart: 'عاود من الأوّل',
  open: 'حلّ التقدير',
}

export const v4simStepsFr: typeof v4simStepsAr = {
  s: {
    project: 'Quoi, et où ?',
    size: 'Quelle taille ?',
    build: 'Fondations et béton',
    method: 'Comment construire ?',
    equip: 'Plomberie et équipements',
    pool: 'Une piscine ?',
    finish: 'Les finitions',
    end: 'Fenêtres, portes et étendue',
    basicMethod: 'Méthode et étape',
    shop: 'Le local',
  },
  q: {
    type: 'Le type',
    wilaya: 'Le gouvernorat',
    area: 'Surface couverte',
    floors: 'Niveaux',
    method: 'Méthode de construction',
    way: 'Méthode et murs',
    bpe: 'Béton prêt à l’emploi, pompé ?',
    sanitary: 'Plomberie et sanitaires',
    extras: 'Ajoutez à la maison',
    standing: 'Niveau de finition',
    flooring: 'Les sols',
    alu: 'Fenêtres et vitrages',
    door: 'Les portes',
    stage: 'Jusqu’où construire ?',
    stageBasic: 'Que comprend l’estimation ?',
    options: 'Ajoutez à votre projet',
    length: 'Quelle longueur de mur ?',
    espace: 'Que sera le local ?',
    surface: 'Surface',
  },
  short: {
    foundation: { semelles: 'Semelles isolées', filante: 'Semelles filantes', radier: 'Radier général' },
    alu: { alu40: 'Série 40', alu67: 'Série 67 · PVC', prestige: 'Prestige' },
    door: { std: 'Blindée simple', massif: 'Haut de gamme', tunisien: 'Tunisienne' },
  },
  way: {
    count: '≈ {n} éléments pour les murs ({m} par m²)',
    perM2: '{m} éléments pour les murs par m²',
    extra: 'La brique ajoute {n} DT par m² à la structure',
    only: 'C’est la seule méthode proposée pour le moment.',
  },
  hint: {
    area: 'Tous les niveaux ensemble.',
    standing: 'Il choisit avec lui les sols, fenêtres et portes qui vont avec ; vous pouvez les changer.',
    pool: 'Facultatif. Sinon, appuyez sur « Suivant ».',
    length: 'La longueur totale du mur.',
  },
  parts: { p1: 'Structure', p2: 'Équipements', p3: 'Finitions' },
  typeIn: 'Tapez le chiffre',
  optional: 'facultatif',
  of: 'sur',
  step: 'Question',
  fromModel: 'Partir d’un modèle',
  modelsTitle: 'Modèles prêts',
  modelsHint: 'Il remplit les réponses et va à la dernière étape ; vous pouvez changer chaque réponse.',
  floorsLess: 'Un niveau de moins',
  floorsMore: 'Un niveau de plus',
  floorsPick: 'Appuyez sur +',
  offer: 'Maison Solide : bloc et semi-fini déjà choisis. Vous pouvez les changer.',
  offerFac: 'Maison Solide : bloc, semi-fini et mensualités déjà choisis. Vous pouvez les changer.',
  answerFirst: 'Répondez aux questions de l’étape pour continuer.',
  zero: 'Répondez, le prix se construit sous vos yeux',
  zeroCloture: 'Indiquez la longueur du mur pour voir le prix.',
  standard: 'Les questions sans réponse comptent au choix standard.',
  details: 'Détails',
  close: 'Fermer',
  restart: 'Recommencer',
  open: 'Ouvrir l’estimation',
}

export type SimStepsText = typeof v4simStepsAr

export const simStepsText = (locale: Locale): SimStepsText => (locale === 'fr' ? v4simStepsFr : v4simStepsAr)
