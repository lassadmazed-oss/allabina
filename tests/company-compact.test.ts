import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * The company space (/fournisseur), compact (agent 3; manager 09/12/2026): every page fits 375×812 and 1366×768 with
 * its data and when empty. The space's own kit: one head row (DoorHead) with the one action; add forms are sheets;
 * optional fields fold under one line. Look only: the forms, actions, field names and data stay the same.
 */
const read = (p: string) => readFileSync(p, 'utf8')
const P = 'app/[locale]/fournisseur/(portal)'
const css = read('styles/v4/company-space.css')

describe('company compact — batch 1', () => {
  it('the frame: the company styles load after the space styles; the body loses the tab-bar padding the frame already has', () => {
    expect(read('app/[locale]/fournisseur/layout.tsx')).toContain("import '@/styles/v4/espaces.css'\nimport '@/styles/v4/company-space.css'\n")
    expect(css).toContain('@media (max-width: 1023.98px) {\n  body:has(.es-company [data-tabbar]) {\n    padding-bottom: 0;')
    // every rule stays inside the company frame: the client's and the worker's spaces are not touched
    for (const rule of css.split('}').filter((r) => r.includes('{'))) {
      // the innermost selector, under any @media / @supports and after any comment
      const head = rule.slice(0, rule.lastIndexOf('{'))
      const selector = head.slice(Math.max(head.lastIndexOf('{'), head.lastIndexOf('*/')) + 1).trim()
      expect(selector, selector).toContain('.es-company')
    }
    // the frame itself keeps the room for the door bar
    expect(read('styles/v4/espaces.css')).toContain('.es-main { min-width: 0; padding: 10px 12px calc(var(--tabs-h) + 16px); }')
  })

  it('portfolio (architect): the projects first; «add a project» and the work groups are sheets, with the same forms', () => {
    const src = read(`${P}/portfolio/page.tsx`)
    expect(src).not.toContain('PageHeader')
    expect(src).toContain('<DoorHead title={n.portfolioTitle} lead={quota}>')
    expect(src).toContain('<SheetOpen target={ADD} id="portfolio-add-open"')
    expect(src).toContain('<Sheet id={ADD} title={n.projectAdd} kicker={quota} closeLabel={v.frame.close} tall>')
    expect(src).toContain('<form action={createPartnerProjectAction} className="es-form" id="portfolio-add">')
    expect(src).toContain('<SheetOpen target={COLLECTIONS} id="portfolio-collections-open"')
    expect(src).toContain('<form action={createCollectionAction} className="es-form" id="portfolio-collection-add">')
    expect(src).toContain('<Empty icon="blueprint" title={n.projectEmpty} text={n.portfolioLede} id="portfolio-empty" />')
    for (const name of ['name="title"', 'name="title_fr"', 'name="collection_id"', 'name="governorate_code"', 'name="year"', 'name="area_m2"', 'name="roles"', 'name="summary"', 'name="name_fr"', 'name="category"'])
      expect(src, name).toContain(name)
  })

  it('designs (architect): «a design in a minute» is a sheet; the designs are kit rows, not a table that scrolled sideways', () => {
    const src = read(`${P}/modeles/page.tsx`)
    expect(src).not.toContain('PageHeader')
    expect(src).not.toContain('<table')
    expect(src).toContain('<SheetOpen target={QUICK} id="model-quick-open"')
    expect(src).toContain('<Sheet id={QUICK} title={e.modelQuick} kicker={e.modelQuickLede} closeLabel={t.v4espaces.frame.close}>')
    expect(src).toContain('<StayForm id="quick-model" name="model" stay={stayEspaceAction} action={quickModelAction} className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2.5">')
    expect(src).toContain('<div className="es-rows" id="my-designs">')
    expect(src).toContain('id={`row-${m.id}`}')
  })

  it('a contact (any company): the one-row head, no lede', () => {
    const src = read(`${P}/contacts/[id]/page.tsx`)
    expect(src).not.toContain('PageHeader')
    expect(src).toContain('<DoorHead title={lead.article ? d.replyTitle : d.contactTitle} />')
  })

  it('referral: the list (or its empty state) on the page; the form is a sheet with the same fields', () => {
    const src = read(`${P}/parrainage/page.tsx`)
    expect(src).not.toContain('PageHeader')
    expect(src).toContain('<SheetOpen target={REFER} id="referral-open"')
    expect(src).toContain('<Empty icon="handshake" title={r.none} text={r.lede} id="referral-empty" />')
    expect(src).toContain('<StayForm id="referral-form" name="refer" stay={stayEspaceAction} action={referPartnerAction} className="es-form">')
    for (const name of ['name="company_name"', 'name="trade"', 'name="governorate"', 'name="contact_name"', 'name="phone"', 'name="email"', 'name="note"']) expect(src, name).toContain(name)
  })

  it('a detailed item: what an item needs stays open; the optional fields fold under one line that names them', () => {
    const src = read(`${P}/articles/nouvelle/page.tsx`)
    expect(src).not.toContain('PageHeader')
    expect(src).toContain('const extra = [n.catalogSelect, n.stageLabel, n.deliveryNoteLabel, c.family, c.description].join(')
    const fold = src.slice(src.indexOf('<details id="a-more"'), src.indexOf('</details>', src.indexOf('<details id="a-more"')))
    for (const id of ['a-catalog', 'a-stage', 'a-delivery', 'a-family', 'a-description', 'a-name-fr', 'a-description-fr']) expect(fold, id).toContain(`id="${id}"`)
    // nothing required hides in the fold
    expect(fold).not.toMatch(/\brequired\b/)
    const open = src.slice(src.indexOf('<StayForm id="detailed-item"'), src.indexOf('<details id="a-more"'))
    for (const id of ['a-name', 'a-category', 'a-price', 'a-supply-mode', 'a-availability']) expect(open, id).toContain(`id="${id}"`)
  })

  it('my page: «no photos yet» is one band, inside the company frame only', () => {
    expect(css).toContain('.es-company #photos > .es-empty {\n  grid-template-columns: auto minmax(0, 1fr);')
  })

  it('reference projects (supplier): the projects first; the add form is a sheet with the same fields', () => {
    const src = read(`${P}/projets/page.tsx`)
    expect(src).not.toContain('PageHeader')
    expect(src).toContain('<SheetOpen target={ADD} id="ref-project-add-open"')
    expect(src).toContain('<form action={createPartnerProjectAction} className="es-form" id="ref-project-add">')
    expect(src).toContain('<input type="hidden" name="kind" value="reference" />')
    expect(src).toContain('<Empty icon="crane" title={n.refProjectEmpty} text={n.refProjectsLede} id="ref-projects-empty" />')
  })

  it('subscription: the invoices fold under one line on a phone (a card from 1024px); the referral box folds with its count', () => {
    const src = read(`${P}/abonnement/page.tsx`)
    expect(src).not.toContain('PageHeader')
    expect(src).toContain('<DoorHead title={e.title} />')
    expect(src).toContain('<details id="invoices-fold" className="cs-fold is-wide-open">')
    expect(src).toContain('<details id="parrainage" className="cs-fold mt-3 scroll-mt-28">')
    expect(src).toContain('{e.referTitle} <small>{fill(e.referJoined, { n: formatNumber(referred.length) })}</small>')
    // the table itself is unchanged (its columns are pinned elsewhere), inside the fold
    const fold = src.slice(src.indexOf('<details id="invoices-fold"'), src.indexOf('</details>', src.indexOf('<details id="invoices-fold"')))
    expect(fold).toContain('<table id="my-invoices">')
    expect(fold).toContain('<Link id="my-statement-link"')
    // open from 1024px only where the browser opens a <details> by CSS; elsewhere it stays a fold you can click
    expect(css).toContain('@supports selector(::details-content) {\n  @media (min-width: 1024px) {\n    .es-company .cs-fold.is-wide-open > summary {')
    expect(css).toContain('.es-company .cs-fold.is-wide-open::details-content {\n      display: block;\n      content-visibility: visible;')
  })

  it('counts read left to right in Arabic too («0/2», not «2/0»)', () => {
    for (const f of ['portfolio', 'projets']) {
      const src = read(`${P}/${f}/page.tsx`)
      expect(src, f).toContain('<span className="num" dir="ltr">')
      expect(src, f).toContain('ltr(`${formatQuantity(projects.length)}/${formatQuantity(')
    }
  })
})

describe('company compact — batch 2', () => {
  it('choosing a pack: the one-row head; on a phone the packs swipe side by side, what a pack gives folds (open from 1024px)', () => {
    const src = read(`${P}/abonnement/packs/page.tsx`)
    expect(src).not.toContain('PageHeader')
    expect(src).toContain('<DoorHead title={e.choiceTitle} lead={e.choiceLede} />')
    expect(src).toContain('<details className="cs-perks is-wide-open mt-2">')
    // the same benefits and the same request form: the pack, the period (two chips), the button
    expect(src).toContain('<PackBenefits pack={pack} audience={audience} t={t} dense locale={locale} welcomed={welcomed} />')
    expect(src).toContain('<fieldset className="cs-periods">')
    expect(src).toContain('type="radio" name="period" value={period} defaultChecked={index === 0}')
    expect(css).toContain('@media (max-width: 1023.98px) {\n  .es-company #pack-choices {\n    display: flex;')
    expect(css).toContain('scroll-snap-type: x mandatory;')
    // a short desktop screen shows a pack's first 6 lines and «all it gives» under them; a taller one all of it
    expect(css).toContain('@media (min-width: 1024px) and (max-height: 899.98px) {\n    .es-company .cs-perks.is-wide-open:not([open]) li:nth-child(n + 7) {')
    const dict = read('lib/i18n/esp-partenaire.ts')
    for (const k of ['choicePerks:', 'choicePerksAll:']) expect(dict.split(`\n    ${k} '`).length - 1, k).toBe(2)
  })

  it('steps 2 and 3 of my page: the space\'s one-row head; the public page still opens in a new tab with rel="opener"', () => {
    const head = read('components/partenaire/StepHead.tsx')
    expect(head).toContain('<DoorHead')
    expect(head).toContain('<span id="step-of">')
    expect(head).toContain('<Link id="view-public" href={publicHref} target="_blank" rel="opener"')
  })

  it('step 2 (hours and place): the pin and the maps link fold under one line, open on their error; «add a branch» is a sheet', () => {
    const src = read(`${P}/vitrine/lieu/page.tsx`)
    expect(src).toContain(`<details id="pin" className="cs-fold scroll-mt-28" open={sp.err === 'pin_invalid' || sp.err === 'maps_invalid'}>`)
    const pin = src.slice(src.indexOf('<details id="pin"'), src.indexOf('</details>', src.indexOf('<details id="pin"')))
    expect(pin).toContain('<MapPicker idPrefix="v-pin" lat={lat} lng={lng} labels={t.shuraka.pin} />')
    expect(pin).toContain('<input id="v-maps" name="maps_url"')
    // the architect's zones, missions and availability: one fold, the same fields
    expect(src).toContain('<details id="missions" className="cs-fold scroll-mt-4">')
    expect(src).toContain('<input type="hidden" name="missions" value="1" />')
    // the branches: their list on the page, the add form in a sheet
    expect(src).toContain('<SheetOpen target={BRANCH} id="branch-add-open"')
    const sheet = src.slice(src.indexOf('<Sheet id={BRANCH}'))
    expect(sheet).toContain('<StayForm name="branch" stay={stayEspaceAction} action={addPartnerBranchAction} reset')
    expect(sheet).toContain('id="branches-price"')
  })

  it('a design (architect): the one-row head with its state; «add an image» is a sheet; the design\'s data fold under one line', () => {
    const src = read(`${P}/modeles/[id]/page.tsx`)
    expect(src).not.toContain('PageHeader')
    expect(src).toContain('<DoorHead')
    expect(src).toContain('<Pill tone={TONE[state]}>{a.status[state]}</Pill>')
    expect(src).toContain('<SheetOpen target={ADD} id="model-image-open"')
    const sheet = src.slice(src.indexOf('<Sheet id={ADD}'))
    expect(sheet).toContain('<form action={uploadMyModelImageAction} className="grid gap-3">')
    expect(sheet).toContain('<input id="mi-file" name="file" type="file" required')
    expect(src).toContain('<details id="model-data" className="cs-fold mt-3">')
    expect(src).toContain('<ModelForm locale={locale} t={t} model={model} action={saveMyModelAction} simple disabled={!editable} />')
  })

  it('steps 2 and 3 on a phone: only the step you are on keeps its name, the public-page link is its arrow (names kept for readers)', () => {
    expect(css).toContain('.es-company #page-steps > li:not(:has([aria-current])) a > span.min-w-0 {\n    position: absolute;')
    expect(read('components/partenaire/StepHead.tsx')).toContain('<span className="cs-label">{d.viewPublic}</span>')
    expect(css).toContain('.es-company #view-public .cs-label {\n    position: absolute;')
  })

  it('an invoice to print: the head off paper; on screen the sheet scrolls in its own box, on paper it prints whole', () => {
    const src = read(`${P}/abonnement/facture/[id]/page.tsx`)
    expect(src).toContain('<div className="no-print">\n        <DoorHead title={t.partners.invoice} lead={ltr(invoice.ref)}>')
    expect(src).toContain('<div className="cs-doc">')
    expect(css).toContain('@media print {\n  .es-company .cs-doc {\n    max-height: none;\n    overflow: visible;')
  })

  it('my statement: the one-row head with «print», the date on one line; the statement in its own box on screen', () => {
    const src = read(`${P}/abonnement/kashf/page.tsx`)
    expect(src).not.toContain('PageHeader')
    expect(src).toContain('<form id="my-statement-pick" className="mb-3 flex flex-wrap items-center gap-2">')
    expect(src).toContain('<input id="my-statement-until" name="jusqua" type="date"')
    expect(src).toContain('<div className="cs-doc">\n          <PartnerStatementDoc id="my-statement"')
  })

  it('a save error on a field inside a closed fold opens the fold first', () => {
    expect(read('components/PartnerPageLive.tsx')).toContain("const fold = el.closest('details')\n    if (fold && !fold.open) fold.open = true\n    el.scrollIntoView(")
  })
})

describe('company compact — the pages no commit had touched since 08/12 (manager 09/12)', () => {
  it('a mission (architect): the one-row head carries the next step; every form is a sheet with the same fields and actions', () => {
    const src = read(`${P}/missions/[ref]/page.tsx`)
    expect(src).not.toContain('PageHeader')
    expect(src).toContain('<DoorHead\n        id="mission-head"')
    expect(src).toContain('<SheetOpen target={OFFER} id="offer-open"')
    for (const [sheet, form] of [
      ['OFFER', '<form id="offer-form" action={offerMissionAction}'],
      ['PROVISIONAL', '<form id="provisional-form" action={provisionalMissionAction}'],
      ['CLARIFY', '<form id="clarify-form" action={clarifyMissionAction}'],
      ['DECLINE', '<form id="decline-form" action={declineMissionAction}'],
      ['UPLOAD', '<form id="upload-form" action={uploadMissionDocumentAction}'],
      ['DELIVER', '<form id="deliver-form" action={deliverMissionAction}'],
    ]) {
      const at = src.indexOf(`<Sheet id={${sheet}}`)
      expect(at, sheet).toBeGreaterThan(0)
      expect(src.slice(at, src.indexOf('</Sheet>', at)), sheet).toContain(form)
    }
    for (const field of ['name="offer_scope"', 'name="offer_due"', 'name="offer_fee_ht"', 'name="offer_note"', 'name="body" required', 'name="note" required', 'name="title"', 'name="kind"'])
      expect(src, field).toContain(field)
    // the messages: one line with the count on a phone, a card from 1024px, open right after a question; the older ones fold
    expect(src).toContain(`<details id="clarify" className="cs-fold is-wide-open scroll-mt-4" open={sp.ok === 'mission_clarification_sent'}>`)
    expect(src).toContain('<details className="cs-mission-older">')
    expect(css).toContain('.es-company .cs-mission-msgs > li.is-team {')
  })

  it('«check your email»: one card, the resend under a line (anchor kept); a message about the link takes the opening line\'s place', () => {
    const src = read('app/[locale]/fournisseur/inscription/verifier/page.tsx')
    expect(src).toContain('<section id="resend" className="mt-4 scroll-mt-4 border-t border-line pt-4">')
    expect(src).toContain('{!sp.ok && !sp.err && <p className="mt-2 text-sm leading-6 text-ink">{c.verifyLede}</p>}')
    expect(src).not.toContain('<Banner')
  })

  it('a request for prices (supplier): the head carries «make an offer»; the four answers are sheets with the same fields and actions', () => {
    const src = read(`${P}/demandes/[id]/page.tsx`)
    expect(src).not.toContain('PageHeader')
    expect(src).toContain('<SheetOpen target={OFFER} id="rfq-offer-open"')
    for (const [sheet, form] of [
      ['OFFER', '<form id="rfq-offer-form" action={submitQuoteAction}'],
      ['DETAILS', '<form id="rfq-details-form" action={requestRfqDetailsAction}'],
      ['DECLINE', '<form id="rfq-decline-form" action={declineRfqAction}'],
    ]) {
      const at = src.indexOf(`<Sheet id={${sheet}}`)
      expect(at, sheet).toBeGreaterThan(0)
      expect(src.slice(at, src.indexOf('</Sheet>', at)), sheet).toContain(form)
    }
    for (const field of ['name={`price_${i.id}`}', 'name={`alt_${i.id}`}', 'name="supply_mode"', 'name="delivery_days"', 'name="valid_until"', 'name="payment_terms"', 'name="note"', 'name="body" required', 'name="reason" required'])
      expect(src, field).toContain(field)
    expect(src).toContain('name="response_kind" value="quote"')
    expect(src).toContain('name="response_kind" value="alternative"')
    // the lines are rows, «12 Heure × 45,500 DT», never a table that scrolled sideways on a phone
    expect(src).not.toContain('<table')
    expect(src).toContain('<ul id="rfq-items" className="cs-lines">')
    // «your answer» and the messages in one fold, open right after a question (the action lands on #rfq-details)
    expect(src).toContain(`<details id="rfq-actions" className="cs-fold is-wide-open scroll-mt-4" open={sp.ok === 'rfq_details_sent'}>`)
    expect(src).toContain('<ul id="rfq-details" className="cs-mission-msgs cs-rfq-msgs scroll-mt-4">')
    // the supplier's own message is «my message», not «my offer» (sweep on :3302, 10/12/2026)
    expect(src).toContain("{msg.sender_kind === 'team' ? n.rfqTeamReply : n.rfqMyMessage} ·")
    expect(src).not.toContain('t.portal.quoteTitle} ·')
  })

  it('an order (supplier): the state and the dates on the head\'s line; the lines, the total and the terms on one card, as rows', () => {
    const src = read(`${P}/commandes/[id]/page.tsx`)
    expect(src).not.toContain('PageHeader')
    expect(src).not.toContain('<table')
    expect(src).toContain('<ul id="order-lines" className="cs-lines">')
    expect(src).toContain('<p id="order-total" className="cs-lines-total">')
    expect(css).toContain('.es-company .cs-lines > li {\n  display: grid;\n  grid-template-columns: minmax(0, 1fr) minmax(0, 44%);')
  })
})
