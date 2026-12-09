import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * Speed (manager 09/12/2026, report #1 C3): the papers count (the client layout's red count, the cards' badge) read his
 * requests again. It now takes them from getClientRequests — same rows: his own (citizen_id), not deleted — a React cache
 * the layout already reads on every client page.
 */
const DOCS = readFileSync('components/espaces/client/documents.ts', 'utf8')
const FN = DOCS.slice(DOCS.indexOf('export async function missingDocuments('), DOCS.indexOf('export const totalOf'))
const LIB = readFileSync('lib/client-space.ts', 'utf8')

describe('missingDocuments: his requests from the request cache', () => {
  it('no read of its own; the same open filter and the same asks', () => {
    expect(FN).toContain('const open = (await getClientRequests(citizenId)).filter((r) => citizenCanUpload(r.status))')
    expect(FN).not.toContain(".from('housing_requests')")
    expect(FN).toContain(".from('document_asks').select('request_id').in('request_id', open.map((r) => r.id)).in('status', ['open', 'refused'])")
  })

  it('getClientRequests is the same scope: a React cache of his own requests, not deleted', () => {
    const get = LIB.slice(LIB.indexOf('export const getClientRequests = cache('))
    expect(get).toContain(".eq('citizen_id', citizenId)\n    .is('deleted_at', null)")
  })
})
