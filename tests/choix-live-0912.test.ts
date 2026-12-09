import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * «زيد لمشروعي» without leaving the page (owner 09/12/2026, on /choix: «every time I add something I get a refresh and
 * go back to the top, this is so bad and a very bad user experience»). The card changes at once, the save answers
 * instead of redirecting, the count and the tray come back in place, the scroll and the loaded cards stay.
 */
const read = (file: string) => readFileSync(file, 'utf8')
const BASKET = read('lib/actions/basket.ts')
const TOGGLE = BASKET.slice(BASKET.indexOf('export async function togglePickAction'))
const BUTTON = read('components/ds/choix/PickToggle.tsx')
const LIST = read('app/[locale]/choix/choix-view.tsx')

describe('the save answers, it never changes page', () => {
  it('no redirect on the JS path: a result, with the new count', () => {
    expect(TOGGLE).not.toContain('redirect(')
    expect(TOGGLE).toContain('return { ok: true, on, count: await pickCount(citizenId), door }')
    expect(BASKET).toContain("export type PickResult = { ok: true; on: boolean; count: number; door: string | null } | { ok: false; err: string }")
  })

  it('the same rules as the forms: a team account told why, the piece checked in the catalogue (lib/pick.ts)', () => {
    expect(TOGGLE).toContain("if (session && !session.citizenId) return { ok: false, err: 'choice_client_only' }")
    expect(TOGGLE).toContain("if (!isUuid(articleId)) return { ok: false, err: 'not_found' }")
    expect(read('lib/pick.ts')).toMatch(/export async function pickForVisitor[\s\S]*?getCatalogueByIds\(\[articleId\]\)[\s\S]*?writeBasket\(ids\)/)
  })
})

describe('the button', () => {
  it('still a form without JS; with JS the submit stays on the page', () => {
    expect(BUTTON).toContain('action={on ? unpickArticleAction : pickArticleAction}')
    expect(BUTTON).toContain('e.preventDefault()')
    // `project`: the in-space catalogue is one project's cart (one open cart per request, 09/12/2026)
    expect(BUTTON).toContain('await togglePickAction({ locale, articleId, on, back, requestId: project })')
  })

  it('toggle state: at once, and back as it was when the save fails', () => {
    expect(BUTTON).toContain('setMine(next)')
    expect(BUTTON).toContain('if (!ok) setMine(!next)')
    expect(BUTTON).toContain('const on = mine ?? (initialOn || stored)')
    expect(BUTTON).toContain('aria-pressed={on}')
  })

  it('the count and the tray in place (same address, same scroll), a note, the door in the sheet', () => {
    expect(BUTTON).toContain('loadPicks(true)')
    expect(BUTTON).toContain('reloadHeaderAccount(locale)')
    expect(BUTTON).toContain('router.refresh()')
    expect(BUTTON).toContain('if (sheet) sheet.open({ url: result.door })')
    expect(BUTTON).toContain("say({ tone: 'err', text: (result && texts.errors[result.err]) || texts.generic, cart: false })")
  })

  it('the catalogue: every card and the tray’s ✕, one note for the page', () => {
    expect(LIST).toContain('<PickToggle locale={locale} articleId={a.article_id} back={here} initialOn={mine.has(a.article_id)} needAccount={needAccount} texts={pickTexts} />')
    expect(LIST).toContain('<PickRemove locale={locale} articleId={a.article_id} back={here}')
    expect(LIST).toContain('{canPick && <PickToast seeCart={pickTexts.seeCart} />}')
    expect(LIST).not.toContain('unpickArticleAction')
  })
})
