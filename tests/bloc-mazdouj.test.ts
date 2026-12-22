import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

// Saif 22/12/2026, on the simulator card «البناء بالبلوك»: «here add مزدوج 20*15» → a double block wall, 20 outside + 15 inside,
// written like the brick's «(12+8)». The block count per m² stays an admin setting (his choice).
describe('the block wall is a double wall (20+15)', () => {
  it('Arabic names the double wall and its two blocks', () => {
    expect(ar.hasiba.wallsOpts.blocs.name).toBe('بلوك إسمنتي مضغوط مزدوج (\u206620+15\u2069)')
    expect(ar.hasiba.wallsOpts.blocs.hint).toContain('بلوك 20 برّا')
    expect(ar.hasiba.wallsOpts.blocs.hint).toContain('بلوك 15 داخل')
  })

  it('«20+15» and «12+8» are isolated left-to-right, or the Arabic line shows them flipped («15+20»)', () => {
    // after Arabic letters the digits are «Arabic numbers» for the browser, and a «+» between them does not join them
    expect(ar.hasiba.wallsOpts.blocs.name).toContain('\u206620+15\u2069')
    expect(ar.hasiba.wallsOpts.briques.name).toContain('\u206612+8\u2069')
  })

  it('French says the same', () => {
    expect(fr.hasiba.wallsOpts.blocs.name).toContain('(20+15)')
    expect(fr.hasiba.wallsOpts.blocs.hint).toContain('20')
    expect(fr.hasiba.wallsOpts.blocs.hint).toContain('15')
  })
})
