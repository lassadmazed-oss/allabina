import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined, has: () => false, set: () => {}, delete: () => {} }) }))

const read = (p: string) => readFileSync(p, 'utf8')

// Saif 16/12/2026: «صنع لها مسار وحدها. معاه اختار شنو يدخل للدارك… ياخذ لافير هذايا ومعاه شنو اختار لدارو… ما
// يرجعوش للحاسبة الأولى إذا كانوا جا من هونية… إذا كان جا من الحاسبة يكملوا في الحاسبة».
describe('«المنزل الاقتصادي السريع»: its own path through «اختار شنوّة تحبّ في دارك»', async () => {
  const { decodeMaison, maisonQuery } = await import('@/lib/maison-eco/carry')

  it('the house he came from: house, plan and pool (structure only), read back strictly', () => {
    const m = decodeMaison('d=100-medina&plan=cash&pool=4x8-m-h')!
    expect(m.house.id).toBe('100-medina')
    expect(m.plan.id).toBe('avance-30') // the cash plan is gone (16/12); an old link opens the 30 % plan
    expect(m.pool).toMatchObject({ size: '4x8', finish: 'porcelain', heating: false, overflow: false })
    expect(maisonQuery(m)).toBe('d=100-medina&plan=avance-30&pool=4x8-p')
    expect(decodeMaison('d=nope')).toBeNull()
    expect(decodeMaison('')).toBeNull()
    expect(decodeMaison('d=100-medina')!.pool).toBeNull()
    // 17/12/2026: a house drawn with a pool keeps it unless the link says pool=0
    expect(decodeMaison('d=tabarka-220')!.pool).toMatchObject({ l: 8, w: 4 })
    const removed = decodeMaison('d=tabarka-220&pool=0')!
    expect(removed.pool).toBeNull()
    expect(maisonQuery(removed)).toBe('d=tabarka-220&plan=avance-30&pool=0')
  })

  it('the popup: a yellow «choose» button that remembers the house, then his picks and «add or change»', () => {
    const ui = read('components/maison-eco/ui/MaisonEco.tsx')
    expect(ui).toContain('return `/${locale}/maison-eco/choisir?${q.toString()}`')
    expect(ui).toContain('className="md-btn md-btn--y mx-choose-go" href={chooseHref(h)}')
    expect(ui).toContain('maisonPicksAction(openId)')
    expect(ui).toContain("p.get('choix') === '1' ? 'price' : 'top'")
    // the block sits right before the request
    expect(ui.indexOf('className="mx-choose"')).toBeLessThan(ui.indexOf('<form className="mx-send"'))
    const route = read('app/[locale]/maison-eco/choisir/route.ts')
    expect(route).toContain('await writeMaisonEco(m)')
    expect(route).toContain('`/${locale}/choix`')
  })

  it('the catalogue shows his house on top and sends him back to it, never to the calculator', () => {
    expect(read('middleware.ts')).toContain('request.cookies.has(MAISON_COOKIE_NAME)')
    const v = read('app/[locale]/choix/choix-view.tsx')
    expect(v).toContain('const fast = personal && !session ? await readMaisonEco() : null')
    expect(v).toContain('const fastBack = fast ? `/${locale}/maison-eco?${maisonQuery(fast)}&choix=1` : \'\'')
    expect(v).toContain('{fast ? (\n                  <section className="ch-proj ch-proj--maison" id="maison-eco-project"')
    expect(v).toContain('const picksSum = draft ? draft.totals.total : fastPicks ? fastPicks.total :')
    expect(read('app/[locale]/projet/page.tsx')).toContain('if (maison) redirect(`/${locale}/maison-eco?${maisonQuery(maison)}&choix=1`)')
    // came from the calculator → continues in the calculator
    expect(read('lib/actions/board.ts')).toMatch(/startChoicesAction[\s\S]{0,400}await clearMaisonEco\(\)/)
    // the houses are hidden (Saif 22/12/2026): his own window still opens when he comes back with ?choix=1
    expect(read('components/maison-eco/ui/EcoHouse.tsx')).toContain("p.get('choix') === '1'")
    expect(read('app/[locale]/maison-eco/page.tsx')).toContain('<EcoHouse locale={locale}')
  })

  it('the request carries his picks; staff and the team e-mail see them', () => {
    const act = read('lib/actions/maison-eco.ts')
    expect(act).toContain('const picks = await maisonPicks(design.size)')
    expect(act).toContain('choices_total: picks.total')
    expect(read('app/[locale]/admin/consultations/[id]/page.tsx')).toContain('id="consult-house-choices"')
    const mail = read('lib/notify-email-text.ts')
    expect(mail).toContain("s(p.pool_kind) === 'shell' ? describePoolShell(pool, c.locale) : describePool(pool, c.locale)")
    expect(mail).toContain('...row(e.maisonEcoChoices,')
  })

  it('the picks are priced on the house m² like the client board', () => {
    const picks = read('lib/maison-eco/picks.ts')
    expect(picks).toContain('const quantity = defaultQuantity(a, areaM2)')
    expect(picks).toContain('amount: boardLineAmount(a.price, quantity)')
  })
})

describe('maisonPicks: his basket priced on the house m²', () => {
  it('area × factor for m² articles, per 100 m² for counted ones, 1 for a lump sum; unlisted ones drop', async () => {
    vi.resetModules()
    vi.doMock('server-only', () => ({}))
    vi.doMock('@/lib/visitor-basket', () => ({ readBasket: async () => ['a', 'b', 'c', 'gone'] }))
    const row = (id: string, mode: 'area' | 'count' | 'fixed', price: number) => ({
      article_id: id, ref: id.toUpperCase(), name: `n-${id}`, company_name: 'Co', price, quantity_mode: mode, area_factor: 2.5, count_per_100m2: 6,
    })
    vi.doMock('@/lib/choice-queries', () => ({ getCatalogueByIds: async () => [row('a', 'area', 10), row('b', 'count', 100), row('c', 'fixed', 500)] }))
    const { maisonPicks } = await import('@/lib/maison-eco/picks')
    const r = await maisonPicks(100)
    expect(r.lines.map((l) => [l.ref, l.quantity, l.amount])).toEqual([
      ['A', 250, 2500],
      ['B', 6, 600],
      ['C', 1, 500],
    ])
    expect(r.total).toBe(3600)
  })
})
