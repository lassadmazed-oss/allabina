import type { Locale } from '@/lib/i18n'

/**
 * المحاكي سؤال بسؤال (agent 3, owner 08/12/2026: «I like the simple look, how it's stepped in multiple steps, but where are
 * all the rest of the questions, and where is the simulator on the side»): the words of components/ds/wizard/SimWizard.tsx
 * that the dictionary did not have — each question as the client is asked it, the estimate before any answer, and the phone
 * bar. Every other word (option names, hints, the estimate's lines) stays in t.hasiba / t.sim, the same as the result page.
 * Arabic (derja) and French, same keys (tests/sim-steps.test.ts). Read it with simStepsText(locale).
 */
export const v4simStepsAr = {
  q: {
    type: 'شنوّة تبني؟',
    wilaya: 'وين تبني؟',
    area: 'قدّاش المساحة المغطّاة؟',
    floors: 'قدّاش من طابق؟',
    build: 'الحيوط والأساسات',
    bpe: 'الخرسانة: جاهزة بالمضخّة؟',
    method: 'كيفاش نبنيوها؟',
    sanitary: 'السباكة والأطقم الصحّية',
    extras: 'شنوّة تزيد على دارك؟',
    standing: 'أمّا مستوى تشطيب؟',
    flooring: 'الأرضيات',
    alu: 'النوافذ والبلّار',
    door: 'الأبواب',
    stage: 'وين يوصل البناء؟',
    stageBasic: 'شنوّة يدخل في التقدير؟',
    options: 'زيد على مشروعك',
    length: 'قدّاش طول السور؟',
    espace: 'شنوّة باش يكون المحلّ؟',
    surface: 'قدّاش مساحة المحلّ؟',
  },
  hint: {
    area: 'كلّ الطوابق مع بعضها.',
    extras: 'اختار اللي تحبّ، ولّا فوت.',
    standing: 'يختار معاه الأرضيات، النوافذ والأبواب اللي تناسبو، وتنجم تبدّلهم بعد.',
    length: 'الطول الجملي للسور.',
  },
  typeIn: 'اكتب الرقم',
  ground: 'أرضي',
  presets: 'ابدأ من نموذج جاهز',
  presetsHint: 'يعبّي الأجوبة، وتنجم تبدّل أيّ واحدة.',
  progress: 'سؤال',
  groups: 'مراحل الأسئلة',
  answerFirst: 'اختار جواب باش تكمّل.',
  zero: 'جاوب على المساحة ويبان التقدير، ويتبدّل مع كلّ جواب.',
  zeroCloture: 'اكتب طول السور ويبان التقدير.',
  standard: 'الأسئلة اللي ما جاوبتش عليها محسوبة بالاختيار العادي.',
  details: 'التفاصيل',
  close: 'سكّر',
  restart: 'عاود من الأوّل',
}

export const v4simStepsFr: typeof v4simStepsAr = {
  q: {
    type: 'Que construisez-vous ?',
    wilaya: 'Où construisez-vous ?',
    area: 'Quelle surface couverte ?',
    floors: 'Combien de niveaux ?',
    build: 'Murs et fondations',
    bpe: 'Béton prêt à l’emploi, pompé ?',
    method: 'Quelle méthode de construction ?',
    sanitary: 'Plomberie et sanitaires',
    extras: 'Qu’ajoutez-vous à la maison ?',
    standing: 'Quel niveau de finition ?',
    flooring: 'Les sols',
    alu: 'Fenêtres et vitrages',
    door: 'Les portes',
    stage: 'Jusqu’où va la construction ?',
    stageBasic: 'Que comprend l’estimation ?',
    options: 'Ajoutez à votre projet',
    length: 'Quelle longueur de mur ?',
    espace: 'Que sera le local ?',
    surface: 'Quelle surface pour le local ?',
  },
  hint: {
    area: 'Tous les niveaux ensemble.',
    extras: 'Cochez ce que vous voulez, ou passez.',
    standing: 'Il choisit avec lui les sols, fenêtres et portes qui vont avec ; vous pourrez les changer ensuite.',
    length: 'La longueur totale du mur.',
  },
  typeIn: 'Tapez le chiffre',
  ground: 'RDC',
  presets: 'Partir d’un modèle prêt',
  presetsHint: 'Il remplit les réponses ; vous pouvez changer chacune.',
  progress: 'Question',
  groups: 'Étapes des questions',
  answerFirst: 'Choisissez une réponse pour continuer.',
  zero: 'Indiquez la surface : l’estimation apparaît et suit chaque réponse.',
  zeroCloture: 'Indiquez la longueur du mur pour voir l’estimation.',
  standard: 'Les questions sans réponse comptent au choix standard.',
  details: 'Détails',
  close: 'Fermer',
  restart: 'Recommencer',
}

export type SimStepsText = typeof v4simStepsAr

export const simStepsText = (locale: Locale): SimStepsText => (locale === 'fr' ? v4simStepsFr : v4simStepsAr)
