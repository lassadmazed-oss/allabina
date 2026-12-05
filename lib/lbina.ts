import defaults from '@/lib/lbina-defaults.json'

/**
 * برنامج «لبنة بلبنة» (05/12/2026). صاحب المشروع بعث الملفّ 20.html وقال: «نحبّك تخدمها كيف ما هي … وتربطها بالإدارة
 * وتربطها tous les intervenants … طريقة متناغمة مع منصّة اللَّبنة … وفالوريزيها».
 *
 * الفكرة متاعو: الدار تتقسم على 20 مرحلة («لبنة»)، كلّ وحدة نصيبها من الكلفة بالمئة، وفمّا مراحل تنجّم توقف بعدها
 * بلا ضرر («محطة توقف آمنة»). الزائر يحطّ قدّاش عندو اليوم وقدّاش يلمّ في الشهر، ويشوف لوين يوصل.
 *
 * الحساب هنا هو حساب ملفّو بالضبط (`recalculatePlan`): كلفة المرحلة = الكلفة الجملية × نصيبها ٪ (مقرّبة للدينار)،
 * والمرحلة «مموّلة» كي الفلوس تغطّي التراكمي متاعها. الفرق الوحيد: آخر مرحلة تاخذ فارق التقريب، باش مجموع العشرين
 * يساوي الكلفة الجملية بالدينار (في ملفّو، دار 150 م² فاخر كانت تطلع بدينار زايد).
 *
 * لا React ولا خادم هنا: يتجرّب وحدو (tests/lbina.test.ts) ويخدم في المتصفّح وفي الخادم.
 */

export const LBINA_STAGES = 20
export const LBINA_PHASES = ['p1', 'p2', 'p3', 'p4'] as const
export type LbinaPhaseCode = (typeof LBINA_PHASES)[number]
export const LBINA_STANDINGS = ['eco', 'moyen', 'haut'] as const
export type LbinaStandingCode = (typeof LBINA_STANDINGS)[number]

/** شكون يدخل في المرحلة: كلّ واحد عندو صفحتو في المنصّة (lbinaWhoHref) */
export const LBINA_WHO = ['equipe', 'architecte', 'annuaire', 'fournisseurs', 'banque'] as const
export type LbinaWho = (typeof LBINA_WHO)[number]
/** أصناف الكاتالوج (/choix?categorie=…) اللي تتربط بالمرحلة */
export const LBINA_CATS = ['peinture', 'revetement-sol', 'faience', 'portes', 'fenetres', 'eclairage', 'cuisine', 'sanitaire', 'mobilier', 'jardin'] as const
export type LbinaCat = (typeof LBINA_CATS)[number]

/**
 * أسوام المتر بالأداء ولّا بلاه (أوديت 05/12/2026 العشية، المشكل 4). ملفّو ما قالش؛ سألناه وجاوب «بالأداء TTC».
 * يتبدّل من /admin/lbina، والصفحة تكتبو تحت الكلفة الجملية.
 */
export const LBINA_TAX = ['ttc', 'ht'] as const
export type LbinaTax = (typeof LBINA_TAX)[number]

export const LBINA_AREA_MIN = 30
export const LBINA_AREA_MAX = 1000
export const LBINA_RATE_MIN = 100
export const LBINA_RATE_MAX = 20_000
export const LBINA_MATERIALS_MAX = 6

export type LbinaArea = { m2: number; label_ar: string; label_fr: string }
export type LbinaStanding = { code: LbinaStandingCode; rate: number; label_ar: string; label_fr: string }
export type LbinaQuick = { amount: number; label_ar: string; label_fr: string }
export type LbinaPhase = { code: LbinaPhaseCode; label_ar: string; label_fr: string }
export type LbinaStage = {
  id: number
  phase: LbinaPhaseCode
  /** نصيبها من الكلفة الجملية بالمئة — مجموع العشرين 100 */
  pct: number
  days: number
  /** محطة توقف آمنة */
  checkpoint: boolean
  title_ar: string
  title_fr: string
  desc_ar: string
  desc_fr: string
  materials_ar: string[]
  materials_fr: string[]
  motivation_ar: string
  motivation_fr: string
  who: LbinaWho[]
  cats: LbinaCat[]
}
export type LbinaParams = {
  version: 1
  areas: LbinaArea[]
  defaultArea: number
  standings: LbinaStanding[]
  cash: { min: number; step: number; start: number; quick: LbinaQuick[] }
  monthly: { min: number; max: number; step: number; start: number }
  /** «غلق الدار»: المرحلة اللي بعدها الدار تتسكّر بالمفتاح */
  lockStage: number
  /** الأسوام بالأداء (ttc) ولّا بلاه (ht) */
  tax: LbinaTax
  /** باقات الانطلاق: كلّ باقة من المرحلة 1 حتّى المرحلة هذي */
  packs: number[]
  phases: LbinaPhase[]
  stages: LbinaStage[]
}

const num = (v: unknown, fallback: number, min: number, max: number): number => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN
  return Number.isFinite(n) && n >= min && n <= max ? n : fallback
}
const int = (v: unknown, fallback: number, min: number, max: number): number => Math.round(num(v, fallback, min, max))
const text = (v: unknown, fallback: string, max: number): string => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : fallback)
const record = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const subset = <T extends string>(all: readonly T[], v: unknown, fallback: T[]): T[] => {
  if (!Array.isArray(v)) return fallback
  return all.filter((x) => v.includes(x))
}

/** نصف في المئة أصغر حاجة تتكتب: 2,5 % · 10 % */
const roundPct = (n: number): number => Math.round(n * 100) / 100
export const pctSum = (pcts: readonly number[]): number => roundPct(pcts.reduce((sum, n) => sum + n, 0))

/** أرقام ملفّو بالضبط (lib/lbina-defaults.json، مخرّجة من 20.html) */
export const LBINA_DEFAULTS: LbinaParams = { ...(defaults as Omit<LbinaParams, 'tax'>), tax: 'ttc' }

/**
 * الإعداد كيما جا من القاعدة (jsonb): كلّ رقم في حدودو، وكلّ ناقص ياخذ قيمة ملفّو. ما يطيحش: إعداد مكسور يرجع للأصل
 * (العشرين مرحلة ديما عشرين، والأنصبة اللي مجموعها موش 100 ترجع لأنصبة ملفّو).
 */
export function normalizeLbina(raw: unknown): LbinaParams {
  const d = LBINA_DEFAULTS
  const src = record(raw)

  const areas: LbinaArea[] = []
  for (const item of list(src.areas).slice(0, 8)) {
    const a = record(item)
    const m2 = int(a.m2, 0, LBINA_AREA_MIN, LBINA_AREA_MAX)
    if (!m2 || areas.some((x) => x.m2 === m2)) continue
    const f = d.areas.find((x) => x.m2 === m2)
    areas.push({ m2, label_ar: text(a.label_ar, f?.label_ar ?? '', 60), label_fr: text(a.label_fr, f?.label_fr ?? '', 60) })
  }
  if (areas.length === 0) areas.push(...d.areas)
  areas.sort((a, b) => a.m2 - b.m2)
  const wanted = int(src.defaultArea, d.defaultArea, LBINA_AREA_MIN, LBINA_AREA_MAX)
  const defaultArea = areas.some((a) => a.m2 === wanted) ? wanted : areas[0].m2

  const standingsRaw = list(src.standings).map(record)
  const standings: LbinaStanding[] = d.standings.map((f) => {
    const s = standingsRaw.find((x) => x.code === f.code) ?? {}
    return { code: f.code, rate: int(s.rate, f.rate, LBINA_RATE_MIN, LBINA_RATE_MAX), label_ar: text(s.label_ar, f.label_ar, 80), label_fr: text(s.label_fr, f.label_fr, 80) }
  })

  const cashRaw = record(src.cash)
  const quick: LbinaQuick[] = []
  for (const item of list(cashRaw.quick ?? d.cash.quick).slice(0, 6)) {
    const q = record(item)
    const amount = int(q.amount, 0, 1, 10_000_000)
    if (!amount || quick.some((x) => x.amount === amount)) continue
    quick.push({ amount, label_ar: text(q.label_ar, '', 40), label_fr: text(q.label_fr, '', 40) })
  }
  const cashMin = int(cashRaw.min, d.cash.min, 0, 1_000_000)
  const cash = {
    min: cashMin,
    step: int(cashRaw.step, d.cash.step, 1, 100_000),
    start: Math.max(cashMin, int(cashRaw.start, d.cash.start, 0, 10_000_000)),
    quick: quick.sort((a, b) => a.amount - b.amount),
  }

  const monthlyRaw = record(src.monthly)
  const monthlyMin = int(monthlyRaw.min, d.monthly.min, 1, 1_000_000)
  const monthlyMax = Math.max(monthlyMin, int(monthlyRaw.max, d.monthly.max, 1, 1_000_000))
  const monthly = {
    min: monthlyMin,
    max: monthlyMax,
    step: int(monthlyRaw.step, d.monthly.step, 1, 100_000),
    start: Math.min(monthlyMax, Math.max(monthlyMin, int(monthlyRaw.start, d.monthly.start, 1, 1_000_000))),
  }

  const phasesRaw = list(src.phases).map(record)
  const phases: LbinaPhase[] = d.phases.map((f) => {
    const p = phasesRaw.find((x) => x.code === f.code) ?? {}
    return { code: f.code, label_ar: text(p.label_ar, f.label_ar, 80), label_fr: text(p.label_fr, f.label_fr, 80) }
  })

  const stagesRaw = list(src.stages).map(record)
  const stages: LbinaStage[] = d.stages.map((f) => {
    const s = stagesRaw.find((x) => x.id === f.id) ?? {}
    const materials = (v: unknown, fallback: string[]): string[] =>
      Array.isArray(v)
        ? v
            .filter((m): m is string => typeof m === 'string' && !!m.trim())
            .slice(0, LBINA_MATERIALS_MAX)
            .map((m) => m.trim().slice(0, 120))
        : fallback
    return {
      id: f.id,
      phase: (LBINA_PHASES as readonly string[]).includes(String(s.phase)) ? (s.phase as LbinaPhaseCode) : f.phase,
      pct: roundPct(num(s.pct, f.pct, 0, 100)),
      days: int(s.days, f.days, 1, 365),
      checkpoint: typeof s.checkpoint === 'boolean' ? s.checkpoint : f.checkpoint,
      title_ar: text(s.title_ar, f.title_ar, 160),
      title_fr: text(s.title_fr, f.title_fr, 160),
      desc_ar: text(s.desc_ar, f.desc_ar, 800),
      desc_fr: text(s.desc_fr, f.desc_fr, 800),
      materials_ar: materials(s.materials_ar, f.materials_ar),
      materials_fr: materials(s.materials_fr, f.materials_fr),
      motivation_ar: text(s.motivation_ar, f.motivation_ar, 500),
      motivation_fr: text(s.motivation_fr, f.motivation_fr, 500),
      who: subset(LBINA_WHO, s.who, f.who),
      cats: subset(LBINA_CATS, s.cats, f.cats),
    }
  })
  // أنصبة مجموعها موش 100: الحساب يولّي غالط — ترجع أنصبة ملفّو
  if (pctSum(stages.map((s) => s.pct)) !== 100) stages.forEach((s, i) => (s.pct = d.stages[i].pct))

  const packs = list(src.packs)
    .map((v) => int(v, 0, 1, LBINA_STAGES))
    .filter((v, i, all) => v > 0 && all.indexOf(v) === i)
    .sort((a, b) => a - b)
    .slice(0, 3)

  return {
    version: 1,
    areas,
    defaultArea,
    standings,
    cash,
    monthly,
    lockStage: int(src.lockStage, d.lockStage, 1, LBINA_STAGES),
    // إعداد قديم بلا المفتاح هذا ياخذ جوابو (TTC)
    tax: (LBINA_TAX as readonly unknown[]).includes(src.tax) ? (src.tax as LbinaTax) : d.tax,
    packs: packs.length === 3 ? packs : d.packs,
    phases,
    stages,
  }
}

/** «05» */
export const stageNo = (id: number): string => String(id).padStart(2, '0')

/** أوّل محطة توقف آمنة من المرحلة هذي فما فوق (في ملفّو: nextSafe) — آخر مرحلة كان ما فمّاش */
export function nextSafe(stages: readonly LbinaStage[], id: number): number {
  return stages.find((s) => s.id >= id && s.checkpoint)?.id ?? LBINA_STAGES
}

export const checkpointCount = (stages: readonly LbinaStage[]): number => stages.filter((s) => s.checkpoint).length

/** كلفة كلّ مرحلة بالدينار: الجملي × نصيبها ٪، وآخر مرحلة تاخذ فارق التقريب */
export function stageCosts(stages: readonly LbinaStage[], total: number): number[] {
  const costs = stages.map((s) => Math.round((total * s.pct) / 100))
  const before = costs.slice(0, -1).reduce((sum, c) => sum + c, 0)
  costs[costs.length - 1] = Math.max(0, Math.round(total) - before)
  return costs
}

export type LbinaInput = { area: number; rate: number; cash: number; monthly: number }
export type LbinaSafe =
  /** الفلوس تغطّي العشرين */
  | { kind: 'full' }
  /** المرحلة اللي وصلّها هي محطة توقف آمنة */
  | { kind: 'here'; stage: number }
  /** أقرب محطة توقف، قدّاش ينقصها، وقدّاش من شهر ادخار */
  | { kind: 'next'; stage: number; cost: number; months: number }
export type LbinaPlan = {
  area: number
  rate: number
  total: number
  /** الفلوس الحاضرة، ما تفوتش الكلفة الجملية */
  cash: number
  monthly: number
  costs: number[]
  /** التراكمي: cumul[i] = كلفة المراحل من 1 حتّى i+1 */
  cumul: number[]
  /** المراحل الكاملة اللي تغطّيها الفلوس اليوم (0 … 20) */
  unlocked: number
  /** اللي يفضل بعد المراحل الكاملة */
  remainder: number
  pctOfHouse: number
  /** المرحلة الجاية: قدّاش تغطّى منها ٪ وقدّاش ينقصها — null كي العشرين مموّلة */
  next: { stage: number; pct: number; missing: number } | null
  safe: LbinaSafe
  /** أشهر الادخار حتّى «غلق الدار» وحتّى المفتاح — 0 = مموّلة اليوم */
  monthsToLock: number
  monthsToKey: number
}

const months = (missing: number, monthly: number): number => (missing <= 0 ? 0 : Math.ceil(missing / Math.max(1, monthly)))

/** حساب ملفّو (`recalculatePlan`): لوين توصل الفلوس الحاضرة، وقدّاش يلزم من شهر للباقي */
export function lbinaPlan(p: LbinaParams, input: LbinaInput): LbinaPlan {
  const area = Math.max(1, Math.round(input.area))
  const rate = Math.max(1, Math.round(input.rate))
  const total = area * rate
  const monthly = Math.max(1, Math.round(input.monthly))
  const cash = Math.max(0, Math.min(total, Math.round(Number.isFinite(input.cash) ? input.cash : 0)))
  const costs = stageCosts(p.stages, total)
  const cumul: number[] = []
  costs.reduce((sum, c, i) => (cumul[i] = sum + c), 0)

  let unlocked = 0
  while (unlocked < costs.length && cash >= cumul[unlocked]) unlocked++
  const done = unlocked > 0 ? cumul[unlocked - 1] : 0
  const remainder = Math.max(0, cash - done)
  const next =
    unlocked < costs.length
      ? { stage: unlocked + 1, pct: costs[unlocked] > 0 ? Math.round((remainder / costs[unlocked]) * 100) : 0, missing: costs[unlocked] - remainder }
      : null

  let safe: LbinaSafe
  if (unlocked >= costs.length) safe = { kind: 'full' }
  else if (unlocked > 0 && p.stages[unlocked - 1].checkpoint) safe = { kind: 'here', stage: unlocked }
  else {
    // بلا حتّى مرحلة: أوّل محطة توقف في البرنامج (في ملفّو: المرحلة 2)
    const stage = nextSafe(p.stages, Math.max(1, unlocked))
    const cost = Math.max(0, cumul[stage - 1] - cash)
    safe = { kind: 'next', stage, cost, months: months(cost, monthly) }
  }

  const lock = Math.min(costs.length, Math.max(1, p.lockStage))
  return {
    area,
    rate,
    total,
    cash,
    monthly,
    costs,
    cumul,
    unlocked,
    remainder,
    pctOfHouse: Math.min(100, Math.round((cash / total) * 100)),
    next,
    safe,
    monthsToLock: months(cumul[lock - 1] - cash, monthly),
    monthsToKey: months(total - cash, monthly),
  }
}

export type LbinaStatus = { kind: 'funded' } | { kind: 'partial'; pct: number } | { kind: 'wait'; months: number }

/** حالة مرحلة قدّام فلوسو اليوم: مموّلة · مموّلة جزئياً (قدّاش ٪) · بعد قدّاش من شهر ادخار */
export function stageStatus(plan: LbinaPlan, id: number): LbinaStatus {
  const cumul = plan.cumul[id - 1]
  const prev = id > 1 ? plan.cumul[id - 2] : 0
  if (plan.cash >= cumul) return { kind: 'funded' }
  if (plan.cash > prev) return { kind: 'partial', pct: Math.round(((plan.cash - prev) / Math.max(1, plan.costs[id - 1])) * 100) }
  return { kind: 'wait', months: months(cumul - plan.cash, plan.monthly) }
}

export const LBINA_FILTERS = ['all', 'affordable', 'checkpoints', ...LBINA_PHASES] as const
export type LbinaFilter = (typeof LBINA_FILTERS)[number]

/** فلتر خارطة العشرين: «اللي يغطّيهم فلوسي اليوم» = المراحل اللي بدات تتغطّى (في ملفّو: التراكمي اللي قبلها < الفلوس) */
export function filterStages(p: LbinaParams, plan: LbinaPlan, filter: LbinaFilter): LbinaStage[] {
  return p.stages.filter((s) => {
    if (filter === 'all') return true
    if (filter === 'affordable') return (s.id > 1 ? plan.cumul[s.id - 2] : 0) < plan.cash
    if (filter === 'checkpoints') return s.checkpoint
    return s.phase === filter
  })
}

/** صفحة كلّ متدخّل في المنصّة (بلا اللغة) */
export const LBINA_WHO_PATH: Record<LbinaWho, string> = {
  equipe: '/presentation#equipe',
  architecte: '/architectes',
  annuaire: '/annuaire',
  fournisseurs: '/partenaires',
  banque: '/financement',
}

/**
 * ما يتبعث مع «ابدأ بأوّل لبنة» لاستمارة الطلب: «المساحة-السوم-الفلوس-الشهري» (أرقام برك). الاستمارة تعاود تحسب بيهم
 * في الخادم وتكتب الملخّص في الوصف — ما نثيقوش في نصّ جاي من الرابط.
 */
export const lbinaToken = (plan: Pick<LbinaPlan, 'area' | 'rate' | 'cash' | 'monthly'>): string => `${plan.area}-${plan.rate}-${plan.cash}-${plan.monthly}`

export function parseLbinaToken(token: string | undefined | null, p: LbinaParams): LbinaInput | null {
  const m = /^(\d{1,4})-(\d{1,5})-(\d{1,8})-(\d{1,7})$/.exec(token ?? '')
  if (!m) return null
  const [area, rate, cash, monthly] = m.slice(1).map(Number)
  // المساحة والسوم لازم يكونو من اختيارات البرنامج اليوم: رابط قديم ولّا مبدّل ما يكتبش رقم غالط في الطلب
  if (!p.areas.some((a) => a.m2 === area) || !p.standings.some((s) => s.rate === rate)) return null
  if (monthly < 1) return null
  return { area, rate, cash, monthly }
}
