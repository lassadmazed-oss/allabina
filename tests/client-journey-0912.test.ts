import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { journeyOf, type JourneyInput } from '@/components/espaces/client/journey'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * The client's journey (owner 09/12/2026: «the internal process of the espace client is messed up, it doesn't match
 * what he did at first»). ONE story in his space: the steps of the public «كيفاش تمشي الحكاية», one word per state, the
 * same «who holds the next move» and next step on the card, the popup, the request page, the chooser, «الديفي والعقد».
 */

const read = (file: string) => readFileSync(file, 'utf8')
const HOME = read('components/espaces/client/ProjectsHome.tsx')
const DATA = read('components/espaces/client/projects.ts')
const REQUEST = read('app/[locale]/citoyen/(espace)/demandes/[id]/page.tsx')
const DEVIS = read('app/[locale]/citoyen/(espace)/devis/page.tsx')
const DEVIS_VIEW = read('components/espaces/client/DevisView.tsx')
const SEND = read('components/espaces/client/SendView.tsx')
const DOCS = read('components/espaces/client/DocumentsView.tsx')

const base: JourneyInput = { status: 'new', stage: null, budget: null, hasPlan: null, hasArchitect: null, architectId: null, offer: null, signed: false, missing: 0 }
const keys = (i: Partial<JourneyInput>) => journeyOf({ ...base, ...i }).steps.map((s) => s.key)
const states = (i: Partial<JourneyInput>) => Object.fromEntries(journeyOf({ ...base, ...i }).steps.map((s) => [s.key, s.state]))

describe('the steps are his: only what he went through', () => {
  it('a house with a budget and the plan question answered: the seven public steps', () => {
    expect(keys({ budget: 250000, hasPlan: false, hasArchitect: true })).toEqual(['project', 'budget', 'plan', 'send', 'offer', 'site', 'handover'])
  })

  it('a fence or a fit-out (no budget, no plan question): no budget step, no plan step', () => {
    expect(keys({})).toEqual(['project', 'send', 'offer', 'site', 'handover'])
  })

  it('what he did in the wizard is done the day he sends; the study is now', () => {
    expect(states({ budget: 1000, hasPlan: true })).toEqual({ project: 'done', budget: 'done', plan: 'done', send: 'done', offer: 'now', site: 'next', handover: 'next' })
  })

  it('a site started with no offer in his space: the offer step is skipped, never ticked (DEM-00002)', () => {
    const j = journeyOf({ ...base, status: 'in_progress', stage: 'chantier', signed: true, missing: 2 })
    expect(j.state).toBe('site')
    expect(Object.fromEntries(j.steps.map((s) => [s.key, s.state]))).toMatchObject({ offer: 'skip', site: 'now' })
    // two papers missing: his move, in both the card and the popup
    expect(j).toMatchObject({ mine: true, reason: 'papers', next: 'papers' })
  })

  it('an offer he saw and accepted, then the site: the offer step is done', () => {
    expect(states({ status: 'in_progress', stage: 'chantier', offer: { status: 'accepted' }, signed: true })).toMatchObject({ offer: 'done', site: 'now' })
  })
})

describe('one word per state, and who holds the move', () => {
  it('from the most advanced fact back', () => {
    const state = (i: Partial<JourneyInput>) => journeyOf({ ...base, ...i }).state
    expect(state({})).toBe('received')
    expect(state({ status: 'under_study' })).toBe('study')
    expect(state({ stage: 'devis' })).toBe('study')
    expect(state({ offer: { status: 'sent' } })).toBe('offer')
    expect(state({ offer: { status: 'declined' } })).toBe('rework')
    expect(state({ offer: { status: 'accepted' } })).toBe('contract')
    expect(state({ offer: { status: 'accepted' }, signed: true })).toBe('signed')
    expect(state({ stage: 'livre' })).toBe('delivered')
    expect(state({ status: 'refused', offer: { status: 'sent' } })).toBe('refused')
  })

  it('an offer waiting is his move; the study is the team’s', () => {
    expect(journeyOf({ ...base, offer: { status: 'sent' } })).toMatchObject({ mine: true, reason: 'answer', next: 'offer' })
    expect(journeyOf({ ...base, status: 'under_study' })).toMatchObject({ mine: false, reason: null, next: 'study' })
  })

  it('he chose an architect and has no plan: the next step says the architect', () => {
    expect(journeyOf({ ...base, hasPlan: false, architectId: 'a' }).next).toBe('architect')
  })

  it('refused: the line stops after «sent»', () => {
    const j = journeyOf({ ...base, status: 'refused', budget: 5 })
    expect(j.at).toBe(j.steps.findIndex((s) => s.key === 'send') + 1)
    expect(j.mine).toBe(false)
  })

  it('the words exist in both languages, key for key', () => {
    const flat = (o: object, p = ''): string[] => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? flat(v, `${p}${k}.`) : [`${p}${k}`]))
    expect(flat(fr.v4espaces.cx.journey).sort()).toEqual(flat(ar.v4espaces.cx.journey).sort())
    expect(ar.v4espaces.cx.journey.papers).toBe('ناقصينك {n} {n|وثيقة|وثائق}')
  })
})

describe('every page reads the same story', () => {
  it('the card and the popup: the journey line, its word and next step, his answers', () => {
    expect(HOME).toContain('<JourneyLine journey={c.journey} t={t} />')
    expect(HOME).toContain('export function journeyWords(')
    expect(DATA).toContain('journey: journeyOf({')
    // his answers only: budget, the estimate he saw, the works, the model, plan/architect, the start (no finishing level)
    expect(DATA).toContain("budget_amount, simulation_id, model_id, has_plan, has_architect, architect_id, wanted_start, description")
    expect(DATA).not.toContain('finishing_level')
  })

  it('the request page: the same chip, line and next step; no admin step list', () => {
    expect(REQUEST).toContain('<b>{t.v4espaces.home.next}:</b> {words.next}')
    expect(REQUEST).toContain('statusWord(h.to_status, t)')
    expect(REQUEST).toContain('id="rq-contract"')
    expect(REQUEST).not.toContain('getFinishingLevels')
  })

  it('«الديفي والعقد»: the project asked (his own), its contract with the amount, never «the offer comes» once signed', () => {
    expect(DEVIS).toContain('const request = cards.find((c) => c.id === sp.demande) ?? cards.find((c) => c.projectId) ?? cards[0] ?? null')
    expect(DEVIS).toContain('quote || request?.contract')
    expect(DEVIS).toContain('ttc: request.contract.ttc')
    expect(DEVIS_VIEW).toContain('id="client-contract-ttc"')
    expect(DEVIS_VIEW).toContain('picker?: React.ReactNode')
  })

  it('the chooser and «مطالبي» say the journey’s word', () => {
    expect(read('components/client/ProjectPicker.tsx')).toContain('states?.get(r.id)?.word ??')
    // speed 09/12/2026 (tests/speed-client-cards.test.ts): the cards start with his requests, same «more than one» rule
    expect(read('app/[locale]/citoyen/(espace)/projet/page.tsx')).toContain('reqs.length > 1 ? getProjectCards(session.citizenId) : null')
    expect(read('app/[locale]/citoyen/(espace)/projet/page.tsx')).toContain('const states = cards ? journeyStates(cards, t) : undefined')
    expect(read('components/client/RequestsBlock.tsx')).toContain('const states = journeyStates(cards, t)')
  })
})

describe('one start for everyone', () => {
  it('«+ مشروع جديد» and the kind tiles open the public wizard, from its first screen', () => {
    expect(HOME).toContain('href={`/${locale}/commencer?nouveau=1`}')
    expect(SEND).toContain('href={`/${locale}/simulateur?kind=${k}`}')
    expect(SEND).toContain('href={`/${locale}/commencer?type=${k}`}')
    expect(DEVIS).toContain('const newProject = `/${locale}/commencer?nouveau=1`')
  })

  it('the yes/no answers are named by their words, never «oui»', () => {
    expect(SEND).toContain("aria-label={v === 'oui' ? w.planYes : w.planNo}")
    expect(SEND).toContain("aria-label={v === 'oui' ? j.architectYes : j.architectNo}")
  })

  it('a refused paper says why on its own row', () => {
    expect(DOCS).toContain('<small className="cx-drow-why" dir="auto">')
    expect(read('styles/v4/client-space.css')).toContain('.cx-drow-why {')
  })

  // 12/12/2026 (Saif): «اختار شنوّة تحبّ في دارك» في كلّ بلاصة — كلمتو هو، تعوّض قاعدة «موش دارك» متاع 09/12
  it('labels: «اختار شنوّة تحبّ في دارك», never «موادّ دارك»', () => {
    expect(ar.v4espaces.cx.hints.noChoices).toBe('اختار شنوّة تحبّ في دارك')
    expect(ar.v4espaces.cx.fin.askTitle).not.toContain('موادّ')
  })
})
