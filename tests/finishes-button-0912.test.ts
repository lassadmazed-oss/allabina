import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { finishesAction } from '@/components/espaces/client/finishes-action'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * Owner 09/12/2026, point 2: «a clear اختار حاجاتك / بدّل اختياراتك button on every request, and in the home popup».
 */
const read = (file: string) => readFileSync(file, 'utf8')
const fin = ar.v4espaces.cx.fin

describe('one button, its words from the request’s finishes', () => {
  it('nothing yet, an empty cart: «اختار حاجاتك»; pieces in the cart: «بدّل اختياراتك»; sent: «شوف اختياراتك»', () => {
    expect(finishesAction(null, fin)).toBe('اختار حاجاتك')
    expect(finishesAction({ status: 'draft', pieces: 0, amount: 0 }, fin)).toBe('اختار حاجاتك')
    expect(finishesAction({ status: 'draft', pieces: 3, amount: 1200 }, fin)).toBe('بدّل اختياراتك')
    expect(finishesAction({ status: 'sent', pieces: 3, amount: 1200 }, fin)).toBe('شوف اختياراتك')
    expect(finishesAction(null, fr.v4espaces.cx.fin)).toBe('Choisir vos articles')
  })

  it('the request page and the home popup show it, for every request that takes finishes', () => {
    const request = read('app/[locale]/citoyen/(espace)/demandes/[id]/page.tsx')
    expect(request).toContain('<FinishesButton locale={locale} t={t} requestId={id} set={finishes} className="es-btn es-btn-ink es-btn-sm" id="rq-finishes-go" />')
    const home = read('components/espaces/client/ProjectsHome.tsx')
    expect(home).toContain('{finishesOpen(c) && (\n          <div className="cx-pop-fin">')
    expect(home).toContain('<FinishesButton locale={locale} t={t} requestId={c.id} set={choices.get(c.id) ?? null}')
  })

  it('«اختار حاجاتك» / «بدّل اختياراتك» open this request’s own cart (pickProjectAction); «شوف اختياراتك» the set he sent', () => {
    const button = read('components/espaces/client/FinishesButton.tsx')
    expect(button).toContain('<form action={pickProjectAction} className="cx-rq-pick">')
    // one open cart per request (09/12/2026): a cart is opened through the action, which makes it the one he works on
    expect(button).toMatch(/if \(set\?\.status === 'sent'\) \{\s*return \(\s*<Link href=\{`\/\$\{locale\}\/citoyen\/projet\?demande=\$\{requestId\}`\}/)
    expect(button.match(/<Link /g)?.length).toBe(1)
  })
})
