import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { TODOS, boardView, isNoEmail, type BoardFilter, type FlowRow } from '@/components/admin/areas/partners/board'
import { getDict } from '@/lib/i18n'

/**
 * Owner 10/12/2026 («make the email necessary»), the team's side: who has no e-mail yet, to call them and write it in
 * their file. The partners board gets a «Sans e-mail» tile, the clients list a chip.
 */
const read = (file: string) => readFileSync(file, 'utf8')
const row = (over: Partial<FlowRow>): FlowRow =>
  ({ prospect_id: null, prospect_ref: null, supplier_id: null, supplier_ref: null, company_name: 'Société', trade: 'quincaillerie', governorate_code: '11', prospect_status: null, supplier_status: null, requested_pack: null, offered_pack: null, offered_at: null, owner_id: null, next_step: null, next_step_on: null, last_contact_at: null, created_at: '2026-12-01T10:00:00Z', flow_n: 1, flow_step: 'candidate', flow_exit: null, waiting: null, visible: false, free: false, renewal_on: null, email_unconfirmed: false, coverage: null, source: null, ...over }) as FlowRow
const ALL: BoardFilter = { tab: 'candidate', todo: null, group: null, mine: null, q: '' }

describe('the partners board: «Sans e-mail»', () => {
  const rows = [
    row({ supplier_id: 'a', supplier_ref: 'FRN-0040', no_email: true }),
    row({ supplier_id: 'b', supplier_ref: 'FRN-0041', no_email: true, flow_step: 'live' }),
    row({ supplier_id: 'c', supplier_ref: 'FRN-0042', no_email: false }),
    // a CRM card without an account is not a person to block or call for this
    row({ prospect_id: 'p', prospect_ref: 'PRS-0001', no_email: true }),
    // out (refused): not on the list to call
    row({ supplier_id: 'd', supplier_ref: 'FRN-0043', no_email: true, flow_exit: 'refused' }),
  ]
  it('counts and lists the accounts still on the board without an e-mail, whatever their step', () => {
    expect(TODOS).toContain('noemail')
    const v = boardView(rows, { ...ALL, todo: 'noemail' }, '2026-12-10')
    expect(v.todo.noemail).toBe(2)
    expect(v.shown.map((r) => r.supplier_ref)).toEqual(['FRN-0040', 'FRN-0041'])
    expect(isNoEmail({ supplier_id: null, no_email: true, flow_exit: null })).toBe(false)
  })
  it('the tile, its words, and the data mark the accounts whose e-mail is empty', () => {
    const board = read('components/admin/areas/partners/PartnersBoard.tsx')
    expect(board).toContain("href={withParam(path, {}, 'todo', 'noemail')}")
    expect(read('components/admin/areas/partners/data.ts')).toContain("sb().from('suppliers').select('id').or('email.is.null,email.eq.')")
    expect(getDict('ar').v4adminAreas.board.todo.noemail).toBe('بلا إيميل')
    expect(getDict('fr').v4adminAreas.board.todo.noemail).toBe('Sans e-mail')
  })
})

describe('the clients list: a «Sans e-mail» chip', () => {
  it('filters on an empty e-mail and counts both, deleted clients left out', () => {
    const page = read('app/[locale]/admin/citoyens/page.tsx')
    expect(page).toContain("const noMail = sp.email === 'sans'")
    expect(page).toContain('if (noMail) query = query.or(NO_MAIL)')
    expect(page).toContain("sb().from('citizens').select('id', { count: 'exact', head: true }).is('deleted_at', null).or(NO_MAIL)")
    expect(page).toContain("withParam(base, { q: sp.q }, 'email', 'sans')")
  })
})
