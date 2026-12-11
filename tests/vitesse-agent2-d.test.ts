import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * Admin speed, agent 2, fourth batch (11/12/2026, owner: «no slowness noticed… no behaviour change»): the two heaviest
 * pages in the partners office send less to the browser, with the same page.
 */

const read = (p: string) => readFileSync(p, 'utf8')

describe('«عرض الباكات»: the pitch gets only the texts it reads, not the whole dictionary', () => {
  it('the page sends the three slices, typed (any other key is a type error)', () => {
    const page = read('app/[locale]/admin/prospection/presentation/page.tsx')
    expect(page).toContain('t={{ admin3: { commercial: c }, partners: t.partners, subs: t.subs }}')
    expect(page).not.toContain('t={t}')
    const pitch = read('components/CommercialPitch.tsx')
    expect(pitch).toContain("export type PitchDict = DeckDict & { partners: Dict['partners']; subs: Dict['subs'] }")
    expect(pitch).toContain('  t: PitchDict\n}) {')
    expect(pitch).toContain('function packBenefitsList(pack: Pack, audience: PackAudience, t: PitchDict, locale: Locale): string[] {')
    const deck = read('components/CommercialDeck.tsx')
    expect(deck).toContain("export type DeckDict = { admin3: { commercial: Dict['admin3']['commercial'] } }")
    expect(deck).toContain('  t: DeckDict\n}) {')
    expect(deck).not.toMatch(/\bt: Dict\b/)
  })
})

describe('«مكتبة البنود»: the price fields carry the short class, with the same look', () => {
  const page = read('app/[locale]/admin/postes/page.tsx')

  it('a plain field: «ui-input» (the old «w-24» never applied: w-full won)', () => {
    expect(page).toContain("const cell = 'ui-input'")
    expect(page).not.toContain("'ui-input w-24'")
  })

  it('an approved price keeps its old string — beside the short class its gold border would start to show', () => {
    expect(page).toContain('const setCell = `${inputCls} w-24 border-gold-light font-semibold`')
    expect(page).toContain('className={r.labor_rate !== null ? setCell : cell}')
    expect(page).toContain('className={r.supply_rate !== null ? setCell : cell}')
  })
})
