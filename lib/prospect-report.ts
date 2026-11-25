/**
 * تقرير الجمعة (الـCRM، الدفعة الثانية، 25/11/2026). كلامو في الخطّة: «من الجمعة الأولى، التقرير اللي يهمّك هو:
 * قدّاش اتصلنا، قدّاش فعّلنا، وين وقفوا الباقي، وشنوّة مازال ناقص باش نخدموا أول مشروع». والمنسّق «يراجع
 * المتابعات المتأخّرة، ويحدّد الأصناف والمناطق الناقصة كل أسبوع»، والـagent يتقاس بـ«جهات مؤهّلة، مواعيد صارت،
 * وشركاء تفعّلوا من قائمته».
 *
 * دوالّ صافية: الصفحة تجيب السطور، وهوني نحسبو.
 */

import { PIPELINE, isOverdue, prospectGroup, type ActivationItem, type ActivationKey } from '@/lib/prospects'

/** «مزوّدين بدلاء في الأصناف الأساسية»: صنف بأقلّ من زوز مزوّدين مفعّلين ناقص */
export const ALTERNATES = 2
/** ملفّ متوقّف: في «دعوة» ولّا «قيد المراجعة» وما تحرّكش من أسبوع */
export const STALLED_DAYS = 7
/** أهداف الخطّة (موش توقّعات): «500 مزوّد و50 معماري عندهم فضاء مفعّل» */
export const PLAN_GOALS = { suppliers: 500, architects: 50 } as const

export type ReportProspect = {
  id: string
  ref: string
  company_name: string
  trade: string | null
  status: string
  owner_id: string | null
  supplier_id: string | null
  governorate_code: string | null
  coverage: readonly string[]
  stage_changed_at: string
  next_step_on: string | null
  postponed_until: string | null
}

export type ReportLog = {
  prospect_id: string
  kind: string
  outcome: string | null
  stage_to: string | null
  note: string | null
  created_by: string | null
}

export type AgentLine = { contacts: number; reached: number; qualified: number; meetings: number; activated: number }

export type WeekReport = {
  contacts: number
  reached: number
  noAnswer: number
  visits: number
  qualified: number
  meetings: number
  activated: number
  refused: number
  agents: Map<string, AgentLine>
  /** المفعّلين في الكلّ (موش الأسبوع برك) مقابل أهداف الخطّة */
  active: { suppliers: number; architects: number; interior: number }
  /** وين وقفوا: قدّاش جهة في كلّ مرحلة توّا */
  stages: Record<string, number>
  /** حسابات مربوطة ما تفعّلتش: قدّاش واحد ناقصو كلّ شرط */
  blockers: Partial<Record<ActivationKey, number>>
  stalled: { ref: string; company_name: string; status: string; days: number; missing: ActivationKey[] }[]
  overdue: number
  refusals: { ref: string; company_name: string; reason: string | null }[]
  comingBack: { ref: string; company_name: string; on: string }[]
  /** الأصناف: مفعّلين وفي الطريق، الناقص الأوّل */
  coverage: { trade: string; active: number; inProgress: number }[]
}

const IN_PROGRESS = new Set(['contacted', 'meeting', 'agreed', 'invited', 'review'])

const daysSince = (iso: string, today: string): number =>
  Math.max(0, Math.floor((Date.parse(`${today}T12:00:00Z`) - Date.parse(iso)) / 86400000))

const addDays = (iso: string, days: number): string => {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** جهة تخصّ الولاية: ولايتها ولّا وحدة من مناطق تغطيتها */
export const inGovernorate = (p: Pick<ReportProspect, 'governorate_code' | 'coverage'>, code: string | null): boolean =>
  !code || p.governorate_code === code || p.coverage.includes(code)

export function weekReport(input: {
  prospects: readonly ReportProspect[]
  logs: readonly ReportLog[]
  /** شروط التفعيل لكلّ جهة مربوطة بحساب (بالـid متاع الجهة) */
  activation: ReadonlyMap<string, readonly ActivationItem[]>
  /** أصناف المزوّدين، بالترتيب */
  categories: readonly string[]
  today: string
}): WeekReport {
  const { prospects, logs, activation, categories, today } = input
  const byId = new Map(prospects.map((p) => [p.id, p]))
  const mine = logs.filter((l) => byId.has(l.prospect_id))

  const agents = new Map<string, AgentLine>()
  const agent = (id: string | null): AgentLine | null => {
    if (!id) return null
    if (!agents.has(id)) agents.set(id, { contacts: 0, reached: 0, qualified: 0, meetings: 0, activated: 0 })
    return agents.get(id)!
  }

  let contacts = 0
  let reached = 0
  let noAnswer = 0
  let visits = 0
  let qualified = 0
  let meetings = 0
  let activated = 0
  let refused = 0
  const refusals: WeekReport['refusals'] = []
  for (const l of mine) {
    const p = byId.get(l.prospect_id)!
    if (l.kind !== 'stage') {
      contacts++
      if (l.kind === 'visit') visits++
      if (l.outcome === 'reached') reached++
      if (l.outcome === 'no_answer') noAnswer++
      const a = agent(l.created_by)
      if (a) {
        a.contacts++
        if (l.outcome === 'reached') a.reached++
      }
      continue
    }
    if (l.stage_to === 'qualified') {
      qualified++
      const a = agent(l.created_by)
      if (a) a.qualified++
    }
    if (l.stage_to === 'meeting') {
      meetings++
      const a = agent(l.created_by)
      if (a) a.meetings++
    }
    if (l.stage_to === 'active') {
      activated++
      // «شركاء تفعّلوا من قائمته»: يتحسب للمسؤول على الجهة
      const a = agent(p.owner_id ?? l.created_by)
      if (a) a.activated++
    }
    if (l.stage_to === 'refused') {
      refused++
      refusals.push({ ref: p.ref, company_name: p.company_name, reason: l.note })
    }
  }

  const stages: Record<string, number> = {}
  for (const p of prospects) stages[p.status] = (stages[p.status] ?? 0) + 1

  const active = { suppliers: 0, architects: 0, interior: 0 }
  for (const p of prospects) {
    if (p.status !== 'active') continue
    if (p.trade === 'architecte') active.architects++
    else if (p.trade === 'architecteinterieur') active.interior++
    else if (prospectGroup(p.trade) === 'societes' && p.trade !== 'banque') active.suppliers++
  }

  const blockers: WeekReport['blockers'] = {}
  const stalled: WeekReport['stalled'] = []
  for (const p of prospects) {
    if (p.status === 'active' || p.status === 'refused') continue
    const items = p.supplier_id ? activation.get(p.id) : undefined
    const missing = (items ?? []).filter((i) => !i.ok).map((i) => i.key)
    for (const key of missing) blockers[key] = (blockers[key] ?? 0) + 1
    const days = daysSince(p.stage_changed_at, today)
    if ((p.status === 'invited' || p.status === 'review') && days >= STALLED_DAYS) stalled.push({ ref: p.ref, company_name: p.company_name, status: p.status, days, missing })
  }
  stalled.sort((a, b) => b.days - a.days)

  const inAWeek = addDays(today, 7)
  const comingBack = prospects
    .filter((p) => p.status === 'postponed' && p.postponed_until && p.postponed_until <= inAWeek)
    .map((p) => ({ ref: p.ref, company_name: p.company_name, on: p.postponed_until! }))
    .sort((a, b) => a.on.localeCompare(b.on))

  const coverage = categories
    .map((trade) => ({
      trade,
      active: prospects.filter((p) => p.trade === trade && p.status === 'active').length,
      inProgress: prospects.filter((p) => p.trade === trade && IN_PROGRESS.has(p.status)).length,
    }))
    .sort((a, b) => a.active - b.active || a.inProgress - b.inProgress)

  return {
    contacts,
    reached,
    noAnswer,
    visits,
    qualified,
    meetings,
    activated,
    refused,
    agents,
    active,
    stages,
    blockers,
    stalled,
    overdue: prospects.filter((p) => isOverdue(p, today)).length,
    refusals,
    comingBack,
    coverage,
  }
}

/** ترتيب المراحل في التقرير: المسار، ومن بعد النهايتين */
export const REPORT_STAGES = [...PIPELINE, 'postponed', 'refused'] as const

/** الأسبوع من الاثنين للأحد: [من، لـ) */
export const weekBounds = (monday: string): { from: string; to: string } => ({ from: monday, to: addDays(monday, 7) })
export const previousWeek = (monday: string): string => addDays(monday, -7)
export const nextWeek = (monday: string): string => addDays(monday, 7)
