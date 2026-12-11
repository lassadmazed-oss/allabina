import type { IconName } from '@/components/Icon'

/**
 * مهام الفريق بالكعبة (07/12/2026، «استوديو التصميم» T0 … T8). صاحب المشروع: «المدير يملك كلّ المهام ويعطي أيّ مهمّة
 * بالكعبة لأيّ شخص يحبّ (بلا تقييد بوظيفة ثابتة، وحسب الورشة إن أراد)» — والشخص «لا يرى غير هذا فقط».
 *
 * المهمّة مخزّنة (user_tasks: شخص × مهمّة × ورشة اختيارية) وتزيد برك: ما تنحّي حتّى صلاحية ولا تبدّل دور. هي باب
 * لشاشتها وعملياتها وحدهم (lib/tache-access.ts). هذا الملفّ بلا قاعدة: يتجرّب في tests/espaces-equipe.test.ts.
 */

export const TACHE_KEYS = ['photo', 'histoires', 'commercial', 'khlas', 'besoins', 'rapport', 'achats', 'devis'] as const
export type TacheKey = (typeof TACHE_KEYS)[number]
export const isTacheKey = (v: string | null | undefined): v is TacheKey => (TACHE_KEYS as readonly string[]).includes(v ?? '')

export type TacheDef = {
  key: TacheKey
  /** رمزها في «استوديو التصميم» */
  code: 'T1' | 'T2' | 'T3' | 'T4' | 'T5' | 'T6' | 'T7' | 'T8'
  icon: IconName
  /** تتعطى لورشات بعينها (ولّا للورشات الكلّ)؛ الكوميرسيال والديفي ما عندهمش ورشة */
  perSite: boolean
}

export const TACHE_DEFS: readonly TacheDef[] = [
  { key: 'photo', code: 'T1', icon: 'camera', perSite: true },
  { key: 'histoires', code: 'T2', icon: 'megaphone', perSite: true },
  { key: 'commercial', code: 'T3', icon: 'store', perSite: false },
  { key: 'khlas', code: 'T4', icon: 'coins', perSite: true },
  { key: 'besoins', code: 'T5', icon: 'box', perSite: true },
  { key: 'rapport', code: 'T6', icon: 'file', perSite: true },
  { key: 'achats', code: 'T7', icon: 'basket', perSite: true },
  { key: 'devis', code: 'T8', icon: 'calc', perSite: false },
]

export const tacheDef = (key: TacheKey): TacheDef => TACHE_DEFS.find((d) => d.key === key) as TacheDef

/** مهمّة مخزّنة: `projectId` فارغ = الورشات الكلّ */
export type TaskGrant = { task: TacheKey; projectId: string | null }

/** وين تخدم المهمّة: الورشات الكلّ، ولّا هاذوما برك */
export type TaskScope = 'all' | readonly string[]

type Holder = { kind: string; permissions: ReadonlySet<string>; roles?: readonly string[]; tasks?: readonly TaskGrant[] }

/** «عون تجاري»: دورو يحلّ باب الزيارة (T3) بلا مهمّة مخزّنة (Saif 11/12/2026) — موش بالدور والمهمّة الزوز */
const salesAgent = (who: Holder): boolean => who.kind === 'staff' && (who.roles ?? []).includes('agent_commercial')

/** المدير: صاحب «إدارة الحسابات» — يملك المهام الثمانية على الورشات الكلّ، ويعطيها */
export const DIRECTOR_PERMISSION = 'users.manage'
export const isDirector = (who: Pick<Holder, 'kind' | 'permissions'>): boolean => who.kind === 'staff' && who.permissions.has(DIRECTOR_PERMISSION)

/** صلاحية فريق حقيقية (موش «فضاء الشركة» برك) لحساب من نوع «فريق» */
export const hasTeamRights = (who: Pick<Holder, 'kind' | 'permissions'>): boolean =>
  who.kind === 'staff' && [...who.permissions].some((p) => p !== 'supplier.self')

/**
 * حساب مهام برك: عندو مهمّة مخزّنة وحدة على الأقلّ، وما عندوش الإدارة. يدخل /tache، وكلّ صفحة /admin تردّو.
 * عضو فريق عندو صلاحيات ومهام زادة يقعد يدخل الإدارة كيما كان: المهمّة تزيد، ما تنحّيش.
 */
export const tasksOnly = (who: Holder): boolean => (who.tasks?.length ?? 0) > 0 && !hasTeamRights(who)

/** شاشات هذا الشخص، بترتيب T1 … T8: المدير الكلّ؛ غيرو المخزّن برك */
export function myTaches(who: Holder): TacheDef[] {
  if (isDirector(who)) return [...TACHE_DEFS]
  const held = new Set<string>((who.tasks ?? []).map((g) => g.task))
  if (salesAgent(who)) held.add('commercial')
  return TACHE_DEFS.filter((d) => held.has(d.key))
}

/** وين يخدم هذا الشخص هذي المهمّة: null = ما عندوش المهمّة */
export function scopeOf(who: Holder, key: TacheKey): TaskScope | null {
  if (isDirector(who)) return 'all'
  if (key === 'commercial' && salesAgent(who)) return 'all'
  const grants = (who.tasks ?? []).filter((g) => g.task === key)
  if (grants.length === 0) return null
  if (!tacheDef(key).perSite || grants.some((g) => g.projectId === null)) return 'all'
  return [...new Set(grants.map((g) => g.projectId as string))]
}

export const inScope = (scope: TaskScope | null, projectId: string): boolean => scope !== null && (scope === 'all' || scope.includes(projectId))

/** المهام اللي تخدم بتصاور الورشة: التصوير (T1)، القصص (T2)، تقرير الجمعة (T6) */
export const SITE_MEDIA_TASKS = ['photo', 'histoires', 'rapport'] as const satisfies readonly TacheKey[]

/** صاحب مهمّة من هاذوما يشوف تصاور الورشات اللي في نطاقها (/api/files/site/…) — ما يزيد حتّى حقّ آخر */
export const taskSeesSite = (who: Holder, projectId: string): boolean => SITE_MEDIA_TASKS.some((k) => inScope(scopeOf(who, k), projectId))

/** صاحب مهمّة «المتري والديفي» (T8) يشوف مخطّطات المشاريع (وثيقة «مخطّط» برك) */
export const taskSeesPlans = (who: Holder): boolean => scopeOf(who, 'devis') !== null

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * ما علّمو المدير في T0 ← المهام المخزّنة، بلا تكرار: مهمّة بلا ورشة (ولّا مهمّة ما تتعطاش بالورشة) = الورشات الكلّ
 * وتغطّي الباقي؛ ورشة موش في القائمة المسموحة (`sites`) تتنحّى، ومهمّة ما بقاتلها حتّى ورشة ما تتخزّنش.
 */
export function normalizeGrants(raw: readonly { task: string; projectId: string | null }[], sites: ReadonlySet<string>): TaskGrant[] {
  const out: TaskGrant[] = []
  for (const def of TACHE_DEFS) {
    const mine = raw.filter((r) => r.task === def.key)
    if (mine.length === 0) continue
    if (!def.perSite || mine.some((r) => !r.projectId)) {
      out.push({ task: def.key, projectId: null })
      continue
    }
    const projects = [...new Set(mine.map((r) => r.projectId).filter((p): p is string => !!p && UUID.test(p) && sites.has(p)))]
    for (const projectId of projects) out.push({ task: def.key, projectId })
  }
  return out
}

/** الفرق بين القديم والجديد: باش نعرفو شنوّة تزاد وشنوّة تنحّى (السجلّ والإشعار) */
export function grantsDiff(before: readonly TaskGrant[], after: readonly TaskGrant[]): { added: TaskGrant[]; removed: TaskGrant[] } {
  const key = (g: TaskGrant) => `${g.task}|${g.projectId ?? '*'}`
  const a = new Set(after.map(key))
  const b = new Set(before.map(key))
  return { added: after.filter((g) => !b.has(key(g))), removed: before.filter((g) => !a.has(key(g))) }
}

// ───────────────────────────────────────────────── T5: طلب المادّة

/**
 * «أزرار سريعة للمواد المتكرّرة (سمنت · رمل · قرافيي · حديد · آجر)». الوحدة الأولى هي المقترحة؛ «autre» يكتبها الشاف.
 * `like` يلقى المادّة في الكاتالوج (materials.name_fr) باش T7 يقارن أثمان الشركاء.
 */
export const QUICK_MATERIALS = [
  { key: 'ciment', units: ['SAC', 'T'], like: ['Ciment%'] },
  { key: 'sable', units: ['M3', 'T'], like: ['Sable%'] },
  { key: 'gravier', units: ['M3', 'T'], like: ['Gravier%'] },
  { key: 'fer', units: ['T', 'KG'], like: ['Fer %', 'Acier%'] },
  { key: 'brique', units: ['U', 'MILLE'], like: ['Brique%'] },
  { key: 'autre', units: ['U', 'M3', 'T', 'KG', 'SAC', 'ML', 'M2', 'L', 'LOT'], like: [] },
] as const satisfies readonly { key: string; units: readonly string[]; like: readonly string[] }[]

export type QuickMaterialKey = (typeof QUICK_MATERIALS)[number]['key']
export const isQuickMaterial = (v: string | null | undefined): v is QuickMaterialKey => QUICK_MATERIALS.some((m) => m.key === v)
export const quickMaterial = (key: QuickMaterialKey): (typeof QUICK_MATERIALS)[number] => QUICK_MATERIALS.find((m) => m.key === key) as (typeof QUICK_MATERIALS)[number]
export const unitAllowed = (key: QuickMaterialKey, unit: string): boolean => (quickMaterial(key).units as readonly string[]).includes(unit)

/** الكمّية المقبولة: أكثر من صفر، وموش أكثر من مليون (نفس قيد القاعدة) */
export const NEED_QUANTITY_MAX = 1_000_000

/**
 * «حالة كلّ طلب بالألوان: في الانتظار · تمّ الشراء · الكميون في الطريق · وصلت للورشة». تتحسب من السلسلة نفسها
 * (الطلبية، النقلة، الوصول)، ما تتكتبش وحدها.
 */
export const NEED_STAGES = ['pending', 'bought', 'on_the_way', 'arrived', 'refused'] as const
export type NeedStage = (typeof NEED_STAGES)[number]

export function needStage(need: { status: string; order_id: string | null; transport_id: string | null; arrived_at: string | null }): NeedStage {
  if (need.arrived_at) return 'arrived'
  if (need.status === 'refused') return 'refused'
  if (need.transport_id) return 'on_the_way'
  if (need.order_id) return 'bought'
  return 'pending'
}

export const NEED_STAGE_TONE: Record<NeedStage, 'amber' | 'blue' | 'gold' | 'green' | 'red'> = {
  pending: 'amber',
  bought: 'blue',
  on_the_way: 'gold',
  arrived: 'green',
  refused: 'red',
}

// ───────────────────────────────────────────────── T7: أحسن عرض

export type Offer = { key: string; unitPrice: number; transport: number; reference: boolean }

/** ثمن العرض للكمّية الكلّ: الوحدة × الكمّية + النقل، بالمليم */
export const offerTotal = (offer: Pick<Offer, 'unitPrice' | 'transport'>, quantity: number): number =>
  Math.round(offer.unitPrice * quantity * 1000 + offer.transport * 1000) / 1000

/** أحسن عرض: الأرخص للكمّية الكلّ (مرجع الإدارة يتقارن بيه، ما يتشراش منّو) */
export function bestOffer<T extends Offer>(offers: readonly T[], quantity: number): T | null {
  let best: T | null = null
  for (const o of offers) {
    if (o.reference) continue
    if (!best || offerTotal(o, quantity) < offerTotal(best, quantity)) best = o
  }
  return best
}

// ───────────────────────────────────────────────── T6: تقرير الجمعة

const isoDay = (iso: string): Date => new Date(`${iso}T12:00:00Z`)

/**
 * الجمعة اللي يسكّر أسبوع التقرير: من الإثنين للجمعة هي جمعة نفس الأسبوع (اليوم ولّا الجاية)؛ السبت والأحد يكتبو
 * تقرير الأسبوع اللي تسكّر توّا (الجمعة اللي فاتت).
 */
export function fridayOf(iso: string): string {
  const d = isoDay(iso)
  const day = d.getUTCDay()
  const add = day === 6 ? -1 : day === 0 ? -2 : 5 - day
  d.setUTCDate(d.getUTCDate() + add)
  return d.toISOString().slice(0, 10)
}

/** تصاور التقرير: من التصوير الميداني برك، بلا إعادة رفع، وموش أكثر من 12 (نفس قيد القاعدة) */
export const WEEKLY_MEDIA_MAX = 12
export const WEEKLY_SUMMARY_MIN = 5
export const WEEKLY_SUMMARY_MAX = 400

// ───────────────────────────────────────────────── T3: نتيجة الزيارة

/**
 * «يسجّل نتيجة الزيارة بضغطة واحدة (مهتمّ · موعد ثاني · تمّ التسجيل)» ← مرحلة الشريك في متابعة الشركاء (CRM):
 * مهتمّ = «اتّفقنا»، موعد ثاني = «موعد»، تمّ التسجيل = «يستنّى المراجعة». المرحلة تتقدّم برك، ما ترجعش للتالي.
 */
export const VISIT_RESULTS = ['interested', 'second_meeting', 'signed_up'] as const
export type VisitResult = (typeof VISIT_RESULTS)[number]
export const isVisitResult = (v: string | null | undefined): v is VisitResult => (VISIT_RESULTS as readonly string[]).includes(v ?? '')
export const VISIT_STAGE: Record<VisitResult, string> = { interested: 'agreed', second_meeting: 'meeting', signed_up: 'review' }

/** المرحلة الجديدة كان تقدّم برك: شريك فايت (ولّا رافض) ما يرجعش؛ «مأجّل» يرجع للطريق */
export function forwardStage(pipeline: readonly string[], current: string, wanted: string): string | null {
  const from = pipeline.indexOf(current)
  const to = pipeline.indexOf(wanted)
  if (to < 0) return null
  if (from < 0) return current === 'postponed' ? wanted : null
  return to > from ? wanted : null
}

/** العرض التقديمي حسب الجمهور واللغة (public/presentations · public/pitch) */
export const PITCH_AUDIENCES = ['fournisseurs', 'architectes'] as const
export type PitchAudience = (typeof PITCH_AUDIENCES)[number]
export const isPitchAudience = (v: string | null | undefined): v is PitchAudience => (PITCH_AUDIENCES as readonly string[]).includes(v ?? '')
export const deckPath = (audience: PitchAudience, locale: string): string => `/presentations/${audience}${locale === 'ar' ? '-ar' : ''}`
export const pitchPdfPath = (audience: PitchAudience, locale: string): string => `/pitch/allabina-${audience}-${locale === 'ar' ? 'ar' : 'fr'}.pdf`
