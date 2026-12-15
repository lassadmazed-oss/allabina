import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { cartHouseOf, finishesOpen, sentChoicesOf } from '@/lib/finishes'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * Finishes per project (owner, 08/12/2026): the simulator no longer offers finishes. Right after a request is sent:
 * «تحب تختار التشطيبات متاع دارك؟»; «إيه» → «لأيّا مشروع؟» → that project's cart → «ابعث اختياراتي», tied to it.
 * No new table: a cart is tied to the request (`request_id`), sent = frozen on it. One open cart PER REQUEST since
 * 09/12/2026 (the owner's yes; pinned in tests/one-cart-per-request-0912.test.ts).
 */

const read = (file: string) => readFileSync(file, 'utf8')
const bodyOf = (source: string, name: string) => {
  const start = source.indexOf(`export async function ${name}(`)
  const next = source.indexOf('\nexport async function ', start + 10)
  return source.slice(start, next < 0 ? undefined : next)
}
const ACTIONS = read('lib/actions/board.ts')
const PICK = bodyOf(ACTIONS, 'pickProjectAction')
const SEND = bodyOf(ACTIONS, 'sendBoardAction')
const PAGE = read('app/[locale]/citoyen/(espace)/projet/page.tsx')
const REQUEST = read('app/[locale]/citoyen/(espace)/demandes/[id]/page.tsx')
const BOARD = read('components/client/ChoicesBoard.tsx')

describe('which requests take finishes, and the cart’s house', () => {
  it('a fence takes none; a refused or finished request is closed', () => {
    expect(finishesOpen({ work_kind: 'construction', status: 'new' })).toBe(true)
    expect(finishesOpen({ work_kind: null, status: 'in_progress' })).toBe(true)
    expect(finishesOpen({ work_kind: 'amenagement', status: 'under_study' })).toBe(true)
    expect(finishesOpen({ work_kind: 'cloture', status: 'new' })).toBe(false)
    expect(finishesOpen({ work_kind: 'construction', status: 'refused' })).toBe(false)
    expect(finishesOpen({ work_kind: 'construction', status: 'completed' })).toBe(false)
  })

  it('the request’s house: type, area, floors — what it lacks stays the cart’s own, still to confirm', () => {
    const keep = { area_m2: 120, floors: 1 }
    expect(cartHouseOf({ housing_type: 'villa', work_kind: 'construction', space_kind: null, desired_area_m2: '250', floors: 2 }, keep)).toEqual({
      housing_type: 'villa',
      work_kind: 'construction',
      space_kind: null,
      floors: 2,
      area_m2: 250,
      details_confirmed: true,
    })
    // no area on the request: the cart keeps its suggested one and still asks for it before sending
    const bare = cartHouseOf({ housing_type: 'maison', work_kind: null, space_kind: null, desired_area_m2: null, floors: null }, keep)
    expect(bare).toEqual({ housing_type: 'maison', work_kind: 'construction', space_kind: null, floors: 1 })
    expect('details_confirmed' in bare).toBe(false)
    // out of range, or a kind the board does not know
    expect(cartHouseOf({ housing_type: 'immeuble', work_kind: 'immeuble', space_kind: null, desired_area_m2: 5, floors: 40 }, keep)).toEqual({
      housing_type: 'autre',
      work_kind: 'construction',
      space_kind: null,
      floors: 1,
    })
    // the duplex has two floors at least
    expect(cartHouseOf({ housing_type: 'duplex', work_kind: 'construction', space_kind: null, desired_area_m2: 180, floors: 1 }, keep).floors).toBe(2)
    // a shop stays a shop, one floor, its kind or «autre»
    expect(cartHouseOf({ housing_type: 'autre', work_kind: 'amenagement', space_kind: 'cafe', desired_area_m2: 90, floors: 3 }, keep)).toMatchObject({ work_kind: 'amenagement', space_kind: 'cafe', floors: 1, housing_type: 'autre' })
    expect(cartHouseOf({ housing_type: 'autre', work_kind: 'amenagement', space_kind: 'piscine', desired_area_m2: 90, floors: null }, keep).space_kind).toBe('autre')
  })

  it('a sent set reads from what he saw the day he sent it', () => {
    expect(sentChoicesOf({ lines: [{}, {}] as never, totals: { choices: 4200 } as never })).toEqual({ status: 'sent', pieces: 2, amount: 4200 })
    expect(sentChoicesOf(null)).toEqual({ status: 'sent', pieces: 0, amount: 0 })
  })
})

describe('«لأيّا مشروع؟»: the cart of one of HIS requests', () => {
  it('the request is read by its id AND the session’s file id, open, not deleted', () => {
    expect(PICK).toContain('const session = await requireCitizen(locale)')
    expect(PICK).toContain("if (!isUuid(requestId)) redirect(withFlash(page, 'err', 'not_found'))")
    expect(PICK).toMatch(/\.from\('housing_requests'\)[\s\S]*?\.eq\('id', requestId\)\s*\.eq\('citizen_id', session\.citizenId\)\s*\.is\('deleted_at', null\)/)
    expect(PICK).toContain("if (!req || !finishesOpen(req)) redirect(withFlash(page, 'err', 'not_found'))")
    // never an id of a board, a client or a price from the form
    expect(PICK).not.toMatch(/str\(form, '(project_id|citizen_id|price|amount|total)'\)/)
  })

  it('its own cart opens; a sent set opens read-only; the cart with no request becomes its cart once he says yes', () => {
    // its cart, open: that one, made the cart he works on
    expect(PICK).toMatch(/const open = await getMyDraft\(session\.citizenId, requestId\)\s*if \(open\) \{\s*await touchCart\(session\.citizenId, open\.id\)/)
    // a sent set: read-only, unless «بدّل اختياراتك» (`change`) — a copy, never the set itself
    expect(PICK).toMatch(/\.eq\('citizen_id', session\.citizenId\)\.eq\('request_id', requestId\)\.eq\('status', 'sent'\)\s*if \(sent\) \{\s*if \(str\(form, 'change'\) !== '1'\) redirect\(here\)/)
    // nothing yet: the cart with no request, asked first when it holds pieces
    expect(PICK).toMatch(/const loose = await getLooseDraft\(session\.citizenId\)[\s\S]*?if \(pieces > 0 && str\(form, 'confirm'\) !== '1'\) redirect\(here\)\s*const cart = await startRequestCart\(session\.citizenId, req\)/)
    // no cart moves from one request to another: the action changes no row itself
    expect(PICK).not.toContain('.update(')
    // only his own cart with no request is taken, and its quantities follow the new house
    const start = bodyOf(read('lib/board-draft.ts'), 'startRequestCart')
    expect(start).toMatch(/update\(\{ \.\.\.house, request_id: req\.id \}\)\s*\.eq\('id', loose\.id\)\s*\.eq\('citizen_id', citizenId\)\s*\.eq\('status', 'draft'\)\s*\.is\('request_id', null\)/)
    expect(start).toContain('await recount(loose.id, house.area_m2)')
    expect(read('lib/board-draft.ts')).toContain('defaultQuantity(article, area)')
  })

  it('«ابعث اختياراتي» freezes the cart on THAT request: checked again, never a new request', () => {
    const tied = SEND.slice(SEND.indexOf('const tied = board.project.request_id'), SEND.indexOf("rpc('create_housing_request'"))
    expect(tied).toContain("if (tied) {")
    expect(tied).toMatch(/\.from\('housing_requests'\)\.select\('id, ref, status, work_kind'\)\.eq\('id', tied\)\.eq\('citizen_id', session\.citizenId\)\.is\('deleted_at', null\)/)
    expect(tied).toContain("if (!board.lines.some((l) => l.available)) redirect(withFlash(`${page}?demande=${tied}`, 'err', 'project_empty'))")
    // the cart of the project whose page sent it (one open cart per request)
    expect(SEND).toContain('const board = project ? await getMyCartFor(session.citizenId, project) : await getMyBoard(session.citizenId)')
    expect(tied).toMatch(/update\(\{ status: 'sent', sent_at: new Date\(\)\.toISOString\(\), sent_snapshot: snapshot \}\)\s*\.eq\('id', board\.project\.id\)\s*\.eq\('citizen_id', session\.citizenId\)\s*\.eq\('status', 'draft'\)\s*\.eq\('request_id', tied\)\s*\.select\('id'\)/)
    // two sends at once (manager, 09/12/2026): the one whose update matched no row stops there
    expect(tied).toContain("if (sentRows?.length !== 1) redirect(withFlash(page, 'err', 'project_sent_already'))")
    expect(tied.indexOf('sentRows?.length !== 1')).toBeLessThan(tied.indexOf("audit(session, 'board.send'"))
    expect(tied).toContain("redirect(withFlash(`/${locale}/citoyen/demandes/${tied}`, 'ok', 'choices_sent'))")
    for (const dict of [ar, fr]) expect(dict.msg.choices_sent.length).toBeGreaterThan(10)
  })

  it('a tied cart never leaves with another request: not from the estimate, not from «ابعثلنا»', () => {
    expect(read('lib/board-draft.ts')).toContain("if (!draft || draft.work_kind === 'amenagement' || draft.request_id) return null")
    expect(read('components/espaces/client/send.ts')).toContain("board.project.work_kind === 'amenagement' || board.project.request_id) return NONE")
    expect(read('app/[locale]/citoyen/(espace)/demandes/nouvelle/page.tsx')).toContain("board.project.work_kind === 'construction' && !board.project.request_id ? board : null")
  })

  it('the team’s file shows the set he SENT, not a cart he is still filling — the newest one', () => {
    expect(bodyOf(read('lib/board-queries.ts'), 'getBoardByRequest')).toContain(".eq('request_id', requestId).eq('status', 'sent').order('sent_at', { ascending: false }).limit(1)")
    expect(read('app/[locale]/admin/demandes/[id]/page.tsx')).toContain('getBoardByRequest(')
  })
})

describe('«اختياراتي» is the cart of one project', () => {
  it('no five-step bar: the project line, «بدّل المشروع», «ابعث اختياراتي»', () => {
    expect(PAGE).not.toContain('JourneySteps')
    expect(PAGE).toContain('<b id="cx-project-line">{placeLine(r)}</b>')
    expect(PAGE).toContain('<SheetOpen target="cx-pick" className="cx-ch-go" id="cx-pick-open">')
    expect(PAGE).toContain('<Sheet id="cx-pick" title={fin.which}')
    expect(PAGE).toMatch(/<SubmitOnce id="board-send" disabled=\{!has\} className="es-btn es-btn-yellow cx-ch-send" pendingLabel=\{t\.common\.sending\}>\s*\{fin\.send\}/)
    expect(ar.v4espaces.cx.fin.send).toBe('ابعث اختياراتي')
    // the total is the pieces alone
    expect(BOARD).toContain('formatMoney(cart ? totals.choices : totals.total, locale)')
  })

  it('«حدّث»: in the cart each piece’s quantity is updated on HIS draft, by the session', () => {
    expect(PAGE).toContain('projectView(cartFor, project, true)')
    expect(PAGE).toContain('<BoardTiles lines={view.lines} categories={view.categories} locale={locale} t={t} editable={editable} shop={editable} project={r.id} />')
    const qty = BOARD.slice(BOARD.indexOf('<form action={chooseArticleAction} className="cx-ch-qty">'), BOARD.indexOf('<form action={removeChoiceAction}>'))
    expect(qty).toContain('name="quantity"')
    expect(qty).toContain('{c.update}')
    const choose = bodyOf(ACTIONS, 'chooseArticleAction')
    expect(choose).toContain("pickForCitizen(session.citizenId, articleId, form.get('quantity'), cartOf(form))")
    // the project's form names its request: that cart, by the session's file id
    expect(qty).toContain('{project && <input type="hidden" name="request_id" value={project} />}')
    const core = read('lib/pick.ts')
    expect(core).toContain('const draft = requestId ? await getMyDraft(citizenId, requestId) : await ensureDraft(citizenId)')
    expect(core).toContain("upsert({ project_id: draft.id, article_id: articleId, quantity: amount }, { onConflict: 'project_id,article_id' })")
    // a sent set is read-only
    expect(PAGE).toContain('projectView(sentFor, project, false)')
  })

  it('the address opens one of HIS open requests only; the rest is the list «لأيّا مشروع؟»', () => {
    expect(PAGE).toContain("sp.demande && isUuid(sp.demande) ? (finishReqs.find((r) => r.id === sp.demande) ?? null) : null")
    expect(PAGE).toContain('getMySentBoardFor(session.citizenId, asked.id)')
    expect(read('lib/client-space.ts')).toMatch(/getFinishRequests = cache\(async \(citizenId: string\)[\s\S]*?\.eq\('citizen_id', citizenId\)[\s\S]*?\.filter\(finishesOpen\)/)
    expect(read('lib/board-queries.ts')).toMatch(/getMySentBoardFor\(citizenId: string, requestId: string\)[\s\S]*?\.eq\('citizen_id', citizenId\)\s*\.eq\('request_id', requestId\)\s*\.eq\('status', 'sent'\)\s*\.order\('sent_at', \{ ascending: false \}\)/)
  })
})

describe('the entries', () => {
  it('right after sending: one question, «إيه، نختار» and «موش توّا»', () => {
    expect(REQUEST).toContain("const askFinishes = finishable && !finishes && sp.ok === 'request_deposited'")
    expect(REQUEST).toContain('<section id="rq-finishes-ask" className="cx-box cx-rq-fin">')
    expect(REQUEST).toContain('<Link href={`/${locale}/citoyen/demandes/${id}`} className="es-btn es-btn-line es-btn-sm" id="rq-finishes-no">')
    // more than one project: the sheet first; one: straight to its cart
    expect(REQUEST).toContain('{finishReqs.length > 1 ? (')
    // the client's journey (09/12/2026): a shop or a building asks it too — «مشروعك», never «دارك»
    expect(ar.v4espaces.cx.fin.askTitle).toBe('نختارو شنوّة تحبّ في دارك؟')
  })

  it('each card of «مشروعي», and the tab’s line «3 اختيارات · X د.ت» (choices, not pieces: 09/12/2026)', () => {
    expect(read('components/espaces/client/ProjectsHome.tsx')).toContain('{finishesOpen(c) && <FinishesEntry locale={locale} t={t} base={base} card={c} set={p.choices.get(c.id) ?? null} />}')
    expect(read('app/[locale]/citoyen/(espace)/layout.tsx')).toContain('fill(countForm(locale, cart.pieces, x.fin.choices), { n: formatNumber(cart.pieces), total: formatMoney(cart.amount, locale) })')
    expect(read('components/espaces/client/ProjectsHome.tsx')).toContain('fill(countForm(locale, set.pieces, fin.choices), {')
    expect(ar.v4espaces.cx.hints.noChoices).toBe('اختار شنوّة تحبّ في دارك')
    expect(Object.keys(fr.v4espaces.cx.fin).sort()).toEqual(Object.keys(ar.v4espaces.cx.fin).sort())
  })

  it('the catalogue says which request the cart is for («لـ DEM-00002 · فيلا»), or «اختار المشروع» (manager, 09/12/2026)', () => {
    const view = read('app/[locale]/choix/choix-view.tsx')
    expect(view).toContain('await Promise.all([citizenId ? getMyBoard(citizenId) : null, citizenId ? getFinishRequests(citizenId) : ([] as FinishRequest[])])')
    expect(view).toContain("const tiedId = board?.project.status === 'draft' ? board.project.request_id : null")
    expect(view).toContain('{(forReq || finishReqs.length > 0) && (')
    expect(view).toContain('<Link className="ch-for tap" id="catalogue-for" href={`/${locale}/citoyen/projet`}>')
    expect(view).toContain('<ProjectLine r={forReq} place={null} t={t} />')
    // a tied cart is never sent from the catalogue as a new request
    expect(view).toMatch(/const sendHref = forReq\n\s+\? `\/\$\{locale\}\/citoyen\/projet`/)
    expect(ar.v4espaces.cx.fin.choose).toBe('اختار المشروع')
    expect(fr.v4espaces.cx.fin.forShort).toBe('Pour')
    expect(read('styles/ds/choix.css')).toContain(':where(.ds-c-choix) .ch-for {')
  })
})
