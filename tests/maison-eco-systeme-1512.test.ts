import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { TEXTS } from '@/components/maison-eco/ui/texts'
import { SYSTEM_PARTS, systemOf } from '@/lib/maison-eco/images'

const read = (p: string) => readFileSync(p, 'utf8')

// Saif 15/12/2026: «this offer is built with blocks, poteaux, poutrelles and entrevous: value them too and keep them present»
describe('/maison-eco: «بآش نبنيوها؟», the construction system', () => {
  it('the parts in build order, each with its close-up in three widths (+ the pre-installations, Saif 16/12)', () => {
    expect([...SYSTEM_PARTS]).toEqual(['bloc', 'poteau', 'poutrelle', 'entrevous', 'elec', 'plomberie'])
    for (const k of SYSTEM_PARTS) {
      expect(systemOf(k).src).toBe(`/maison-eco/systeme/${k}-960.webp`)
      for (const w of ['', '-960', '-480']) expect(existsSync(`public/maison-eco/systeme/${k}${w}.webp`), `${k}${w}`).toBe(true)
    }
  })

  it('his own words in both languages; the block size reads left to right, never flipped', () => {
    expect(TEXTS.ar.sysParts.bloc).toEqual({ name: 'البلوك الكرو', size: '20×20×50', line: 'الساس والحيوط الحاملة متاع 25 صم.' })
    expect(TEXTS.ar.sysParts.poteau.line).toContain('كلّ زوز متر')
    expect(TEXTS.ar.sysParts.poutrelle.name).toBe('البوترال')
    expect(TEXTS.ar.sysParts.entrevous.name).toBe('الأونتروفو')
    expect(TEXTS.fr.sysParts.poteau.line).toContain('tous les deux mètres')
    for (const l of ['ar', 'fr'] as const) for (const k of SYSTEM_PARTS) expect(TEXTS[l].sysParts[k].line.length).toBeGreaterThan(10)
    const page = read('app/[locale]/maison-eco/page.tsx')
    expect(page).toContain('{part.size && <bdi dir="ltr">{part.size}</bdi>}')
  })

  it('the section sits right under the top of the page, before the house; the home links to it', () => {
    const page = read('app/[locale]/maison-eco/page.tsx')
    const sys = page.indexOf('<section className="mx-bloc" id="mx-sys"')
    expect(sys).toBeGreaterThan(page.indexOf('<section className="md-hero"'))
    expect(sys).toBeLessThan(page.indexOf('<MaisonEco locale={locale} rates={rates}'))
    const home = read('components/ds/home/HomeMaisonEco.tsx')
    expect(home).toContain('<a className="hme-sys" href={`${page}#mx-sys`}')
    expect(home).toContain('{t.sysChip}')
  })

  it('no text under 14px in the new styles', () => {
    for (const f of ['components/maison-eco/ui/maison-eco.css', 'styles/v4/home-maison-eco.css']) {
      const css = read(f)
      const part = css.slice(css.indexOf(f.includes('home') ? '/* the construction system in one line' : '/* ---------- «بآش نبنيوها؟»'))
      for (const m of part.matchAll(/font-size:\s*(\d+)px/g)) expect(Number(m[1]), f).toBeGreaterThanOrEqual(14)
    }
  })
})
