import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * Speed (manager 09/12/2026, report #1 C4): the counter on «اختياراتي وحسابي» read the cart, then counted its pieces.
 * Now the count comes embedded in the cart's read: same cart (the one he touched last, else the newest he sent), same count.
 */
const LIB = readFileSync('lib/client-space.ts', 'utf8')
const FN = LIB.slice(LIB.indexOf('export const clientChoicesCount = cache('), LIB.indexOf('export const clientLastRating'))

describe('clientChoicesCount: one read', () => {
  it('the cart with its pieces counted, same choice of cart', () => {
    expect(FN).toContain(".from('client_projects').select('id, client_project_choices(count)').eq('citizen_id', citizenId).order('status').order('updated_at', { ascending: false }).limit(1).maybeSingle()")
    expect(FN).toContain('client_project_choices?.[0]?.count ?? 0')
    expect(FN).not.toContain(".from('client_project_choices')")
    expect(FN.match(/await /g)).toHaveLength(1)
  })
})
