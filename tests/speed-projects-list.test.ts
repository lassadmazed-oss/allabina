import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * Speed (manager 09/12/2026, report #4): the projects list read its files' facts in a second round (7 reads by
 * `in project_id`), then the last report of every running worksite one by one (N+1). Now the facts come with the list
 * itself, the same embed «توّا» uses (FILE_EMBED + fileEmbedFilters, tests/vitesse-touwa.test.ts).
 */
const read = (f: string) => readFileSync(f, 'utf8')
const QUERIES = read('components/admin/projects/queries.ts')
const PAGE = read('app/[locale]/admin/projets/page.tsx')

describe('projects list: the files’ facts come with the rows', () => {
  it('the list query embeds the file facts, with their conditions, and still counts its rows', () => {
    expect(QUERIES).toContain("lead:users!projects_technical_lead_id_fkey(full_name), ${FILE_EMBED}`")
    expect(QUERIES).toContain(".select(COLUMNS, { count: 'exact' })")
    expect(QUERIES).toContain("fileEmbedFilters(list).order('created_at', { ascending: false }).range(0, LIST_CAP - 1),")
    expect(QUERIES).toContain('export type ProjectListRow = ProjectCardRow & FileEmbed')
  })

  it('the steps are built from the embedded rows: no getFileFacts, no per-worksite read', () => {
    // Agent 1 (11/12/2026): the same rows, as soon as the list is here
    expect(PAGE).toContain('getFileStepsOf(rows.map(withContractPriced))')
    expect(PAGE).not.toMatch(/getFileSteps\(/)
    expect(PAGE).not.toContain('getFileFacts')
  })
})
