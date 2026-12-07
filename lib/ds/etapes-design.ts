import { designOr } from '@/lib/ds/copy'
import { ET_W, type EtPh } from '@/lib/ds/etapes'
import type { PxPhotoKey } from '@/lib/ds/prix-design'
import { HASIBA_DEFAULTS, type HasibaPhase } from '@/lib/hasiba'

/**
 * «مراحل البناء» = etapes.html متاع التصميم (07/12/2026). المراحل نفسها من الإدارة («الحاسبة الذكية» ← «المدّة والمراحل»،
 * hasiba_settings.params.phases): العنوان، النصيب، المدّة، الشرح والنصيحة. التصميم كتبهم بالدارجة، وزاد لكلّ مرحلة تصويرة،
 * أيقونة، كلمات (tags) واسم قصير للوحة الميزانية وللجدول الزمني.
 *
 * القاعدة: كي النصّ في الإدارة مازال هو الأصل (lib/hasiba-defaults.json)، يبان كلام التصميم؛ كي يتبدّل، يبان كلام الإدارة،
 * والكلمات والأسامي القصيرة متاع التصميم (اللي تحكي على النصّ القديم) تتنحّى. الأرقام (النصيب والمدّة) ديما من الإدارة.
 */

type Two = readonly [string, string]
type EtDesign = { icon: string; photo: PxPhotoKey; pos?: string; alt: Two; title: string; what: string; tip: string; tags: readonly [readonly string[], readonly string[]]; row: Two; gantt: Two }

export const ET_DESIGN: readonly EtDesign[] = [
  {
    icon: 'pin',
    // التصميم: تصويرة Unsplash (ممنوعة في الموقع، CSP) ← تصويرة محلّية من نفس الصور
    photo: 'concretePour',
    pos: '50% 62%',
    alt: ['خدّام يحضّر في الأرض قبل الصبّة', 'Un ouvrier prépare le sol avant le coulage'],
    title: 'الأرض: الأوراق، الحدود والتربة',
    what: 'تثبّت في شهادة الملكية وفي الصبغة العمرانية متاع الأرض، مهندس طوبوغرافي خبير يرفعلك الحدود، ومخبر يعمل سبر للتربة باش نعرفو قدّاش نحفرو وأيّ نوع أساسات يلزم.',
    tip: 'ما تصرف حتّى مليم على الأساسات قبل ما تعرف أرضك. سبر التربة يبعّد عليك الشقوق والبني اللي يهبط بعد سنين.',
    tags: [
      ['شهادة الملكية', 'الصبغة العمرانية', 'سبر التربة'],
      ['Titre de propriété', 'Vocation urbanistique', 'Étude de sol'],
    ],
    row: ['الأرض والتربة', 'Terrain et sol'],
    gantt: ['الأرض والتربة', 'Terrain et sol'],
  },
  {
    icon: 'blueprint',
    photo: 'apropos',
    alt: ['مهندس يفسّر المخطّط لصاحب الدار', 'Un ingénieur explique le plan au propriétaire'],
    title: 'البلان، الخرسانة والرخصة',
    what: 'مهندس معماري مرسّم في عمادة المهندسين المعماريين (OAT) يرسم أمثلة الدار، من بعد تجي مخطّطات الحديد والخرسانة المسلّحة والشبكات، وتطلع رخصة البناء من البلدية.',
    tip: 'قبل ما يدخل البنّاي للحضيرة، خلّي عندك أمثلة تنفيذية مفصّلة للحديد والضوء والماء. هكّا ما تكسّرش وما تعاودش.',
    tags: [
      ['OAT', 'الخرسانة المسلّحة', 'رخصة البناء'],
      ['OAT', 'Béton armé', 'Permis de bâtir'],
    ],
    row: ['البلان والرخصة', 'Plans et permis'],
    gantt: ['البلان والرخصة', 'Plans et permis'],
  },
  {
    icon: 'bricks',
    photo: 'chantierHero',
    alt: ['هيكل دار بالأعمدة والياجور', 'La structure d’une maison, poteaux et briques'],
    title: 'الأساسات والهيكل الأسود',
    what: 'الحفر وخرسانة النظافة، حديد الأساسات مرفوع على كالات التغطية (Cales à béton)، صبّ الأعمدة والدالّة بالخرسانة الجاهزة، وبعدها الحيوط والمرطوب.',
    tip: 'في البلايص الرطبة وقرب البحر استعمل إسمنت HRS، وبعد كلّ صبّة رشّ الخرسانة بالماء (Cure du béton) سبعة أيّام متتالية.',
    tags: [
      ['Cales à béton', 'خرسانة جاهزة', 'HRS'],
      ['Cales à béton', 'Béton prêt à l’emploi', 'HRS'],
    ],
    row: ['الأساسات والهيكل الأسود', 'Fondations et gros œuvre'],
    gantt: ['الهيكل الأسود', 'Gros œuvre'],
  },
  {
    icon: 'faucet',
    photo: 'chantier1',
    alt: ['كهربائي يعدّي في الخيوط والقنوات', 'Un électricien passe les câbles et les gaines'],
    title: 'الماء، الضوء والعزل المائي',
    what: 'قنوات الماء Multicouche والصرف الصحّي، خيوط الضوء، قنوات النحاس متاع المكيّفات، وعزل السطح بالـ SP4 وعزل بيوت البانو.',
    tip: 'قبل ما تتغطّى القنوات بالجليز والمرطوب، اعمل تست ضغط للماء (Test de pression) وصوّر وين تعدّات كلّ قناة. التصاور هاذي تنفعك سنين.',
    tags: [
      ['Multicouche', 'SP4', 'Test de pression'],
      ['Multicouche', 'SP4', 'Test de pression'],
    ],
    row: ['الماء، الضوء والعزل', 'Eau, électricité et étanchéité'],
    gantt: ['الماء، الضوء والعزل', 'Réseaux et étanchéité'],
  },
  {
    icon: 'floor',
    photo: 'chantier4',
    alt: ['خدّام يركّب في الجليز', 'Un ouvrier pose le carrelage'],
    title: 'الجليز، الرخام، الجبس والنجارة',
    what: 'جليز وبورسلان ورخام باللصاق المختصّ C2، أسقف معلّقة BA13 (الخضراء في بيوت البانو)، شبابيك ألمنيوم ولا PVC، والأبواب.',
    tip: 'احترم الترتيب: إطارات الأبواب والرخام والشبابيك يتركّبو مضبوطين قبل آخر طبقة دهن، موش بعدها.',
    tags: [
      ['C2', 'BA13', 'ألمنيوم / PVC'],
      ['C2', 'BA13', 'Aluminium / PVC'],
    ],
    row: ['الجليز، الجبس والنجارة', 'Carrelage, plâtre et menuiserie'],
    gantt: ['الجليز والنجارة', 'Revêtements'],
  },
  {
    icon: 'key',
    photo: 'phaseFinish',
    alt: ['رولو دهن أبيض على حيط', 'Un rouleau de peinture blanche sur un mur'],
    title: 'الدهن، المراقبة والمفاتيح',
    what: 'الأندوي، الدهن المائي والحريري، تركيب الصحّي وخلّاطات الماء، البريزات والضوء، وبعدها تنظيف ومراقبة أخيرة.',
    tip: 'مع اللّبنة، التسليم يتعمل بمحضر معاينة بيت ببيت: نجرّبو كلّ شبّاك وكلّ قاطع وكلّ مجرى ماء قبل ما تاخو المفاتيح.',
    tags: [
      ['أندوي', 'محضر معاينة', 'المفاتيح'],
      ['Enduit', 'PV de réception', 'Les clés'],
    ],
    row: ['الدهن والتسليم', 'Peinture et remise'],
    gantt: ['الدهن والتسليم', 'Peinture et remise'],
  },
]

/** الأرقام في نصّ («3% – 4% من الميزانية»، «1,5 à 2,5 mois») */
export const numsOf = (s: string): number[] => [...(s || '').matchAll(/\d+(?:[.,]\d+)?/g)].map((m) => Number(m[0].replace(',', '.')))

/** المدّة: «2 – 4 أسابيع» ← من 2 لـ4، بالجمعات */
export function etSpan(s: string): { lo: number; hi: number; weeks: boolean } | null {
  const n = numsOf(s)
  if (n.length === 0) return null
  return { lo: n[0], hi: n[1] ?? n[0], weeks: /أسبوع|أسابيع|اسبوع|اسابيع|جمعة|جمعات|semaine/i.test(s) }
}

const arMonths = (n: number): string => (n === 1 ? 'شهر' : n === 2 ? 'شهرين' : `${n} ${n <= 10 ? 'أشهر' : 'شهر'}`)
const arWeeks = (n: number): string => (n === 1 ? 'أسبوع' : `${n} ${n <= 10 ? 'أسابيع' : 'أسبوع'}`)
const frUnit = (n: number, weeks: boolean): string => (weeks ? `semaine${n > 1 ? 's' : ''}` : 'mois')

/** مدّة بالكلام كيما etapes.js: «شهر ونص»، «شهرين ونص»، «قرابة 3 أشهر»، «3 أسابيع» — وبالفرنسي «1,5 mois»، «environ 3 mois» */
export function etDur(v: number, weeks: boolean, fr: boolean): string {
  const whole = Number.isInteger(v)
  const half = !whole && Number.isInteger(v * 2)
  if (fr) {
    if (whole) return `${v} ${frUnit(v, weeks)}`
    if (half) return `${String(v).replace('.', ',')} ${frUnit(2, weeks)}`
    const r = Math.round(v)
    return `environ ${r} ${frUnit(r, weeks)}`
  }
  const say = weeks ? arWeeks : arMonths
  if (whole) return say(v)
  if (half) {
    const b = Math.floor(v)
    return b === 0 ? (weeks ? 'نص أسبوع' : 'نص شهر') : `${say(b)} ونص`
  }
  return `قرابة ${say(Math.round(v))}`
}

/** «2 – 4» + «أسابيع» من نصّ الإدارة نفسو (التصميم يكتب الأرقام بالغليظ والوحدة وراها) */
export function splitDur(s: string): [string, string] {
  const m = /^\s*(\d+(?:[.,]\d+)?(?:\s*(?:[–-]|à)\s*\d+(?:[.,]\d+)?)?)\s*(.*)$/.exec(s || '')
  return m ? [m[1], m[2]] : ['', s || '']
}

/** النسبة كيما التصميم: «2%»، «38 – 42%» (وبالفرنسي «38 – 42 %») */
export const shareText = (lo: number, hi: number, fr: boolean): string => `${lo === hi ? lo : `${lo} – ${hi}`}${fr ? ' %' : '%'}`

/** عدد المراحل بالحروف في العنوان («في ستّة مراحل»)؛ فوق العشرة بالأرقام */
export const countWord = (n: number, fr: boolean): string =>
  (fr ? ['', 'une', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix'] : ['', 'وحدة', 'زوز', 'ثلاثة', 'أربعة', 'خمسة', 'ستّة', 'سبعة', 'ثمانية', 'تسعة', 'عشرة'])[n] ?? String(n)

export type EtPhase = {
  no: number
  num: string
  title: string
  what: string
  tip: string
  tags: readonly string[]
  row: string
  gantt: string
  icon: string
  photo: PxPhotoKey
  pos?: string
  alt: string
  share: string
  shareRaw: string | null
  dur: [string, string]
  ph: EtPh
  big: boolean
  /** العنوان مازال هو الأصل: الأسامي القصيرة متاع التصميم */
  designed: boolean
}

const ICONS = ['pin', 'blueprint', 'bricks', 'faucet', 'floor', 'key']

/** المراحل كيما تتبنى في الصفحة: كلام التصميم ولا كلام الإدارة، والأرقام من الإدارة */
export function etPhases(phases: readonly HasibaPhase[], fr: boolean): EtPhase[] {
  const D = HASIBA_DEFAULTS.phases
  const list = phases.map((p, i): EtPhase => {
    const d = D[i]
    const k = ET_DESIGN[i]
    const g = ET_DESIGN[i % ET_DESIGN.length]
    // نفس النصّ اللي جا مع البرنامج؟ (بلغة الصفحة)
    const same = (key: 'title' | 'desc'): boolean => !!d && !!k && (fr ? (p[`${key}_fr`] || '').trim() === d[`${key}_fr`].trim() : (p[`${key}_ar`] || '').trim() === d[`${key}_ar`].trim())
    const T = (ar: string, frText: string): string => (fr && frText ? frText : ar)
    const title = fr ? T(p.title_ar, p.title_fr) : k && d ? designOr(p.title_ar, d.title_ar, k.title) : p.title_ar
    const what = fr ? T(p.desc_ar, p.desc_fr) : k && d ? designOr(p.desc_ar, d.desc_ar, k.what) : p.desc_ar
    const tipDb = fr ? T(p.tip_ar, p.tip_fr) : p.tip_ar
    const tip = !tipDb ? '' : fr ? tipDb : k && d ? designOr(p.tip_ar, d.tip_ar, k.tip) : tipDb
    const share = numsOf(T(p.share_ar, p.share_fr))
    const lo = share[0] ?? 0
    const hi = share[1] ?? lo
    const durText = T(p.duration_ar, p.duration_fr)
    const span = etSpan(durText)
    const ph: EtPh = span
      ? {
          lo,
          hi,
          d: [span.lo, (span.lo + span.hi) / 2, span.hi].map((x) => (span.weeks ? x / ET_W : x)) as [number, number, number],
          t: [etDur(span.lo, span.weeks, fr), etDur((span.lo + span.hi) / 2, span.weeks, fr), etDur(span.hi, span.weeks, fr)],
        }
      : { lo, hi, d: [0, 0, 0], t: [durText, durText, durText] }
    const titleSame = same('title')
    return {
      no: i + 1,
      num: String(i + 1).padStart(2, '0'),
      title,
      what,
      tip,
      tags: k && same('desc') ? k.tags[fr ? 1 : 0] : [],
      row: k && titleSame ? k.row[fr ? 1 : 0] : title,
      gantt: k && titleSame ? k.gantt[fr ? 1 : 0] : title,
      icon: k ? k.icon : ICONS[i % ICONS.length],
      photo: g.photo,
      pos: g.pos,
      alt: g.alt[fr ? 1 : 0],
      share: share.length > 0 ? shareText(lo, hi, fr) : '',
      shareRaw: share.length > 0 ? null : T(p.share_ar, p.share_fr),
      dur: splitDur(durText),
      ph,
      big: false,
      designed: !!k && titleSame,
    }
  })
  // «أكبر مصروف»: المرحلة اللي نصيبها (الوسط) هو الأكبر — في التصميم الثالثة
  let at = -1
  list.forEach((x, i) => {
    if (x.ph.hi > 0 && (at < 0 || x.ph.lo + x.ph.hi > list[at].ph.lo + list[at].ph.hi)) at = i
  })
  if (at >= 0) list[at].big = true
  return list
}

/** أرقام الواجهة: عدد المراحل، المدّة الكلّ (بالزربة ← على مهلك)، وأكبر نصيب (التصميم: 6، 9 – 16 شهر، 40%) */
export function etFacts(list: readonly EtPhase[]) {
  const sum = (k: 0 | 1 | 2) => list.reduce((s, x) => s + x.ph.d[k], 0)
  const big = list.find((x) => x.big)
  const slow = sum(2)
  return {
    count: list.length,
    fast: Math.round(sum(0)),
    usual: Math.round(sum(1)),
    slow: Math.round(slow),
    // آخر الجدول الزمني (--max: 17 في التصميم) والمعالم كلّ شهرين
    max: Math.max(2, Math.floor(slow) + 1),
    big,
    bigPct: big ? Math.round((big.ph.lo + big.ph.hi) / 2) : 0,
  }
}
