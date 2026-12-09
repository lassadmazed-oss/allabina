import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { espAdmin } from '@/lib/i18n/esp-admin'

/**
 * One open cart PER REQUEST (owner 09/12/2026, his yes through the manager): each of his requests has its own cart, the
 * cart with no request stays one per client, and «بدّل اختياراتك» on a sent request opens a new cart copied from the
 * sent set — the set itself kept as history; the team reads the newest set he sends.
 */
const read = (file: string) => readFileSync(file, 'utf8')
const bodyOf = (source: string, name: string) => {
  const start = source.indexOf(`export async function ${name}(`)
  expect(start, name).toBeGreaterThanOrEqual(0)
  const next = source.indexOf('\nexport async function ', start + 10)
  return source.slice(start, next < 0 ? undefined : next)
}
const MIGRATION = '20270415090000_one_cart_per_request.sql'
const SQL = read(`supabase/migrations/${MIGRATION}`)
const QUERIES = read('lib/board-queries.ts')
const DRAFT = read('lib/board-draft.ts')
const ACTIONS = read('lib/actions/board.ts')
const PICK = bodyOf(ACTIONS, 'pickProjectAction')
const SEND = bodyOf(ACTIONS, 'sendBoardAction')
const PAGE = read('app/[locale]/citoyen/(espace)/projet/page.tsx')

describe('in the database', () => {
  it('one draft per client becomes one per request, and one with no request per client', () => {
    expect(SQL).toContain('drop index if exists client_projects_one_draft;')
    expect(SQL).toMatch(/create unique index if not exists client_projects_one_draft_per_request\s+on client_projects \(citizen_id, request_id\)\s+where status = 'draft' and request_id is not null;/)
    expect(SQL).toMatch(/create unique index if not exists client_projects_one_loose_draft\s+on client_projects \(citizen_id\)\s+where status = 'draft' and request_id is null;/)
    expect(SQL).toMatch(/create index if not exists client_projects_request_sent_idx\s+on client_projects \(request_id, sent_at desc\)\s+where status = 'sent';/)
  })

  it('no row is moved, changed or deleted: indexes only', () => {
    const statements = SQL.replace(/--.*$/gm, '')
    expect(statements).not.toMatch(/\b(insert|update|delete|truncate|alter)\b/i)
  })

  it('its own file, after the newest one the live database has (the other PC used 20270413090000)', () => {
    const files = readdirSync('supabase/migrations').filter((f) => f.endsWith('.sql')).sort()
    expect(files.indexOf(MIGRATION)).toBeGreaterThan(files.indexOf('20270414150000_purge_project_payments.sql'))
    expect(files.filter((f) => f.startsWith('20270415090000'))).toEqual([MIGRATION])
  })
})

describe('the cart he works on, and the cart of one project', () => {
  it('with a request, that request’s cart only; without, the cart he touched last', () => {
    const draft = bodyOf(QUERIES, 'getMyDraft')
    expect(draft).toContain("if (requestId) query = query.eq('request_id', requestId)")
    expect(draft).toContain("query.order('updated_at', { ascending: false }).limit(1).maybeSingle()")
    expect(bodyOf(QUERIES, 'getMyBoard')).toContain(".order('status').order('updated_at', { ascending: false })")
    expect(bodyOf(QUERIES, 'getLooseDraft')).toContain(".eq('status', 'draft').is('request_id', null)")
    expect(bodyOf(QUERIES, 'getMyCartFor')).toContain('const draft = await getMyDraft(citizenId, requestId)')
    // the tab's count follows the same cart
    expect(read('lib/client-space.ts')).toContain(".order('status').order('updated_at', { ascending: false })")
  })

  it('opening a project’s cart makes it the one the catalogue and the header follow', () => {
    expect(bodyOf(DRAFT, 'touchCart')).toMatch(/update\(\{ updated_at: new Date\(\)\.toISOString\(\) \}\)\.eq\('id', projectId\)\.eq\('citizen_id', citizenId\)\.eq\('status', 'draft'\)/)
    expect(PICK).toMatch(/if \(open\) \{\s*await touchCart\(session\.citizenId, open\.id\)/)
    // every way in goes through the action: a cart is never opened by a plain link
    const button = read('components/espaces/client/FinishesButton.tsx')
    expect(button).toMatch(/if \(set\?\.status === 'sent'\) \{/)
    expect(read('components/client/ProjectPicker.tsx')).not.toContain('<Link href={base}')
  })

  it('a pick for a project goes to that cart and never opens another', () => {
    const pick = read('lib/pick.ts')
    expect(pick).toContain('const draft = requestId ? await getMyDraft(citizenId, requestId) : await ensureDraft(citizenId)')
    expect(pick).toContain("if (!draft) return requestId ? 'project_missing' : 'no_draft'")
    expect(bodyOf(pick, 'unpickForCitizen')).toContain('const draft = await getMyDraft(citizenId, requestId)')
    // the catalogue's button, from the sheet: the request read as a uuid, the cart by the session's file id
    const toggle = bodyOf(read('lib/actions/basket.ts'), 'togglePickAction')
    expect(toggle).toContain("const project = isUuid(String(input.requestId ?? '')) ? String(input.requestId) : undefined")
    expect(toggle).toContain('await pickForCitizen(citizenId, articleId, null, project)')
    expect(toggle).toContain('await unpickForCitizen(citizenId, articleId, project)')
  })

  it('every form of a project’s cart names its request: the sheet, the tiles, the house, the send', () => {
    expect(PAGE).toContain('project={r.id}')
    expect(PAGE).toContain('settingsForm(c.update, r.id)')
    expect(PAGE).toMatch(/<form action=\{sendBoardAction\} className="cx-ch-sendform">\s*<input type="hidden" name="locale" value=\{locale\} \/>\s*<input type="hidden" name="request_id" value=\{r\.id\} \/>/)
    expect(SEND).toContain('const board = project ? await getMyCartFor(session.citizenId, project) : await getMyBoard(session.citizenId)')
    // the house of a project's cart, or the cart with no request — never a request's cart from the simulator
    expect(bodyOf(ACTIONS, 'saveBoardAction')).toContain('const draft = project ? await getMyDraft(session.citizenId, project) : await getLooseDraft(session.citizenId)')
    // an estimate sent as a new request takes the cart with no request only
    expect(bodyOf(DRAFT, 'sendDraftWithRequest')).toContain('const draft = await getLooseDraft(citizenId)')
  })

  it('a request with nothing yet: the cart with no request becomes its cart (asked first with pieces), else a new one', () => {
    const start = bodyOf(DRAFT, 'startRequestCart')
    expect(start).toMatch(/\.eq\('status', 'draft'\)\s*\.is\('request_id', null\)\s*\.select\('id'\)/)
    expect(start).toContain(".insert({ ...start, ...cartHouseOf(req, start), citizen_id: citizenId, request_id: req.id })")
    expect(start).toContain("if (error && error.code !== '23505') return null")
    expect(PAGE).toContain('{fill(fin.move, { n: formatNumber(loosePieces) })}')
  })
})

describe('«بدّل اختياراتك» on a sent set: a new cart copied from it, the set kept', () => {
  it('the newest set, its house and the pieces he saw, into a new cart; the sent row is never changed', () => {
    const copy = bodyOf(DRAFT, 'copySentSet')
    expect(copy).toMatch(/\.eq\('status', 'sent'\)\s*\.order\('sent_at', \{ ascending: false \}\)\s*\.limit\(1\)/)
    expect(copy).toContain('.insert({ ...house, details_confirmed: true, citizen_id: citizenId, request_id: requestId })')
    expect(copy).toContain('lines.map((l) => ({ project_id: cart.id, article_id: l.article_id, quantity: Number(l.quantity) }))')
    expect(copy).not.toContain('.update(')
    expect(copy).not.toContain('.delete(')
    // a second click reads the cart the first one made and copies nothing twice
    expect(copy).toContain("if (error && error.code !== '23505') return null")
    expect(copy).toContain('if (!cart || error) return cart')
  })

  it('the sent set’s page has the button; the action copies only on it, and logs it', () => {
    expect(PAGE).toMatch(/<form action=\{pickProjectAction\}>\s*<input type="hidden" name="locale" value=\{locale\} \/>\s*<input type="hidden" name="request_id" value=\{r\.id\} \/>\s*<input type="hidden" name="change" value="1" \/>\s*<button type="submit" id="cx-sent-change"/)
    expect(PICK).toMatch(/if \(sent\) \{\s*if \(str\(form, 'change'\) !== '1'\) redirect\(here\)\s*const copy = await copySentSet\(session\.citizenId, requestId\)/)
    expect(PICK).toContain("await audit(session, 'board.change', 'client_project', copy.id, { after: { request: requestId } })")
    for (const locale of ['ar', 'fr'] as const) expect((espAdmin(locale).journal as Record<string, string>)['board.change'].length).toBeGreaterThan(10)
  })

  it('sent again: no «one set per request» stop any more; two sends at once still stop at the row', () => {
    expect(SEND).not.toMatch(/if \(count\) redirect\(withFlash\(page, 'err', 'project_sent_already'\)\)/)
    expect(SEND).toContain("if (sentRows?.length !== 1) redirect(withFlash(page, 'err', 'project_sent_already'))")
  })
})

describe('the team, and his request page, read the newest set he sent', () => {
  it('the admin file, the devis from his choices, the request page, the project count', () => {
    const newest = ".eq('status', 'sent').order('sent_at', { ascending: false }).limit(1)"
    expect(bodyOf(QUERIES, 'getBoardByRequest')).toContain(newest)
    expect(read('lib/choice-devis-apply.ts')).toContain('const board = await getBoardByRequest(requestId)')
    expect(read('app/[locale]/citoyen/(espace)/demandes/[id]/page.tsx')).toContain(newest)
    expect(read('lib/actions/request-project.ts')).toMatch(/\.eq\('status', 'sent'\)\s*\.order\('sent_at', \{ ascending: false \}\)\s*\.limit\(1\)/)
    const admin = read('lib/esp-admin-queries.ts')
    expect(admin).toContain(".in('request_id', ids).eq('status', 'sent').order('sent_at', { ascending: false })")
    expect(admin).toContain('if (!newest.has(b.request_id)) newest.set(b.request_id, b.id)')
    expect(bodyOf(QUERIES, 'getMySentBoardFor')).toMatch(/\.eq\('status', 'sent'\)\s*\.order\('sent_at', \{ ascending: false \}\)\s*\.limit\(1\)/)
  })

  it('his projects: the cart he fills for a request first, else its newest sent set', () => {
    const mine = bodyOf(QUERIES, 'myRequestChoices')
    expect(mine).toContain(".order('sent_at', { ascending: false, nullsFirst: false })")
    expect(mine).toContain("carts.forEach((r, i) => out.set(r.request_id, { status: 'draft', ...lines[i] }))")
    expect(mine).toContain("if (r.status === 'sent' && !out.has(r.request_id)) out.set(r.request_id, sentChoicesOf(r.sent_snapshot))")
    expect(mine.indexOf('carts.forEach')).toBeLessThan(mine.indexOf("r.status === 'sent' && !out.has"))
  })
})

describe('the article’s «زيد لمشروعي» never reloads either (manager, 09/12/2026)', () => {
  it('the catalogue’s own button and its note, the same words as the catalogue', () => {
    const add = read('components/ds/choix/ArticleAdd.tsx')
    expect(add).toContain('<PickToggle locale={locale} articleId={articleId} back={back} initialOn={on} needAccount={needAccount} texts={texts} big id="article-add" className="ds-art-add" />')
    expect(add).toContain('<PickToast seeCart="" />')
    expect(add).not.toContain('useFormStatus')
    expect(read('app/[locale]/choix/[ref]/page.tsx')).toContain('texts={pickTextsOf(t, locale)}')
    expect(read('app/[locale]/choix/choix-view.tsx')).toContain('const pickTexts: PickTexts = pickTextsOf(t, locale)')
    // no tray on the article’s page: no «شوف السلّة» in its note
    expect(read('components/ds/choix/PickToggle.tsx')).toContain('{msg?.cart && seeCart && (')
  })
})
