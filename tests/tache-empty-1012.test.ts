import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { EQUIPE } from '@/lib/i18n/esp-equipe'

/**
 * «مهامي» (/tache) empty states (manager 10/12/2026: one screen at 1366 + 375, AR + FR, a real photo or a 3D icon only):
 * a page with nothing yet says what is missing and who fills it, under a 3D icon of the design set, in place of its box;
 * a box with nothing yet keeps its name and says it on one quiet row with a small 3D icon.
 */
const read = (p: string) => readFileSync(p, 'utf8')
const PARTS = read('components/tache/Parts.tsx')
const page = (p: string) => read(`app/[locale]/tache/${p ? `${p}/` : ''}page.tsx`)
const PAGES = ['', 'photo', 'histoires', 'commercial', 'khlas', 'besoins', 'rapport', 'achats', 'devis']

describe('the piece', () => {
  it('a 3D icon of the set (typed names), what is missing, the line under it; small: one row in its box', () => {
    expect(PARTS).toContain("import { Ai, type AiName } from '@/components/espaces/Ai'")
    expect(PARTS).toContain('export function TaskEmpty({ icon, title, text, id, small, className = \'\' }: { icon: AiName;')
    expect(PARTS).toContain('<Ai name={icon} size={28} />')
    expect(PARTS).toContain('rounded-[12px] bg-ground px-3 py-1.5 text-sm leading-5 text-ink-soft')
    expect(PARTS).toContain('<Ai name={icon} size={72} />')
    expect(PARTS).toContain('<h2 className="display mt-2 text-base font-bold text-ink sm:text-lg">{title}</h2>')
    expect(PARTS).toContain('export const NoSite = ({ w }: { w: EquipeDict }) => <TaskEmpty id="tache-no-site" icon="site-mini" title={w.site.none} text={w.site.noneText} />')
  })
})

describe('the nine pages', () => {
  it('none keeps the old dashed words-only box, nor a muted words-only empty line', () => {
    for (const p of PAGES) {
      const src = page(p)
      expect(src, p).not.toMatch(/<Empty[ >]/)
      expect(src, p).not.toMatch(/import \{[^}]*\bEmpty\b[^}]*\} from '@\/components\/ui'/)
      // an empty-state key («…None», «none…», «no…») or a bare dash; a hint line under a form stays a hint
      expect(src, p).not.toMatch(/<p className="(mb-3 )?text-(sm|xs) text-muted">(\{x\.(\w*[Nn]one\w*|no[A-Z]\w*)\}|—)<\/p>/)
    }
  })

  it('a page with nothing: the hub, a task with no site, nothing to buy, no métré, no report to approve', () => {
    expect(page('')).toContain('<TaskEmpty id="tache-empty" icon="toolbox" title={w.noTasks} text={w.noTasksText} />')
    for (const p of ['photo', 'histoires', 'khlas', 'besoins', 'rapport']) expect(page(p), p).toContain('<NoSite w={w} />')
    expect(page('achats')).toContain('      {queue.length === 0 ? (\n        <TaskEmpty id="t7-empty" icon="bricks" title={x.none} text={x.noneText} />\n      ) : (\n        <Card title={x.urgent}>')
    expect(page('devis')).toContain('        {files.length === 0 ? (\n          <TaskEmpty id="t8-empty" icon="calculator" title={x.none} text={x.noneText} />\n        ) : (\n          <Card title={x.files}>')
    expect(page('rapport')).toContain('<TaskEmpty id="t6-empty" icon="medal" title={x.validateNone} text={x.validateNoneText} />')
  })

  it('a box with nothing keeps its name: one row, a small 3D icon', () => {
    const rows: [string, string][] = [
      ['photo', '<TaskEmpty small icon="upload" title={x.sentNone} />'],
      ['histoires', '<TaskEmpty small icon="upload" title={x.siteMediaNone} />'],
      ['histoires', '<TaskEmpty small icon="megaphone" title={x.clientsNone} />'],
      ['commercial', '<TaskEmpty small icon="magnifier" title={x.noneFound} />'],
      ['khlas', '<TaskEmpty small icon="hardhat" title={x.noWorkers} />'],
      ['besoins', '<TaskEmpty small icon="bricks" title={x.none} />'],
      ['rapport', '<TaskEmpty small icon="upload" title={x.photosNone} />'],
      ['rapport', '<TaskEmpty small icon="flag" title={x.historyNone} />'],
      ['achats', '<TaskEmpty small icon="pricetag" title={x.noOffers} className="mb-3" />'],
      ['devis', '<TaskEmpty small icon="blueprint" title={x.noPlan} />'],
      ['devis', '<TaskEmpty small icon="palette" title={x.noChoices} />'],
    ]
    for (const [p, line] of rows) expect(page(p), line).toContain(line)
  })
})

describe('the words, AR and FR', () => {
  it('a title without a full stop, then who or what fills it', () => {
    for (const w of [EQUIPE.ar, EQUIPE.fr]) {
      const pairs: [string, string][] = [
        [w.noTasks, w.noTasksText],
        [w.site.none, w.site.noneText],
        [w.t6.validateNone, w.t6.validateNoneText],
        [w.t7.none, w.t7.noneText],
        [w.t8.none, w.t8.noneText],
      ]
      for (const [title, text] of pairs) {
        expect(title).not.toMatch(/[.:]$/)
        expect(title.length).toBeLessThan(42)
        expect(text.length).toBeGreaterThan(30)
      }
      expect(w.t6.historyNone.length).toBeGreaterThan(10)
    }
    expect(EQUIPE.ar.site.noneText).toContain('«المهام بالكعبة»')
    expect(EQUIPE.fr.site.noneText).toContain('Tâches à la carte')
  })
})
