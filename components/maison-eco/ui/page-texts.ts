import type { MeLocale } from './texts'

/**
 * The words of «دار صحيحة» in four short parts (Saif 22/12/2026: «reduce text a lot and simplify it»): the offer, what is
 * included, the block, the simulator. The long texts live in the popups (texts.ts, lib/garantie.ts, lib/i18n/facilite.ts).
 */
const ar = {
  go: 'احسب دارك',
  how: 'كيفاش يخدم التقسيط؟',
  inclTitle: 'شنوّة داخل في السوم؟',
  incl: [
    { icon: 'bricks', t: 'الهيكل كامل' },
    { icon: 'shield', t: 'الصبّة والعزل' },
    { icon: 'paint', t: 'الليقة برّا وداخل' },
    { icon: 'bulb', t: 'تمديدات الضوء والماء' },
  ],
  out: 'التشطيب والسقف بالجبس موش داخلين: تختارهم إنت.',
  guarantee: 'عشر سنين ضمان على الهيكل',
  all: 'القائمة الكاملة',
  ours: 'شنوّة نضمنو؟',
  steps: 'مراحل البناء',
  why: ['يهزّ الدار', 'يطلع أسرع', 'تكسير أقلّ'],
  build: 'شوف كيفاش نبنيو',
  vs: 'بلوك ولّا ياجور؟',
  endTitle: 'قدّاش تتكلّف دارك بالبلوك؟',
  endLine: 'جاوب على أسئلة قصيرة، والسوم والقسط يطلعو قدّامك.',
  pay: ['تمضي العقد وتدفع الدفعة الأولى', 'أوّل قسط شهر بعد العقد', 'ومن بعد كلّ شهر'],
}
const fr: typeof ar = {
  go: 'Calculer ma maison',
  how: 'Comment marchent les mensualités ?',
  inclTitle: 'Qu’est-ce qui est inclus ?',
  incl: [
    { icon: 'bricks', t: 'La structure complète' },
    { icon: 'shield', t: 'Dalle et étanchéité' },
    { icon: 'paint', t: 'Enduits dehors et dedans' },
    { icon: 'bulb', t: 'Gaines et tuyaux en place' },
  ],
  out: 'Finitions et plafond en plâtre non compris : vous les choisissez.',
  guarantee: 'Structure garantie dix ans',
  all: 'La liste complète',
  ours: 'Que garantissons-nous ?',
  steps: 'Les étapes',
  why: ['Il porte la maison', 'Il monte plus vite', 'Moins de saignées'],
  build: 'Voir comment nous construisons',
  vs: 'Bloc ou brique ?',
  endTitle: 'Combien coûte votre maison en bloc ?',
  endLine: 'Répondez à quelques questions courtes : le prix et la mensualité s’affichent.',
  pay: ['Vous signez le contrat et payez l’apport', 'Première mensualité un mois après le contrat', 'Puis chaque mois'],
}
export const PAGE_TEXTS: Record<MeLocale, typeof ar> = { ar, fr }
export const WHY_ICONS = ['wall', 'stopwatch', 'bulb'] as const
