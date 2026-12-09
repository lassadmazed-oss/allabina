import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * Speed (manager 09/12/2026, report #1 C2): on «مشروعي» (/citoyen/projet) the chooser's cards («لأيّا مشروع؟», only when he
 * has more than one request) waited alone between the page's two rounds. They now start as soon as his requests are known.
 */
describe('«مشروعي» page (projet): the chooser’s cards start with his requests (report #1 C2)', () => {
  const PAGE = readFileSync('app/[locale]/citoyen/(espace)/projet/page.tsx', 'utf8')
  it('chained on getFinishRequests, inside the first round; no lone wait between the two rounds', () => {
    expect(PAGE).toContain('const finishRead = getFinishRequests(session.citizenId)')
    expect(PAGE).toContain('const cardsRead = finishRead.then((reqs) => (reqs.length > 1 ? getProjectCards(session.citizenId) : null))')
    expect(PAGE).toContain('    finishRead,\n    myRequestChoices(session.citizenId),\n    getGovernorates(),\n    cardsRead,\n  ])')
    expect(PAGE).not.toContain('await getProjectCards(')
    expect(PAGE.match(/getFinishRequests\(/g)).toHaveLength(1)
  })
})
