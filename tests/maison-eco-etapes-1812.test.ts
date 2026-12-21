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

  it('batch A (the four home-page houses) shows its own steps: 10, 12, 13 and 13', () => {
    const want: Record<string, number> = { 'bab-souika-80': 10, 'dougga-160': 12, 'tabarka-220': 13, 'ksar-el-ouard-900': 13 }
    for (const [id, n] of Object.entries(want)) {
      const h = houseById(id)!
      expect(OWN_STEPS.has(id), id).toBe(true)
      expect(h.steps.length, id).toBe(n)
      for (const s of h.steps) expect(s.img.src, `${id} ${s.stage}`).toBe(`/maison-eco/terrains/${id}/stages/${s.stage}-960.webp`)
    }
  })

  it('batch B shows its own steps: 10, 13, 13, 10 and 10', () => {
    const want: Record<string, number> = { 'bab-el-khadra-60': 10, 'kelibia-260': 13, 'kerkennah-450': 13, 'utique-270': 10, 'mactaris-240': 10 }
    for (const [id, n] of Object.entries(want)) {
      const h = houseById(id)!
      expect(OWN_STEPS.has(id), id).toBe(true)
      expect(h.steps.length, id).toBe(n)
      for (const s of h.steps) expect(s.img.src, `${id} ${s.stage}`).toBe(`/maison-eco/terrains/${id}/stages/${s.stage}-960.webp`)
    }
  })

  it('batches C and D (the last eight, Saif 21/12 «سجل وانشر») show their own steps, the pool seen from the garden', () => {
    const want: Record<string, number> = {
      'bab-saadoun-70': 10,
      'bab-menara-120': 10,
      'sbeitla-140': 12,
      'bulla-regia-200': 12,
      'hammamet-150': 10,
      'mahdia-180': 11,
      'bizerte-230': 12,
      'ksar-kheireddine-600': 13,
    }
    for (const [id, n] of Object.entries(want)) {
      const h = houseById(id)!
      expect(OWN_STEPS.has(id), id).toBe(true)
      expect(h.steps.length, id).toBe(n)
      for (const s of h.steps) expect(s.img.src, `${id} ${s.stage}`).toBe(`/maison-eco/terrains/${id}/stages/${s.stage}-960.webp`)
    }
    expect(houseById('mahdia-180')!.steps.some((s) => s.stage === 'piscine-coque')).toBe(true)
    expect(houseById('ksar-kheireddine-600')!.steps.some((s) => s.stage === 'piscine-coque')).toBe(true)
  })

  it('every house now has its own steps (no house left on the shared ones)', () => {
    for (const h of HOUSES) if (h.id !== '100-medina') expect(OWN_STEPS.has(h.id), h.id).toBe(true)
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
