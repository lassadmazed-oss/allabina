import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * Speed of «توّا» (/admin), 09/12/2026 (owner: "the admin is so so slow"; manager: 65 database calls in 7 rounds, one
 * after the other, even on a click inside the admin). Measured on the local database for the director: 58 calls in
 * 6 rounds after sign-in → 49 calls in 2 rounds. Same lines on the screen (checked old against new for every staff
 * account: the list, the worksite list with its bars, the files' next steps, the workers' ledgers).
 *
 * 1) The projects come with their files' facts in one request (FILE_EMBED): no second round by `in project_id`, no third
 *    for each running site's last report. One round more only when a quote waits for its prices (estimate_unconfirmed_lines).
 * 2) The worksite list: for whoever sees every site, the team, the projects and their numbers in one round (was three).
 * 3) A worker's ledger: the report lines with their reports in one request (was the reports, then their lines).
 * 4) The page: Saturday's pay and the folded numbers start with the list, not after it.
 */
const read = (f: string) => readFileSync(f, 'utf8')

describe('«توّا»: two rounds of reads, not six', () => {
  it('the projects and their files in one request', () => {
    const q = read('lib/today-queue.ts')
    expect(q).toContain('.select(`id, ref, name, status, created_at, contract_signed_on, contract_amount, ${FILE_EMBED}`)')
    expect(q).toContain('await fileEmbedFilters(')
    const f = read('lib/project-file-queries.ts')
    // the same tables and conditions as getFileFacts, the last report limited to one per project
    for (const part of ['requests:housing_requests(created_at)', 'metres(id, status, created_at, validated_at)', 'installments:project_installments(project_id)', 'waiting:site_reports(', 'last:site_reports(', 'reception:project_phase_progress(actual_date)', 'client_offers(version_id, status, sent_at, responded_at)'])
      expect(f, part).toContain(part)
    expect(f).toContain(".eq('waiting.status', 'submitted')")
    expect(f).toContain(".eq('reception.phase_code', 'reception')")
    expect(f).toContain(".limit(1, { referencedTable: 'last' })")
    // one assembly for both ways in: the project page's getFileFacts and the list's getFileStepsOf
    expect(f.match(/factsOf\(projects, \{/g)).toHaveLength(2)
    expect(f).toContain('lastReports: new Map(projects.map((p) => [p.id, p.last ?? []])),')
  })

  it('the worksite list: everything in one round for whoever sees every site', () => {
    const s = read('lib/site-queries.ts')
    expect(s).toContain(';[team, reads] = await Promise.all([teamRead, read(null)])')
    // the others: their team first (it says which sites), then the rest together
    expect(s).toContain('reads = await read(ids)')
  })

  it("a worker's ledger: the lines with their reports, one request", () => {
    const d = read('lib/site-day-queries.ts')
    expect(d).toContain(".select('id, report_id, worker_id, quantity, unit_amount, amount, site_reports!inner(report_date, status)')")
    expect(d).toContain(".eq('site_reports.project_id', projectId)")
    expect(d).not.toContain("costs.in('report_id'")
  })

  it('the page: the pay line and the numbers start with the list', () => {
    const p = read('app/[locale]/admin/page.tsx')
    expect(p.indexOf('const payRead = ')).toBeLessThan(p.indexOf('const [board, follow] = await Promise.all('))
    expect(p.indexOf('const numbersRead = ')).toBeLessThan(p.indexOf('const [board, follow] = await Promise.all('))
    expect(p).toContain('const pay = await payRead')
    expect(p).toContain('const n = await numbersRead')
  })
})
