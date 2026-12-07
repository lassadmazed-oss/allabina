import { designOr } from '@/lib/ds/copy'
import { LBINA_DEFAULTS, LBINA_STAGES, LBINA_WHO_PATH, lbinaPlan, nextSafe, stageNo, type LbinaInput, type LbinaParams, type LbinaPlan, type LbinaStage, type LbinaWho } from '@/lib/lbina'
import type { Locale } from '@/lib/i18n'

/**
 * «لبنة بلبنة» = brique-par-brique.html متاع التصميم (07/12/2026، v2: «حاسبة وحدة بجواب واضح، العشرين لبنة حيط، والتفصيل
 * جنبو»). الأرقام كلّها من الإدارة (/admin/lbina): المساحات، المستويات بسومهم، المبالغ الجاهزة، الادّخار الشهري، الأنصبة،
 * الأيّام، محطات التوقف، «غلق الدار»، الباقات، ناس كلّ لبنة وأصنافها. التصميم كتب النصوص بالدارجة: تبان كي نصّ الإدارة
 * مازال هو الأصل (lib/lbina-defaults.json)، وإلّا يبان نصّ الإدارة. الفرنسي: نصوص الإدارة *_fr.
 *
 * هنا كلّ شيء يتحضّر في الخادم بلغة الصفحة برك (المكوّن يستقبل اللي يلزمو، موش الإعداد بالزوز لغات).
 */

type Two = readonly [string, string]

/** العشرين لبنة كيما brique.js (S): الأيقونة، العنوان، الشرح، شنوّة فيها، و«علاش تفرّحك» */
export const BQ_STAGES: readonly { ic: string; t: string; x: string; m: readonly string[]; y: string }[] = [
  { ic: 'compass', t: 'قيس الأرض، الحدود ودراسة التربة', x: 'مهندس طوبوغرافي يحطّ حدود أرضك بالضبط، ومخبر يدرس التربة باش نعرفو أي ساس يلزمها.', m: ['رفع طوبوغرافي', 'أوتاد الحدود', 'تقرير التربة'], y: 'أوّل خطوة على الأرض وبكلفة صغيرة: الحلم ولّى عندو حدود وقياسات.' },
  { ic: 'blueprint', t: 'المثال، دراسة الخرسانة والرخصة', x: 'المعماري يرسم دارك بالـ 3D، مكتب الدراسات يحسب الحديد والخرسانة، ونخرّجو الرخصة من البلدية.', m: ['ملف المعماري', 'دراسة الخرسانة المسلّحة', 'رخصة البلدية'], y: 'الأوراق والأمثلة حاضرين: تحفر وقت تحب، بلا خوف من المخالفات.' },
  { ic: 'hardhat', t: 'الحفر وخرسانة النظافة', x: 'نحفرو الخنادق للعمق الصحيح ونصبّو طبقة خرسانة نظافة تفصل الحديد على التراب والرطوبة.', m: ['حفر بالماكينة', 'قرش ورمل مغسول', 'إسمنت HRS للنظافة'], y: 'الحضيرة تحلّت! من اليوم دارك بدات تبان على الأرض.' },
  { ic: 'toolbox', t: 'القواعد بإسمنت ضدّ الملح (HRS)', x: 'أقفاص حديد على كالات، وقواعد ورقاب مصبوبة بإسمنت HRS اللي ما ياكلوش الملح.', m: ['حديد FeE500', 'إسمنت HRS', 'كالات 4 سم'], y: 'ساس يشدّ عشرات السنين، ليك ولصغارك.' },
  { ic: 'shield', t: 'الميدة والفرشة المسلّحة', x: 'الميدة تربط القواعد، التوفة تتردم وتتدكّ، قنوات الصرف تتعدّى، والفرشة تتصبّ على شبكة ملحومة.', m: ['ميدة مسلّحة', 'توفة مدكوكة وبلاستيك', 'شبكة ملحومة'], y: 'أوّل محطة آمنة كبيرة: الساس مسكّر ومحمي، ترتاح وتلمّ على خاطرك.' },
  { ic: 'crane', t: 'الأعمدة', x: 'كوفراج مستقيم وكالات، وخرسانة تتصبّ وتترشّ بالماء باش تشدّ مليح.', m: ['حديد الأعمدة والكادرات', 'كوفراج وكالات', 'خرسانة 350 كغ/م³'], y: 'العرص واقفة: تولّي تشوف علو دارك ومساحتها بعينك.' },
  { ic: 'bricks', t: 'الحيوط وتقسيم البيوت', x: 'الحيوط من برّا والتقسيم من داخل: صالون، بيوت وكوجينة، بالبلوك المضغوط وأعتاب مسلّحة للشبابيك.', m: ['بلوك مضغوط', 'إسمنت وجير', 'أعتاب مسلّحة'], y: 'تدخل تمشي بين بيوتك وتشوف التقسيم في الواقع.' },
  { ic: 'house', t: 'صبّان الدالّة', x: 'هوردي، أعصاب، حديد وكمرة دايرة، وبعد خرسانة جاهزة بالمضخّة.', m: ['هوردي وأعصاب', 'حديد الدالّة', 'خرسانة B25 بالمضخّة'], y: 'نهار كبير في كل بني تونسي: دارك ولّى عندها سقف.' },
  { ic: 'extension', t: 'السترة وميول السطح', x: 'سترة تحمي حافّة السطح، وخرسانة ميول تمشّي ماء المطر للمزاريب.', m: ['سترة بلوك وخرسانة', 'خرسانة ميول', 'صفّايات المطر'], y: 'خطوة صغيرة في الفلوس، تحمي سطحك من كل قطرة.' },
  { ic: 'shield', t: 'عزل السطح والحمّامات', x: 'إمبرايمر، ورولوات Derbigum SP4 4mm بالحرق على السطح الكلّ، وعزل أرضيات الحمّامات.', m: ['Derbigum SP4 4mm', 'إمبرايمر بيتوميني', 'عزل سائل للحمّامات'], y: 'محطة ذهبية: هيكل مسقّف ومعزول، يستنّاك قدّ ما تحب.' },
  { ic: 'faucet', t: 'قنوات الماء والصرف', x: 'ماء سخون وبارد بأنابيب Multicouche وموزّعات، قنوات PVC للصرف، وتجربة ضغط قبل ما نسكّرو.', m: ['Multicouche وموزّعات', 'PVC صرف وضغط', 'تحضير نحاس المكيّفات'], y: 'الماء والصرف في بلاصتهم، بنظام يهنّيك من التسريب.' },
  { ic: 'bulb', t: 'الكهرباء والكوابل', x: 'قنوات وكوابل نحاس 1,5 و 2,5 مم² للضو والبريزات والتلفزة والإنترنت، ولوحة القواطع في بلاصتها.', m: ['كوابل نحاس', 'علب تفريع ولوحة قواطع', 'كوابل الريدو'], y: 'كل ضو وكل بريزة في بلاصتهم الصحيحة.' },
  { ic: 'wall', t: 'اللياسة من داخل', x: 'طرطشة ولياسة بالقدّة وزوايا معدنية: الحيوط تولّي مستوية وتغطّي البلوك والقنوات.', m: ['رمل مغربل', 'إسمنت وجير', 'زوايا معدنية'], y: 'الحيوط ملسة ومضوّية، جاهزة للتشطيب.' },
  { ic: 'palette', t: 'الواجهة من برّا', x: 'لياسة واجهات تصبر للشمس والملح، مع البروزات وإطارات الشبابيك.', m: ['لياسة واجهات معزولة', 'سقالة آمنة', 'كورنيش وبروزات'], y: 'دارك لبست حلّتها من برّا، ومحمية من الشمس والملح.' },
  { ic: 'door', t: 'الباب الكبير والشبابيك', x: 'باب مدخل مصفّح، وشبابيك ألمنيوم TPR ولا PVC ببلّار مزدوج وريدو.', m: ['باب مصفّح بأقفال', 'ألمنيوم TPR وبلّار مزدوج', 'ريدو معزول'], y: 'دارك تتسكّر بالمفتاح: ولّات خزنتك، وتكمّل الداخل على راحتك.' },
  { ic: 'floor', t: 'الجليز، الفايونس والرخام', x: 'بورسلان في الصالون والبيوت، فايونس في الحمّام والكوجينة، ورخام تالة للعتبات.', m: ['بورسلان 60×60 درجة أولى', 'لصاق C2 وفواصل', 'رخام تالة'], y: 'الأرضية تلمع، والحمّام والكوجينة خذاو روحهم.' },
  { ic: 'paint', t: 'الجبس والأندوي', x: 'سقف جبس BA13 (أخضر ضدّ الرطوبة في الحمّامات)، بيوت ضو مخفية، وزوز طبقات أندوي.', m: ['Knauf BA13 وهياكل', 'أندوي طبقتين', 'بيوت ضو LED'], y: 'سقف نظيف كيف الأوتيلات، والخيوط مخبّية.' },
  { ic: 'wardrobe', t: 'الأبواب الداخلية والكوجينة', x: 'أبواب البيوت والحمّامات بأقفالها، وخزائن الكوجينة الفوقانية والتحتانية مع رخامة الخدمة.', m: ['أبواب خشب ولا لاكي', 'كوجينة ضدّ الرطوبة', 'رخامة كوارتز ولا غرانيت'], y: 'الكوجينة مركّبة والبيوت بأبوابها: السكنى قربت برشا.' },
  { ic: 'bathtub', t: 'الصحّي، الضو والبريزات', x: 'كراسي وأحواض وخلاطات SOPAL ودوش، بريزات ومفاتيح، سبوتات LED وفوانيس برّا.', m: ['صحّي SANIMED وخلاطات SOPAL', 'بريزات وقواطع تفاضلية', 'سبوتات LED'], y: 'تضغط تشعل الضو، تحلّ السبّالة يجري الماء.' },
  { ic: 'key', t: 'الدهن، التنظيف والمفتاح', x: 'دهن داخلي يتغسل ودهن واجهة، تنظيف الحضيرة، شجرة البركة، وتسليم المفاتيح.', m: ['دهن حريري داخل وبرّا', 'تهيئة المدخل وتنظيف', 'محضر التسليم والضمان'], y: 'مبروك! بنيتها لبنة بلبنة بلا كريدي يكسّر الظهر. هاك المفتاح.' },
]

/** الأقسام الأربعة (PHASES في brique.js) */
const BQ_PHASES: Record<string, Two> = {
  p1: ['الساس', 'Fondations'],
  p2: ['الهيكل والسطح', 'Structure et toit'],
  p3: ['الشبكات والسكير', 'Réseaux et enduits'],
  p4: ['التشطيب', 'Finitions'],
}
const BQ_AREAS: Record<number, string> = { 80: 'نواة تكبر', 100: 'دار S+2', 120: 'فيلا S+3', 150: 'فيلا واسعة' }
const BQ_STANDINGS: Record<string, string> = { eco: 'بسيط ونظيف', moyen: 'مريح', haut: 'فاخر' }
const BQ_QUICK: Record<number, string> = { 5000: '5 ملاين', 15000: '15 مليون', 30000: '30 مليون', 65000: '65 مليون', 110000: '110 مليون' }

/** الناس (W في brique.js) + البنوك الشريكة (موش في التصميم: تبان كي يمضي أوّل بنك) */
const BQ_WHO: Record<LbinaWho, { ic: string; name: Two; role: Two; go: Two }> = {
  equipe: { ic: 'team', name: ['فريق اللّبنة', 'L’équipe AL LABINA'], role: ['ينسّق ويتابع الحضيرة لبنة بلبنة', 'Coordonne et suit le chantier brique par brique'], go: ['تعرّف علينا', 'Découvrez-nous'] },
  architecte: { ic: 'blueprint', name: ['المعماري', 'L’architecte'], role: ['المثال، الـ 3D وملفّ الرخصة', 'Le plan, la 3D et le dossier du permis'], go: ['اختار معماري', 'Choisir un architecte'] },
  annuaire: { ic: 'magnifier', name: ['مكاتب الدراسات والمخابر', 'Bureaux d’études et laboratoires'], role: ['القيس، التربة وحساب الخرسانة', 'Le relevé, le sol et le calcul du béton'], go: ['دليل الشركات', 'L’annuaire'] },
  fournisseurs: { ic: 'handshake', name: ['المزوّدون والحرفيّون', 'Fournisseurs et artisans'], role: ['السلعة والتركيب، بكاتالوجاتهم وأسعارهم', 'Les matériaux et la pose, avec leurs catalogues et leurs prix'], go: ['شوف الشركاء', 'Voir les partenaires'] },
  banque: { ic: 'wallet', name: ['البنوك الشريكة', 'Les banques partenaires'], role: ['تمويل اللبنات اللي تفوت ادّخارك', 'Financer les briques au-delà de votre épargne'], go: ['حلول التمويل', 'Le financement'] },
}

/** أيقونة كلّ صنف من الكاتالوج (cat في brique.js) */
const BQ_CAT_IC: Record<string, string> = { portes: 'door', fenetres: 'house', 'revetement-sol': 'floor', faience: 'wall', cuisine: 'faucet', eclairage: 'bulb', sanitaire: 'bathtub', peinture: 'paint', jardin: 'olive', mobilier: 'sofa' }

/** الباقات (PACKS في brique.js) حسب آخر لبنة فيها */
const BQ_PACKS: Record<number, { ic: string; tag: Two; best?: Two; title: Two; desc: Two }> = {
  2: { ic: 'blueprint', tag: ['أسهل بداية', 'Le départ le plus simple'], title: ['باقة الأوراق والأرض', 'Le pack papiers et terrain'], desc: ['قيس الأرض وحدودها، دراسة التربة، المثال بالـ 3D، دراسة الخرسانة والرخصة.', 'Relevé et limites du terrain, étude de sol, plan en 3D, étude du béton et permis.'] },
  5: { ic: 'shield', tag: ['تنتهي في محطة آمنة', 'Finit sur un arrêt sûr'], best: ['ننصحوك بيها', 'Notre conseil'], title: ['باقة الساس المتين', 'Le pack fondations solides'], desc: ['أرضك تولّي قاعدة مسلّحة: حفر، خرسانة نظافة، قواعد HRS، ميدة وفرشة.', 'Votre terrain devient une base armée : terrassement, béton de propreté, semelles HRS, longrines et dallage.'] },
  10: { ic: 'house', tag: ['مسقّفة ومعزولة', 'Couverte et étanche'], title: ['باقة الدار الواقفة', 'Le pack maison debout'], desc: ['عرص، حيوط بلوك، دالّة بخرسانة جاهزة، وعزل Derbigum SP4 ضدّ المطر.', 'Poteaux, murs en agglos, dalle en béton prêt à l’emploi et étanchéité Derbigum SP4 contre la pluie.'] },
}

export type BqLink = { href: string; ic: string; name: string }
export type BqStage = {
  id: number
  phase: string
  pct: number
  days: number
  checkpoint: boolean
  ic: string
  title: string
  desc: string
  materials: string[]
  motivation: string
  who: BqLink[]
  cats: BqLink[]
}
export type BqData = {
  areas: { m2: number; label: string }[]
  defaultArea: number
  standings: { code: string; rate: number; label: string }[]
  quick: { amount: number; label: string }[]
  cashStart: number
  /** أقلّ مبلغ (الإدارة): يتطبّق كي الزائر يخرج من الخانة */
  cashMin: number
  monthly: LbinaParams['monthly']
  lockStage: number
  tax: LbinaParams['tax']
  phases: { code: string; label: string }[]
  stages: BqStage[]
  packs: { to: number; ic: string; tag: string; best: string; title: string; desc: string }[]
  crew: (BqLink & { role: string; st: string; go: string })[]
}

/** رسائل واتساب كيما brique.js (waHero، waStage) — الفرنسي: رسائل القاموس (t.lbina.waHeader، waStage) */
export const BQ_WA = {
  head: 'السلام، جرّبت حاسبة «لبنة بلبنة»: دار {area} م²، عندي توّا {cash} د.ت ({n} لبنات من {stages}). نحب نبداو.',
  stage: 'السلام، دار {area} م² وعندي توّا {cash} د.ت. نحب نسأل على اللبنة {stage}: {title} (حوالي {cost} د.ت).',
}

/** حساب lib/lbina.ts (نفس اللي في الطلب والإدارة) على اللبنات اللي وصلت للمتصفّح: يلزمو الأنصبة، المحطات و«غلق الدار» برك */
export const bqPlan = (d: Pick<BqData, 'stages' | 'lockStage'>, input: LbinaInput): LbinaPlan => lbinaPlan({ stages: d.stages, lockStage: d.lockStage } as unknown as LbinaParams, input)
/** أقرب محطة آمنة من اللبنة هذي فما فوق */
export const bqNextSafe = (d: Pick<BqData, 'stages'>, id: number): number => nextSafe(d.stages as unknown as LbinaStage[], id)

/** «شهر»، «شهرين»، «5 أشهر»، «14 شهر» (months في brique.js): الرقم (كي يلزم) يتكتب وحدو في <bdi> */
export const bqMonths = (m: number, fr: boolean): { n: number | null; w: string } =>
  fr ? { n: m, w: 'mois' } : m === 1 ? { n: null, w: 'شهر' } : m === 2 ? { n: null, w: 'شهرين' } : { n: m, w: m <= 10 ? 'أشهر' : 'شهر' }
/** «5 أيام» / «25 يوم» (paintDet) */
export const bqDays = (d: number, fr: boolean): string => (fr ? (d > 1 ? 'jours' : 'jour') : d <= 10 ? 'أيام' : 'يوم')

const same = (a: string | undefined, b: string | undefined): boolean => (a ?? '').trim() === (b ?? '').trim()

/** «اللبنات 01 · 02»، «اللبنة 02»، «في الـ 20 لبنة» */
export function crewStages(ids: readonly number[], fr: boolean): string {
  if (ids.length >= LBINA_STAGES) return fr ? `Dans les ${LBINA_STAGES} briques` : `في الـ ${LBINA_STAGES} لبنة`
  const list = ids.map(stageNo).join(' · ')
  if (ids.length === 1) return fr ? `Brique ${list}` : `اللبنة ${list}`
  return fr ? `Briques ${list}` : `اللبنات ${list}`
}

/** كلّ ما يلزم الصفحة، بلغتها: كلام التصميم كي الإدارة ما بدّلتش، وإلّا كلام الإدارة */
export function bqData(p: LbinaParams, locale: Locale, opts: { hasBanks: boolean; cats: Record<string, string> }): BqData {
  const fr = locale === 'fr'
  const D = LBINA_DEFAULTS
  const to = (path: string) => `/${locale}${path}`
  const shownWho = (list: readonly LbinaWho[]) => list.filter((w) => opts.hasBanks || w !== 'banque')
  const whoLink = (w: LbinaWho): BqLink => ({ href: to(LBINA_WHO_PATH[w]), ic: BQ_WHO[w].ic, name: BQ_WHO[w].name[fr ? 1 : 0] })

  const stages = p.stages.map((s, i): BqStage => {
    const d = D.stages[i]
    const k = BQ_STAGES[i]
    const T = (ar: string, frText: string) => (fr && frText ? frText : ar)
    const designed = (db: string, orig: string | undefined, design: string | undefined) => (fr || !design || orig === undefined ? db : designOr(db, orig, design))
    const mats = fr ? (s.materials_fr.length > 0 ? s.materials_fr : s.materials_ar) : k && d && same(s.materials_ar.join('|'), d.materials_ar.join('|')) ? [...k.m] : s.materials_ar
    return {
      id: s.id,
      phase: s.phase,
      pct: s.pct,
      days: s.days,
      checkpoint: s.checkpoint,
      ic: k?.ic ?? 'bricks',
      title: designed(T(s.title_ar, s.title_fr), d?.title_ar, k?.t),
      desc: designed(T(s.desc_ar, s.desc_fr), d?.desc_ar, k?.x),
      materials: mats,
      motivation: designed(T(s.motivation_ar, s.motivation_fr), d?.motivation_ar, k?.y),
      who: shownWho(s.who).map(whoLink),
      cats: s.cats.filter((c) => opts.cats[c]).map((c) => ({ href: `${to('/choix')}?categorie=${c}`, ic: BQ_CAT_IC[c] ?? 'house', name: opts.cats[c] })),
    }
  })

  // «اللبنات 15 · 16 …» من ناس كلّ لبنة في الإدارة؛ البنوك ما عندهمش لبنة: يدخلو كي الادّخار ما يكفيش
  const crewOf = (w: LbinaWho): string => {
    const ids = p.stages.filter((s) => s.who.includes(w)).map((s) => s.id)
    if (ids.length > 0) return crewStages(ids, fr)
    return w === 'banque' ? (fr ? 'Quand l’épargne ne suffit pas' : 'كي الادّخار ما يكفيش') : ''
  }

  return {
    areas: p.areas.map((a) => {
      const d = D.areas.find((x) => x.m2 === a.m2)
      const design = BQ_AREAS[a.m2]
      return { m2: a.m2, label: fr ? a.label_fr || a.label_ar : d && design ? designOr(a.label_ar, d.label_ar, design) : a.label_ar }
    }),
    defaultArea: p.defaultArea,
    standings: p.standings.map((s) => {
      const d = D.standings.find((x) => x.code === s.code)
      const design = BQ_STANDINGS[s.code]
      return { code: s.code, rate: s.rate, label: fr ? s.label_fr || s.label_ar : d && design ? designOr(s.label_ar, d.label_ar, design) : s.label_ar }
    }),
    quick: p.cash.quick.map((q) => {
      const d = D.cash.quick.find((x) => x.amount === q.amount)
      const design = BQ_QUICK[q.amount]
      // بالفرنسي: المبلغ برك («15 000»)، كيما الأزرار القصار في التصميم
      const label = fr ? (d && same(q.label_fr, d.label_fr) ? '' : q.label_fr) : d && design ? designOr(q.label_ar, d.label_ar, design) : q.label_ar
      return { amount: q.amount, label }
    }),
    cashStart: p.cash.start,
    cashMin: p.cash.min,
    monthly: p.monthly,
    lockStage: p.lockStage,
    tax: p.tax,
    phases: p.phases.map((ph) => {
      const d = D.phases.find((x) => x.code === ph.code)
      const design = BQ_PHASES[ph.code]
      const original = !!d && same(ph.label_ar, d.label_ar) && same(ph.label_fr, d.label_fr)
      return { code: ph.code, label: design && original ? design[fr ? 1 : 0] : fr ? ph.label_fr || ph.label_ar : ph.label_ar }
    }),
    stages,
    packs: p.packs.map((until, i) => {
      const k = BQ_PACKS[until] ?? Object.values(BQ_PACKS)[i] ?? BQ_PACKS[5]
      const L = (x: Two) => x[fr ? 1 : 0]
      // باقة بآخر لبنة أخرى من التصميم: نفس الشكل، والعنوان من اللبنة اللي توقف فيها
      const designed = !!BQ_PACKS[until]
      return {
        to: until,
        ic: k.ic,
        tag: designed ? L(k.tag) : stages[until - 1]?.checkpoint ? L(BQ_PACKS[5].tag) : '',
        best: i === 1 ? L(BQ_PACKS[5].best as Two) : '',
        title: designed ? L(k.title) : stages[until - 1]?.title ?? '',
        desc: designed ? L(k.desc) : stages.slice(0, until).map((s) => s.title).join('، '),
      }
    }),
    crew: shownWho(['equipe', 'architecte', 'annuaire', 'fournisseurs', 'banque']).map((w) => ({
      ...whoLink(w),
      role: BQ_WHO[w].role[fr ? 1 : 0],
      st: crewOf(w),
      go: BQ_WHO[w].go[fr ? 1 : 0],
    })),
  }
}
