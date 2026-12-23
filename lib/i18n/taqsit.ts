import { ltr } from '@/lib/format'
import type { TaqsitWay } from '@/lib/taqsit'

/**
 * كلام «ابني دارك بالتقسيط» (سيف 22/12/2026)، في الصفحة الأولى وفي /taqsit. «نبنيو بالتقسيط»، موش «نبيعو».
 * العادي من 4 لـ6 أشهر، والبلوك بين 60 و90 يوم وحيوطو تهزّ. الياجور ما يتقالش عليه حاجة خايبة: نبنيو بالزوز.
 */
const pct = (n: number) => ltr(`${n}\u00a0%`)

type Way = { name: string; time: string; line: string; go: string }

const ar = {
  /** عرض الافتتاح: أوّل 10 ديار (سيف 23/12/2026، كانت 50). من 3 لـ10 «ديار»، ومن 11 «دار» */
  offer: (total: number): string => `عرض الافتتاح: ${total === 1 ? 'أوّل دار' : total === 2 ? 'أوّل زوز ديار' : total <= 10 ? `أوّل ${total} ديار` : `أوّل ${total} دار`}`,
  left: (n: number): string => (n === 1 ? 'مازالت دار وحدة' : n === 2 ? 'مازالو زوز ديار' : n <= 10 ? `مازالو ${n} ديار` : `مازالت ${n} دار`),
  chip: 'الخلاص بالتقسيط',
  both: 'بالبناء العادي ولّا بالبلوك، إنت تختار.',
  hero: 'ابني دارك بالتقسيط:',
  heroGo: 'شوف كيفاش',
  ways: {
    traditionnel: { name: 'البناء العادي', time: 'من 4 لـ6 أشهر', line: 'عرص وياجور، الطريقة اللي تعرفها.', go: 'احسب دارك بالعادي' },
    bloc: { name: 'البناء بالبلوك', time: 'بين 60 و90 يوم', line: 'أسرع، والحيوط تهزّ الدار مع العرص.', go: 'احسب دارك بالبلوك' },
  } satisfies Record<TaqsitWay, Way>,
  example: (size: number): string => `مثال: دار ${size} م²، نصف جاهزة`,
  down: 'في الأوّل',
  advance: 'الدفعة الأولى',
  then: (n: number): string => `ومن بعد ${n} قسط`,
  perMonth: 'كلّ شهر',
  total: 'المجموع بالتقسيط',
  cur: 'د.ت',
  /** `off` = تنقيص اللي يخلّص الكلّ كاش (سيف 23/12/2026)؛ بيه، «نفس السوم الحاضر» ما عادش صحيحة */
  same: (off: number): string => (off > 0 ? `بلا زيادة: مجموع الأقساط هو السوم المكتوب. والكاش مرّة وحدة، تنقيص ${pct(off)}.` : 'بلا زيادة: السوم بالتقسيط هو نفس السوم الحاضر.'),
  kash: (off: number): string => `الكلّ كاش، تنقيص ${pct(off)}`,
  fine: 'الأرقام بالأداء (TTC)، وتتبدّل حسب دارك. نصف جاهزة: الهيكل، الليقة، وتمديدات الضوء والماء. التشطيبات بالخلاص العادي. أوّل قسط شهر بعد العقد.',
  more: 'كيفاش تمشي؟',
  steps: {
    title: 'كيفاش تمشي؟',
    list: [
      { icon: 'calculator', t: 'تحسب دارك', p: 'تختار المساحة والطريقة، والقسط يبان قدّامك.' },
      { icon: 'blueprint', t: 'نعطيوك ديفي', p: 'ندرسو مشروعك، والسوم الأخير يتكتب في الديفي.' },
      { icon: 'handshake', t: 'نمضيو العقد', p: 'فيه السوم، الدفعة الأولى، وكلّ قسط بتاريخو.' },
      { icon: 'crane', t: 'نبنيو', p: 'الدفعة الأولى بعد العقد، ومن بعدها تبدا الأشغال.' },
      { icon: 'coins', t: 'تخلّص كلّ شهر', p: 'أوّل قسط شهر بعد العقد، وكلّ شهر نفس المبلغ.' },
    ],
  },
  asks: {
    title: 'اللي يسألو عليه الناس',
    free: { q: 'فمّا زيادة على السوم؟', a: 'لا. الدفعة الأولى والأقساط مع بعضهم هوما السوم المكتوب في العقد، بلا زيادة.' },
    kash: (off: number) => ({ q: 'وكان نخلّص الكلّ كاش؟', a: `عندك تنقيص ${pct(off)} على سوم الدار نصف جاهزة ولّا الأشغال الكبرى، كي تخلّص الكلّ مرّة وحدة. السومين مكتوبين الفوق. التشطيبات بالسوم العادي.` }),
    rate: { q: 'فمّا زيادة على السوم؟', a: 'إيه، والزيادة مكتوبة قدّامك قبل ما تختار: السوم الحاضر، والمجموع بالتقسيط.' },
    list: [
      { q: 'شنوّة يدخل في التقسيط؟', a: 'الدار نصف جاهزة، ولّا الأشغال الكبرى وحدها. التشطيبات تختارهم إنت من بعد، وتخلّصهم بالخلاص العادي.' },
      { q: 'العادي ولّا البلوك؟', a: 'الزوز بالتقسيط، بنفس الشروط، والهيكل مضمون 10 سنين في الزوز. البلوك أسرع: بين 60 و90 يوم. والعادي من 4 لـ6 أشهر.' },
      { q: 'لمن نخلّص الأقساط؟', a: 'للّبنة، حسب التواريخ اللي في العقد. ما تخلّص شيء قبل ما تمضي العقد.' },
    ],
  },
  cta: { title: 'نحسبولك دارك؟', write: 'ابعثلنا' },
}

const fr: typeof ar = {
  offer: (total) => `Offre d’ouverture : ${total === 1 ? 'la première maison' : `les ${total} premières maisons`}`,
  left: (n) => (n === 1 ? 'Il reste une maison' : `Il reste ${n} maisons`),
  chip: 'Paiement par mensualités',
  both: 'En construction classique ou en blocs, à vous de choisir.',
  hero: 'Construisez par mensualités :',
  heroGo: 'Voir comment',
  ways: {
    traditionnel: { name: 'Construction classique', time: 'De 4 à 6 mois', line: 'Poteaux et briques, la méthode que vous connaissez.', go: 'Calculer en classique' },
    bloc: { name: 'Construction en blocs', time: '60 à 90 jours', line: 'Plus rapide, avec des murs qui portent la maison avec les poteaux.', go: 'Calculer en blocs' },
  },
  example: (size) => `Exemple : maison de ${size} m², semi-finie`,
  down: 'au départ',
  advance: 'Apport',
  then: (n) => `puis ${n} mensualités`,
  perMonth: 'par mois',
  total: 'Total par mensualités',
  cur: 'DT',
  same: (off) => (off > 0 ? `Sans majoration : l’apport et les mensualités font le prix affiché. En payant tout au comptant, remise de ${pct(off)}.` : 'Sans majoration : le même prix qu’au comptant.'),
  kash: (off) => `Tout au comptant, remise de ${pct(off)}`,
  fine: 'Montants TTC, variables selon votre maison. Semi-finie : gros œuvre, enduits, gaines d’électricité et d’eau. Les finitions se paient normalement. Première mensualité un mois après le contrat.',
  more: 'Comment ça se passe ?',
  steps: {
    title: 'Comment ça se passe ?',
    list: [
      { icon: 'calculator', t: 'Vous calculez', p: 'Vous choisissez la surface et la méthode, et la mensualité s’affiche.' },
      { icon: 'blueprint', t: 'Nous faisons le devis', p: 'Nous étudions votre projet, et le prix définitif est écrit dans le devis.' },
      { icon: 'handshake', t: 'Nous signons', p: 'Le contrat porte le prix, l’apport et la date de chaque mensualité.' },
      { icon: 'crane', t: 'Nous construisons', p: 'L’apport se verse après le contrat, puis les travaux commencent.' },
      { icon: 'coins', t: 'Vous payez chaque mois', p: 'Première mensualité un mois après le contrat, puis le même montant chaque mois.' },
    ],
  },
  asks: {
    title: 'Ce que l’on nous demande',
    free: { q: 'Y a-t-il une majoration ?', a: 'Non. L’apport et les mensualités, additionnés, font exactement le prix écrit dans le contrat.' },
    kash: (off) => ({ q: 'Et si je paie tout au comptant ?', a: `Vous avez une remise de ${pct(off)} sur le prix de la maison semi-finie ou du gros œuvre, en payant tout en une fois. Les deux prix sont affichés plus haut. Les finitions restent au prix normal.` }),
    rate: { q: 'Y a-t-il une majoration ?', a: 'Oui, et elle s’affiche avant votre choix : le prix comptant, et le total par mensualités.' },
    list: [
      { q: 'Que couvrent les mensualités ?', a: 'La maison semi-finie, ou le gros œuvre seul. Les finitions, vous les choisissez ensuite et les payez normalement.' },
      { q: 'Classique ou blocs ?', a: 'Les deux par mensualités, aux mêmes conditions, avec un gros œuvre garanti 10 ans dans les deux cas. Le bloc va plus vite : 60 à 90 jours, contre 4 à 6 mois.' },
      { q: 'À qui verser les mensualités ?', a: 'À Al Labina, aux dates du contrat. Vous ne payez rien avant de l’avoir signé.' },
    ],
  },
  cta: { title: 'On calcule votre maison ?', write: 'Écrivez-nous' },
}

export const TAQSIT_TEXTS = { ar, fr }
