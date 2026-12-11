import { amountWords } from '@/lib/amount-words'
import { formatDate, formatMoney, formatQuantity, ltr } from '@/lib/format'
import { packOfferText } from '@/lib/i18n/v4/pack-offer'

/**
 * الإيميل — النصوص. كلّ رسالة تحمل ملخّصاً كاملاً لما تتحدّث عنه (الشركة، الباك، التواريخ،
 * المبالغ…): من يقرؤها لا يحتاج أن يدخل المنصّة ليفهم. دوالّ صافية: لا قاعدة ولا شبكة.
 *
 * الأرقام لاتينية كما في الموقع. ولا رقم تجاري مكتوب هنا: كلّ ثمن وتاريخ يأتي من المعطيات.
 * ولا رابط خلاص في أيّ رسالة: «الخلاص موش داخل المنصّة».
 */

export const EMAIL_KINDS = [
  'partner.welcome',
  'partner.activated',
  'pack.requested',
  'pack.subscribed',
  'pack.ending',
  'pack.ended',
  'pack.reminder',
  'team.partner_signup',
  'team.pack_request',
  'team.pro_application',
  'team.test',
  // الإشعارات (21/11/2026): نصّها يُبنى في lib/notify-email-text.ts ويصل هنا جاهزاً في data.notice
  'notify.team',
  'notify.client',
  'notify.partner',
  // مكتوب باليد من الإدارة (21/11/2026): الفريق يكتب للحريف أو للشريك من عنوان دوره
  'direct.client',
  'direct.partner',
  // «وصلنا خلاصك / Paiement reçu» (owner 10/12/2026): right after a payment is recorded, with its SMS (lib/payment-notices.ts)
  'payment.client',
  'payment.pack',
  'payment.partner',
] as const
export type EmailKind = (typeof EMAIL_KINDS)[number]
export const isEmailKind = (v: string): v is EmailKind => (EMAIL_KINDS as readonly string[]).includes(v)

export type EmailLocale = 'ar' | 'fr'

export type EmailData = {
  company: string
  /** معرّف الشريك في القاعدة: لرابط ورقته عند الفريق */
  supplierId?: string
  ref?: string
  /** اسم المهنة بلغة الرسالة */
  trade?: string
  email?: string
  phone?: string | null
  /** اسم الباك بلغة الرسالة */
  pack?: string
  monthlyPrice?: number
  /** اختياره في الطلب: بالشهر ولّا بالعام، وثمن العام دون أداء إذا اختار العام */
  period?: 'month' | 'year'
  annualPrice?: number
  /** «صفحتي للعموم» (05/12/2026): كيفاش يحبّ يخلّص — تحويل، شيك، ولّا عند استلام الفاتورة */
  payment?: 'transfer' | 'cheque' | 'invoice'
  startsOn?: string
  endsOn?: string
  months?: number
  /** owner 10/12/2026: the welcome months of a first subscription, after the paid ones, at 0 */
  freeMonths?: number
  invoiceRef?: string
  discount?: number
  amountHt?: number
  amountVat?: number
  amountTtc?: number
  /** الخصم من المورد على الفاتورة (04/12/2026، منصّة «تاج»): النسبة، المبلغ والصافي — غائب = فاتورة تحت السقف */
  withholdingRate?: number
  withholding?: number
  net?: number
  daysLeft?: number
  /** انتهى اشتراكه ونزل إلى المستوى المجّاني (لا يغيب) */
  onFree?: boolean
  /** طلب مهني: ما كتبه عن نفسه */
  about?: string
  experience?: number | null
  /** لماذا يُذكَّر: لم يأخذ باكاً قطّ، انتهى اشتراكه، أو يقرب من نهايته */
  reminder?: 'never' | 'ended' | 'ending'
  /** إشعار: الموضوع، المقدّمة، الملخّص كاملاً، الخطوة الجاية، والرابط */
  notice?: { subject: string; intro: string[]; recap: [string, string][]; next: string[]; link: [string, string] | null }
  /** a payment (owner 10/12/2026): its amount, day and way; the project or the order; where things stand after it */
  amount?: number
  paidOn?: string
  method?: string
  project?: string
  orderRef?: string
  paidTotal?: number
  rest?: number
  invoiceTotal?: number
  /** الإمضاء تحت الرسالة حين يبعث دور بعينه: «العون التجاري — فريق اللَّبنة». غائب = «فريق اللَّبنة» */
  signature?: string
  /** رسالة التجربة: من أنا عنوان خرجت، وإلى من */
  sentFrom?: string
  sentTo?: string
}

/** سطر في الملخّص: [العنوان، القيمة]، والمبلغ كرقم كي القيمة فلوس (حروفو تتكتب تحتو في نسخة HTML) */
type Row = [string, string] | [string, string, number]
type Doc = { subject: string; intro: string[]; recap: Row[]; next: string[]; links: [string, string][] }
type Words = Record<string, string>

const AR: Words = {
  brand: 'اللَّبنة',
  hello: 'مرحباً',
  team: 'فريق اللَّبنة',
  footer: 'هذه رسالة من منصّة اللَّبنة. للاستفسار، أجب على هذه الرسالة أو اتّصل بفريق اللَّبنة.',
  offPlatform: 'الخلاص خارج المنصّة: نقداً، بشيك أو بتحويل.',
  company: 'الشركة',
  ref: 'المرجع',
  trade: 'المهنة',
  login: 'الإيميل',
  phone: 'الهاتف',
  account: 'حالة الحساب',
  pending: 'ينتظر التفعيل',
  active: 'مفعَّل',
  pack: 'الباك',
  monthly: 'الثمن للشهر (دون أداء)',
  yearly: 'الثمن للعام (دون أداء)',
  choice: 'الاختيار',
  byMonth: 'بالشهر',
  byYear: 'بالعام',
  payment: 'طريقة الخلاص المفضّلة',
  pay_transfer: 'تحويل بنكي',
  pay_cheque: 'شيك',
  pay_invoice: 'عند استلام الفاتورة',
  period: 'المدّة',
  from: 'من',
  to: 'إلى',
  months: 'عدد الأشهر',
  invoice: 'الفاتورة',
  basePrice: 'الثمن',
  discount: 'التخفيض',
  free: 'مجّاناً',
  ht: 'المجموع دون أداء',
  vat: 'الأداء على القيمة المضافة',
  ttc: 'المجموع بالأداء',
  withholding: 'الخصم من المورد',
  net: 'الصافي للخلاص',
  withholdingNext: 'الخصم من المورد تقتطعه انت عند الخلاص، وتبعثلنا شهادته من منصّة «تاج»: تخلّص «الصافي للخلاص» برك.',
  endsOn: 'ينتهي يوم',
  endedOn: 'انتهى يوم',
  daysLeft: 'الأيّام الباقية',
  linkSpace: 'ادخل لفضائك',
  linkPacks: 'شوف الباكات',
  linkPage: 'صفحتي للعموم',
  linkSubscription: 'اشتراكي وفواتيري',
  linkRenew: 'اطلب التجديد',
  linkSheet: 'افتح ورقة الشريك',
  linkBoard: 'لوحة المتابعة',
  linkRequests: 'افتح طلبات الباكات',
  welcomeSubject: 'وصل تسجيلك في اللَّبنة — حسابك ينتظر التفعيل',
  welcomeIntro: 'شكراً على تسجيل شركتك في منصّة اللَّبنة. هذا ملخّص ما سجّلناه:',
  welcomeNext: 'فريق اللَّبنة يتثبّت من معطياتك ويتّصل بك. في الأثناء، تنجّم تحضّر صفحتك: تعريف بنشاطك وصور من أعمالك.',
  activatedSubject: 'حسابك في اللَّبنة تفعّل',
  activatedIntro: 'حساب شركتك تفعّل. باقي خطوتان لتظهر صفحتك للحرفاء:',
  activatedStep1: '1. أكمل صفحتك: تعريف بنشاطك وصورة على الأقلّ.',
  activatedStep2: '2. اختر باكاً من فضائك: فريق اللَّبنة يتّصل بك، والفاتورة تُسلَّم لك.',
  requestedSubject: 'وصل طلبك: باك',
  requestedIntro: 'وصلنا طلبك. هذا ملخّصه:',
  requestedNext: 'فريق اللَّبنة يتّصل بك لتأكيد المدّة، ثمّ تُسلَّم لك الفاتورة.',
  subscribedSubject: 'اشتراكك بدأ — باك',
  subscribedIntro: 'سُجّل اشتراكك في منصّة اللَّبنة. هذا ملخّصه:',
  subscribedNext: 'تنجّم تطبع فاتورتك من فضائك في أيّ وقت.',
  endingSubject: 'اشتراكك في اللَّبنة ينتهي يوم',
  endingIntro: 'اشتراكك يقرب من نهايته:',
  endingNext: 'لتبقى صفحتك وكلّ ما فيها ظاهرة للحرفاء، اطلب التجديد من فضائك: فريق اللَّبنة يتّصل بك.',
  endedSubject: 'اشتراكك في اللَّبنة انتهى يوم',
  endedIntro: 'اشتراكك انتهى:',
  endedHidden: 'صفحتك وكلّ ما فيها لم تعد ظاهرة للعموم. كلّ ما رفعته محفوظ.',
  endedFree: 'رجعت صفحتك إلى المستوى المجّاني: ما زاد على حدوده محفوظ ولا يُعرض.',
  endedNext: 'اطلب التجديد من فضائك ليرجع كلّه: فريق اللَّبنة يتّصل بك.',
  reminderSubject: 'تذكير من اللَّبنة: صفحتك تنتظر باكاً',
  reminderSubjectEnding: 'تذكير من اللَّبنة: اشتراكك يقرب من نهايته',
  reminderSubjectEnded: 'تذكير من اللَّبنة: اشتراكك انتهى',
  reminderNever: 'حساب شركتك مفعَّل في منصّة اللَّبنة، لكنّ صفحتك لا تظهر للحرفاء كما يجب: ينقصها باك.',
  reminderEnded: 'اشتراكك انتهى، وصفحتك لم تعد تظهر للحرفاء كما كانت.',
  reminderEnding: 'اشتراكك يقرب من نهايته.',
  reminderNext: 'اختر الباك الذي يناسب نشاطك من فضائك، وفريق اللَّبنة يتّصل بك.',
  teamSignupSubject: 'تسجيل جديد',
  teamSignupIntro: 'شركة جديدة سجّلت في المنصّة وحسابها ينتظر التفعيل:',
  teamSignupNext: 'تثبّت من معطياتها، اتّصل بها، ثمّ فعّل حسابها من ورقتها.',
  teamRequestSubject: 'طلب باك',
  teamRequestIntro: 'شريك طلب باكاً من فضائه وينتظر اتّصالاً:',
  teamRequestNext: 'اتّصل به، أكّد المدّة، ثمّ اقبل طلبه من «طلبات الباكات»: الفاتورة تخرج مع القبول.',
  teamProSubject: 'مهني يحبّ يخدم',
  teamProIntro: 'مهني بعث ما يتقنه ليخدم مع اللَّبنة:',
  teamProNext: 'ادرس طلبه، اتّصل به إن ناسب مشاريعكم، ثمّ سجّل القرار في لوحة الطلبات.',
  name: 'الاسم',
  mail: 'البريد',
  craft: 'الحرفة',
  experience: 'سنوات الخبرة',
  about: 'ما كتبه',
  linkPros: 'طلبات المهنيين',
  testSubject: 'رسالة تجربة من منصّة اللَّبنة',
  testIntro: 'هذه رسالة تجربة: إن وصلتك فالإيميل يخدم، والشركاء ستصلهم رسائل اللَّبنة.',
  sentFrom: 'بُعثت من',
  sentTo: 'إلى',
  linkEmails: 'شاشة الإيميلات',
  payClientSubject: 'وصلنا خلاصك',
  payClientIntro: 'سجّلنا خلاصك على مشروعك. هذا ملخّصه:',
  payClientNext: 'كلّ دفعاتك والباقي تلقاهم في فضائك، في «حضيرتي».',
  payPackSubject: 'وصلنا خلاص فاتورتك',
  payPackIntro: 'سجّلنا خلاص فاتورة اشتراكك. هذا ملخّصه:',
  payPackNext: 'شكراً. الفاتورة وحالة اشتراكك في فضائك.',
  payPartnerSubject: 'دفعنالك',
  payPartnerIntro: 'خلّصت اللَّبنة فاتورتك. هذا ملخّص الدفعة:',
  payPartnerNext: 'إن كان فيه شيء ما يتطابقش مع حساباتك، أجب على هذه الرسالة.',
  project: 'المشروع',
  amountPaid: 'المبلغ',
  paidOn: 'تاريخ الخلاص',
  method: 'طريقة الخلاص',
  paidTotal: 'خلّصت إلى توّا',
  paidSoFar: 'المدفوع على الفاتورة إلى توّا',
  restDue: 'الباقي',
  allPaid: 'خلّصت الكلّ',
  validUntil: 'الاشتراك صالح حتّى',
  yourInvoice: 'فاتورتك',
  orderRef: 'طلبية الشراء',
  invoiceTotal: 'مبلغ الفاتورة',
  linkPayments: 'دفعاتي',
  pm_virement: 'تحويل بنكي',
  pm_cheque: 'شيك',
  pm_especes: 'نقداً',
  pm_traite: 'كمبيالة',
  pm_autre: 'أخرى',
}

const FR: Words = {
  brand: 'AL LABINA',
  hello: 'Bonjour',
  team: 'L’équipe AL LABINA',
  footer: 'Ce message vous est envoyé par la plateforme AL LABINA. Pour toute question, répondez à ce message ou contactez l’équipe AL LABINA.',
  offPlatform: 'Paiement hors plateforme : espèces, chèque ou virement.',
  company: 'Entreprise',
  ref: 'Référence',
  trade: 'Métier',
  login: 'E-mail',
  phone: 'Téléphone',
  account: 'État du compte',
  pending: 'en attente d’activation',
  active: 'activé',
  pack: 'Pack',
  monthly: 'Prix par mois (HT)',
  yearly: 'Prix par an (HT)',
  choice: 'Formule',
  byMonth: 'Au mois',
  byYear: 'À l’année',
  payment: 'Mode de paiement souhaité',
  pay_transfer: 'Virement bancaire',
  pay_cheque: 'Chèque',
  pay_invoice: 'À réception de la facture',
  period: 'Période',
  from: 'du',
  to: 'au',
  months: 'Nombre de mois',
  invoice: 'Facture',
  basePrice: 'Prix',
  discount: 'Remise',
  free: 'Offerts',
  ht: 'Total HT',
  vat: 'TVA',
  ttc: 'Total TTC',
  withholding: 'Retenue à la source',
  net: 'Net à payer',
  withholdingNext: 'Vous effectuez la retenue à la source au paiement et nous transmettez le certificat de la plateforme TEJ : vous ne réglez que le « Net à payer ».',
  endsOn: 'Se termine le',
  endedOn: 'Terminé le',
  daysLeft: 'Jours restants',
  linkSpace: 'Ouvrir mon espace',
  linkPacks: 'Voir les packs',
  linkPage: 'Ma page publique',
  linkSubscription: 'Mon abonnement et mes factures',
  linkRenew: 'Demander le renouvellement',
  linkSheet: 'Ouvrir la fiche du partenaire',
  linkBoard: 'Tableau de suivi',
  linkRequests: 'Ouvrir les demandes de pack',
  welcomeSubject: 'Votre inscription sur AL LABINA est enregistrée — compte en attente d’activation',
  welcomeIntro: 'Merci d’avoir inscrit votre entreprise sur la plateforme AL LABINA. Voici le récapitulatif :',
  welcomeNext: 'L’équipe AL LABINA vérifie vos informations et vous contacte. En attendant, vous pouvez préparer votre page : présentation de votre activité et photos de vos réalisations.',
  activatedSubject: 'Votre compte AL LABINA est activé',
  activatedIntro: 'Le compte de votre entreprise est activé. Il reste deux étapes pour que votre page soit visible des clients :',
  activatedStep1: '1. Complétez votre page : présentation de votre activité et au moins une photo.',
  activatedStep2: '2. Choisissez un pack depuis votre espace : l’équipe AL LABINA vous contacte et vous remet la facture.',
  requestedSubject: 'Demande reçue : pack',
  requestedIntro: 'Nous avons bien reçu votre demande. En voici le récapitulatif :',
  requestedNext: 'L’équipe AL LABINA vous contacte pour confirmer la durée, puis vous remet la facture.',
  subscribedSubject: 'Votre abonnement a commencé — pack',
  subscribedIntro: 'Votre abonnement à la plateforme AL LABINA est enregistré. En voici le récapitulatif :',
  subscribedNext: 'Vous pouvez imprimer votre facture depuis votre espace à tout moment.',
  endingSubject: 'Votre abonnement AL LABINA se termine le',
  endingIntro: 'Votre abonnement arrive à son terme :',
  endingNext: 'Pour que votre page et son contenu restent visibles, demandez le renouvellement depuis votre espace : l’équipe AL LABINA vous contacte.',
  endedSubject: 'Votre abonnement AL LABINA s’est terminé le',
  endedIntro: 'Votre abonnement est terminé :',
  endedHidden: 'Votre page et son contenu ne sont plus publics. Tout ce que vous avez déposé est conservé.',
  endedFree: 'Votre page est revenue au niveau gratuit : ce qui dépasse ses limites est conservé mais n’est plus affiché.',
  endedNext: 'Demandez le renouvellement depuis votre espace pour tout retrouver : l’équipe AL LABINA vous contacte.',
  reminderSubject: 'Rappel AL LABINA : votre page attend un pack',
  reminderSubjectEnding: 'Rappel AL LABINA : votre abonnement arrive à son terme',
  reminderSubjectEnded: 'Rappel AL LABINA : votre abonnement est terminé',
  reminderNever: 'Le compte de votre entreprise est activé sur la plateforme AL LABINA, mais votre page n’est pas visible comme elle le devrait : il lui manque un pack.',
  reminderEnded: 'Votre abonnement est terminé et votre page n’est plus visible comme avant.',
  reminderEnding: 'Votre abonnement arrive à son terme.',
  reminderNext: 'Choisissez depuis votre espace le pack adapté à votre activité : l’équipe AL LABINA vous contacte.',
  teamSignupSubject: 'Nouvelle inscription',
  teamSignupIntro: 'Une nouvelle entreprise s’est inscrite ; son compte attend l’activation :',
  teamSignupNext: 'Vérifiez ses informations, appelez-la, puis activez son compte depuis sa fiche.',
  teamRequestSubject: 'Demande de pack',
  teamRequestIntro: 'Un partenaire a demandé un pack depuis son espace et attend un appel :',
  teamRequestNext: 'Appelez-le, confirmez la durée, puis acceptez sa demande dans « Demandes de pack » : la facture sort avec l’acceptation.',
  teamProSubject: 'Candidature d’un professionnel',
  teamProIntro: 'Un professionnel a envoyé son profil pour travailler avec AL LABINA :',
  teamProNext: 'Étudiez sa demande, appelez-le si son profil convient à vos projets, puis enregistrez la décision dans le tableau des candidatures.',
  name: 'Nom',
  mail: 'E-mail',
  craft: 'Métier',
  experience: 'Années d’expérience',
  about: 'Ce qu’il a écrit',
  linkPros: 'Candidatures',
  testSubject: 'Message de test de la plateforme AL LABINA',
  testIntro: 'Ceci est un message de test : si vous le recevez, l’e-mail fonctionne et les partenaires recevront les messages d’AL LABINA.',
  sentFrom: 'Envoyé depuis',
  sentTo: 'À',
  linkEmails: 'Écran des e-mails',
  payClientSubject: 'Paiement reçu',
  payClientIntro: 'Nous avons enregistré votre paiement sur votre projet. En résumé :',
  payClientNext: 'Tous vos paiements et ce qui reste sont dans votre espace, rubrique « Mon chantier ».',
  payPackSubject: 'Paiement de votre facture reçu',
  payPackIntro: 'Nous avons enregistré le paiement de votre facture d’abonnement. En résumé :',
  payPackNext: 'Merci. La facture et l’état de votre abonnement sont dans votre espace.',
  payPartnerSubject: 'Nous vous avons payé',
  payPartnerIntro: 'AL LABINA a réglé votre facture. Le paiement en résumé :',
  payPartnerNext: 'Si quelque chose ne correspond pas à vos comptes, répondez à ce message.',
  project: 'Projet',
  amountPaid: 'Montant',
  paidOn: 'Date du paiement',
  method: 'Mode de paiement',
  paidTotal: 'Payé à ce jour',
  paidSoFar: 'Payé sur la facture à ce jour',
  restDue: 'Reste à payer',
  allPaid: 'Tout est réglé',
  validUntil: 'Abonnement valable jusqu’au',
  yourInvoice: 'Votre facture',
  orderRef: 'Bon de commande',
  invoiceTotal: 'Montant de la facture',
  linkPayments: 'Mes paiements',
  pm_virement: 'Virement bancaire',
  pm_cheque: 'Chèque',
  pm_especes: 'Espèces',
  pm_traite: 'Traite',
  pm_autre: 'Autre',
}

const WORDS: Record<EmailLocale, Words> = { ar: AR, fr: FR }
export const emailWords = (locale: EmailLocale): Words => WORDS[locale]

const money = (value: number | undefined, locale: EmailLocale): string => formatMoney(value ?? 0, locale)
const pair = (label: string, value: string | null | undefined): [string, string][] => (value ? [[label, value]] : [])
/** سطر فلوس: المبلغ مكتوب، والرقم معاه للحروف */
const cash = (label: string, value: number | undefined, locale: EmailLocale): Row => [label, money(value, locale), value ?? 0]
/** الثمن قبل التخفيض، بالملّيم (لا كسور عائمة): المجموع دون أداء + التخفيض */
export const basePriceOf = (amountHt: number | undefined, discount: number): number => Math.round(((amountHt ?? 0) + discount) * 1000) / 1000

function docOf(kind: EmailKind, locale: EmailLocale, d: EmailData, site: string): Doc {
  const w = WORDS[locale]
  const base = `${site}/${locale}`
  const space: [string, string] = [w.linkSpace, `${base}/connexion`]
  const subscription: [string, string] = [w.linkSubscription, `${base}/fournisseur/abonnement`]
  const identity: [string, string][] = [...pair(w.company, d.company), ...pair(w.ref, d.ref)]
  const contact: [string, string][] = [...pair(w.trade, d.trade), ...pair(w.login, d.email), ...pair(w.phone, d.phone)]

  switch (kind) {
    case 'partner.welcome':
      return {
        subject: w.welcomeSubject,
        intro: [w.welcomeIntro],
        recap: [...identity, ...contact, [w.account, w.pending]],
        next: [w.welcomeNext],
        links: [space, [w.linkPacks, `${base}/packs`]],
      }
    case 'partner.activated':
      return {
        subject: w.activatedSubject,
        intro: [w.activatedIntro],
        recap: [...identity, [w.account, w.active]],
        next: [w.activatedStep1, w.activatedStep2, w.offPlatform],
        links: [[w.linkPage, `${base}/fournisseur/vitrine`], subscription],
      }
    case 'pack.requested':
      return {
        subject: `${w.requestedSubject} «${d.pack ?? ''}»`,
        intro: [w.requestedIntro],
        recap: [
          ...identity,
          ...pair(w.pack, d.pack),
          ...pair(w.choice, d.period ? (d.period === 'year' ? w.byYear : w.byMonth) : null),
          ...pair(w.payment, d.payment ? w[`pay_${d.payment}`] : null),
          ...(d.monthlyPrice !== undefined ? [cash(w.monthly, d.monthlyPrice, locale)] : []),
          ...(d.annualPrice !== undefined ? [cash(w.yearly, d.annualPrice, locale)] : []),
        ],
        next: [w.requestedNext, w.offPlatform],
        links: [subscription],
      }
    case 'pack.subscribed':
      return {
        subject: `${w.subscribedSubject} «${d.pack ?? ''}»${d.invoiceRef ? ` · ${d.invoiceRef}` : ''}`,
        intro: [w.subscribedIntro],
        recap: [
          ...identity,
          ...pair(w.pack, d.pack),
          ...(d.startsOn && d.endsOn ? ([[w.period, `${w.from} ${formatDate(d.startsOn)} ${w.to} ${formatDate(d.endsOn)}`]] as [string, string][]) : []),
          ...(d.months !== undefined ? ([[w.months, formatQuantity(d.months)]] as [string, string][]) : []),
          // الأشهر الهدية «مجّاناً»، موش «0,000 د.ت»؛ والثمن قبل التخفيض فوقو — كي التخفيض والمجموع يكونو كيف كيف
          // ما يتقراش «التخفيض = المجموع» (12/12/2026). المبالغ نفسها ما تتبدّلش: الثمن = المجموع دون أداء + التخفيض
          ...(d.freeMonths ? ([[packOfferText(locale).invoiceFree(d.freeMonths), w.free]] as Row[]) : []),
          ...pair(w.invoice, d.invoiceRef),
          ...(d.discount ? [cash(w.basePrice, basePriceOf(d.amountHt, d.discount), locale), cash(w.discount, d.discount, locale)] : []),
          cash(w.ht, d.amountHt, locale),
          cash(w.vat, d.amountVat, locale),
          cash(w.ttc, d.amountTtc, locale),
          // «زيد الخصم والصافي في الإيميل زادة» (04/12/2026): كيما الفاتورة، كي توصل السقف
          ...(d.withholding
            ? ([
                cash(`${w.withholding} ${ltr(`(${formatQuantity(d.withholdingRate ?? 0)} %)`)}`, d.withholding, locale),
                cash(w.net, d.net, locale),
              ] as Row[])
            : []),
        ],
        next: [w.offPlatform, ...(d.withholding ? [w.withholdingNext] : []), w.subscribedNext],
        links: [subscription],
      }
    case 'pack.ending':
      return {
        subject: `${w.endingSubject} ${d.endsOn ? formatDate(d.endsOn) : ''}`.trim(),
        intro: [w.endingIntro],
        recap: [...identity, ...pair(w.pack, d.pack), ...pair(w.endsOn, d.endsOn ? formatDate(d.endsOn) : null), ...(d.daysLeft !== undefined ? ([[w.daysLeft, formatQuantity(d.daysLeft)]] as [string, string][]) : [])],
        next: [w.endingNext, w.offPlatform],
        links: [[w.linkRenew, `${base}/fournisseur/abonnement`]],
      }
    case 'pack.ended':
      return {
        subject: `${w.endedSubject} ${d.endsOn ? formatDate(d.endsOn) : ''}`.trim(),
        intro: [w.endedIntro],
        recap: [...identity, ...pair(w.pack, d.pack), ...pair(w.endedOn, d.endsOn ? formatDate(d.endsOn) : null)],
        next: [d.onFree ? w.endedFree : w.endedHidden, w.endedNext, w.offPlatform],
        links: [[w.linkRenew, `${base}/fournisseur/abonnement`]],
      }
    case 'pack.reminder':
      return {
        subject: d.reminder === 'ended' ? w.reminderSubjectEnded : d.reminder === 'ending' ? w.reminderSubjectEnding : w.reminderSubject,
        intro: [d.reminder === 'ended' ? w.reminderEnded : d.reminder === 'ending' ? w.reminderEnding : w.reminderNever],
        recap: [...identity, ...pair(w.pack, d.pack), ...pair(d.reminder === 'ended' ? w.endedOn : w.endsOn, d.endsOn ? formatDate(d.endsOn) : null)],
        next: [w.reminderNext, w.offPlatform],
        links: [[w.linkPacks, `${base}/packs`], subscription],
      }
    case 'team.partner_signup':
      return {
        subject: `${w.teamSignupSubject}: ${d.company}`,
        intro: [w.teamSignupIntro],
        recap: [...identity, ...contact],
        next: [w.teamSignupNext],
        links: [d.supplierId ? [w.linkSheet, `${base}/admin/fournisseurs/${d.supplierId}`] : [w.linkBoard, `${base}/admin/abonnements`]],
      }
    case 'team.pack_request':
      return {
        subject: `${w.teamRequestSubject}: ${d.company}${d.pack ? ` — «${d.pack}»` : ''}`,
        intro: [w.teamRequestIntro],
        recap: [...identity, ...contact, ...pair(w.pack, d.pack), ...pair(w.choice, d.period ? (d.period === 'year' ? w.byYear : w.byMonth) : null), ...pair(w.payment, d.payment ? w[`pay_${d.payment}`] : null)],
        next: [w.teamRequestNext],
        // الطلب يتقبل من شاشة «طلبات الباكات» (21/11/2026)
        links: [[w.linkRequests, `${base}/admin/abonnements`]],
      }
    case 'team.pro_application':
      return {
        subject: `${w.teamProSubject}: ${d.company}${d.trade ? ` — ${d.trade}` : ''}`,
        intro: [w.teamProIntro],
        recap: [
          ...pair(w.name, d.company),
          ...pair(w.ref, d.ref),
          ...pair(w.craft, d.trade),
          ...(d.experience !== undefined && d.experience !== null ? ([[w.experience, formatQuantity(d.experience)]] as [string, string][]) : []),
          ...pair(w.phone, d.phone),
          ...pair(w.mail, d.email),
          ...pair(w.about, d.about),
        ],
        next: [w.teamProNext],
        links: [[w.linkPros, `${base}/admin/candidatures`]],
      }
    case 'team.test':
      return {
        subject: d.sentFrom ? `${w.testSubject} — ${d.sentFrom}` : w.testSubject,
        intro: [w.testIntro],
        recap: [...pair(w.sentFrom, d.sentFrom), ...pair(w.sentTo, d.sentTo)],
        next: [],
        links: [[w.linkEmails, `${base}/admin/emails`]],
      }
    // «وصلنا خلاصك / Paiement reçu» (owner 10/12/2026)
    case 'payment.client':
      return {
        subject: `${w.payClientSubject}${d.project ? ` · ${d.project}` : ''}`,
        intro: [w.payClientIntro],
        recap: [
          ...pair(w.project, d.project),
          cash(w.amountPaid, d.amount, locale),
          ...pair(w.paidOn, d.paidOn ? formatDate(d.paidOn) : null),
          ...pair(w.method, d.method ? w[`pm_${d.method}`] : null),
          ...(d.paidTotal !== undefined ? [cash(w.paidTotal, d.paidTotal, locale)] : []),
          ...(d.rest !== undefined ? (d.rest > 0 ? [cash(w.restDue, d.rest, locale)] : ([[w.restDue, w.allPaid]] as [string, string][])) : []),
        ],
        next: [w.payClientNext],
        links: [[w.linkPayments, `${base}/citoyen/chantier`]],
      }
    case 'payment.pack':
      return {
        subject: `${w.payPackSubject}${d.invoiceRef ? ` · ${d.invoiceRef}` : ''}`,
        intro: [w.payPackIntro],
        recap: [
          ...identity,
          ...pair(w.invoice, d.invoiceRef),
          ...pair(w.pack, d.pack),
          cash(w.ttc, d.amount, locale),
          // the withholding, as on the invoice and its first e-mail: what was really paid is the net
          ...(d.withholding
            ? ([
                cash(`${w.withholding} ${ltr(`(${formatQuantity(d.withholdingRate ?? 0)} %)`)}`, d.withholding, locale),
                cash(w.net, d.net, locale),
              ] as Row[])
            : []),
          ...pair(w.paidOn, d.paidOn ? formatDate(d.paidOn) : null),
          ...pair(w.method, d.method ? w[`pm_${d.method}`] : null),
          ...pair(w.validUntil, d.endsOn ? formatDate(d.endsOn) : null),
        ],
        next: [w.payPackNext],
        links: [subscription],
      }
    case 'payment.partner':
      return {
        subject: `${w.payPartnerSubject} ${ltr(money(d.amount, locale))}${d.invoiceRef ? ` · ${d.invoiceRef}` : ''}`,
        intro: [w.payPartnerIntro],
        recap: [
          ...identity,
          ...pair(w.yourInvoice, d.invoiceRef),
          ...pair(w.orderRef, d.orderRef),
          ...(d.invoiceTotal !== undefined ? [cash(w.invoiceTotal, d.invoiceTotal, locale)] : []),
          cash(w.amountPaid, d.amount, locale),
          ...pair(w.paidOn, d.paidOn ? formatDate(d.paidOn) : null),
          ...pair(w.method, d.method ? w[`pm_${d.method}`] : null),
          ...(d.paidTotal !== undefined ? [cash(w.paidSoFar, d.paidTotal, locale)] : []),
          ...(d.rest !== undefined && d.rest > 0 ? [cash(w.restDue, d.rest, locale)] : []),
        ],
        next: [w.payPartnerNext],
        links: [space],
      }
    case 'notify.team':
    case 'notify.client':
    case 'notify.partner':
    case 'direct.client':
    case 'direct.partner': {
      const n = d.notice ?? { subject: w.testSubject, intro: [], recap: [], next: [], link: null }
      return { subject: n.subject, intro: n.intro, recap: n.recap, next: n.next, links: n.link ? [n.link] : [] }
    }
  }
}

// ── العرض: نصّ خام ونسخة HTML من نفس الوثيقة ──

const LRI = '⁦'
const PDI = '⁩'
/** نصّ خام: بلا علامات العزل الاتّجاهي، وبمسافات عادية (بعض برامج البريد تعرضها مربّعات) */
export const plainText = (s: string): string => s.replaceAll(LRI, '').replaceAll(PDI, '').replace(/[  ]/g, ' ')
const escapeHtml = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
/** HTML: الرقم المعزول يصير عنصراً باتّجاهه — لا رقم مقلوب في جملة عربية */
const richText = (s: string): string =>
  escapeHtml(s)
    .replaceAll(LRI, '<span dir="ltr" style="unicode-bidi:isolate;white-space:nowrap">')
    .replaceAll(PDI, '</span>')
    .replace(/ /g, '&nbsp;')

export type RenderedEmail = { subject: string; text: string; html: string }

export function renderEmail(kind: EmailKind, locale: EmailLocale, data: EmailData, site: string): RenderedEmail {
  const w = WORDS[locale]
  const doc = docOf(kind, locale, data, site.replace(/\/+$/, ''))
  const rtl = locale === 'ar'
  const toTeam = kind.startsWith('team.') || kind === 'notify.team'
  const hello = toTeam ? `${w.hello}،` : `${w.hello} ${data.company}،`
  const greeting = rtl ? hello : hello.replace('،', ',')
  const signature = data.signature?.trim() || w.team

  const text = [
    `${AR.brand} — ${FR.brand}`,
    '',
    greeting,
    '',
    ...doc.intro,
    ...(doc.recap.length > 0 ? ['', ...doc.recap.map(([label, value]) => `${label}: ${value}`)] : []),
    ...(doc.next.length > 0 ? ['', ...doc.next] : []),
    ...(doc.links.length > 0 ? ['', ...doc.links.map(([label, url]) => `${label}: ${url}`)] : []),
    '',
    signature,
    '',
    w.footer,
  ]
    .map(plainText)
    .join('\n')

  // بلبنات التصميم الجديد (الدفعة 6، 07/12/2026، «كلّ الصفحات اللي ما صمّمتهاش تولّي كيما الجديد»): ألوان التصميم
  // (styles/ds/style.css: الحبر #14171A، الأصفر #F6C324، الورق #F7F5EF، الخطّ #E4E0D6، الرمادي #4B5158)، الرأس الغامق
  // بالعلامة الذهبية، الملخّص في بطاقة الورق، والزرّ الكبسولة الصفراء. نفس الكلام، نفس الملخّص، نفس الروابط؛ وزدنا تحت
  // كلّ مبلغ حروفو (كيما الموقع). إيميل: جداول وأنماط في السطر (برامج البريد ما تقراش CSS ولا svg)، وخطّ التصميم أوّل
  // القائمة (يبان عند اللي عندو) ثمّ خطّ الجهاز.
  const C = { ink: '#14171A', muted: '#4B5158', soft: '#6B7178', paper: '#F7F5EF', card: '#FFFFFF', panel: '#FBF9F4', line: '#E4E0D6', dash: '#E6E1D5', yellow: '#F6C324', gold: '#E8B347', night: '#B4BAC1' }
  const body = rtl ? `'IBM Plex Sans Arabic','Readex Pro',Tahoma,Arial,sans-serif` : `'IBM Plex Sans','IBM Plex Sans Arabic','Readex Pro','Segoe UI',Arial,sans-serif`
  const head = `'Readex Pro',${body}`
  const end = rtl ? 'left' : 'right'
  const start = rtl ? 'right' : 'left'
  const p = (s: string, style = '') => `<p style="margin:0 0 12px;line-height:1.8;${style}">${richText(s)}</p>`
  const rows = doc.recap
    .map((row, index) => {
      const [label, value] = row
      const rule = index < doc.recap.length - 1 ? `border-bottom:1px dashed ${C.dash};` : ''
      // المبلغ وحروفو تحتو (الصفر بلا حروف، كيما AmountWords)
      const words = row.length === 3 && row[2] !== 0 ? amountWords(row[2], locale) : ''
      const under = words ? `<br><span style="font-family:${body};font-size:11.5px;font-weight:normal;line-height:1.6;color:${C.soft}">${richText(words)}</span>` : ''
      return (
        `<tr><td style="padding:11px 0;${rule}color:${C.muted};font-size:13px;vertical-align:top;text-align:${start}">${richText(label)}</td>` +
        `<td style="padding:11px 0;${rule}padding-${start}:12px;font-family:${head};font-weight:bold;font-size:14.5px;color:${C.ink};vertical-align:top;text-align:${end}">${richText(value)}${under}</td></tr>`
      )
    })
    .join('')
  const arrow = rtl ? '&larr;' : '&rarr;'
  const links = doc.links
    .map(([label, url], index) =>
      index === 0
        ? // الزرّ الكبسولة الصفراء (btn-primary في التصميم)
          `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0 14px;border-collapse:separate"><tr><td style="background:${C.yellow};border-radius:999px">` +
          `<a href="${escapeHtml(url)}" style="display:inline-block;padding:14px 26px;border-radius:999px;font-family:${head};font-size:15.5px;font-weight:bold;color:${C.ink};text-decoration:none">${richText(label)}&nbsp;&nbsp;${arrow}</a>` +
          `</td></tr></table>`
        : `<p style="margin:0 0 10px;font-size:14px"><a href="${escapeHtml(url)}" style="font-family:${head};font-weight:bold;color:${C.ink};text-decoration:none;border-bottom:2px solid ${C.yellow}">${richText(label)}</a></p>`
    )
    .join('')
  // العلامة: حلقة ذهبية بنقطة (برامج البريد ما تقراش svg، والصورة تتسكّر)، و«اللَّبنة» و«AL LABINA» كيما رأس الموقع
  const mark =
    `<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse"><tr>` +
    `<td style="width:34px;height:34px;padding:0;vertical-align:middle"><div style="width:20px;height:20px;border:6px solid ${C.gold};border-radius:50%;text-align:center;line-height:20px;font-size:0">` +
    `<span style="display:inline-block;width:9px;height:9px;margin-top:5.5px;border-radius:50%;background:${C.gold};vertical-align:top">&nbsp;</span></div></td>` +
    `<td style="padding-${start}:12px;vertical-align:middle;font-family:${head}">` +
    `<div style="font-size:21px;font-weight:bold;line-height:1.15;color:#FFFFFF">${richText(AR.brand)}</div>` +
    `<div style="margin-top:3px;font-size:9.5px;font-weight:bold;letter-spacing:.22em;line-height:1.2;color:${C.night}" dir="ltr">${richText(FR.brand)}</div>` +
    `</td></tr></table>`

  const html =
    `<!doctype html><html lang="${locale}" dir="${rtl ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">` +
    `<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${escapeHtml(plainText(doc.subject))}</title></head>` +
    `<body style="margin:0;padding:0;background:${C.paper};font-family:${body};color:${C.ink};font-size:15px;-webkit-text-size-adjust:100%">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.paper};border-collapse:collapse"><tr><td align="center" style="padding:28px 12px 32px">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" dir="${rtl ? 'rtl' : 'ltr'}" style="max-width:560px;width:100%;border-collapse:separate;text-align:${start}">` +
    // الرأس الغامق بالعلامة، والخطّ الأصفر تحتها
    `<tr><td style="background:${C.ink};border-radius:24px 24px 0 0;padding:22px 26px 20px">` +
    mark +
    `<div style="width:34px;height:4px;margin-top:14px;background:${C.yellow};border-radius:4px;font-size:0;line-height:0">&nbsp;</div>` +
    `</td></tr>` +
    `<tr><td style="background:${C.card};border:1px solid ${C.line};border-top:0;border-radius:0 0 24px 24px;padding:28px 26px 24px">` +
    p(greeting, `font-family:${head};font-weight:bold;font-size:18px;line-height:1.5`) +
    doc.intro.map((s) => p(s)).join('') +
    // الملخّص في بطاقة الورق (كيما «الملخّص» في «ديفي على البلان»)
    (rows
      ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 18px;border-collapse:separate;background:${C.panel};border:1px solid ${C.line};border-radius:16px">` +
        `<tr><td style="padding:4px 18px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">${rows}</table></td></tr></table>`
      : '') +
    doc.next.map((s) => p(s, `color:${C.muted}`)).join('') +
    links +
    p(signature, `margin:20px 0 0;padding-top:16px;border-top:1px dashed ${C.dash};font-family:${head};font-weight:bold;color:${C.ink}`) +
    `</td></tr>` +
    `<tr><td style="padding:16px 12px 0;font-size:12px;line-height:1.75;color:${C.muted};text-align:center">${richText(w.footer)}</td></tr>` +
    `</table></td></tr></table></body></html>`

  return { subject: plainText(doc.subject), text, html }
}
