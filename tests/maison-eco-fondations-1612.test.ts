import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { TEXTS } from '@/components/maison-eco/ui/texts'
import { CORE_PARTS, DELIVERED, STAGES, SYSTEM_PARTS, stagesOf } from '@/lib/maison-eco/images'

const read = (p: string) => readFileSync(p, 'utf8')

// Saif 16/12/2026: «نحفروا وين باش نحطوا السمير… كيفاش نطلعوا 60 سنتيم اللي فوق الارض… كيفاش نصبوا الميدة، ومن بعد كيفاش
// نبنيو الحيوط»; «كيفاش نعديو البري انستالاسيون في البلوك»; «السقف تخليه مش مكحل… السقف بالجبس ماهوش داخل في السوم»;
// «باش يعرف هو المرحلة اللي مش يوصل لها».
describe('/maison-eco: the foundations, the pre-installations in the block, the delivered state', () => {
  it('the foundations come first, in his order, before the block walls', () => {
    expect([...STAGES]).toEqual(['maquette', 'fouille', 'semelle', 'soubassement', 'dallage', 'bloc', 'dalle', 'reseaux', 'enduit-ext', 'enduit-int', 'acrotere'])
    expect(stagesOf('medina', 1)?.map((s) => s.stage)).toEqual([...STAGES])
    for (const st of STAGES) for (const w of ['', '-960', '-480']) expect(existsSync(`public/maison-eco/stages/medina-1/${st}${w}.webp`), `${st}${w}`).toBe(true)
  })

  it('every new step has its tab name and its caption in both languages; 60 cm above the ground', () => {
    for (const l of ['ar', 'fr'] as const)
      for (const st of ['fouille', 'semelle', 'soubassement', 'dallage'] as const) {
        expect(TEXTS[l].view[st].length).toBeGreaterThan(2)
        expect(TEXTS[l].stageCap[st].length).toBeGreaterThan(20)
      }
    expect(TEXTS.ar.stageCap.soubassement).toContain('60 صم فوق الأرض')
    expect(TEXTS.fr.stageCap.soubassement).toContain('60 cm au-dessus du sol')
    expect(TEXTS.ar.view.dallage).toBe('الميدة')
    expect(TEXTS.ar.stageCap.reseaux).toContain('في وسط البلوك')
  })

  it('electricity and water through the blocks, in the construction section', () => {
    expect(SYSTEM_PARTS.slice(-2)).toEqual(['elec', 'plomberie'])
    expect(TEXTS.ar.sysParts.elec.line).toContain('في وسط الثقب متاع البلوك')
    expect(TEXTS.fr.sysParts.elec.line).toContain('alvéoles des blocs')
    expect(TEXTS.ar.sysParts.plomberie.name).toBe('الماء والتصريف')
    // the home keeps its four round pictures: its line names only the structure
    expect([...CORE_PARTS]).toEqual(['bloc', 'poteau', 'poutrelle', 'entrevous'])
    expect(read('components/ds/home/HomeMaisonEco.tsx')).toContain('{CORE_PARTS.map((k) => (')
    for (const k of SYSTEM_PARTS) for (const w of ['', '-960', '-480']) expect(existsSync(`public/maison-eco/systeme/${k}${w}.webp`), `${k}${w}`).toBe(true)
  })

  it('the delivered state: walls rendered, the plaster ceiling said NOT in the price', () => {
    expect(DELIVERED.src).toBe('/maison-eco/stages/medina-1/enduit-int-960.webp')
    expect(TEXTS.ar.deliveredLine).toContain('موش داخل في السوم')
    expect(TEXTS.ar.ceilingNote).toContain('موش داخل في السوم')
    expect(TEXTS.fr.ceilingNote).toContain('pas compris')
    expect(TEXTS.ar.stageCap['enduit-int']).toContain('السقف يتعمل بالجبس')
    const page = read('app/[locale]/maison-eco/page.tsx')
    expect(page).toContain('<li className="mx-sys-card mx-sys-wide"')
    expect(page).toContain('{me.deliveredTitle}')
    expect(page).toContain('<li className="mx-incl-no">')
    expect(page).toContain('{me.ceilingNote}')
    // the ceiling line sits inside the «what's included» list, after the included lines
    expect(page.indexOf('{me.ceilingNote}')).toBeGreaterThan(page.indexOf('{includedFor(1).map((it) => ('))
    expect(page.indexOf('{me.ceilingNote}')).toBeLessThan(page.indexOf('<div className="mx-finish">'))
  })
})
