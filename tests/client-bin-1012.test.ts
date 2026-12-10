import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { liveProjectId, REQUEST_PROJECT } from '@/lib/client-bin'

/**
 * The bin, as the client sees it (manager 10/12/2026): a request or a project in the bin (deleted_at set) is gone for
 * him with everything that hangs off it. Checked on the local database with DEM-00014 / PRJ-0008 / OFT-00003 (agent 2's
 * own test offer, in the bin): its offer page answered «OFT-00003 · بعثنالك عرض» from its direct link before this fix.
 */
const read = (p: string) => readFileSync(p, 'utf8')
const A = 'app/[locale]/citoyen/(espace)'
const OFFERS = read('lib/client-offer-queries.ts')
const ACTION = read('lib/actions/client-offers.ts')
const SPACE = read('lib/client-space.ts')
const CARDS = read('components/espaces/client/projects.ts')
const SITE = read('lib/client-site.ts')
const FILES = read('app/api/files/[kind]/[id]/route.ts')
const REQUEST = read(`${A}/demandes/[id]/page.tsx`)
const WORKSITE = read(`${A}/demandes/[id]/chantier/page.tsx`)
const COMPLEMENT = read(`${A}/demandes/[id]/complement/page.tsx`)
const DEVIS = read(`${A}/devis/page.tsx`)

describe('the bin, for the client · a binned request or project is «not found»', () => {
  it('a request reads its project through one named embed, and a binned project counts as none', () => {
    expect(REQUEST_PROJECT).toBe('request_project:projects!housing_requests_project_id_fkey(deleted_at)')
    const id = 'f77068b9-8d8e-46f4-a1ad-867a9854b05b'
    expect(liveProjectId({ project_id: id, request_project: { deleted_at: null } })).toBe(id)
    expect(liveProjectId({ project_id: id, request_project: [{ deleted_at: null }] })).toBe(id)
    expect(liveProjectId({ project_id: id, request_project: { deleted_at: '2026-12-09T23:41:30Z' } })).toBeNull()
    expect(liveProjectId({ project_id: id, request_project: [{ deleted_at: '2026-12-09T23:41:30Z' }] })).toBeNull()
    // read without the embed: closed by default
    expect(liveProjectId({ project_id: id })).toBeNull()
    expect(liveProjectId({ project_id: null, request_project: null })).toBeNull()
  })

  it('the offer page and the answer: neither its request nor its quote’s project in the bin', () => {
    expect(OFFERS).toContain('estimate:cost_estimates(ref, title, project:projects(deleted_at))')
    expect(OFFERS).toContain('request:housing_requests!inner(id, ref, citizen_id, deleted_at,')
    expect(OFFERS).toContain('export const offerShown = (o: Pick<OfferRow, \'request\' | \'version\'>): boolean => !o.request?.deleted_at && !o.version?.estimate?.project?.deleted_at')
    expect(OFFERS).toContain('if (!offer || offer.request?.citizen_id !== citizenId || !offerShown(offer)) return null')
    expect(OFFERS).toContain('return (await getOffersByRequest(requestId)).filter(offerShown)')
    // an open page from before the bin cannot answer it: the same check, before the database is asked
    const respond = ACTION.slice(ACTION.indexOf('export async function respondClientOfferAction'))
    expect(respond.indexOf('getOfferForCitizen(offerId, requestId, session.citizenId)')).toBeGreaterThan(0)
    expect(respond.indexOf('getOfferForCitizen(offerId, requestId, session.citizenId)')).toBeLessThan(respond.indexOf("rpc('respond_client_offer'"))
  })

  it('the client’s pages read offers through the client’s own getter only', () => {
    for (const page of [REQUEST, DEVIS]) {
      expect(page).toContain('getOffersForClient(')
      expect(page).not.toContain('getOffersByRequest')
    }
  })

  it('the request page, its worksite and its papers form: a binned request is «not found», a binned project is none', () => {
    for (const page of [REQUEST, WORKSITE, COMPLEMENT]) expect(page).toContain(".eq('citizen_id', session.citizenId)")
    expect(REQUEST).toMatch(/\.eq\('citizen_id', session\.citizenId\)\n(\s*\/\/[^\n]*\n)?\s*\.is\('deleted_at', null\)\n\s*\.maybeSingle\(\)/)
    expect(COMPLEMENT).toMatch(/\.eq\('citizen_id', session\.citizenId\)\n\s*\.is\('deleted_at', null\)\n\s*\.maybeSingle\(\)/)
    expect(REQUEST).toContain('${REQUEST_PROJECT}`)')
    expect(REQUEST).toContain('const projectId = liveProjectId(request)')
    expect(REQUEST).toContain('projectId ? clientSiteSummary(projectId)')
    expect(REQUEST).not.toContain('request.project_id')
    expect(WORKSITE).toContain(".eq('citizen_id', session.citizenId).is('deleted_at', null).maybeSingle()")
    expect(WORKSITE).toContain('if (!request || !projectId) notFound()')
    expect(WORKSITE).toContain('getClientReports(projectId, avant)')
  })

  it('«مشروعي», the worksite, the contract and the payments: a binned project is never his', () => {
    // getClientRequests feeds getClientOverview (the worksite, the statement of payments)
    expect(SPACE).toContain('.select(`id, ref, status, project_id, created_at, ${REQUEST_PROJECT}`)')
    expect(SPACE).toContain('project_id: liveProjectId(r)')
    expect(SPACE).toMatch(/contract_signed_on, contract_ref'\)\n\s*\.eq\('id', projectId\)\n\s*\.is\('deleted_at', null\)\n\s*\.maybeSingle\(\)/)
    // the cards (the request page, «الديفي والعقد», the chooser): no contract, lead or offer from a binned project
    expect(CARDS).toContain('wanted_start, description, ${REQUEST_PROJECT}`)')
    expect(CARDS).toContain('project_id: liveProjectId({ project_id: r.project_id, request_project })')
    expect(CARDS).toContain('estimate:cost_estimates(project:projects!cost_estimates_project_id_fkey(deleted_at))')
    expect(CARDS).toContain('.filter((o) => !o.version?.estimate?.project?.deleted_at)')
  })

  it('his photos and his papers follow: a binned request or project serves nothing to him', () => {
    const owns = SITE.slice(SITE.indexOf('export async function citizenOwnsProject'), SITE.indexOf('/** تقرير الجمعة'))
    expect(owns).toContain(".is('deleted_at', null)")
    expect(owns).toContain('liveProjectId(r) === projectId')
    expect(FILES).toContain('housing_requests(citizen_id, deleted_at)')
    expect(FILES).toContain('if (owner !== session.citizenId || request?.deleted_at) return notFound()')
  })
})
