import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * Speed (manager 09/12/2026, report #6): the worksite page and the task page waited for the access check before starting
 * any read. Now the reads that don't depend on it start beside it. The manager's rule, pinned here: starting reads early
 * is fine, using them early is not — nothing read early is awaited, returned or rendered before the check has passed.
 */
const read = (f: string) => readFileSync(f, 'utf8')
const SITE = read('app/[locale]/admin/chantiers/[id]/page.tsx')
const TASK = read('app/[locale]/admin/chantiers/[id]/taches/[task]/page.tsx')
const QUERIES = read('lib/site-day-queries.ts')

const between = (s: string, a: string, b: string) => s.slice(s.indexOf(a), s.indexOf(b))

describe('worksite page: reads start with the access check, are used only after it', () => {
  it('the early reads start after the id check and before the access check', () => {
    const early = SITE.indexOf('const early = Promise.all([projectRead, getPhases(), getPhaseRows(id), getMembers(id), getTasks(id), reportsRead, lastApprovedReport(id), getHandover(id)])')
    expect(early).toBeGreaterThan(SITE.indexOf('if (!isUuid(id)) notFound()'))
    expect(early).toBeLessThan(SITE.indexOf('const [access, mission] = await Promise.all([getSiteAccess(session, id), getStoryMission(session.userId, id)])'))
    expect(SITE).toContain('early.catch(() => undefined)')
  })

  it('nothing read early is awaited before the check: the only wait in between is the check itself', () => {
    const gap = between(SITE, 'const projectRead = getSiteProject(id)', 'if (!access) {')
    expect(gap.match(/await /g)).toHaveLength(1)
    expect(gap).toContain('await Promise.all([getSiteAccess(session, id), getStoryMission(session.userId, id)])')
  })

  it('without access: notFound, or — with a story mission only — the project’s name and ref, as before', () => {
    const denied = between(SITE, 'if (!access) {', 'const canStory = ')
    expect(denied.indexOf('if (!mission) notFound()')).toBeLessThan(denied.indexOf('const assigned = await projectRead'))
    expect(denied).toContain('project={{ name: assigned.name, ref: assigned.ref }}')
    expect(denied).not.toMatch(/await early|reportsRead/)
  })

  it('with access: the early reads join the access-dependent ones in one Promise.all', () => {
    const at = SITE.indexOf('const [[project, phases, phaseRows, members, tasks, reports, approved, handover], costs, needs, floats, transports, orders, arrivals, units, myRequests] = await Promise.all([\n    early,')
    expect(at).toBeGreaterThan(SITE.indexOf('const canStory = '))
    expect(SITE.match(/getSiteProject\(id\)/g)).toHaveLength(1)
  })
})

describe('task page: the same rule', () => {
  it('reads start before the check, are awaited after it; the team only for whoever assigns tasks', () => {
    const early = TASK.indexOf('const early = Promise.all([getSiteProject(id), getTask(id, taskId), getPhases(), getMembers(id)])')
    expect(early).toBeGreaterThan(TASK.indexOf('if (!isUuid(id) || !isUuid(taskId)) notFound()'))
    expect(early).toBeLessThan(TASK.indexOf('const access = await getSiteAccess(session, id)'))
    expect(TASK.indexOf('const [project, task, phases, team] = await early')).toBeGreaterThan(TASK.indexOf('if (!access) notFound()'))
    expect(TASK).toContain('const members = access.tasks ? team : []')
    expect(TASK).toContain('early.catch(() => undefined)')
  })
})

describe('getFloats: the cost lines with their report’s status in one request', () => {
  it('site_reports!inner by project, no second round by report ids', () => {
    const floats = between(QUERIES, 'export async function getFloats(', 'export async function getStatementSites(')
    expect(floats).toContain(".from('site_report_costs').select('report_id, quantity, unit_amount, created_by, worker_id, site_reports!inner(status)').eq('site_reports.project_id', projectId)")
    expect(floats).not.toContain(".in('report_id', ids)")
    expect(floats.match(/await /g)).toHaveLength(1)
    // a draft report's lines are still «pending», the others spent (same rule as before)
    expect(floats).toContain("mine.filter((c) => statusOf.get(c.report_id) === 'draft').map(amount)")
  })
})

describe('a saved fold opens again on both pages (manager 09/12/2026, KeepFold roll-out)', () => {
  it('under the page’s message, once', () => {
    for (const [name, src] of [['worksite', SITE], ['task', TASK]] as const) {
      expect(src, name).toContain("import KeepFold from '@/components/admin/kit/KeepFold'")
      expect(src, name).toContain('      <Notice ok={sp.ok} err={sp.err} t={t} />\n      <KeepFold />\n')
      expect(src.match(/<KeepFold \/>/g)?.length, name).toBe(1)
    }
  })
})
