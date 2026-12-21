import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { TEXTS } from '@/components/maison-eco/ui/texts'
import { STYLE_LABELS, shownDesigns } from '@/lib/maison-eco/catalog'
import { EXTRA_VIEWS, exteriorOf, viewsOf } from '@/lib/maison-eco/images'

const DESIGNS = shownDesigns()

const read = (p: string) => readFileSync(p, 'utf8')

// Saif 16/12/2026: «زيد زينها من برا… بالبلار وبالالومنيوم وبالعود… جردة مزيانة موديرن بالغازون… في وسط منطقة سكنية…
// 2 ولا 3 تصاور من برا… مش ستيل عربي… على الاوروبيان ولا على امريكا»; he chose the dusk view (v4) as the main one.
describe('/maison-eco: «باب البحر» as a modern villa', () => {
  it('the main façade + three more views, each in three widths', () => {
    expect(exteriorOf('medina', 1).src).toBe('/maison-eco/ext/medina-960.webp')
    expect([...EXTRA_VIEWS]).toEqual(['jour', 'cote', 'jardin'])
    expect(viewsOf('medina', 1).map((x) => x.img.src)).toEqual(EXTRA_VIEWS.map((v) => `/maison-eco/ext/medina-${v}-960.webp`))
    expect(viewsOf('cube', 1)).toEqual([])
    for (const v of ['', ...EXTRA_VIEWS.map((x) => `-${x}`)]) for (const w of ['', '-960', '-480']) expect(existsSync(`public/maison-eco/ext/medina${v}${w}.webp`), `${v}${w}`).toBe(true)
  })

  it('in the popup: after the façade, before the rooms, captioned «after finishing» (not «ideas»)', () => {
    const ui = read('components/maison-eco/ui/MaisonEco.tsx')
    // 17/12/2026: the house's steps, then its outside pictures (façade first), then its rooms
    expect(ui).toContain("...h.outside.map(({ v, img }): Slide => ({ v, img, out: true })),")
    expect(ui).toContain('now.out ? t.afterFinish : t.ideas')
    for (const l of ['ar', 'fr'] as const) for (const v of EXTRA_VIEWS) expect(TEXTS[l].view[v].length).toBeGreaterThan(2)
  })

  it('its words: modern, glass, aluminium and wood; no more white-and-blue', () => {
    expect(STYLE_LABELS.medina).toEqual({ ar: 'عصرية', fr: 'Moderne' })
    expect(TEXTS.ar.styles.medina).toBe('عصرية')
    const bab = DESIGNS.find((d) => d.id === '100-medina')
    expect(bab).toBeTruthy()
    const all = JSON.stringify(bab)
    expect(all).toContain('بلّار وألمنيوم وعود')
    for (const old of ['أبيض وأزرق', 'شبابك زرق', 'Volets bleus', 'Blanc et bleu']) expect(all).not.toContain(old)
  })
})
