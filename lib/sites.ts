import { convertTax } from '@/lib/calc'
import { slugify } from '@/lib/form'

/**
 * متابعة الحضيرة وقصّة النجاح — القواعد الخالصة (بلا قاعدة ولا جلسة).
 *
 * طلب صاحب المشروع (18/11/2026): «كلّ واحد يكون عندو انترفاس يعمل فيها شنوّا عمل …
 * رابور كلّ نهار … مصروف الخدّامة … ويتكوّن دوسي بالإيتاب نتاعو بتصاورو … نسمّيوها
 * السكسس ستوري».
 *
 * من يرى ماذا:
 *   · sites.work    — يدخل الحضائر التي هو في فريقها، ولا يرى غيرها.
 *   · sites.manage  — يرى الحضائر كلّها، يكوّن الفريق ويوزّع المهامّ.
 *   · sites.validate — يصادق على تقرير اليوم (مصاريفه تدخل دفتر المال) وينشر القصّة.
 */

export const SITE_ROLES = ['chef_projet', 'chef_chantier', 'architecte', 'architecte_interieur', 'ingenieur', 'autre'] as const
export type SiteRole = (typeof SITE_ROLES)[number]
export const isSiteRole = (v: string): v is SiteRole => (SITE_ROLES as readonly string[]).includes(v)

/** الصفة المقترحة لعضوٍ جديد: من دوره في المنصّة */
export function defaultSiteRole(roles: readonly string[]): SiteRole {
  for (const r of ['chef_projet', 'chef_chantier', 'architecte_interieur', 'architecte', 'ingenieur'] as const) {
    if (roles.includes(r)) return r
  }
  return 'autre'
}

export type SiteAccess = {
  /** في فريق هذه الحضيرة */
  member: boolean
  role: SiteRole | null
  /** يدير الحضائر (الفريق، المهامّ، القصّة) */
  manager: boolean
  /** يصادق على التقارير وينشر القصّة */
  validator: boolean
  /** يكتب خدّامة اليوم ومصاريفه ويبعث التقرير */
  costs: boolean
}

/**
 * خدّامة اليوم ومصاريفه يكتبها من يسيّر الحضيرة: رئيسها، رئيس المشروع، ومن يدير
 * الحضائر. المعماري والمهندس يكتبان ما عملاه ويرفعان صورهما، لا المصاريف.
 */
export const handlesCosts = (role: SiteRole | null, manager: boolean): boolean =>
  manager || role === 'chef_projet' || role === 'chef_chantier'

export function accessOf(permissions: ReadonlySet<string>, memberRole: string | null): SiteAccess | null {
  if (!permissions.has('sites.work')) return null
  const manager = permissions.has('sites.manage')
  const role = memberRole && isSiteRole(memberRole) ? memberRole : null
  if (!manager && !role) return null
  return { member: role !== null, role, manager, validator: permissions.has('sites.validate'), costs: handlesCosts(role, manager) }
}

// ───────────────────────────────────────────────── تقرير اليوم

export const WEATHERS = ['beau', 'nuageux', 'pluie', 'vent', 'chaleur'] as const
export const isWeather = (v: string): boolean => (WEATHERS as readonly string[]).includes(v)

export const REPORT_STATUSES = ['draft', 'submitted', 'validated'] as const
export type ReportStatus = (typeof REPORT_STATUSES)[number]

/** مصاريف غير اليد العاملة — رموزها رموز دفتر المصاريف */
export const COST_KINDS = ['materials', 'equipment', 'transport', 'other'] as const
export type CostKind = (typeof COST_KINDS)[number]
export const isCostKind = (v: string): v is CostKind => (COST_KINDS as readonly string[]).includes(v)

/** نسب الأداء التي يختار منها المصادِق */
export const VAT_CHOICES = [0, 7, 13, 19] as const
export const isVatChoice = (v: number): boolean => (VAT_CHOICES as readonly number[]).includes(v)

/**
 * النسبة المقترحة يوم الكتابة: الأجور والنقل بلا أداء، وما يُشرى بفاتورة بتسعة عشر.
 * المصادِق يصحّحها سطراً سطراً قبل أن تدخل الدفتر.
 */
export const defaultVat = (kind: string): number => (kind === 'labor' || kind === 'transport' ? 0 : 19)

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
export const isIsoDate = (v: string): boolean => ISO_DATE.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`))

/**
 * «اليوم» في الحضيرة هو يوم تونس، لا يوم الخادم (UTC): تقريرٌ يُكتب بعد منتصف الليل
 * لا يُحسب على البارحة.
 */
export const tunisToday = (now: Date = new Date()): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tunis', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)

/** كم يوماً يرجع من يكتب تقريراً فاته؛ من يدير الحضائر لا حدّ له */
export const BACKFILL_DAYS = 7

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)
}

/** تاريخ تقرير مقبول: ليس في المستقبل، وليس أقدم من المسموح */
export function reportDateOk(date: string, today: string, manager: boolean): boolean {
  if (!isIsoDate(date) || !isIsoDate(today)) return false
  const age = daysBetween(date, today)
  if (age < 0) return false
  return manager || age <= BACKFILL_DAYS
}

/** الخطوات: «هذه تعدّيني لهذه». من لا يكتب المصاريف لا يرى خطوتيها. */
export const REPORT_STEPS = ['jour', 'equipe', 'frais', 'photos', 'envoi'] as const
export type ReportStep = (typeof REPORT_STEPS)[number]

export const stepsFor = (costs: boolean): readonly ReportStep[] =>
  costs ? REPORT_STEPS : REPORT_STEPS.filter((s) => s !== 'equipe' && s !== 'frais')

export function stepOf(raw: string | undefined, costs: boolean): ReportStep {
  const steps = stepsFor(costs)
  return steps.find((s) => s === raw) ?? steps[0]
}

export function nextStep(step: ReportStep, costs: boolean): ReportStep {
  const steps = stepsFor(costs)
  const i = steps.indexOf(step)
  return steps[Math.min(i + 1, steps.length - 1)]
}

// ───────────────────────────────────────────────── المال

const millimes = (v: number): number => Math.round(v * 1000)
const dinars = (m: number): number => m / 1000

export type CostLine = { kind: string; quantity: number; unit_amount: number; vat_rate: number }

/** مبلغ السطر كما دُفع: الكمّية × ثمن الوحدة، بالملّيم */
export const lineAmount = (line: Pick<CostLine, 'quantity' | 'unit_amount'>): number =>
  dinars(Math.round(line.quantity * millimes(line.unit_amount)))

export type CostTotals = { labor: number; other: number; total: number; ht: number; vat: number }

/** مجموع اليوم: الخدّامة، الباقي، الكلّ — ثمّ دون أداء · الأداء (المبلغ المكتوب هو ما دُفع) */
export function costTotals(lines: readonly CostLine[]): CostTotals {
  let labor = 0
  let other = 0
  let ht = 0
  for (const line of lines) {
    const amount = millimes(lineAmount(line))
    if (line.kind === 'labor') labor += amount
    else other += amount
    ht += millimes(convertTax(dinars(amount), 'TTC', 'HT', line.vat_rate))
  }
  const total = labor + other
  return { labor: dinars(labor), other: dinars(other), total: dinars(total), ht: dinars(ht), vat: dinars(total - ht) }
}

// ───────────────────────────────────────────────── المهامّ

export const TASK_STATUSES = ['todo', 'doing', 'done'] as const
export type TaskStatus = (typeof TASK_STATUSES)[number]
export const isTaskStatus = (v: string): v is TaskStatus => (TASK_STATUSES as readonly string[]).includes(v)

/** متأخّرة: فات أجلها ولم تكتمل */
export const isLate = (task: { status: string; due_date: string | null }, today: string): boolean =>
  task.status !== 'done' && !!task.due_date && task.due_date < today

// ───────────────────────────────────────────────── المراحل

export type PhaseRef = { code: string }
export type PhaseState = { phase_code: string; progress: number }

export const overallProgress = (phases: readonly PhaseRef[], rows: readonly PhaseState[]): number =>
  phases.length === 0 ? 0 : Math.round(phases.reduce((sum, p) => sum + (rows.find((r) => r.phase_code === p.code)?.progress ?? 0), 0) / phases.length)

/** المرحلة الجارية: أوّل مرحلة لم تكتمل — وتقرير اليوم يُفتح عليها */
export function currentPhase<P extends PhaseRef>(phases: readonly P[], rows: readonly PhaseState[]): P | null {
  return phases.find((p) => (rows.find((r) => r.phase_code === p.code)?.progress ?? 0) < 100) ?? phases[phases.length - 1] ?? null
}

/** يجمع عناصر (تقارير، صور، مهامّ) تحت مراحلها؛ ما لا مرحلة له تحت المفتاح الفارغ */
export function byPhase<T extends { phase_code: string | null }>(items: readonly T[]): Map<string, T[]> {
  const out = new Map<string, T[]>()
  for (const item of items) {
    const key = item.phase_code ?? ''
    const list = out.get(key)
    if (list) list.push(item)
    else out.set(key, [item])
  }
  return out
}

// ───────────────────────────────────────────────── الصور والفيديو

/** كم صورة في الرفعة الواحدة: الطلب كلّه تحت سقف الاستضافة (4,5 ميغا) */
export const PHOTOS_PER_UPLOAD = 6
/** وكم صورة في تقرير اليوم الواحد */
export const PHOTOS_PER_REPORT = 30

const VIDEO_HOSTS: Record<string, 'youtube' | 'facebook' | 'instagram' | 'tiktok'> = {
  'youtube.com': 'youtube',
  'youtu.be': 'youtube',
  'facebook.com': 'facebook',
  'fb.watch': 'facebook',
  'instagram.com': 'instagram',
  'tiktok.com': 'tiktok',
}

/**
 * الفيديو رابطٌ إلى حيث نُشر. نقبل https وحده، ومن المنصّات المعروفة وحدها:
 * الرابط يُعرض للعموم في قصّة النجاح، فلا يُكتب فيه أيّ عنوان.
 */
export function videoHost(raw: string): 'youtube' | 'facebook' | 'instagram' | 'tiktok' | null {
  let url: URL
  try {
    url = new URL(raw.trim())
  } catch {
    return null
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return null
  const host = url.hostname.toLowerCase().replace(/^(www|m|web|vm)\./, '')
  return VIDEO_HOSTS[host] ?? null
}

// ───────────────────────────────────────────────── قصّة النجاح

/**
 * عنوان الصفحة العمومية: من العنوان الفرنسي، ثمّ ستّة محارف من معرّف المشروع تمنع التكرار —
 * «villa-a-sfax-be4e82». لا مرجع المشروع الداخلي (PRJ-…): عدد مشاريعنا ليس للعموم.
 */
export function storySlug(titleFr: string, projectId: string): string {
  const head = slugify(titleFr).slice(0, 60).replace(/-+$/, '')
  const tail = projectId.replace(/[^0-9a-f]/gi, '').slice(0, 6).toLowerCase()
  return head ? `${head}-${tail}` : `realisation-${tail}`
}

/**
 * ما يلزم قبل النشر: عنوان باللغتين، وصورة واحدة على الأقلّ مختارة للقصّة.
 * اسم المشروع الداخلي لا يُعرض للعموم أبداً (قد يحمل اسم الحريف) — العنوان يُكتب هنا.
 */
export function storyReady(story: { title_ar: string; title_fr: string } | null, storyPhotos: number): boolean {
  return !!story && story.title_ar.trim().length >= 2 && story.title_fr.trim().length >= 2 && storyPhotos >= 1
}
