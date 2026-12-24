import { formatNumber, ltr } from '@/lib/format'

/**
 * كلام «الخلاص بالتقسيط» (سيف 22/12/2026)، وحدو باش الواجهة ما تحملش القاموس الكامل. الأرقام ديما معزولة يسار-يمين.
 * «أوّل قسط شهر بعد العقد»، «ما نجمش نبداو نخدموا له واحنا ما عندناش كونترا»، والضمانات والعقد خارج المنصّة.
 */
const pct = (n: number) => ltr(`${String(n).replace('.', ',')}\u00a0%`)

const ar = {
  // الواجهة (سيف 22/12/2026: «ابني دارك بالتقسيط تدفع 30 ولا 40%»)
  heroA: 'ابني دارك',
  heroB: 'بالتقسيط',
  heroLead: (downs: number[], min: number, max: number, free: boolean): string =>
    `${ar.promise(downs, min, max, free)} دار نصف جاهزة، بالبلوك.`,
  /** الوعد في سطر: «تدفع 30 % في الأوّل، والباقي على 18 شهر، بلا زيادة.» (دفعة وحدة من 24/12/2026؛ كي تكون أكثر: «30 % ولّا 40 %») */
  promise: (downs: number[], min: number, max: number, free: boolean): string =>
    `تدفع ${downs.map(pct).join(' ولّا ')} في الأوّل، والباقي ${ar.nameLine(min, max)}${free ? '، بلا زيادة' : ''}.`,
  // الإشهار فيه السوم الحاضر، سوم التقسيط، الزيادة وعدد الأقساط (قانون 98-39، الفصل 12)
  // `full`: السوم كي يخلّص الكلّ كاش (−5 %، سيف 23/12/2026)؛ null = بلا تنقيص، فالسوم واحد
  heroExample: (p: { size: number; down: number; months: number; cash: string; total: string; free: boolean; full: string | null; off: number }): string =>
    `كلّ شهر، مثال: دار ${p.size} م²، ${pct(p.down)} في الأوّل و${p.months} قسط. ${p.full ? `السوم بالتقسيط ${ltr(p.total)} د.ت TTC، والكلّ كاش ${ltr(p.full)} د.ت (تنقيص ${pct(p.off)})` : p.free ? `السوم ${ltr(p.cash)} د.ت TTC، حاضر ولّا بالتقسيط` : `السوم الحاضر ${ltr(p.cash)} د.ت، وبالتقسيط ${ltr(p.total)} د.ت TTC`}`,
  title: 'كيفاش تحبّ تخلّص؟',
  cash: 'الخلاص العادي',
  cashLine: (advance: number) => `تسبقة ${pct(advance)} والباقي حسب تقدّم الأشغال`,
  name: 'بالتقسيط',
  nameLine: (min: number, max: number): string => (min === max ? `على ${ar.time(max)}` : `كلّ شهر، من ${ar.time(min)} لـ${ar.time(max)}`),
  /** «18 شهر»، «6 أشهر»، و«3 سنين» لمطالب 22/12 القديمة */
  time: (n: number): string => {
    if (n % 12 !== 0) return n <= 10 ? `${n} أشهر` : `${n} شهر`
    const y = n / 12
    return y === 1 ? 'عام' : y === 2 ? 'عامين' : y <= 10 ? `${y} سنين` : `${y} عام`
  },
  downTitle: 'قدّاش تدفع في الأوّل؟',
  timeTitle: 'على قدّاش؟',
  advance: (down: number) => `الدفعة الأولى ${pct(down)}، بعد العقد`,
  monthly: 'كلّ شهر',
  months: (n: number) => `${n} قسط. أوّل قسط شهر بعد إمضاء العقد.`,
  cashPrice: 'السوم العادي',
  total: 'المجموع بالتقسيط',
  /** بلا زيادة: العادي (تسبقة والباقي حسب الأشغال) والتقسيط سوم واحد؛ الكاش أقلّ */
  same: 'السوم العادي وبالتقسيط',
  /** يخلّص الكلّ مرّة وحدة (سيف 23/12/2026) */
  fullCash: (off: number): string => `الكلّ كاش مرّة وحدة، تنقيص ${pct(off)}`,
  /** بجنب مبلغ الكاش: السوم بالأداء، باش ما يتقارنش بسوم HT مكتوب فوقو */
  insteadOf: (price: string): string => `في عوض ${price} د.ت`,
  fullCashScope: 'التنقيص على الأشغال الكبرى والنصف جاهز. التشطيبات بالسوم العادي.',
  free: 'بلا زيادة: نفس السوم العادي.',
  extra: 'الفرق على السوم العادي',
  ttc: 'بالأداء (TTC)',
  ht: 'بلا أداء (HT)',
  rate: (n: number) => `الزيادة ${pct(n)} في العام على الفلوس اللي مازالت: كلّ ما تخلّص، تنقص.`,
  scope: 'التقسيط على الأشغال الكبرى والنصف جاهز. التشطيبات تتخلّص بالطريقة العادية.',
  note: 'حساب تقريبي. نكلّموك على الملفّ، والموافقة والعقد والضمانات يتعملو مع الشركة. الأشغال تبدا بعد العقد والدفعة الأولى.',
  ecoTax: 'سوم المتر HT. حساب التقسيط بالأداء (TTC). الكلّ بلا مصاريف اللوجستيك (النقل والتوصيل للشانطي).',
  from: 'ولّا بالتقسيط: من',
  fromShort: 'من',
  perMonth: 'في الشهر',
  open: 'احسب قسطك',
  send: 'ابعث مطلبك بالتقسيط هذا',
  finishes: 'التشطيبات (بالخلاص العادي)',
  others: 'المسبح والزيادات (بالخلاص العادي)',
  basis: 'الأشغال الكبرى والثانوية',
  chosen: 'اختار الخلاص بالتقسيط',
  summary: (p: { down: number; months: number; monthly: number }): string => `بالتقسيط: ${pct(p.down)} في الأوّل، على ${ar.time(p.months)}، ${formatNumber(p.monthly)} د.ت كلّ شهر TTC`,
  quote: 'الخلاص بالتقسيط',
  quoteRest: 'الباقي بالخلاص العادي (التشطيبات والأشغال الخارجية)',
  quoteNote: 'التقسيط يتأكّد بعد ما نشوفو الملفّ: العقد والضمانات يتعملو مع الشركة، والأشغال تبدا بعد العقد والدفعة الأولى.',
  quotePick: 'التقسيط في الورقة',
  quoteNone: 'بلا تقسيط',
  quoteShow: 'حطّو',
  team: 'الحساب متاع نهار اللي بعث المطلب. كلّمو على الملفّ، والعقد والضمانات خارج المنصّة.',
  admin: {
    title: 'الخلاص بالتقسيط',
    hint: 'يبان في الصفحة الأولى، في «بالتقسيط»، في «دار صحيحة» وفي «كيفاش نخلّص؟» متاع الحاسبة، على الأشغال الكبرى والنصف جاهز برك.',
    rate: 'الزيادة في العام على الفلوس اللي مازالت (%)، 0 = بلا زيادة',
    downs: 'الدفعة الأولى (%)',
    months: 'على قدّاش من شهر (18 في الأقصى)',
    offerTotal: 'عرض الافتتاح: قدّاش من دار (0 = بلا عرض)',
    offerTaken: 'قدّاش من دار تحجزت',
    offerHint: 'كي يوفاو الديار، العرض يتنحّى وحدو من الموقع.',
    cashOff: 'تنقيص اللي يخلّص الكلّ كاش (%)',
    cashOffHint: 'من 0 لـ30. 0 = بلا تنقيص، وما يبانش.',
    listHint: 'أرقام بيناتهم فراغ.',
    shown: 'يبان للحريف',
    on: 'يبان',
    off: 'مسكّر',
  },
}

export type FaciliteTexts = typeof ar

const fr: FaciliteTexts = {
  heroA: 'Construisez votre maison',
  heroB: 'par mensualités',
  heroLead: (downs, min, max, free) =>
    `${fr.promise(downs, min, max, free)} Une maison semi-finie, en blocs.`,
  promise: (downs, min, max, free) => `Vous payez ${downs.map(pct).join(' ou ')} au départ, et le reste ${fr.nameLine(min, max).replace(/^C/, 'c')}${free ? ', sans majoration' : ''}.`,
  heroExample: (p) =>
    `par mois, exemple : maison de ${p.size} m², ${pct(p.down)} au départ et ${p.months} mensualités. ${p.full ? `Prix par mensualités ${ltr(p.total)} DT TTC, ou ${ltr(p.full)} DT en payant tout au comptant (remise de ${pct(p.off)})` : p.free ? `Prix ${ltr(p.cash)} DT TTC, au comptant ou par mensualités` : `Prix comptant ${ltr(p.cash)} DT, par mensualités ${ltr(p.total)} DT TTC`}`,
  title: 'Comment voulez-vous payer ?',
  cash: 'Paiement normal',
  cashLine: (advance) => `${pct(advance)} d’avance, le reste selon l’avancement`,
  name: 'Par mensualités',
  nameLine: (min, max) => (min === max ? `sur ${fr.time(max)}` : `Chaque mois, de ${fr.time(min)} à ${fr.time(max)}`),
  time: (n) => (n % 12 === 0 ? `${n / 12} an${n > 12 ? 's' : ''}` : `${n} mois`),
  downTitle: 'Combien payez-vous au départ ?',
  timeTitle: 'Sur combien de temps ?',
  advance: (down) => `Apport de ${pct(down)}, après le contrat`,
  monthly: 'Chaque mois',
  months: (n) => `${n} mensualités. La première, un mois après la signature du contrat.`,
  cashPrice: 'Prix normal',
  total: 'Total par mensualités',
  same: 'Prix normal et par mensualités',
  fullCash: (off) => `Tout au comptant, remise de ${pct(off)}`,
  insteadOf: (price) => `au lieu de ${price} DT`,
  fullCashScope: 'La remise porte sur le gros œuvre et le semi-fini. Les finitions restent au prix normal.',
  free: 'Sans majoration : le même prix qu’en paiement normal.',
  extra: 'Écart avec le prix normal',
  ttc: 'TTC',
  ht: 'HT',
  rate: (n) => `Majoration de ${pct(n)} par an sur ce qui reste dû : plus vous payez, plus elle baisse.`,
  scope: 'Les mensualités couvrent le gros œuvre et le semi-fini. Les finitions se paient normalement.',
  note: 'Calcul indicatif. Nous vous appelons pour le dossier ; l’accord, le contrat et les garanties se font avec l’entreprise. Les travaux démarrent après le contrat et l’apport.',
  ecoTax: 'Prix du m² HT. Le calcul des mensualités est TTC. Hors frais de logistique (transport jusqu’au chantier).',
  from: 'Ou par mensualités : dès',
  fromShort: 'Dès',
  perMonth: 'par mois',
  open: 'Calculer ma mensualité',
  send: 'Envoyer ma demande avec ce paiement',
  finishes: 'Finitions (paiement normal)',
  others: 'Piscine et options (paiement normal)',
  basis: 'Gros œuvre et second œuvre',
  chosen: 'A choisi les mensualités',
  summary: (p) => `Par mensualités : apport de ${pct(p.down)}, sur ${fr.time(p.months)}, ${formatNumber(p.monthly)} DT TTC par mois`,
  quote: 'Paiement par mensualités',
  quoteRest: 'Le reste en paiement normal (finitions et extérieurs)',
  quoteNote: 'À confirmer après étude du dossier : contrat et garanties se font avec l’entreprise, et les travaux démarrent après le contrat et l’apport.',
  quotePick: 'Mensualités sur le document',
  quoteNone: 'Sans mensualités',
  quoteShow: 'Afficher',
  team: 'Calcul du jour de la demande. Appelez pour le dossier ; contrat et garanties hors plateforme.',
  admin: {
    title: 'Paiement par mensualités',
    hint: 'Affiché en page d’accueil, dans « Par mensualités », « Maison Solide » et « Comment payer ? » du calculateur, sur le gros œuvre et le semi-fini seulement.',
    rate: 'Majoration par an sur ce qui reste dû (%), 0 = aucune',
    downs: 'Apport (%)',
    months: 'Nombre de mois (18 au plus)',
    offerTotal: 'Offre d’ouverture : nombre de maisons (0 = pas d’offre)',
    offerTaken: 'Maisons déjà réservées',
    offerHint: 'Quand toutes les maisons sont prises, l’offre disparaît du site.',
    cashOff: 'Remise pour paiement comptant intégral (%)',
    cashOffHint: 'De 0 à 30. 0 = pas de remise, rien ne s’affiche.',
    listHint: 'Des nombres séparés par un espace.',
    shown: 'Affiché au client',
    on: 'affiché',
    off: 'masqué',
  },
}

export const FACILITE_TEXTS: Record<'ar' | 'fr', FaciliteTexts> = { ar, fr }
