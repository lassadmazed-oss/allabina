import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

// The owner (manager, 09/12/2026): «tap the logo or banner → pick a photo → see it → save, from the page where it
// shows», one way for every partner kind; and the invoices on a phone as rows that fit 375 px
const read = (file: string) => readFileSync(file, 'utf8')
const PAGE = read('app/[locale]/fournisseur/(portal)/vitrine/page.tsx')
// beside the other photo actions, so the photo step page's StayForm can run them too
const ACTIONS = read('lib/actions/partners.ts')
const PICK = read('components/espaces/partner/MediaPick.tsx')
const CSS = read('styles/v4/company-space.css')
const bodyOf = (source: string, name: string) => {
  const start = source.indexOf(`export async function ${name}(`)
  return source.slice(start, source.indexOf('\nexport ', start + 10))
}

describe('«Ma page»: the logo and the banner are their own buttons', () => {
  it('the picture is the button; the chosen photo shows before anything is sent, with «save» and «cancel»', () => {
    expect(PICK.startsWith("'use client'")).toBe(true)
    expect(PICK).toContain('URL.createObjectURL(file)')
    expect(PICK).toContain('URL.revokeObjectURL(preview)')
    expect(PICK).toContain('{preview ? <img src={preview} alt="" /> : children}')
    expect(PICK).toContain('{preview && (')
    expect(PICK).toContain('onClick={cancel}')
    expect(PICK).toContain('accept="image/jpeg,image/png,image/webp" required')
  })

  it('the card on «Ma page»: the banner on top, the logo over it, both pick → see → save', () => {
    expect(PAGE).toContain('<MediaPick id="logo-pick" className="cs-face-logo" action={uploadPartnerLogoAction} field="logo"')
    expect(PAGE).toMatch(/<MediaPick\s+id="cover-pick"\s+className="cs-face-cover"\s+action=\{addCoverPhotoAction\}\s+field="cover"/)
    expect(PAGE).toContain('className="es-prow cs-face"')
    // any work photo can be the banner, in one tap
    expect(PAGE).toContain('<form action={setCoverPhotoAction} className="cs-make-cover">')
    // the old way (Modifier → long sheet → a bare file field and a second button) is gone; «remove» stays there
    expect(PAGE).not.toContain('id="v-logo"')
    expect(PAGE).toContain('<form action={removePartnerLogoAction}>')
    // the form is `display: contents`: its picture and its bar sit in the card's grid
    expect(CSS).toContain('.es-company .cs-pick {\n  display: contents;\n}')
  })

  it('the banner actions: his own session, his own photos, the pack count, and back to the card', () => {
    for (const name of ['addCoverPhotoAction', 'setCoverPhotoAction']) {
      const body = bodyOf(ACTIONS, name)
      expect(body, name).toContain('await requireSupplier(locale)')
      expect(body, name).toContain('workPhotos(session.supplierId)')
      expect(body, name).toContain("withFlash(page, 'ok', 'cover_saved')")
      expect(body, name).toContain('#page-card')
      expect(body, name).toContain("audit(session, 'partner.cover'")
    }
    // at the pack's count the new banner replaces the old first photo; the picker says so before saving
    expect(bodyOf(ACTIONS, 'addCoverPhotoAction')).toContain('photos.length >= allowed ? (photos[0] ?? null) : null')
    expect(PAGE).toContain('note={atPhotoLimit ? w.coverReplaces : undefined}')
    expect(bodyOf(ACTIONS, 'setCoverPhotoAction')).toContain('if (!photos.some((x) => x.id === id))')
    // work photos only: not an article's, not a portfolio project's, not the logo
    expect(ACTIONS).toContain(".is('article_id', null).is('project_id', null).eq('is_logo', false)")
  })

  it('the photo step page: «Mettre en couverture» too, through the space’s StayForm (it stays on the screen)', () => {
    const photos = read('app/[locale]/fournisseur/(portal)/vitrine/photos/page.tsx')
    expect(photos).toContain('<StayForm name="cover_set" stay={stayEspaceAction} action={setCoverPhotoAction} className="cs-make-cover is-start">')
    expect(photos).toContain('{index > 0 && index < allowed && (')
    expect(read('lib/actions/esp-partenaire.ts')).toContain('\n  cover_set: setCoverPhotoAction,\n')
    // a phone tile is ~150px: the button sits at the foot, the tile's width, clear of «remove» in the top corner
    expect(CSS).toContain('.es-company .cs-make-cover.is-start {\n  top: auto;\n  bottom: 6px;\n  inset-inline: 6px;\n}')
    // no `back`: the action comes back to «Ma page», which the StayForm keeps on this screen with its message
    expect(bodyOf(ACTIONS, 'setCoverPhotoAction')).toContain('const page = spaceBack(form, locale)')
    expect(ACTIONS).toContain("return back.startsWith(`${base}/`) ? back : `${base}/vitrine`")
  })

  it('the photo count: a portfolio project photo does not take a work photo place', () => {
    const upload = bodyOf(read('lib/actions/partners.ts'), 'uploadPartnerPhotoAction')
    expect(upload).toContain(".is('article_id', null).is('project_id', null).eq('is_logo', false)")
  })

  it('the words, in both languages', () => {
    for (const d of [ar, fr]) {
      const w = d.v4espaces.page
      for (const key of ['logoAdd', 'logoChange', 'coverAdd', 'coverChange', 'makeCover', 'coverReplaces'] as const) expect(w[key], key).toBeTruthy()
      expect(w.pick.save && w.pick.cancel && w.pick.saving).toBeTruthy()
      expect(d.msg.cover_saved).toBeTruthy()
    }
    expect(fr.v4espaces.page.makeCover).toBe('Mettre en couverture')
  })
})

describe('the invoices on a phone: one row each, no sideways scroll', () => {
  const SUB = read('app/[locale]/fournisseur/(portal)/abonnement/page.tsx')

  it('ref + pack + amount + state + «Imprimer»; the words are on the invoice itself', () => {
    const rows = SUB.slice(SUB.indexOf('<ul id="my-invoice-rows"'), SUB.indexOf('</ul>', SUB.indexOf('<ul id="my-invoice-rows"')))
    for (const part of ['{ltr(i.ref)}', 'i.pack_name_fr', '{formatMoney(due, locale)}', '<Pill tone={tone[i.status]}>', '/fournisseur/abonnement/facture/${i.id}', '{p.print}']) expect(rows, part).toContain(part)
    expect(rows).not.toContain('<AmountWords')
    // what he owes: the net after the withholding, or the total with VAT
    expect(SUB).toContain("const due = i.status === 'cancelled' || !rs ? i.amount_ttc : rs.net")
  })

  it('the full table (HT, VAT, withholding, net, in words) from 1600 px; rows below (manager 10/12/2026: 1366–1536 laptops keep the rows)', () => {
    expect(SUB.indexOf('<ul id="my-invoice-rows"')).toBeLessThan(SUB.indexOf('<table id="my-invoices">'))
    expect(CSS).toContain('.es-company #invoices-fold .table-wrap {\n  display: none;\n}')
    expect(CSS).toMatch(/@media \(min-width: 1600px\) \{\n {2}\.es-company #my-invoice-rows \{\n {4}display: none;/)
  })
})
