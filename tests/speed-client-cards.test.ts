import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * Speed (manager 09/12/2026, report #1 C1): the client's project cards («مشروعي») read in 2 rounds, not 3. What the cards
 * need about each project comes with the projects: the file's facts (FILE_EMBED, as on the admin list), the lead, and the
 * last validated report with its lines and photo count. No per-project read is left.
 */
const SRC = readFileSync('components/espaces/client/projects.ts', 'utf8')
const FN = SRC.slice(SRC.indexOf('export async function getProjectCards('))

describe('project cards: the requests, then one round', () => {
  it('the projects come with the file facts, the lead and the last validated report', () => {
    expect(SRC).toContain('lead:users!projects_technical_lead_id_fkey(full_name, phone), seen:site_reports(id, report_date, site_report_entries(body), site_media(count)), ${FILE_EMBED}`')
    expect(FN).toContain('fileEmbedFilters(sb().from(\'projects\').select(PROJECT_COLUMNS).in(\'id\', pids))')
    // the client sees the last report the TEAM VALIDATED, never the others; its kept photos only
    expect(FN).toContain(".eq('seen.status', 'validated')")
    expect(FN).toContain(".order('report_date', { referencedTable: 'seen', ascending: false })")
    expect(FN).toContain(".limit(1, { referencedTable: 'seen' })")
    expect(FN).toContain(".order('created_at', { referencedTable: 'seen.site_report_entries' })")
    expect(FN).toContain(".is('seen.site_media.discarded_at', null)")
  })

  it('no per-project read and no third round', () => {
    expect(FN).not.toContain('projectLeadOf(')
    expect(FN).not.toContain('getFileSteps(')
    expect(FN).toContain('getFileStepsOf(projects.map((p) => withContractPriced(p)))')
    expect(FN).not.toMatch(/from\('site_reports'\)|from\('site_report_entries'\)|from\('site_media'\)/)
    // the requests; the projects with the rest; the steps' possible last trip beside the papers
    expect(FN.match(/await /g)).toHaveLength(3)
  })

  it('the lead as projectLeadOf: the «chef_projet» member (all projects, one read, SAME embed), else the technical lead', () => {
    expect(FN).toContain('    projectChiefsOf(pids),\n  ])')
    expect(FN).toContain('const lead = chief?.full_name ? chief : p.lead')
    const LIB = readFileSync('lib/client-space.ts', 'utf8')
    // one embed for one project and for many: a fix to it is made once (manager 09/12/2026)
    expect(LIB).toContain("const CHIEF = 'users!project_members_user_id_fkey(full_name, phone)'")
    expect(LIB).toContain(".from('project_members').select(CHIEF).eq('project_id', projectId).eq('site_role', 'chef_projet').limit(1)")
    expect(LIB).toContain(".from('project_members').select(`project_id, ${CHIEF}`).in('project_id', [...projectIds]).eq('site_role', 'chef_projet')")
    expect(LIB.match(/project_members_user_id_fkey\(full_name, phone\)'/g)).toHaveLength(1)
  })

  it('the news: its first line that says something, in the order written; its photos', () => {
    expect(FN).toContain("text: (r.site_report_entries ?? []).map((e) => e.body?.trim()).find((b): b is string => !!b) ?? null, photos: r.site_media?.[0]?.count ?? 0")
  })
})
