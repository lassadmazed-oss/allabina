import 'server-only'
import { OPEN_PROJECT_STATUSES } from '@/lib/estimate-rules'
import { countByStage } from '@/lib/pipeline-queries'
import { weekEndOf, weekStartOf } from '@/lib/sites'
import { sb } from '@/lib/supabase'

/**
 * Reads for "Today" (V4, agent 3). New reads live here, not in the shared lib/*-queries.ts (TRACKS.md).
 */

export type SaturdayPay = {
  /** the Saturday that closes this week */
  saturday: string
  /** workers with at least one line this week */
  workers: number
  /** sites with workers this week */
  sites: number
  /** earned this week, validated days only (what counts in the money) */
  earned: number
  /** paid this week already (advances, chief's pay, office settlement) */
  paid: number
  /** days written this week but still waiting for the report's validation: shown, not counted */
  pending: number
}

/** money in millimes, to add without float drift */
const mil = (v: unknown): number => Math.round(Number(v) * 1000)

/**
 * "Saturday's pay" (owner, 30/11/2026: the workers are paid at the end of the week): this week, all sites together.
 * Two reads bounded by the week: the workers' lines of this week's reports, and this week's payments. The exact balance per
 * worker (with earlier weeks) stays on each site's pay screen (`chantiers/[id]/khlas`).
 */
export async function getSaturdayPay(today: string): Promise<SaturdayPay> {
  const saturday = weekEndOf(today)
  const start = weekStartOf(saturday)
  const [{ data: costData }, { data: payData }] = await Promise.all([
    sb()
      .from('site_report_costs')
      .select('worker_id, amount, site_reports!inner(project_id, status, report_date)')
      .not('worker_id', 'is', null)
      .gte('site_reports.report_date', start)
      .lte('site_reports.report_date', saturday)
      .limit(10000),
    sb().from('site_worker_payments').select('amount').eq('week_end', saturday).is('cancelled_at', null).limit(5000),
  ])
  type Cost = { worker_id: string; amount: number | string; site_reports: { project_id: string; status: string } | { project_id: string; status: string }[] | null }
  const workers = new Set<string>()
  const sites = new Set<string>()
  let earned = 0
  let pending = 0
  for (const c of (costData ?? []) as unknown as Cost[]) {
    const r = Array.isArray(c.site_reports) ? c.site_reports[0] : c.site_reports
    if (!r) continue
    workers.add(c.worker_id)
    sites.add(r.project_id)
    if (r.status === 'validated') earned += mil(c.amount)
    else pending += mil(c.amount)
  }
  const paid = ((payData ?? []) as { amount: number | string }[]).reduce((s, p) => s + mil(p.amount), 0)
  return { saturday, workers: workers.size, sites: sites.size, earned: earned / 1000, paid: paid / 1000, pending: pending / 1000 }
}

/** the numbers that were on the old dashboard (kept, folded at the bottom of Today) */
export type TodayNumbers = { materials: number; categories: number; suppliers: number; projects: number | null; requests: number | null; stages: Awaited<ReturnType<typeof countByStage>> | null }

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- PostgREST filter builder without generated types
type Filter = any
const count = async (table: string, filter: (q: Filter) => Filter): Promise<number> => {
  const { count: n } = await filter(sb().from(table).select('id', { count: 'exact', head: true }))
  return n ?? 0
}

export async function getTodayNumbers(has: (p: string) => boolean): Promise<TodayNumbers> {
  const [materials, categories, suppliers, projects, requests, stages] = await Promise.all([
    count('materials', (q) => q.eq('status', 'validated')),
    count('material_categories', (q) => q.eq('is_active', true)),
    count('suppliers', (q) => q.eq('status', 'active')),
    has('projects.read') ? count('projects', (q) => q.in('status', [...OPEN_PROJECT_STATUSES])) : Promise.resolve(null),
    has('citizens.read') ? count('housing_requests', (q) => q.not('status', 'in', '(refused,completed)')) : Promise.resolve(null),
    has('citizens.read') ? countByStage() : Promise.resolve(null),
  ])
  return { materials, categories, suppliers, projects, requests, stages }
}
