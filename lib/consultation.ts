/**
 * «احجز استشارة» (05/12/2026، من إضافات ملفّ Gemini اللي اختارها صاحب المشروع) — الجزء النقيّ: الاختيارات، الحالات،
 * والعنوان اللي يمشي مع الطلب. الطلب نفسو في lib/actions/consultation.ts، والجدول consultation_requests.
 *
 * زرّ تحت نتيجة الحاسبة ← شاشة وحدها (/simulateur/consultation، «كلّ زرّ شاشة جديدة»)، الجواب فوق. ما يتبعث للزائر
 * حتّى SMS ولا إيميل: الفريق يكلّمو بالتليفون.
 */

/** وين وصل في مشروعو */
export const CONSULT_STAGES = ['land', 'permit_ready', 'structure', 'finish_existing'] as const
export type ConsultStage = (typeof CONSULT_STAGES)[number]

/** وقتاش يحبّ يبدا */
export const CONSULT_STARTS = ['month', 'quarter', 'studying'] as const
export type ConsultStart = (typeof CONSULT_STARTS)[number]

/** جديد · كلّمناه · تسكّر — حتّى طلب ما يتمحى */
export const CONSULT_STATUSES = ['new', 'called', 'closed'] as const
export type ConsultStatus = (typeof CONSULT_STATUSES)[number]

/** لون الحالة في الإدارة: الجديد بالذهبي، كلّمناه بالأزرق، تسكّر رمادي */
export const CONSULT_TONE: Record<ConsultStatus, 'gold' | 'blue' | 'gray'> = { new: 'gold', called: 'blue', closed: 'gray' }

export const isConsultStage = (v: string): v is ConsultStage => (CONSULT_STAGES as readonly string[]).includes(v)
export const isConsultStart = (v: string): v is ConsultStart => (CONSULT_STARTS as readonly string[]).includes(v)
export const isConsultStatus = (v: string): v is ConsultStatus => (CONSULT_STATUSES as readonly string[]).includes(v)

/** منين جا الطلب: «احجز استشارة» تحت الحاسبة، «دار صحيحة»، و«كلّموني» تحت السوم (28/12/2026، اسم ورقم برك) */
export const CONSULT_SOURCES = ['simulator', 'maison_eco', 'call_me'] as const
export type ConsultSource = (typeof CONSULT_SOURCES)[number]
export const consultSource = (v: string): ConsultSource => ((CONSULT_SOURCES as readonly string[]).includes(v) ? (v as ConsultSource) : 'simulator')

/** نفس الرقم يبعث أكثر من هكّا في الساعة: يشوف «وصل» وما يتسجّلش (كيما طلبات الشركاء) */
export const CONSULT_PER_HOUR = 3

/**
 * مدخلات الحاسبة اللي تمشي مع الطلب: الأسماء المعروفة برك (النوع، المساحة، الطوابق، المرحلة، الطريقة، `opt_…`
 * و`h_…`)، قيم قصيرة. أيّ حاجة أخرى في العنوان تطيح. التقدير يتحسب من جديد في الخادم منها.
 */
export function consultQuery(raw: string): string {
  const out = new URLSearchParams()
  let src: URLSearchParams
  try {
    src = new URLSearchParams(raw.slice(0, 2000))
  } catch {
    return ''
  }
  for (const [key, value] of src) {
    if (!/^(kind|type|area|floors|stage|method|opt_[a-z0-9_-]{1,40}|h_[a-z0-9_]{1,20})$/.test(key)) continue
    if (value.length > 40 || out.has(key)) continue
    out.set(key, value)
  }
  return out.toString()
}

/** التقدير كيما يتسجّل مع الطلب (والإدارة تقراه): أرقام الخادم، موش أرقام المتصفّح */
export type ConsultEstimate = {
  type: string
  area: number
  floors: number
  stage: string
  method: string | null
  wilaya: string | null
  region: string | null
  low: number
  high: number
  tax_mode: 'ht' | 'ttc'
  query: string
}

/** ما تقراه الإدارة من القاعدة: كان ناقص ولّا مكسور ← null (الطلب يبان بلا تقدير) */
export function readEstimate(v: unknown): ConsultEstimate | null {
  if (!v || typeof v !== 'object') return null
  const e = v as Record<string, unknown>
  const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : null)
  const s = (x: unknown) => (typeof x === 'string' && x !== '' ? x : null)
  const low = n(e.low)
  const high = n(e.high)
  const area = n(e.area)
  const floors = n(e.floors)
  if (low === null || high === null || area === null || floors === null || !s(e.type) || !s(e.stage)) return null
  return {
    type: e.type as string,
    area,
    floors,
    stage: e.stage as string,
    method: s(e.method),
    wilaya: s(e.wilaya),
    region: s(e.region),
    low,
    high,
    tax_mode: e.tax_mode === 'ttc' ? 'ttc' : 'ht',
    query: consultQuery(typeof e.query === 'string' ? e.query : ''),
  }
}

/** «كلّموني» على السور: بلا «من… إلى…»، الطول برك (الثمن في الإدارة) */
export type ConsultFence = { kind: 'cloture'; ml: number }
export function readFence(v: unknown): ConsultFence | null {
  const e = v && typeof v === 'object' ? (v as Record<string, unknown>) : null
  return e?.kind === 'cloture' && typeof e.ml === 'number' && Number.isFinite(e.ml) && e.ml > 0 ? { kind: 'cloture', ml: e.ml } : null
}
