import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { HOUSES, OWN_STEPS, houseById } from '@/lib/maison-eco/houses'

// Saif 18/12/2026: «الديار الكل تخدم لهم نفس البروسيدير اللي خدمناهم ل100 مترو»: every house gets its own build steps,
// the same plot and camera as its front picture, from the trenches to its structure. Djerba first, the others by batches.
describe('maison-eco: each house its own build steps (18/12)', () => {
  it('Djerba shows its own 13 steps, in order, every picture in three widths', () => {
    const h = houseById('djerba-350')!
    expect(OWN_STEPS.has('djerba-350')).toBe(true)
    expect(h.steps.map((s) => s.stage)).toEqual([
      'fouille',
      'semelle',
      'soubassement',
      'dallage',
      'bloc',
      'dalle',
      'reseaux',
      'r1-etage',
      'r1-escalier',
      'r1-gros-oeuvre',
      'r1-enduit',
      'piscine-coque',
      'enduit-int',
    ])
    for (const s of h.steps) {
      expect(s.img.src, s.stage).toBe(`/maison-eco/terrains/djerba-350/stages/${s.stage}-960.webp`)
      for (const w of ['', '-960', '-480']) expect(existsSync(`public/maison-eco/terrains/djerba-350/stages/${s.stage}${w}.webp`), `${s.stage}${w}`).toBe(true)
    }
  })

  it('a house with its own steps shows only its own; the others keep the shared ones until theirs are made', () => {
    for (const h of HOUSES) {
      if (h.id === '100-medina') continue
      const own = h.steps.filter((s) => s.img.src.startsWith(`/maison-eco/terrains/${h.id}/stages/`)).length
      expect(own, h.id).toBe(OWN_STEPS.has(h.id) ? h.steps.length : 0)
      if (OWN_STEPS.has(h.id)) for (const s of h.steps) for (const w of ['', '-960', '-480']) expect(existsSync(`public/maison-eco/terrains/${h.id}/stages/${s.stage}${w}.webp`), `${h.id} ${s.stage}${w}`).toBe(true)
    }
  })
})
