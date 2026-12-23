import DEFAULTS from '@/lib/hasiba-defaults.json'
import { convertTax } from '@/lib/calc'
import { methodShare } from '@/lib/construction'

/**
 * «الحاسبة الذكية» (05/12/2026). صاحب المشروع بعث تطبيق Gemini (al_labina.html، نفس الرابط اللي شاركو) وقال: «الحاسبة
 * متاعو تبيع على الزوار … الأسوام والكونسيبت كامل تاخذوه كيف ما هو … وعندنا الأكسسيبيليتي باش نبدّلو، على خاطر تتبدّل
 * الأسوام … ديما الإدارة هي اللي تاخذ القرار في الدوسي».
 *
 * الحساب نفسو متاع ملفّو، بالحرف، والأرقام كلّها من الإدارة (hasiba_settings.params، lib/hasiba-defaults.json هي نفس
 * أرقام ملفّو كيف ما جات): ثلاث ركائز بالدينار للمتر المربّع المغطّى × معامل الجهة —
 *   1. الهيكل: الأساس + الطوابق + الياجور + الفرش (Radier) + الخرسانة الجاهزة؛
 *   2. التجهيز: الصحّي (عادي/Pro) + عزل السطح (حسب الطوابق) + الريدو الكهربائي + التكييف، والسخّان الشمسي مبلغ ثابت؛
 *   3. التشطيب حسب المستوى (اقتصادي، متوسّط، فاخر) + الأرضيات + الألمنيوم، والباب الخارجي مبلغ ثابت.
 * المبالغ الثابتة ما تتضربش في معامل الجهة (كيما في ملفّو). المدّة والكمّيات تقريبية، من نفس الإعداد.
 *
 * ملفّ «نقي» (بلا قاعدة ولا خادم): يحسب بيه المتصفّح وهو يختار (المبلغ يبان للكلّ، «الكود بركة كي يبعث المطلب»)،
 * والخادم يعاود يحسب بيه قبل ما يحفظ: رقم جاي من المتصفّح ما يتصدّقش.
 */

export const WALLS = ['blocs', 'briques'] as const
/** من الأخفّ للأثقل. `filante` (سيف 23/12/2026): السمال الفيلانت، تمشي تحت الحيوط — أساس نظام البلوك متاعنا */
export const FOUNDATIONS = ['semelles', 'filante', 'radier'] as const
export const SANITARY = ['std', 'pro'] as const
export const STANDINGS = ['eco', 'moyen', 'haut'] as const
export const FLOORINGS = ['gres60', 'gres120', 'marbre'] as const
export const ALUS = ['alu40', 'alu67', 'prestige'] as const
export const DOORS = ['std', 'massif', 'tunisien'] as const
export const TOGGLES = ['bpe', 'etanch', 'somfy', 'clim', 'solar'] as const

export type Walls = (typeof WALLS)[number]
export type Foundation = (typeof FOUNDATIONS)[number]
export type Sanitary = (typeof SANITARY)[number]
export type Standing = (typeof STANDINGS)[number]
export type Flooring = (typeof FLOORINGS)[number]
export type Alu = (typeof ALUS)[number]
export type Door = (typeof DOORS)[number]
export type Toggle = (typeof TOGGLES)[number]

export type HasibaRegion = { code: string; label_ar: string; label_fr: string; factor: number; hrs: boolean; advice_ar: string; advice_fr: string }
export type HasibaPhase = {
  num: string
  title_ar: string
  title_fr: string
  share_ar: string
  share_fr: string
  duration_ar: string
  duration_fr: string
  desc_ar: string
  desc_fr: string
  tip_ar: string
  tip_fr: string
}

export type HasibaChoices = {
  walls: Walls
  foundation: Foundation
  sanitary: Sanitary
  standing: Standing
  flooring: Flooring
  alu: Alu
  door: Door
} & Record<Toggle, boolean>

export type HasibaParams = {
  version: number
  /** الأسوام المكتوبة: بالأداء (كيما ملفّو) ولّا بلاش */
  pricesTax: 'ttc' | 'ht'
  /** التقدير يبان مدى: ناقص وزايد هالنسبة */
  rangePercent: number
  /** «محيّنة وفق أسعار تونس 2026» (ملفّو): عام الأسوام، يتبدّل من الإدارة */
  pricesYear: number
  /** الجهة كي الولاية ما تتعرفش */
  defaultRegion: string
  go: { base: number; r1: number; r2: number; briques: number; filante: number; radier: number; bpe: number }
  tech: { std: number; pro: number; etanch: number; roofRdc: number; roofR1: number; roofR2: number; somfy: number; clim: number; solarFixed: number }
  fin: { eco: number; moyen: number; haut: number; gres120: number; marbre: number; alu67: number; prestige: number; doorMassif: number; doorTunisien: number }
  /** سوم المتر تحت كلّ أرضية في الحاسبة (ملفّو: 35–55، 65–95، 80–115 د.ت/م²) — للعرض برك، ما يدخلش في الحساب */
  floor: { gres60Min: number; gres60Max: number; gres120Min: number; gres120Max: number; marbreMin: number; marbreMax: number }
  regions: HasibaRegion[]
  /** رمز الولاية (governorates.code) ← رمز الجهة */
  wilayas: Record<string, string>
  durations: { baseMin: number; baseMax: number; midMin: number; midMax: number; longMin: number; longMax: number; midArea: number; longArea: number }
  quantities: {
    cementBpe: number
    cementSite: number
    steelSemelles: number
    steelFilante: number
    steelRadier: number
    steelR2Factor: number
    concreteSemelles: number
    concreteFilante: number
    concreteRadier: number
    blocs: number
    briques: number
    tiles: number
    cales: number
  }
  defaults: HasibaChoices
  phases: HasibaPhase[]
}

export const HASIBA_DEFAULTS = DEFAULTS as HasibaParams

export type HasibaInput = HasibaChoices & {
  area: number
  /** عدد الطوابق كيما المحاكي: 1 = أرضي برك */
  floors: number
  /** رمز الولاية، فارغ = الجهة الافتراضية */
  wilaya: string
}

export type HasibaAmounts = { p1: number; p2: number; p3: number; total: number }
export type HasibaQuantities = { cementBags: number; steelTons: number; concreteM3: number; wallUnits: number; tilesM2: number; cales: number }

export type HasibaResult = {
  region: HasibaRegion
  /** 1 أرضي، 2 أرضي + 1، 3 أرضي + 2 فما فوق (أرقام ملفّو تقف عند R+2) */
  levels: 1 | 2 | 3
  ttc: HasibaAmounts
  ht: HasibaAmounts
  months: { min: number; max: number }
  quantities: HasibaQuantities
}

// ───────────────────────────────────────── قراءة الإعداد

const num = (v: unknown, fallback: number, min = 0, max = 10_000_000): number => {
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) && n >= min && n <= max ? n : fallback
}
const text = (v: unknown, fallback: string, max = 1200): string => (typeof v === 'string' && v.trim() !== '' ? v.trim().slice(0, max) : fallback)
const pick = <T extends string>(list: readonly T[], v: unknown, fallback: T): T => ((list as readonly string[]).includes(String(v)) ? (v as T) : fallback)

function group<K extends string>(raw: unknown, base: Record<K, number>, max = 10_000_000): Record<K, number> {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const out = {} as Record<K, number>
  for (const key of Object.keys(base) as K[]) out[key] = num(src[key], base[key], 0, max)
  return out
}

/**
 * الإعداد كيما جا من القاعدة (jsonb): كلّ رقم في حدودو، وكلّ ناقص ياخذ قيمة ملفّو. ما يطيحش: إعداد مكسور يرجع للأصل.
 */
export function normalizeParams(raw: unknown): HasibaParams {
  const d = HASIBA_DEFAULTS
  const src = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const regionsRaw = Array.isArray(src.regions) ? src.regions : d.regions
  const regions: HasibaRegion[] = []
  for (const r of regionsRaw as Record<string, unknown>[]) {
    const code = String(r?.code ?? '').trim()
    if (!/^[a-z0-9_-]{2,24}$/.test(code) || regions.some((x) => x.code === code)) continue
    const fallback = d.regions.find((x) => x.code === code)
    regions.push({
      code,
      label_ar: text(r.label_ar, fallback?.label_ar ?? code, 80),
      label_fr: text(r.label_fr, fallback?.label_fr ?? code, 80),
      factor: num(r.factor, fallback?.factor ?? 1, 0.5, 2),
      hrs: typeof r.hrs === 'boolean' ? r.hrs : (fallback?.hrs ?? false),
      advice_ar: text(r.advice_ar, fallback?.advice_ar ?? '', 600),
      advice_fr: text(r.advice_fr, fallback?.advice_fr ?? '', 600),
    })
  }
  if (regions.length === 0) regions.push(...d.regions)
  const codes = new Set(regions.map((r) => r.code))
  const defaultRegion = codes.has(String(src.defaultRegion)) ? String(src.defaultRegion) : codes.has(d.defaultRegion) ? d.defaultRegion : regions[0].code
  const wilayasRaw = (src.wilayas && typeof src.wilayas === 'object' ? src.wilayas : d.wilayas) as Record<string, unknown>
  const wilayas: Record<string, string> = {}
  for (const [wilaya, region] of Object.entries(wilayasRaw)) if (isWilayaCode(wilaya) && codes.has(String(region))) wilayas[wilaya] = String(region)
  // مكان جديد (جربة 05/12/2026) ما زال موش في الإعداد المحفوظ: ياخذ جهتو من الملفّ حتّى تتسجّل من الإدارة
  for (const { code } of HASIBA_PLACES) if (!(code in wilayasRaw) && codes.has(d.wilayas[code])) wilayas[code] = d.wilayas[code]

  const defaultsRaw = (src.defaults && typeof src.defaults === 'object' ? src.defaults : {}) as Record<string, unknown>
  const phasesRaw = Array.isArray(src.phases) ? (src.phases as Record<string, unknown>[]) : d.phases
  const phases: HasibaPhase[] = phasesRaw.slice(0, 12).map((p, i) => {
    const f = d.phases[i] ?? d.phases[d.phases.length - 1]
    return {
      num: text(p.num, String(i + 1).padStart(2, '0'), 4),
      title_ar: text(p.title_ar, f.title_ar, 120),
      title_fr: text(p.title_fr, f.title_fr, 120),
      share_ar: text(p.share_ar, '', 60),
      share_fr: text(p.share_fr, '', 60),
      duration_ar: text(p.duration_ar, '', 60),
      duration_fr: text(p.duration_fr, '', 60),
      desc_ar: text(p.desc_ar, '', 800),
      desc_fr: text(p.desc_fr, '', 800),
      tip_ar: text(p.tip_ar, '', 500),
      tip_fr: text(p.tip_fr, '', 500),
    }
  })

  return {
    version: 1,
    pricesTax: src.pricesTax === 'ht' ? 'ht' : 'ttc',
    rangePercent: num(src.rangePercent, d.rangePercent, 0, 50),
    pricesYear: Math.round(num(src.pricesYear, d.pricesYear, 2000, 2100)),
    defaultRegion,
    go: group(src.go, d.go),
    tech: { ...group(src.tech, d.tech), roofRdc: num((src.tech as Record<string, unknown> | undefined)?.roofRdc, d.tech.roofRdc, 0, 2), roofR1: num((src.tech as Record<string, unknown> | undefined)?.roofR1, d.tech.roofR1, 0, 2), roofR2: num((src.tech as Record<string, unknown> | undefined)?.roofR2, d.tech.roofR2, 0, 2) },
    fin: group(src.fin, d.fin),
    floor: group(src.floor, d.floor, 100_000),
    regions,
    wilayas,
    durations: group(src.durations, d.durations, 100_000),
    quantities: group(src.quantities, d.quantities, 100_000),
    defaults: {
      walls: pick(WALLS, defaultsRaw.walls, d.defaults.walls),
      foundation: pick(FOUNDATIONS, defaultsRaw.foundation, d.defaults.foundation),
      sanitary: pick(SANITARY, defaultsRaw.sanitary, d.defaults.sanitary),
      standing: pick(STANDINGS, defaultsRaw.standing, d.defaults.standing),
      flooring: pick(FLOORINGS, defaultsRaw.flooring, d.defaults.flooring),
      alu: pick(ALUS, defaultsRaw.alu, d.defaults.alu),
      door: pick(DOORS, defaultsRaw.door, d.defaults.door),
      bpe: typeof defaultsRaw.bpe === 'boolean' ? defaultsRaw.bpe : d.defaults.bpe,
      etanch: typeof defaultsRaw.etanch === 'boolean' ? defaultsRaw.etanch : d.defaults.etanch,
      somfy: typeof defaultsRaw.somfy === 'boolean' ? defaultsRaw.somfy : d.defaults.somfy,
      clim: typeof defaultsRaw.clim === 'boolean' ? defaultsRaw.clim : d.defaults.clim,
      solar: typeof defaultsRaw.solar === 'boolean' ? defaultsRaw.solar : d.defaults.solar,
    },
    phases: phases.length > 0 ? phases : d.phases,
  }
}

// ───────────────────────────────────────── المدخلات

/** أسامي الخانات في العنوان: «h_» باش يمشيو مع خيارات المحاكي (choicesFrom) لكلّ بلاصة تعاود تحسب */
export const HASIBA_KEYS = {
  wilaya: 'h_wil',
  walls: 'h_walls',
  foundation: 'h_fnd',
  sanitary: 'h_san',
  standing: 'h_std',
  flooring: 'h_sol',
  alu: 'h_alu',
  door: 'h_door',
  bpe: 'h_bpe',
  etanch: 'h_etan',
  somfy: 'h_somfy',
  clim: 'h_clim',
  solar: 'h_solar',
  /** النموذج تبعث (الخانات اللي ما تعلّمتش = لا) */
  set: 'h_set',
} as const

/** الاختيارات من عنوان ولّا نموذج (`h_…`)؛ ناقص ولّا غالط ← اختيار الإعداد الافتراضي */
export function choicesFromRecord(source: Record<string, unknown>, params: HasibaParams): HasibaChoices & { wilaya: string } {
  const d = params.defaults
  const get = (key: string): string => {
    const v = source[key]
    return typeof v === 'string' ? v : typeof v === 'number' ? String(v) : ''
  }
  // نموذج الحاسبة يبعث `h_set=1`: خانة ما تعلّمتش ما تجيش في العنوان، معناها «لا» (موش الاختيار الأوّل)
  const submitted = get(HASIBA_KEYS.set) === '1'
  const flag = (key: string, fallback: boolean): boolean => (get(key) === '1' ? true : get(key) === '0' ? false : submitted ? false : fallback)
  const wilaya = get(HASIBA_KEYS.wilaya)
  return {
    wilaya: isWilayaCode(wilaya) ? wilaya : '',
    walls: pick(WALLS, get(HASIBA_KEYS.walls), d.walls),
    foundation: pick(FOUNDATIONS, get(HASIBA_KEYS.foundation), d.foundation),
    sanitary: pick(SANITARY, get(HASIBA_KEYS.sanitary), d.sanitary),
    standing: pick(STANDINGS, get(HASIBA_KEYS.standing), d.standing),
    flooring: pick(FLOORINGS, get(HASIBA_KEYS.flooring), d.flooring),
    alu: pick(ALUS, get(HASIBA_KEYS.alu), d.alu),
    door: pick(DOORS, get(HASIBA_KEYS.door), d.door),
    bpe: flag(HASIBA_KEYS.bpe, d.bpe),
    etanch: flag(HASIBA_KEYS.etanch, d.etanch),
    somfy: flag(HASIBA_KEYS.somfy, d.somfy),
    clim: flag(HASIBA_KEYS.clim, d.clim),
    solar: flag(HASIBA_KEYS.solar, d.solar),
  }
}

/** نفس الاختيارات رجعت للعنوان (كاملة، باش الرابط يعطي نفس الرقم حتّى كي الإعداد الافتراضي يتبدّل) */
export function choicesToQuery(choices: HasibaChoices & { wilaya: string }): [string, string][] {
  const out: [string, string][] = []
  if (choices.wilaya) out.push([HASIBA_KEYS.wilaya, choices.wilaya])
  out.push([HASIBA_KEYS.walls, choices.walls], [HASIBA_KEYS.foundation, choices.foundation], [HASIBA_KEYS.sanitary, choices.sanitary], [HASIBA_KEYS.standing, choices.standing], [HASIBA_KEYS.flooring, choices.flooring], [HASIBA_KEYS.alu, choices.alu], [HASIBA_KEYS.door, choices.door])
  for (const toggle of TOGGLES) out.push([HASIBA_KEYS[toggle], choices[toggle] ? '1' : '0'])
  return out
}

/**
 * أماكن تتختار في الحاسبة وحدها وهي موش ولاية: تجي في القائمة بعد ولايتها، وجهتها من `wilayas[code]` (تتبدّل من الإدارة).
 * جربة: صاحب المشروع 05/12/2026 «زيد خيار جربة وحدو في الولايات» — مدنين تقعد مع قابس (ملفّو)، وجربة مع «جزيرة جربة».
 * الطلب والإدارة ياخذو الولاية الحقيقية (`governorateOfWilaya`): جربة ← مدنين (82).
 */
export const HASIBA_PLACES: readonly {
  code: string
  governorate: string
  name_ar: string
  name_fr: string
  /** دليل الشركات: الاسم ولّا العنوان يذكر المكان ولّا مدينة منو */
  match: RegExp
  /** ويذكر زادة مدينة من الولاية برّا المكان ← الشركة تبان في الجهتين */
  outside: RegExp
}[] = [
  {
    code: '82-djerba',
    governorate: '82',
    name_ar: 'جربة',
    name_fr: 'Djerba',
    match: /جربة|djerba|jerba|حومة السوق|houmt|ميدون|midoun|أجيم|اجيم|ajim|قلالة|guellala/i,
    outside: /جرجيس|zarzis|بن ?قردان|ben ?gu?ardane|بني خداش|beni ?khedache|سيدي مخلوف|sidi ?makhlouf/i,
  },
]

/** ولاية (رقمين) ولّا مكان من `HASIBA_PLACES` */
export const isWilayaCode = (code: string): boolean => /^[0-9]{2}$/.test(code) || HASIBA_PLACES.some((p) => p.code === code)

/** الولاية الحقيقية متاع الاختيار: `82-djerba` ← `82`، والولاية تقعد كيما هي */
export const governorateOfWilaya = (code: string): string => HASIBA_PLACES.find((p) => p.code === code)?.governorate ?? code

type GovernorateName = { code: string; name_ar: string; name_fr: string }

/** قائمة الحاسبة: الولايات، وكلّ مكان (جربة) بعد ولايتو مباشرة */
export function wilayaChoices(governorates: readonly GovernorateName[]): GovernorateName[] {
  const out: GovernorateName[] = []
  for (const g of governorates) {
    out.push({ code: g.code, name_ar: g.name_ar, name_fr: g.name_fr })
    for (const p of HASIBA_PLACES) if (p.governorate === g.code) out.push({ code: p.code, name_ar: p.name_ar, name_fr: p.name_fr })
  }
  return out
}

/** اسم الاختيار في النتيجة والطباعة والإدارة (ولاية ولّا جربة)؛ ما يتعرفش ← null */
export const wilayaPlace = (governorates: readonly GovernorateName[], code: string): GovernorateName | null =>
  wilayaChoices(governorates).find((g) => g.code === code) ?? null

/**
 * جهات شركة في «دليل الشركات» (صاحب المشروع 05/12/2026: «صلّحها»): جهة ولايتها؛ شركة في مدنين اسمها ولّا عنوانها
 * يذكر جربة (حومة السوق، ميدون…) تبان تحت «جزيرة جربة»، وكي يذكر زادة مدينة برّا الجزيرة (جرجيس…) تبان في الزوز.
 */
export function directoryRegions(params: HasibaParams, governorate: string | null, text: string): string[] {
  if (!governorate) return []
  const regions = new Set<string>()
  let placeOnly = false
  for (const p of HASIBA_PLACES) {
    const region = params.wilayas[p.code]
    if (p.governorate !== governorate || !region || !p.match.test(text)) continue
    regions.add(region)
    if (!p.outside.test(text)) placeOnly = true
  }
  const own = params.wilayas[governorate]
  if (!placeOnly && own) regions.add(own)
  return [...regions]
}

/**
 * صفحات النماذج «من… إلى…» حسب الجهات (قرار صاحب المشروع بعد أوديت 05/12/2026): أرخص جهة وأغلى جهة مربوطين بولاية،
 * وولاية من كلّ وحدة (أصغر رمز) باش الحاسبة تحسب بيها. جهة وحدة ولّا نفس المعامل ← null (رقم واحد كيف قبل).
 */
export function regionSpread(params: HasibaParams): { low: { wilaya: string; region: HasibaRegion }; high: { wilaya: string; region: HasibaRegion } } | null {
  const used: { wilaya: string; region: HasibaRegion }[] = []
  for (const wilaya of Object.keys(params.wilayas).sort()) {
    const region = params.regions.find((r) => r.code === params.wilayas[wilaya])
    if (region && !used.some((u) => u.region.code === region.code)) used.push({ wilaya, region })
  }
  if (used.length < 2) return null
  const low = used.reduce((a, b) => (b.region.factor < a.region.factor ? b : a))
  const high = used.reduce((a, b) => (b.region.factor > a.region.factor ? b : a))
  return low.region.factor === high.region.factor ? null : { low, high }
}

export const regionOf = (params: HasibaParams, wilaya: string): HasibaRegion => {
  const code = params.wilayas[wilaya] ?? params.defaultRegion
  return params.regions.find((r) => r.code === code) ?? params.regions[0]
}

export const levelsOf = (floors: number): 1 | 2 | 3 => (floors >= 3 ? 3 : floors === 2 ? 2 : 1)

// ───────────────────────────────────────── الحساب

const millimes = (n: number): number => Math.round((Number.isFinite(n) ? n : 0) * 1000)
const dinars = (m: number): number => Math.round(m) / 1000

/**
 * ملفّو بالحرف، بالملّيم. `vatRate`: نسبة الأداء متاع الإدارة، باش يطلع الرقم بالأداء وبلاش.
 * `methodDiscount`: نسبة طريقة البناء المختارة (construction_methods.discount_rate، بالمئة) — تنقص (أو تزيد كي تكون سالبة) من النصف
 * جاهز الكلّ: الهيكل والتجهيز (سيف 22/12/2026: «100 مترو بالاوردينير 91,000 في السمي فيني، بالبلوك 91,000 بليس 5% معناها 95,550»).
 * التشطيبات كيف كيف في الطريقتين. البلوك: −5.
 */
export function computeHasiba(input: HasibaInput, params: HasibaParams, vatRate: number, methodDiscount = 0): HasibaResult {
  const A = input.area
  const region = regionOf(params, input.wilaya)
  const levels = levelsOf(input.floors)
  const f = region.factor
  const { go, tech, fin } = params

  // 1. الهيكل
  let goRate = go.base
  if (levels === 2) goRate += go.r1
  if (levels === 3) goRate += go.r2
  if (input.walls === 'briques') goRate += go.briques
  // زيادة على المنعزلة (سيف 23/12/2026، دار 100 م² بلا أداء: فيلانت +10 000، فرش +16 302). البلوك بلا زيادة على الفيلانت:
  // هي أساس نظامو وداخلة في سومو («دار صحيحة» 955,5 د.ت/م²) — سيف 23/12/2026
  if (input.foundation === 'filante' && input.walls !== 'blocs') goRate += go.filante
  if (input.foundation === 'radier') goRate += go.radier
  if (input.bpe) goRate += go.bpe
  const keep = methodShare(methodDiscount)
  const p1 = millimes((A * goRate * f * keep) / 100)

  // 2. التجهيز: عزل السطح على قدّ السطح (كلّ ما زادت الطوابق، السطح أصغر من المساحة المغطّاة)
  let techRate = input.sanitary === 'pro' ? tech.pro : tech.std
  if (input.etanch) techRate += tech.etanch * (levels === 1 ? tech.roofRdc : levels === 2 ? tech.roofR1 : tech.roofR2)
  if (input.somfy) techRate += tech.somfy
  if (input.clim) techRate += tech.clim
  const p2 = Math.round(((millimes(A * techRate * f) + (input.solar ? millimes(tech.solarFixed) : 0)) * keep) / 100)

  // 3. التشطيب حسب المستوى
  let finRate = fin[input.standing]
  if (input.flooring === 'gres120') finRate += fin.gres120
  if (input.flooring === 'marbre') finRate += fin.marbre
  if (input.alu === 'alu67') finRate += fin.alu67
  if (input.alu === 'prestige') finRate += fin.prestige
  const door = input.door === 'massif' ? fin.doorMassif : input.door === 'tunisien' ? fin.doorTunisien : 0
  const p3 = millimes(A * finRate * f) + millimes(door)

  const written = { p1: dinars(p1), p2: dinars(p2), p3: dinars(p3), total: dinars(p1 + p2 + p3) }
  const other = (x: number): number => convertTax(x, params.pricesTax === 'ttc' ? 'TTC' : 'HT', params.pricesTax === 'ttc' ? 'HT' : 'TTC', vatRate)
  const converted = { p1: other(written.p1), p2: other(written.p2), p3: other(written.p3), total: 0 }
  converted.total = dinars(millimes(converted.p1) + millimes(converted.p2) + millimes(converted.p3))
  const ttc = params.pricesTax === 'ttc' ? written : converted
  const ht = params.pricesTax === 'ttc' ? converted : written

  // المدّة: للدار كاملة، تقريبية
  const d = params.durations
  let months = { min: d.baseMin, max: d.baseMax }
  if (A > d.midArea || levels >= 2) months = { min: d.midMin, max: d.midMax }
  if (A > d.longArea || levels === 3 || input.standing === 'haut') months = { min: d.longMin, max: d.longMax }

  // الكمّيات التقريبية
  const q = params.quantities
  const steelRate = { semelles: q.steelSemelles, filante: q.steelFilante, radier: q.steelRadier }[input.foundation]
  const concreteRate = { semelles: q.concreteSemelles, filante: q.concreteFilante, radier: q.concreteRadier }[input.foundation]
  const quantities: HasibaQuantities = {
    cementBags: Math.round(A * (input.bpe ? q.cementBpe : q.cementSite)),
    steelTons: Math.round((A * steelRate * (levels === 3 ? q.steelR2Factor : 1)) / 100) / 10,
    concreteM3: Math.round(A * concreteRate),
    wallUnits: Math.round(A * (input.walls === 'blocs' ? q.blocs : q.briques)),
    tilesM2: Math.round(A * q.tiles),
    cales: Math.round(A * q.cales),
  }

  return { region, levels, ttc, ht, months, quantities }
}

/**
 * اللي يتحفظ مع المحاكاة (housing_simulations.result.hasiba): الاختيارات، الجهة، الأرقام بالأداء وبلاش، المدّة والكمّيات —
 * باش الإدارة تشوف في الدوسي نفس الرقم اللي شافو الحريف، حتّى كي الأسوام تتبدّل من بعد.
 */
export type HasibaSnapshot = {
  version: 1
  wilaya: string
  region: { code: string; label_ar: string; label_fr: string; factor: number; hrs: boolean }
  levels: 1 | 2 | 3
  choices: HasibaChoices
  ttc: HasibaAmounts
  ht: HasibaAmounts
  months: { min: number; max: number }
  /** البلوك نصف جاهز: المدّة بالأيّام في بلاصة الأشهر (سيف 22/12/2026)؛ المحاكيات القديمة ما فيهاش */
  days?: { min: number; max: number }
  /** العادي نصف جاهز: `months` هي مدّة النصف جاهز (4 لـ6 أشهر، سيف 22/12/2026)، موش الدار كاملة */
  semi?: boolean
  quantities: HasibaQuantities
  pricesTax: 'ttc' | 'ht'
  rangePercent: number
}

/**
 * البلوك نصف جاهز: «60 – 90 يوم» (سيف 22/12/2026)، أرضي ولّا بطابق. بطابقين: 120 – 180 يوم، كيما ديار البلوك
 * (سيف 17/12/2026، lib/maison-eco/houses.ts DAYS). الباقي الكلّ: null = بالأشهر، من إعدادات الحاسبة.
 */
export function blocDays(walls: string, stage: string, levels: number): { min: number; max: number } | null {
  if (walls !== 'blocs' || stage !== 'semi_fini') return null
  return levels >= 3 ? { min: 120, max: 180 } : { min: 60, max: 90 }
}

/**
 * البناء العادي نصف جاهز: «العادية دونك من 4 شهور ل6 شهور» (سيف 22/12/2026)، أرضي ولّا بطابق. الدار الكبيرة برشا (فوق
 * `longArea`) واللي بطابقين يقعدو بمدّة الإعدادات. null = بلا تبديل.
 */
export function ordinaryMonths(walls: string, stage: string, levels: number, area: number, longArea: number): { min: number; max: number } | null {
  return walls !== 'blocs' && stage === 'semi_fini' && levels <= 2 && area <= longArea ? { min: 4, max: 6 } : null
}

type DurationWords = { months: string; days: string; durationNote: string; durationNoteSemi: string }
/** المدّة كيما تتكتب في كلّ صفحة: الرقمين، «شهر» ولّا «يوم»، والملاحظة تحتها */
export function durationOf(d: { months: { min: number; max: number }; days?: { min: number; max: number } | null; semi?: boolean }, h: DurationWords) {
  return d.days ? { ...d.days, unit: h.days, note: h.durationNoteSemi } : { ...d.months, unit: h.months, note: d.semi ? h.durationNoteSemi : h.durationNote }
}

export function snapshotOf(input: HasibaInput, result: HasibaResult, params: HasibaParams, stage = ''): HasibaSnapshot {
  const { area: _area, floors: _floors, wilaya, ...choices } = input
  const r = result.region
  const days = blocDays(input.walls, stage, result.levels)
  const semi = ordinaryMonths(input.walls, stage, result.levels, input.area, params.durations.longArea)
  return {
    version: 1,
    wilaya,
    region: { code: r.code, label_ar: r.label_ar, label_fr: r.label_fr, factor: r.factor, hrs: r.hrs },
    levels: result.levels,
    choices,
    ttc: result.ttc,
    ht: result.ht,
    months: semi ?? result.months,
    ...(days ? { days } : {}),
    ...(semi ? { semi: true } : {}),
    quantities: result.quantities,
    pricesTax: params.pricesTax,
    rangePercent: params.rangePercent,
  }
}

/** نسبة كلّ ركيزة من المجموع، بالعدد الصحيح، ومجموعهم 100 (كيما ملفّو: الأخيرة تكمّل) */
export function shares(a: HasibaAmounts): { p1: number; p2: number; p3: number } {
  if (a.total <= 0) return { p1: 0, p2: 0, p3: 0 }
  const p1 = Math.round((a.p1 / a.total) * 100)
  const p2 = Math.round((a.p2 / a.total) * 100)
  return { p1, p2, p3: Math.max(0, 100 - p1 - p2) }
}
