// نصّ كلّ فيديو، مشهداً مشهداً. الجمل بالدارجة، قصيرة: تُقرأ في ثانيتين.
// الفوائد منقولة من جمل الموقع نفسه (PackBenefits) وصادقة لكلّ الباكات الجارية على الموقع الحيّ:
// البانيير في الثلاثة، والهاتف من الباك المهني فما فوق — لا ثمن ولا رقم في الفيديو.

const CATALOGUE_BENEFITS = [
  'قطعك في كاتالوج الاختيارات، بصورها وأسوامها',
  'قطعك يختارها الحريف في «مشروعي» وتدخل في الديفي',
  'طلبات الحرفاء توصلك في فضائك',
  'بانيير إشهاري دوّار باسمك وشعارك',
  'رقم هاتفك ظاهر في صفحتك، من الباك المهني',
]

function supplier({ noun, kicker, image }) {
  return {
    music: { file: 'Blueprint_for_Progress.mp3', from: 0 },
    scenes: [
      { type: 'hook', dur: 3.6, image, kicker, title: 'الحريف اللي يبني دارو، يلقاك في اللَّبنة' },
      { type: 'phone', dur: 4.4, shot: 'sim', caption: ['الحريف يدخل للَّبنة', 'ويحسب كلفة دارو في دقيقة'], from: 'steps', by: 260 },
      { type: 'phone', dur: 5.0, shot: 'category', caption: [`من بعد يختار ${noun} متاع دارو`, 'ويلقى شركتك في الكاتالوج'], from: 0, to: 'company', highlight: 'company', highlightAt: 2.6, tap: 'company', tapAt: 3.7 },
      { type: 'phone', dur: 5.4, shot: 'catalogue', caption: ['يشوف شنوّة تبيع', 'صورك، منتوجاتك وأسوامك'], from: 'first', by: 900, highlight: 'first', highlightAt: 1.0 },
      { type: 'phone', dur: 4.6, shot: 'article', caption: ['يعجبو منتوج؟', 'يزيدو لمشروعو بضغطة'], from: 0, by: 300, highlight: 'choose', highlightAt: 2.2, tap: 'choose', tapAt: 3.3 },
      { type: 'phone', dur: 5.0, shot: 'board', caption: ['وفي «مشروعي»', 'الكلفة تتحسب وحدها'], from: 0, to: 'company', highlight: 'company', highlightAt: 2.8 },
      // كيما الموقع (02/12/2026): الفورمولار «اطلب ديفي من اللَّبنة» — «فريق اللَّبنة يتّصل بك ويحضّرلك الديفي»
      { type: 'phone', dur: 4.8, shot: 'lead-form', caption: ['يطلب ديفي من اللَّبنة', 'والفريق يتّصل بيه ويحضّرهولو'], from: 'contact', highlight: 'contact', highlightAt: 1.4, markTop: 70 },
      // «رقمك يقعد عند اللَّبنة، ما يمشيش للشركة» (الموقع): الطلب يوصل للمزوّد بلا رقم، واللَّبنة تتبّعو
      { type: 'phone', dur: 4.8, shot: 'portal-leads', caption: ['والطلب يوصلك في فضاءك', 'واللَّبنة تتبّعو معاك'], from: 0, to: 'lead', highlight: 'lead', highlightAt: 1.6 },
      { type: 'benefits', dur: 7.0 },
      { type: 'outro', dur: 4.6 },
    ],
    benefits: { title: 'خوذ بلاصتك في اللَّبنة', sub: 'باك بالشهر، تختار اللي يناسبك', items: CATALOGUE_BENEFITS },
    outro: { cta: 'خوذ بلاصتك في اللَّبنة', how: 'شوف الباكات وسجّل شركتك', note: 'الشركة والمنتوجات والأسوام في هذا الفيديو أمثلة.' },
  }
}

export const SCRIPTS = {
  sol: supplier({ noun: 'الأرضيات', kicker: 'عندك محلّ أرضيات؟', image: 'sol-marbre' }),
  peinture: supplier({ noun: 'الدهن', kicker: 'تبيع الدهن؟', image: 'peinture-couleur' }),
  faience: supplier({ noun: 'الفايونس', kicker: 'تبيع الفايونس؟', image: 'faience-motif' }),
  sanitaire: supplier({ noun: 'الصحّي', kicker: 'تبيع الصحّي؟', image: 'sanitaire-lavabo' }),
  architecte: {
    music: { file: 'Blueprint_for_Progress.mp3', from: 0 },
    scenes: [
      { type: 'hook', dur: 3.6, image: 'model:villa-220/exterior.webp', kicker: 'إنت معماري؟', title: 'الحريف يختارك وهو يحضّر لدارو' },
      { type: 'phone', dur: 4.4, shot: 'sim', caption: ['الحريف يحسب كلفة دارو', 'وما عندوش مخطّط؟'], from: 'steps', by: 260 },
      { type: 'phone', dur: 5.0, shot: 'architects', caption: ['يدخل لـ«اختر معماريك»', 'ويلقاك باختصاصاتك'], from: 0, to: 'company', highlight: 'company', highlightAt: 2.6, tap: 'company', tapAt: 3.7 },
      { type: 'phone', dur: 5.6, shot: 'partner', caption: ['يشوف خبرتك وتصاميمك', 'ويختار اللي يعجبو'], from: 0, to: 'designs', highlight: 'designs', highlightAt: 3.4 },
      { type: 'phone', dur: 4.6, shot: 'model', caption: ['تصاميمك في معرض النماذج', 'باسمك'], from: 0, to: 'architect', highlight: 'architect', highlightAt: 2.2 },
      { type: 'phone', dur: 4.8, shot: 'board', caption: ['يختارك معماري لمشروعو', 'في «مشروعي»'], from: 0, to: 'company', highlight: 'company', highlightAt: 2.6 },
      { type: 'phone', dur: 4.8, shot: 'lead-form', caption: ['ويطلب استشارة', 'يكلّمك طول، ولا يخلّيلك نومرو'], from: 'contact', highlight: 'contact', highlightAt: 1.4, markTop: 70 },
      { type: 'phone', dur: 4.8, shot: 'portal-leads', caption: ['والطلب يوصلك في فضاءك', 'وتتّفقو بيناتكم'], from: 0, to: 'lead', highlight: 'lead', highlightAt: 1.6 },
      { type: 'benefits', dur: 7.0 },
      { type: 'outro', dur: 4.6 },
    ],
    benefits: {
      title: 'خوذ بلاصتك في اللَّبنة',
      sub: 'باك بالشهر، تختار اللي يناسبك',
      items: ['مكانك في صفحة «اختر معماريك»، باختصاصاتك', 'تصاميمك في معرض النماذج، باسمك وشعارك', 'صور من مشاريعك في صفحتك', 'طلبات الاستشارة توصلك في فضائك', 'بانيير إشهاري دوّار باسمك وشعارك'],
    },
    outro: { cta: 'خوذ بلاصتك في اللَّبنة', how: 'شوف الباكات وسجّل مكتبك', note: 'المكتب والتصاميم في هذا الفيديو أمثلة.' },
  },
  interieur: {
    music: { file: 'Blueprint_for_Progress.mp3', from: 0 },
    scenes: [
      { type: 'hook', dur: 3.6, image: 'model:maison-150-etage/interior.webp', kicker: 'إنت معماري داخلي؟', title: 'الحريف يلقاك وهو يختار ديكور دارو' },
      { type: 'phone', dur: 4.4, shot: 'sim', caption: ['الحريف يحسب كلفة دارو', 'ويحبّ دار على ذوقو'], from: 'steps', by: 260 },
      { type: 'phone', dur: 5.0, shot: 'architects', caption: ['يدخل للمعماريين الداخليين', 'ويلقاك باختصاصاتك'], from: 0, to: 'company', highlight: 'company', highlightAt: 2.6, tap: 'company', tapAt: 3.7 },
      { type: 'phone', dur: 6.0, shot: 'partner', caption: ['يشوف أعمالك', 'صور من الديكورات اللي عملتهم'], from: 0, to: 'photos', highlight: 'photos', highlightAt: 3.6 },
      { type: 'phone', dur: 4.8, shot: 'lead-form', caption: ['يحبّ يحكي معاك؟', 'يكلّمك طول، ولا يخلّيلك نومرو'], from: 'contact', highlight: 'contact', highlightAt: 1.4, markTop: 70 },
      { type: 'phone', dur: 4.8, shot: 'portal-leads', caption: ['والطلب يوصلك في فضاءك', 'وتتّفقو بيناتكم'], from: 0, to: 'lead', highlight: 'lead', highlightAt: 1.6 },
      { type: 'benefits', dur: 7.0 },
      { type: 'outro', dur: 4.6 },
    ],
    benefits: {
      title: 'خوذ بلاصتك في اللَّبنة',
      sub: 'باك بالشهر، تختار اللي يناسبك',
      items: ['مكانك في صفحة «اختر معماريك»، مع المعماريين الداخليين', 'صور من أعمالك في صفحتك', 'طلبات الاستشارة توصلك في فضائك', 'بانيير إشهاري دوّار باسمك وشعارك', 'رقم هاتفك ظاهر في صفحتك، من الباك المهني'],
    },
    outro: { cta: 'خوذ بلاصتك في اللَّبنة', how: 'شوف الباكات وسجّل مكتبك', note: 'المكتب والصور في هذا الفيديو أمثلة.' },
  },

  // ─── المواطن: كيفاش يخدم على الموقع
  citoyen: {
    music: { file: 'Blueprint_for_Progress.mp3', from: 0 },
    scenes: [
      { type: 'hook', dur: 3.6, image: 'citoyen-famille', kicker: 'تحبّ تبني دارك؟', title: 'اعرف كلفتها، واختار على كيفك' },
      { type: 'phone', dur: 4.4, shot: 'kinds', caption: ['ادخل لـ«مشروعك»', 'واختار: دار، سور، ولا محلّ'], from: 0, to: 'kinds', highlight: 'house', highlightAt: 2.0, tap: 'house', tapAt: 3.0 },
      { type: 'phone', dur: 4.4, shot: 'form', caption: ['اكتب المساحة والطوابق', 'وطريقة البناء'], from: 0, to: 'form', highlight: 'area', highlightAt: 2.2 },
      { type: 'phone', dur: 4.8, shot: 'result', caption: ['والنتيجة تجيك طول', 'الأشغال الكبرى ونصف الجاهز'], from: 'steps', by: 100, highlight: 'range', highlightAt: 1.4 },
      { type: 'phone', dur: 4.6, shot: 'models', caption: ['شوف النماذج', 'مخطّطات وتصاميم لديار تونسية'], from: 0, by: 1100 },
      { type: 'phone', dur: 4.6, shot: 'choices', caption: ['اختار اللي يدخل دارك', 'الدهن، الأرضيات، الصحّي… بأسوامها'], from: 0, by: 700 },
      { type: 'phone', dur: 4.6, shot: 'architects', caption: ['اختار معماريك', 'وشوف أعمالو قبل'], from: 0, to: 'first', highlight: 'first', highlightAt: 2.6 },
      { type: 'phone', dur: 5.0, shot: 'board', caption: ['وفي «مشروعي»', 'الكلفة تتبع اختياراتك'], from: 'categories', to: 'total', highlight: 'total', highlightAt: 3.2 },
      { type: 'phone', dur: 4.4, shot: 'request', caption: ['ابعث مطلبك للَّبنة', 'والفريق يكلّمك'], from: 0, to: 'kinds', highlight: 'kinds', highlightAt: 1.8 },
      { type: 'phone', dur: 4.2, shot: 'space', caption: ['وتتبّع ملفّك', 'من فضاءك'], from: 0, highlight: 'first', highlightAt: 1.6 },
      { type: 'benefits', dur: 7.0 },
      { type: 'outro', dur: 5.0 },
    ],
    benefits: {
      title: 'اللَّبنة معاك من الأوّل',
      sub: 'كلّ شي في بلاصة وحدة',
      items: ['تعرف كلفة دارك قبل ما تبدا', 'تختار على كيفك، والسوم قدّامك', 'معماريين ومزوّدين في بلاصة وحدة', 'مشروعك تبعثو للَّبنة، والفريق يكلّمك', 'حسابك برقم تليفونك'],
    },
    outro: { cta: 'ابني دارك وانت تعرف كلفتها وعلى كيفك', how: 'ادخل واحسب كلفة دارك', note: 'الشركات والأسوام في الاختيارات أمثلة.' },
  },

  // ─── المهني: كيفاش يبعث خبرته
  pro: {
    music: { file: 'Blueprint_for_Progress.mp3', from: 0 },
    scenes: [
      { type: 'hook', dur: 3.8, image: 'pro-macon', kicker: 'إنت مهني وتتقن خدمتك؟', title: 'ابعث خبرتك للَّبنة' },
      { type: 'phone', dur: 5.0, shot: 'pros', caption: ['ادخل لـ«مهني تحبّ تخدم؟»', 'بنّاء، كهربائي، سبّاك، دهّان…'], from: 0, to: 'form', highlight: 'form', highlightAt: 3.4 },
      { type: 'phone', dur: 5.6, shot: 'pros-form', caption: ['اكتب حرفتك وخبرتك', 'وشنوّة أنجزت قبل'], from: 'form', to: 'about', highlight: 'about', highlightAt: 3.4 },
      { type: 'phone', dur: 4.6, shot: 'pros-sent', caption: ['ابعث طلبك', 'والإدارة تدرسو'], from: 'recu', highlight: 'recu', highlightAt: 1.2, markTop: 120 },
      { type: 'benefits', dur: 7.0 },
      { type: 'outro', dur: 4.6 },
    ],
    benefits: {
      title: 'اخدم مع اللَّبنة',
      sub: 'طلبك يوصل الإدارة وحدها، وما يتنشرش',
      items: ['ما هوش باك ولا اشتراك: ما تخلّص شي', 'كلّ الحرف: بنّاء، كهربائي، سبّاك، ناقل…', 'زيد سيرتك ولا صورة من خدمتك', 'إذا تناسب مشاريع اللَّبنة، فريقها يكلّمك'],
    },
    outro: { cta: 'اخدم مع اللَّبنة', how: 'ادخل لـ«مهني تحبّ تخدم؟»', note: 'الاسم في هذا الفيديو مثال.' },
  },

  // ─── الشركة: اللَّبنة في دقيقة
  societe: {
    music: { file: 'Blueprint_for_Progress.mp3', from: 0 },
    scenes: [
      { type: 'hook', dur: 4.0, image: 'model:villa-280-etage/exterior.webp', kicker: 'اللَّبنة', title: 'ابني دارك وانت تعرف كلفتها وعلى كيفك' },
      { type: 'phone', dur: 5.0, shot: 'home', caption: ['منصّة تونسية للبناء', 'من الكلفة حتّى التنفيذ'], from: 0, by: 1500 },
      { type: 'phone', dur: 4.4, shot: 'kinds', caption: ['الحريف يحسب كلفة مشروعو', 'دار، سور، ولا تهيئة محلّ'], from: 0, to: 'kinds', highlight: 'kinds', highlightAt: 2.0 },
      { type: 'phone', dur: 4.4, shot: 'result', caption: ['تقدير في دقيقة', 'والأشغال مقسّمة مرحلة بمرحلة'], from: 'steps', by: 100, highlight: 'range', highlightAt: 1.4 },
      { type: 'phone', dur: 4.4, shot: 'choices', caption: ['يختار اللي يدخل دارو', 'من شركات في الكاتالوج'], from: 0, by: 700 },
      { type: 'phone', dur: 4.4, shot: 'architects', caption: ['يختار معماريّو', 'ويشوف أعمالو'], from: 0, to: 'first', highlight: 'first', highlightAt: 2.4 },
      { type: 'phone', dur: 4.4, shot: 'partners', caption: ['المزوّدين والمعماريين والبنوك', 'عندهم بلاصتهم في اللَّبنة'], from: 0, by: 900 },
      { type: 'phone', dur: 4.4, shot: 'pros', caption: ['والمهنيين يبعثو خبرتهم', 'واللَّبنة تختار اللي يناسب'], from: 0, to: 'form', highlight: 'form', highlightAt: 2.8 },
      { type: 'phone', dur: 4.4, shot: 'contact', caption: ['اللَّبنة للبناء والإعمار', 'شركة تونسية في صفاقس'], from: 0, by: 400 },
      { type: 'benefits', dur: 7.4 },
      { type: 'outro', dur: 5.0 },
    ],
    benefits: {
      title: 'الكلّ في بلاصة وحدة',
      sub: 'وفريق اللَّبنة ينفّذ الأشغال',
      items: ['للحريف: يحسب، يختار، ويبعث مشروعو', 'للمزوّد: منتوجاتو قدّام اللي يبنيو', 'للمعماري: تصاميمو وطلبات الاستشارة', 'للمهني: يبعث خبرتو للَّبنة', 'للبنك: طلبات تمويل السكن'],
    },
    outro: { cta: 'ابني دارك وانت تعرف كلفتها وعلى كيفك', how: 'احسب، اختار، وابعث مشروعك', note: 'الشركات والأسوام في الاختيارات أمثلة.' },
  },
}
