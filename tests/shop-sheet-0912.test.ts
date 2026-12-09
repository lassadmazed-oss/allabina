import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * Owner 09/12/2026, point 4: «picking stays in the space: اختار opens the catalogue in the in-page sheet with a simple
 * cart (add, qty, remove, total, أكّد), scoped to that request. No navigation to /ar/choix. Reuse the /choix toggle.»
 */
const read = (file: string) => readFileSync(file, 'utf8')
const SHOP = read('components/espaces/client/ShopSheet.tsx')
const PAGE = read('app/[locale]/citoyen/(espace)/projet/page.tsx')
const BOARD = read('components/client/ChoicesBoard.tsx')
const ACTIONS = read('lib/actions/board.ts')
const QTY = ACTIONS.slice(ACTIONS.indexOf('export async function setPickQuantityAction'), ACTIONS.indexOf('export async function removeChoiceAction'))

describe('the catalogue is a sheet over the request’s cart', () => {
  it('the page puts it on the cart of one request, titled «اختار حاجاتك» with the request’s number', () => {
    expect(PAGE).toContain('{editable && shopSheet(view, r)}')
    expect(PAGE).toContain("<Sheet id={SHOP_ID} title={fin.pickMine} kicker={r.ref} closeLabel={t.v4espaces.frame.close} wide tall keepOnMove param={sp.catalogue ? 'catalogue' : undefined}>")
    expect(PAGE).toContain("const catalogue = mode === 'cart' ? await getCatalogue() : []")
    // the sheet is that request's cart (one open cart per request, 09/12/2026): every pick in it names the request
    expect(PAGE).toContain('project={r.id}')
    // the amounts are the server's: the board's lines and its total
    expect(PAGE).toContain('total={view.totals.choices}')
  })

  it('no way to /choix from the cart: the tiles’ «بدّل», the chips and the head button open the sheet', () => {
    expect(BOARD).toContain('<ShopOpen category={cat.code} className="cx-ch-go">')
    expect(BOARD).toContain('<ShopOpen category={cat.code} className="cx-ch-pick">')
    expect(PAGE).toContain('<ShopOpen className="es-btn es-btn-sm es-btn-yellow cx-new" id="cx-shop-open">')
  })

  it('«اختار حاجاتك» on a request lands on its cart with the sheet open, and it stays open while the page redraws', () => {
    // that project's cart, on the cart when it holds pieces (one open cart per request: the address names it)
    expect(ACTIONS).toContain("const cartPage = (pieces: number) => `${here}&catalogue=${pieces > 0 ? 'panier' : '1'}`")
    expect(PAGE).toContain("start={sp.catalogue === 'panier' ? 'cart' : null}")
    const sheet = read('components/espaces/Sheet.tsx')
    expect(sheet).toContain('useCloseOnMove(ref, !keepOnMove)')
    expect(sheet).toContain('if (on) ref.current?.close()')
    expect(ACTIONS).not.toMatch(/revalidatePath\(page\)\s*redirect\(page\)\s*\}\s*\/\*\*/)
  })

  it('add and remove are the catalogue’s own buttons (nothing changes page); the quantity is saved the same way', () => {
    expect(SHOP).toContain('<PickToggle locale={locale} project={project} articleId={a.id} back={back} initialOn={mine.has(a.id)} needAccount={false} texts={texts} className="cx-shop-add" />')
    expect(SHOP).toContain('<PickRemove locale={locale} project={project} articleId={l.id} back={back}')
    expect(SHOP).toContain('await setPickQuantityAction({ locale, articleId: line.id, quantity, requestId: project })')
    expect(SHOP).toContain('router.refresh()')
    // the unit beside the number (manager 09/12/2026): «360 م²», «2 قطعة»
    expect(SHOP).toContain('<small className="cx-shop-unit">{texts.measure[line.mode]}</small>')
    expect(PAGE).toContain('measure: fin.shop.measure,')
    expect(ar.v4espaces.cx.fin.shop.measure).toEqual({ area: 'م²', count: 'قطعة', fixed: 'جزافي' })
    expect(fr.v4espaces.cx.fin.shop.measure.area).toBe('m²')
    // «اختياراتي»'s tiles too (manager 09/12/2026): «360 م²», not «× 360», and the fold's field says its unit
    expect(BOARD).toContain('<span className="num">{formatQuantity(l.quantity)}</span> {measure[l.quantity_mode]}')
    expect(BOARD).not.toContain("{'× '}")
    expect(BOARD).toContain('<small className="cx-ch-qty-unit">{measure[l.quantity_mode]}</small>')
    expect(SHOP).not.toMatch(/href=|router\.push|location\.assign/)
  })

  it('the quantity action: his own draft, the catalogue’s price, an answer and no redirect', () => {
    expect(QTY).toContain('const session = await requireCitizen(locale)')
    expect(QTY).toContain("if (!isUuid(articleId)) return { ok: false, err: 'not_found' }")
    expect(QTY).toContain("const project = isUuid(String(input.requestId ?? '')) ? String(input.requestId) : undefined")
    expect(QTY).toContain('await pickForCitizen(session.citizenId, articleId, String(input.quantity ?? \'\'), project)')
    expect(QTY).not.toContain('redirect(')
  })

  it('«أكّد» closes the sheet; the total and every amount carry their words', () => {
    expect(SHOP).toContain('id="cx-shop-ok" onClick={close}')
    expect(SHOP.split('<AmountWords').length - 1).toBe(SHOP.split('formatMoney(').length - 1)
  })
})
