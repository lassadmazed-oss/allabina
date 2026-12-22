/**
 * طريقة البناء — طلب صاحب المشروع (19/11/2026): «عندنا زوز طرق في البناء: البناء التقليدي
 * والبناء بالبلوك».
 *
 * الطريقة مرجعٌ في القاعدة (construction_methods)، ونسبة نقصانها عن التقليدي إعدادٌ يُبدَّل من
 * لوحة المحاكي. وأين تُطبَّق قالها صاحب المشروع صريحةً بعد أن رأى النسخة الأولى: «الـ15%
 * على الأشغال الكبرى، لي غروزوفر … الباقي الكلّ كيف كيف» — على **الأشغال الكبرى وحدها**.
 * الأشغال الثانوية «ما تتبدّلش ياسر»، والتشطيبات لا تُعطى ثمناً قبل أن يختار صاحبها: «يختار
 * باب بـ2500، نعطيه دفي في الباب نتاع 2500» — هي من الكاتالوج والسلّة، لا من طريقة بناء الجدار.
 *
 * ومن 22/12/2026 البلوك أغلى بـ5 % في النصف جاهز («البلوك ولا اغلى ب5% … اما نركزوا كان على انه اسرع»): النسبة سالبة،
 * والواجهة تبرز السرعة (60 لـ90 يوم) وتقول الفرق كيما هو.
 *
 * ثمّ رجع فيها (05/12/2026): «دونك فرد فيهم هو البناء التقليدي، اما هو اسرع … نحي لي الاشغال الكبرى اقل
 * ب 15%، خليه لي فرد تكلفه اما اسرع وبرا». النسبة تولّت صفراً في القاعدة (تبقى إعداداً في اللوحة)، والبلوك
 * يُعرض «نفس الكلفة · أسرع» — بلا رقم لربح الوقت ما دام ما عطاهوش.
 *
 * والمعطيات الفنّية (المصنّعون، وثائقهم، عناصرهم، البحور القصوى) منقولة من الموقع القديم
 * بقاعدته: كلّ رقم هو رقم مصنّع بعينه في وثيقة بعينها — المنصّة تعرضه، والمهندس يقرّر.
 */

export const DEFAULT_METHOD = 'traditionnel'

export type ConstructionMethod = {
  code: string
  name_ar: string
  name_fr: string
  summary_ar: string
  summary_fr: string
  principle_ar: string | null
  principle_fr: string | null
  /** كم ينقص النصف جاهز (الأشغال الكبرى والثانوية) عن التقليدي، بالمئة؛ سالبة = أغلى منّو (البلوك −5 من 22/12/2026) */
  discount_rate: number
  /** «أسرع»: جملة تُعرض للمواطن */
  time_note_ar: string | null
  time_note_fr: string | null
  /** كم يُربح من مدّة الإنجاز، بالمئة — فارغة إلى أن يُحدَّد الرقم */
  duration_gain_rate: number | null
  sort: number
  is_active: boolean
}

/**
 * الطريقة المطلوبة من بين المفعَّلة؛ رمزٌ غير معروف أو فارغ ← التقليدي، وإلّا أوّل المفعَّلة.
 * لا يُصدَّق ما في العنوان أو النموذج إلّا إن كان رمز طريقة موجودة.
 */
export function pickMethod<M extends Pick<ConstructionMethod, 'code' | 'is_active'>>(methods: readonly M[], code: unknown): M | null {
  const active = methods.filter((m) => m.is_active)
  return active.find((m) => m.code === code) ?? active.find((m) => m.code === DEFAULT_METHOD) ?? active[0] ?? null
}

/**
 * الحاسبة (الصفحة الأولى) والمحاكي بالبناء التقليدي برك (سيف 18/12/2026: «remove the البناء بالبلوك from the simulator
 * completely … the simulator or the calculator show the normal method»): البلوك يقعد في «المنزل الاقتصادي السريع» باش العرض
 * يبان، وفي /methodes وملفّ المشروع. تقليدي مسكّر من الإدارة ← حتّى طريقة (بلا نسبة)، موش البلوك في بلاصتو.
 */
export const calculatorMethods = <M extends Pick<ConstructionMethod, 'code'>>(methods: readonly M[]): M[] => methods.filter((m) => m.code === DEFAULT_METHOD)

/** النسبة كما تُكتب في اللوحة: ستّين بالأكثر، أقلّ ولّا أغلى من التقليدي (قيد القاعدة) */
export const DISCOUNT_MAX = 60
export const discountOk = (rate: number): boolean => Number.isFinite(rate) && Math.abs(rate) <= DISCOUNT_MAX

/**
 * قدّاش يتحسب من سوم النصف جاهز بالطريقة، بالمئة: 93 كي النسبة 7، و105 كي −5. نسبة مكسورة ← 100 (التقليدي).
 * نفس الدالّة في المحرّكين (lib/hasiba.ts، lib/simulator.ts).
 */
export const methodShare = (rate: number | null | undefined): number => 100 - Math.min(Math.max(Number.isFinite(rate) ? (rate as number) : 0, -DISCOUNT_MAX), 100)

/** قدّاش النصف جاهز أغلى من التقليدي، بالمئة؛ صفر كي تكون كيفو ولّا أرخص */
export const extraRate = (m: { discount_rate: number }): number => Math.max(0, -m.discount_rate)

/** ربح الوقت كما يُكتب في اللوحة: فارغ (لم يُحدَّد)، أو بين واحد وتسعين */
export const DURATION_GAIN_MAX = 90
export const durationGainOk = (rate: number | null): boolean => rate === null || (Number.isFinite(rate) && rate > 0 && rate <= DURATION_GAIN_MAX)

type Shown = Pick<ConstructionMethod, 'code' | 'discount_rate' | 'duration_gain_rate' | 'time_note_ar' | 'time_note_fr'>

/** «أسرع»: عندها نسبة ربح الوقت ولّا جملة الوقت */
export const isFaster = (m: Pick<Shown, 'duration_gain_rate' | 'time_note_ar' | 'time_note_fr'>): boolean => m.duration_gain_rate !== null || !!m.time_note_ar || !!m.time_note_fr

/** «نفس الكلفة»: طريقة غير المرجع وما تنقصش حتّى شيء (البلوك من 05/12/2026) */
export const isSameCost = (m: Pick<Shown, 'code' | 'discount_rate'>): boolean => m.code !== DEFAULT_METHOD && m.discount_rate === 0

/** الطريقة اللي تتبرز للحريف (إطار ذهبي، زرّ ذهبي): أقلّ كلفة ولّا أسرع من التقليدي */
export const isHighlighted = (m: Shown): boolean => m.code !== DEFAULT_METHOD && (m.discount_rate > 0 || isFaster(m))

// ───────────────────────────────────────────────── المعطيات الفنّية

export const ELEMENT_SCOPES = ['mur', 'plancher', 'cloture'] as const
export type ElementScope = (typeof ELEMENT_SCOPES)[number]

/** محطّة في تاريخ الطريقة. السنة نصّ: منها مجالات («1855–1864») وحقبات («الأصل»، «اليوم»). */
export type HistoryEntry = { year: string; year_fr?: string | null; ar: string; fr?: string | null; src?: string | null }

/** حدود تسري في الطريقة — من وثائق المصنّع */
export type MethodConstraints = {
  fire_resistance_hours?: number
  fire_reaction_class?: string
  load_bearing_series_cm?: number[]
  partition_series_cm?: number[]
  raidisseur_spacing_m?: number
  enduit_exterieur_mm?: number
  standards?: string[]
  excluded_reason_ar?: string
  excluded_reason_fr?: string
}

export type MethodOffering = {
  id: number
  element_scope: ElementScope
  label_ar: string
  status: string
  manufacturer: { code: string; name_ar: string; name_fr: string; address: string | null; website: string | null; governorates: { name_ar: string; name_fr: string } | null } | null
  documents: { id: number; doc_kind: string; ref_code: string | null; title: string; version: string | null; issued_on: string | null; source_url: string | null; has_file: boolean }[]
  components: { id: number; ref_fabricant: string; name_ar: string; length_mm: number | null; width_mm: number | null; height_mm: number | null; role_ar: string | null; is_load_bearing: boolean | null; name_fr?: string | null; role_fr?: string | null }[]
  spans: { id: number; usage_code: string; usage_ar: string; load_kn_m2: number; assembly_code: string; span_max_m: number; reinforcement: string | null; usage_fr?: string | null }[]
  rules: { id: number; rule_key: string; variant: string | null; value: number; unit_ar: string; condition_ar: string | null; unit_fr?: string | null; condition_fr?: string | null }[]
}

export type MethodDetail = {
  method: ConstructionMethod
  history: HistoryEntry[]
  constraints: MethodConstraints
  offerings: MethodOffering[]
}

/** «50 × 20 × 20» بالصنتيمتر، من قياسات بالملّيمتر — ما لم يُكتب لا يُعرض */
export function dimensionsCm(c: { length_mm: number | null; width_mm: number | null; height_mm: number | null }): string {
  const cm = (mm: number): string => String(mm / 10).replace('.', ',')
  return [c.length_mm, c.width_mm, c.height_mm]
    .filter((v): v is number => typeof v === 'number' && v > 0)
    .map(cm)
    .join(' × ')
}
