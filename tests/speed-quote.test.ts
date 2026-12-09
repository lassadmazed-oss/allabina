import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * Speed (manager 09/12/2026, report #7): loadVersion (the quote page, its offer, print and the project file's quote tab)
 * read the lines' materials in a round of its own, by the lines' ids. Now they come with the lines, by the version
 * (estimate_items!inner), same columns and order; the join is dropped from each row before it leaves.
 */
const LIB = readFileSync('lib/estimates.ts', 'utf8')
const LOAD = LIB.slice(LIB.indexOf('export async function loadVersion('), LIB.indexOf('const items: ItemRow[] = rawItems.map('))

describe('loadVersion: the version, then one round', () => {
  it('the materials are in the same Promise.all as the lines', () => {
    expect(LOAD).toContain('const [{ data: projectData }, { data: itemData }, lots, { data: siblingData }, { data: materialData }] = await Promise.all([')
    expect(LOAD).toContain("materials(ref, name_ar, name_fr), estimate_items!inner(version_id)')\n      .eq('estimate_items.version_id', versionId)\n      .order('sort')\n      .order('created_at'),")
    expect(LOAD).not.toContain(".in('item_id', ids)")
    expect(LOAD.match(/await /g)).toHaveLength(2)
  })

  it('the join does not travel with the rows', () => {
    expect(LOAD).toContain('.map(({ estimate_items: _join, ...m }) => ({')
  })
})
