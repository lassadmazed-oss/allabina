import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * Admin compact, part B (owner 08/12/2026, «admin compact»; agent 4: money, catalogue, settings). Each page fits 1366×768
 * and 375×812: no lede, the numbers in one strip, long lists scroll in their own box (components/admin/kit/Fit.tsx),
 * «new …» forms and rare actions in a sheet, secondary parts folded behind one line with their count.
 * Look only: the queries, the actions, the ids and the fields stay as they were.
 */

const read = (p: string) => readFileSync(p, 'utf8')
const page = (p: string) => read(`app/[locale]/admin/${p}/page.tsx`)
const css = read('styles/v4/admin-areas.css')

describe('the pieces of part B (styles/v4/admin-areas.css)', () => {
  it('a strip of numbers: one row on a wide screen, sliding sideways on a phone', () => {
    expect(css).toMatch(/\.aa-strip \{[^}]*grid-auto-flow: column;[^}]*overflow-x: auto;/)
    expect(css).toMatch(/@container \(min-width: 44rem\) \{\s*\.aa-strip \{\s*grid-auto-columns: minmax\(0, 1fr\);/)
    // a group keeps its id, its tiles join the one row
    expect(css).toMatch(/\.aa-strip > \.aa-group \{\s*display: contents;/)
  })

  it('a list’s own filters sit on the chips’ row; a shared form in a sheet keeps two columns at most', () => {
    expect(css).toMatch(/\.aa-filter \{[^}]*flex-wrap: wrap;/)
    expect(css).toMatch(/\.aa-sheet-form > form \{\s*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/)
  })

  it('no cut text: a long name wraps, it is never cut with «…» (tests/display.test.ts)', () => {
    for (const p of ['finances', 'factures', 'factures/[id]', 'depenses', 'kashf', 'packs', 'publicite']) expect(page(p), p).not.toContain('truncate')
  })

  it('a printable document scrolls in its box on screen, and prints whole', () => {
    expect(css).toMatch(/@media print \{\s*\.aa-doc\.ak-fit \{\s*max-height: none;\s*overflow: visible;/)
  })
})

describe('batch B1: money (finances, invoices, one invoice, expenses)', () => {
  it('no lede; the kit head', () => {
    for (const p of ['finances', 'factures', 'factures/[id]', 'depenses']) {
      const src = page(p)
      expect(src, p).not.toContain('lede=')
      expect(src, p).not.toContain('{f.lede}')
      expect(src, p).toContain('<PageHead')
      expect(src, p).toContain("import Fit from '@/components/admin/kit/Fit'")
    }
  })

  it('finances: the KPIs and the budget sums in ONE strip; the projects’ budget in its own box; the rest folded with counts', () => {
    const src = page('finances')
    expect(src).toContain('<div className="aa-strip" role="group" aria-label={f.title}>')
    expect(src).toContain('<div id="finance-kpis" className="aa-group">')
    expect(src).toContain('<div id="finance-metrics" className="aa-group">')
    expect(src).toContain('<Fit className="ak-fit--card ak-fit--duo" label={t.dashboard.budgetTitle}>')
    // the row opens the project's budget, as the old link did
    expect(src).toContain('href: `${base}/projets/${p.id}/budget`')
    // the packs & banners table and the links: one line each, with their count
    expect(src).toContain('{f.tableTitle} (<span className="num">{formatNumber(rows.length)}</span>)')
    expect(src).toContain('{f.moves} (<span className="num">{formatNumber(moves.length)}</span>)')
    expect(src.indexOf('id="finance-budget"')).toBeLessThan(src.indexOf('id="finance-table"'))
    // the hints under the tiles are read by screen readers only (F2: no help text on screen)
    expect(src).toContain('<span className="sr-only">{f.kpiExpensesHint}</span>')
  })

  it('invoices: export on the title row, the requests page behind «⋯»; statuses, month and search on ONE row; the list in its own box', () => {
    const src = page('factures')
    expect(src).toContain('<a id="invoice-export" href={`${base}/export')
    expect(src).toContain('more={<MoreItem href={`/${locale}/admin/abonnements`}')
    expect(src).toMatch(/<div className="ak-filterbar">\s*<Chips/)
    for (const id of ['invoice-filter', 'inv-month', 'inv-q', 'invoice-sums']) expect(src, id).toContain(`id="${id}"`)
    expect(src).toContain('<dl id="invoice-sums" className="aa-strip aa-strip--sums">')
    expect(src).toContain('<Fit className="ak-fit--card ak-fit--duo" label={s.invTitle}>')
    // the note on cancelled invoices only when one shows
    expect(src).toContain('{cancelled && <p className="mt-1.5 text-xs text-muted">{s.cancelledNote}</p>}')
  })

  it('one invoice: state and «mark paid» on the title row; the sheet of paper in its own box; «cancel» behind «⋯»', () => {
    const src = page('factures/[id]')
    expect(src).toContain('<Fit className="aa-doc" label={p.invoice}>')
    expect(src).toContain('<Sheet id={PAY_SHEET} title={p.markPaid}')
    // «نحب نفسخ الفاكتور» (Saif 11/12/2026): حتّى المسجّلة «تخلّصت» تتلغى — tests/facture-annulee-1112.test.ts
    expect(src).toContain('{cancellable ? <MoreItem label={p.cancelInvoice}>{cancelForm}</MoreItem> : null}')
    expect(src).toContain("const cancellable = canManage && invoice.status !== 'cancelled'")
    // the sheet comes back open when the payment form returned an error
    expect(src).toContain('defaultOpen={!!sp.err}')
    // the right to act is unchanged
    expect(src).toContain("const canManage = session.permissions.has('suppliers.invoices')")
    expect(src).toContain("const payable = canManage && invoice.status === 'issued'")
  })

  it('expenses: «new expense» in a sheet (open again on an error); the project filter on the title row; the ledger in its own box', () => {
    const src = page('depenses')
    expect(src).toContain('<Btn sheet={NEW_SHEET} kind="gold" size="sm">')
    expect(src).toContain('<Sheet id={NEW_SHEET} title={t.expenses.new}')
    expect(src).toContain('<ExpenseForm locale={locale} t={t} lots={lots} back={here} projects={projects} />')
    expect(src).toContain('<select id="f-project" name="project"')
    expect(src).toContain('<dl id="expenses-tax" className="aa-strip aa-strip--sums">')
    expect(src).toContain('<Fit className="ak-fit--card ak-fit--duo" label={t.expenses.title}>')
  })
})

describe('batch B1: money, the statement (kashf)', () => {
  const src = page('kashf')

  it('no lede; the kind, the site, the person and the date on the title’s row (same GET params)', () => {
    expect(src).not.toContain('lede=')
    expect(src.split('<PageHead').length - 1).toBe(2)
    expect(src).toMatch(/<div className="ak-filterbar">\s*\{modes\}\s*<form id="kashf-pick" className="aa-filter">/)
    expect(src).toMatch(/<div className="ak-filterbar">\s*\{modes\}\s*<form id="kashf-partner-pick" className="aa-filter">/)
    for (const name of ['chantier', 'personne', 'jusqua', 'partenaire']) expect(src, name).toContain(`name="${name}"`)
  })

  it('the statement scrolls in its own box and still prints whole; «pay» and «returned» open a sheet', () => {
    expect(src).toContain('<Fit className="aa-doc" label={k.title}>')
    expect(src).toContain('<article id="kashf-doc" className="print-doc')
    expect(src).toContain('<Btn sheet={PAY_SHEET} kind="gold" size="sm">')
    expect(src).toContain('<Btn sheet={RETURN_SHEET} kind="gold" size="sm">')
    // the rights are unchanged
    for (const right of ["const canPay = session.permissions.has('expenses.pay')", "const canReturn = session.permissions.has('expenses.advance')"]) expect(src).toContain(right)
  })
})

describe('batch B2: ads and packs', () => {
  it('ads: no lede; «new ad» in a sheet that opens again on its own errors; the anchors the actions return to stay', () => {
    const src = page('publicite')
    expect(src).not.toContain('lede=')
    expect(src).toContain('<Btn sheet={NEW_SHEET} kind="gold" size="sm">')
    expect(src).toContain('defaultOpen={!!sp.err && !NOT_NEW_AD.has(sp.err)}')
    for (const id of ['demandes', 'annonces', 'espaces', 'nouvelle', 'ads-list']) expect(src, id).toContain(`id="${id}"`)
    // the requests stay open while one waits; the prices open again on their own error or save
    expect(src).toContain('<details id="demandes" className="ak-fold scroll-mt-4" open={waiting > 0}>')
    expect(src).toContain("open={sp.err === 'amount_invalid' || sp.ok === 'saved'}")
    // the ads, photo-led, in their own box
    expect(src).toMatch(/<Fit label=\{a\.adsTitle\}>\s*<ul id="ads-list" className="aa-tiles">/)
  })

  it('packs: no lede, the links behind «⋯»; the list and the open panel share one screen-tall box; on a phone the list or the panel', () => {
    const src = page('packs')
    expect(src).not.toContain('lede=')
    expect(src).toMatch(/<Fit className="aa-packs-fit">\s*<div id="offres" data-panel=\{panel\} className="aa-packs/)
    expect(src).toContain('<div className="aa-panel">')
    // one box, not two side by side: each would count the other column as what sits under it and shrink
    expect(src.match(/<Fit[\s>]/g)).toHaveLength(1)
    expect(css).toMatch(/\.ak-fit\.aa-packs-fit \{\s*height: max\(var\(--fit-min, 220px\), calc\(100dvh - var\(--fit-off, 0px\)\)\);\s*overflow: hidden;/)
    expect(css).toMatch(/\.aa-packs-fit #pack-levels,\s*\.aa-packs-fit \.aa-panel \{\s*min-height: 0;\s*overflow-y: auto;/)
    expect(src).toContain('<details id="emails" className="ak-fold scroll-mt-4">')
    expect(css).toMatch(/\.aa-packs:not\(\[data-panel='none'\]\) > #pack-list \{\s*display: none;/)
  })
})

describe('batch B3: purchases (requests, orders, the printable order)', () => {
  it('the list: what waits a decision, requests and orders behind tabs, the open one in its own box; the filter on their row', () => {
    const src = page('achats')
    expect(src).not.toContain('lede=')
    // the sites' needs and transports waiting a decision open first (the notifications lead to #besoins / #transports)
    // a search from the admin box (?q=, 10/12/2026) opens the requests too
    expect(src).toContain("const list = sp.list === 'orders' ? 'orders' : sp.list === 'requests' || status || searched ? 'requests' : pendingCount > 0 ? 'pending' : 'requests'")
    expect(src).toMatch(/<Fit className="aa-pending-fit" label=\{t\.chantier\.needs\.pendingAll\}>\s*\{pendingNeeds\.length > 0 && <PendingNeedsCard/)
    expect(src).toContain('<input type="hidden" name="list" value="requests" />')
    // three tabs slide in their row instead of widening a phone's page
    expect(css).toMatch(/\.ak-filterbar > \.ak-tabs \{\s*flex: 999 1 18rem;\s*min-width: 0;/)
    // a link to an anchor inside a box (a notification to #transports) shows it once the box has its height
    const fit = readFileSync('components/admin/kit/Fit.tsx', 'utf8')
    expect(fit).toContain("if (target && box.contains(target)) requestAnimationFrame(() => target.scrollIntoView({ block: 'start' }))")
    // the tabs first on the filter row (after «بحث: …» when the list is searched, in one line with it)
    expect(src).toMatch(/<div className="ak-filterbar">\s*\{searched \? \(\s*<div className="ak-qline">\s*<SearchChip [^]*?<Tabs items=\{tabs\} [^]*?\) : \(\s*<Tabs items=\{tabs\}/)
    expect(src).toContain('<Fit className="ak-fit--card ak-fit--duo" label={t.purchases.requests}>')
    expect(src).toContain('<Fit className="ak-fit--card ak-fit--duo" label={t.purchases.orders}>')
  })

  it('a request: the next step on the title row, the budget in one strip, the materials in their box, the rest folded', () => {
    const src = page('achats/[id]')
    expect(src).not.toContain('lede=')
    expect(src).toContain('<dl id="request-budget" className="aa-strip aa-strip--sums"')
    expect(src).toContain('<Fit className="ak-fit--card ak-fit--duo" label={t.purchases.items}>')
    for (const id of ['request-suppliers', 'request-quotes', 'request-offers', 'request-documents']) expect(src, id).toMatch(new RegExp(`<details id="${id}" className="ak-fold"`))
    // «add a material», the decision and «create the order» open in a sheet; the forms and their ids are the same
    for (const sheet of ['NEW_ITEM_SHEET', 'DECIDE_SHEET', 'ORDER_SHEET']) expect(src, sheet).toContain(`<Sheet id={${sheet}}`)
    for (const id of ['ri-pick', 'ri-quantity', 'ri-unit', 'decide-note', 'order-supplier']) expect(src, id).toContain(`id="${id}"`)
    // the quotes keep their anchor (a supplier routed elsewhere comes back to #quotes)
    expect(src).toContain('<div id="quotes" ')
    expect(css).toMatch(/\.aa-strip--sums > div\[data-tone='warn'\] \{/)
  })

  it('an order: the next step on the title row, the totals in one strip, the lines in their box, the rest folded', () => {
    const src = page('commandes/[id]')
    expect(src).not.toContain('lede=')
    expect(src).toContain('<dl id="order-totals" className="aa-strip aa-strip--sums"')
    expect(src).toContain('<Fit className="ak-fit--card ak-fit--duo" label={t.purchases.orderLines}>')
    for (const id of ['order-params', 'order-deliveries', 'order-invoices', 'order-documents']) expect(src, id).toMatch(new RegExp(`<details id="${id}" className="ak-fold"`))
    for (const id of ['o-tax', 'o-vat', 'o-date', 'o-terms', 'o-notes', 'd-date', 'd-no', 'd-note', 'inv-no', 'inv-ttc']) expect(src, id).toContain(`id="${id}"`)
  })

  it('the printable order: the head off paper, the document in its box on screen and whole on paper', () => {
    const src = page('commandes/[id]/imprimer')
    expect(src).toMatch(/<div className="no-print">\s*<PageHead/)
    expect(src).toMatch(/<Fit className="aa-doc" label=\{t\.purchases\.documentTitle\}>\s*<article className="print-doc/)
  })

  it('no cut text on the purchase pages either', () => {
    for (const p of ['achats', 'achats/[id]', 'commandes/[id]', 'commandes/[id]/imprimer']) expect(page(p), p).not.toContain('truncate')
  })
})

describe('batch C1: catalogue (materials, categories, units, market prices)', () => {
  it('the materials list: the search and three filters on one row, the list in its own box, the pager under it', () => {
    const src = page('materiaux')
    expect(src).not.toContain('lede=')
    expect(src).toMatch(/<div className="ak-filterbar">\s*<form id="materials-filter" className="aa-filter" role="search">/)
    for (const id of ['f-q', 'f-cat', 'f-status', 'f-etat']) expect(src, id).toContain(`id="${id}"`)
    expect(src).toContain('<Fit className="ak-fit--card ak-fit--duo" label={t.materials.title}>')
    expect(src).toContain('<Pager page={page} hasNext={page < pages} hrefOf={pageHref} words={kit} />')
  })

  it('the material form: the four needed fields two a row, the optional ones behind one line (open once one is filled)', () => {
    const form = read('components/MaterialForm.tsx')
    expect(form).toContain('<div className="grid grid-cols-2 gap-3 @4xl:grid-cols-4">')
    expect(form).toContain('<details id="mat-more" className="ak-fold mb-0" open={filled > 0 || undefined}>')
    for (const id of ['mat-name-ar', 'mat-name-fr', 'mat-category', 'mat-unit', 'mat-brand', 'mat-manufacturer', 'mat-desc-ar', 'mat-desc-fr']) expect(form, id).toContain(`id="${id}"`)
    expect(page('materiaux/nouveau')).toContain('<PageHead back={{ href: `/${locale}/admin/materiaux`, label: t.materials.title }} title={t.materials.newTitle} />')
  })

  it('a material: the decision on the title row, the prices in one strip, every part folded behind one line with its count', () => {
    const src = page('materiaux/[id]')
    expect(src).not.toContain('lede=')
    expect(src).toContain('<dl id="price-state" className="aa-strip aa-strip--sums">')
    expect(src).toContain('<div className="ak-folds aa-folds aa-folds--grid aa-in-folds">')
    for (const id of ['material-references', 'material-card', 'material-photos', 'material-specs', 'material-documents', 'material-units', 'material-suppliers', 'material-prices', 'material-offers', 'material-history'])
      expect(src, id).toContain(`<details id="${id}" className="ak-fold">`)
    for (const sheet of ['INDICATIVE_SHEET', 'REFERENCE_SHEET', 'REFUSE_SHEET']) expect(src, sheet).toContain(`<Sheet id={${sheet}}`)
    expect(src).toContain('id="refuse-note"')
    // a fold's own card gives its title to the fold's line
    expect(css).toMatch(/\.aa-folds--grid > \.ak-fold\[open\] \{\s*grid-column: 1 \/ -1;/)
    expect(css).toMatch(/\.aa-in-folds \.ak-fold > div > section\.card > div:first-child > h2,[^{]*\{\s*display: none;/)
  })

  it('categories: the tree in its own box, the form in a sheet (`?edit=` opens it filled)', () => {
    const src = page('categories')
    expect(src).not.toContain('lede=')
    expect(src).toContain('<Fit className="ak-fit--card" label={t.categories.title}>')
    expect(src).toContain('defaultOpen={!!editing || !!sp.err}')
    for (const id of ['cat-name-ar', 'cat-name-fr', 'cat-code', 'cat-parent', 'cat-sort']) expect(src, id).toContain(`id="${id}"`)
  })

  it('units and market prices: their lists in ONE box, links to each under the title; a save comes back to its own list', () => {
    const units = page('unites')
    expect(units).toContain('<Fit className="ak-fit--card aa-panes" label={t.units.title}>')
    for (const id of ['unit-list', 'general', 'material']) expect(units, id).toContain(`<section id="${id}"`)
    expect(units).toContain('<input type="hidden" name="back" value={`${here}#general`} />')
    for (const id of ['unit-code', 'unit-symbol', 'unit-name-ar', 'unit-name-fr', 'unit-dimension', 'gconv-pair', 'gconv-factor']) expect(units, id).toContain(`id="${id}"`)
    const prices = page('prix-marche')
    expect(prices).toContain('<Fit className="ak-fit--card aa-panes" label={w.title}>')
    // the saves come back to #prix-<section> (lib/actions/hasiba.ts)
    expect(prices).toContain('<section key={cat} id={`prix-${cat}`}')
    expect(prices).toContain('<section id="prix-referentiel"')
    const form = read('components/PriceWatchForm.tsx')
    expect(form).toContain('<div className="grid grid-cols-2 gap-3 @4xl:grid-cols-4">')
    // the notes and the long descriptions fold behind one line with their count (a phone: the form fits one screen)
    expect(form).toMatch(/<details id="pw-more" className="ak-fold[^"]*">[\s\S]*text\('note_ar'\)[\s\S]*text\('spec_fr', true\)[\s\S]*<\/details>/)
    // the box holds its tables' hidden captions, or the lower ones lengthen the page
    expect(css).toMatch(/\.aa-panes \{\s*position: relative;\s*\}/)
    // editing a line on a phone: the title on one line, the name is in the form under it
    expect(page('prix-marche/[id]')).toMatch(/\{t\.priceWatch\.edit\}[\s\S]*<span className="aa-wide-only"> · \{locale === 'fr'/)
  })

  it('no lede left on the catalogue pages of this batch', () => {
    for (const p of ['materiaux', 'materiaux/nouveau', 'materiaux/[id]', 'categories', 'unites', 'prix-marche', 'prix-marche/nouveau', 'prix-marche/[id]']) {
      expect(page(p), p).not.toContain('lede=')
      expect(page(p), p).not.toContain('<PageHeader')
    }
  })
})

describe('batch C2: catalogue (work items, their ratios, labour and equipment rates, lots)', () => {
  it('work items: every lot in ONE box, a link to each under the title; «save» the one action, the rest behind «more»', () => {
    const src = page('postes')
    expect(src).toContain("const PRICES_FORM = 'postes-form'")
    // the save button stays in sight: it submits the prices form by its id
    expect(src).toContain('<button id="postes-save" type="submit" form={PRICES_FORM}')
    expect(src).toContain('<form id={PRICES_FORM} action={saveWorkItemPricesAction}>')
    expect(src).toContain('<Fit className="ak-fit--card aa-panes" label={t.postes.title}>')
    expect(src).toContain('<section key={lot.id} id={`lot-${lot.code}`}')
    expect(src).toContain('<a href={`#lot-${lot.code}`} className="ak-chip">')
    // the kit's one main action: the ratios and the new item's form behind «more» (a phone: the title keeps its room)
    expect(src).toContain('<MoreItem href={`/${locale}/admin/postes/nisab`} ai="calculator" label={t.metres.estimative.ratiosTitle} />')
    expect(src).toContain('<MoreItem label={t.postes.newTitle}>{newItemForm}</MoreItem>')
    expect(src).toContain('moreId="postes-more"')
    // the rule on the range at the top of the box, a phone too
    expect(src).toContain('<p className="aa-box-note">{t.postes.sourceNote}</p>')
    expect(css).toMatch(/\.aa-box-note \{[^}]*padding: 10px 14px 4px;/)
    for (const id of ['wi-code', 'wi-lot', 'wi-unit', 'wi-rate', 'wi-name-ar', 'wi-name-fr', 'wi-min', 'wi-max']) expect(src, id).toContain(`id="${id}"`)
  })

  it('the ratios: the items in one box, «save» on the title row', () => {
    const src = page('postes/nisab')
    expect(src).toContain('<button id="ratios-save" type="submit" form={FORM}')
    expect(src).toContain('<form id={FORM} action={saveEstimateRatiosAction}>')
    expect(src).toMatch(/<Fit className="ak-fit--card" label=\{e\.ratiosTitle\}>\s*<p className="aa-box-note">\{e\.ratiosLede\}<\/p>/)
    // back to the work items: the shell's crumb and arrow, not a second button that squeezed the title on a phone
    expect(src).not.toContain('{t.nav.workItems}')
  })

  it('labour and equipment: the three lists in ONE box, links to each; «set a rate» the one action, «new equipment» behind «more»', () => {
    const src = page('tarifs')
    expect(src).toContain('<Fit className="ak-fit--card aa-panes" label={t.rates.title}>')
    for (const id of ['labor', 'equipment', 'history']) expect(src, id).toContain(`<section id="${id}"`)
    expect(src).toMatch(/<Sheet\s+id=\{RATE_SHEET\}\s+title=\{t\.rates\.setRate\}/)
    expect(src).toContain('more={canManage ? <MoreItem label={t.rates.newEquipment}>{newEquipmentForm}</MoreItem> : undefined}')
    // a new specialty, folded under «set a rate»: add it, then give it its rate
    expect(src).toMatch(/<details className="ak-fold mt-4"[^>]*>\s*<summary>\{t\.rates\.newSpecialty\}<\/summary>/)
    for (const id of ['lr-category', 'lr-unit', 'lr-amount', 'lr-gov', 'lc-name-ar', 'lc-name-fr', 'eq-name-ar', 'eq-name-fr', 'eq-unit', 'eq-amount']) expect(src, id).toContain(`id="${id}"`)
    // an equipment's new rate stays on its row
    expect(src).toContain('id={`eq-${e.id}-amount`}')
    expect(css).toMatch(/\.aa-pane-hint--first \{[^}]*padding-inline: 14px;/)
  })

  it('lots: the list in its own box, the delete rule at its top, the form in a sheet (`?edit=` opens it filled)', () => {
    const src = page('lots')
    expect(src).toContain('<Fit className="ak-fit--card" label={t.lots.title}>')
    // whole, at the top of the box: a phone cut the line under the title with «…»
    expect(src).toContain('{canManage && <p className="aa-box-note">{t.lots.deleteHint}</p>}')
    expect(src).toMatch(/<Sheet\s+id=\{FORM_SHEET\}\s+title=\{editing \? t\.lots\.editTitle : t\.lots\.newTitle\}/)
    expect(src).toContain('defaultOpen={!!editing || !!sp.err}')
    for (const id of ['lot-name-ar', 'lot-name-fr', 'lot-sort', 'lot-part']) expect(src, id).toContain(`id="${id}"`)
    // a lot in use has no delete button: the database would refuse it
    expect(src).toContain('{used === 0 && (')
  })

  it('no lede left on the catalogue pages of this batch', () => {
    for (const p of ['postes', 'postes/nisab', 'tarifs', 'lots']) {
      expect(page(p), p).not.toContain('lede=')
      expect(page(p), p).not.toContain('<PageHeader')
      expect(page(p), p).not.toContain('<Card')
    }
  })
})

describe('batch C3: settings (account, log, tools, SMS, e-mails, users and roles, one person)', () => {
  it('account and log: no lede; the account in one card, the log in its own box', () => {
    const account = page('compte')
    expect(account).toContain('<PageHead title={a.title} />')
    expect(account).toContain('<Card title={session.fullName}>')
    for (const id of ['temp-password', 'account-email', 'acc-current', 'acc-password', 'acc-password2'])
      expect(account, id).toContain(`id="${id}"`)
    const log = page('journal')
    expect(log).toContain('<Fit className="ak-fit--card" label={t.journal.title}>')
    expect(log).toContain('<Empty ai="shield" title={t.journal.empty} />')
  })

  it('tools: the search on the title’s row, every group in its own box', () => {
    const src = page('outils')
    expect(src).toMatch(/<div className="ak-filterbar">\s*<form id="tools-search" role="search" className="aa-filter">/)
    expect(src).toContain('<Fit className="ak-fit--card" label={e.allPages}>')
    expect(src).toContain('id="tools-groups"')
  })

  it('SMS: «settings» the one action, in a sheet (open again on an error); the counts in one strip; the log in its own box', () => {
    const src = page('sms')
    expect(src).toContain('<Btn sheet={SETTINGS_SHEET} kind="gold" size="sm">')
    expect(src).toMatch(/<Sheet\s+id=\{SETTINGS_SHEET\}/)
    expect(src).toContain('defaultOpen={!!sp.err}')
    // one strip still, wrapping two by two on a phone instead of sliding off the edge (manager 10/12/2026)
    expect(src).toContain('<dl id="sms-counts" className="aa-strip aa-strip--sums aa-strip--wrap">')
    expect(src).toContain('<Fit className="ak-fit--card aa-panes" label={s.logTitle}>')
    for (const id of ['sms-state', 'sms-env', 'sms-log', 'sms-enabled', 'sms-gate', 'sms-sender', 'sms-save'])
      expect(src, id).toContain(`id="${id}"`)
  })

  it('e-mails: «save» on the title row (its fields join the form by `form=`); test, roles, cases and outbox in ONE box, a link to each', () => {
    const src = page('emails')
    expect(src).toContain('<button id="emails-save" type="submit" form={SETTINGS_FORM}')
    expect(src).toContain('<form id={SETTINGS_FORM} action={saveEmailSettingsAction} hidden>')
    expect(src).toContain('<Fit className="ak-fit--card aa-panes" label={m.title}>')
    // the actions come back to #roles and #test (lib/actions/emails.ts): the box scrolls to them
    for (const id of ['test', 'roles', 'cases', 'outbox']) expect(src, id).toContain(`<section id="${id}"`)
    expect(src.match(/form=\{SETTINGS_FORM\}/g)?.length ?? 0).toBeGreaterThanOrEqual(3)
    for (const id of ['email-state', 'email-main', 'test-to', 'test-role', 'role-emails', 'emails-outbox'])
      expect(src, id).toContain(`id="${id}"`)
  })

  it('users and roles: «add a member» the one action, in a sheet (open again on its search); team, matrix, new account and templates in ONE box', () => {
    const src = page('utilisateurs')
    expect(src).toContain('<Btn sheet={OPEN_SHEET} kind="gold" size="sm">')
    expect(src).toMatch(/<Sheet\s+id=\{OPEN_SHEET\}/)
    expect(src).toContain('defaultOpen={!!sp.tel}')
    expect(src).toContain('<Fit className="ak-fit--card aa-panes" label={t.users.title}>')
    for (const href of ['#team', '#roles-matrix', '#new-staff', '#role-templates']) expect(src, href).toContain(`href: '${href}'`)
    expect(src).toMatch(/<details id="new-staff" className="ak-fold mb-0"[^>]*>/)
    expect(src).toContain('<details id="role-templates" className="ak-fold mb-0">')
    for (const id of ['team-members', 'roles-matrix-table', 'u-name', 'u-email', 'u-password']) expect(src, id).toContain(`id="${id}"`)
  })

  it('one person: the name as the title; tasks, roles, sites and rights in ONE box, each rights group folded with what he holds', () => {
    const src = page('utilisateurs/[id]')
    expect(src).toContain('<PageHead title={user.full_name as string} kicker={r.title}>')
    expect(src).toContain('<Fit className="ak-fit--card aa-panes" label={r.title}>')
    expect(src).toContain('<section id="taches" aria-label={t0.title} className="scroll-mt-1">')
    for (const id of ['rights-roles', 'sites', 'rights']) expect(src, id).toContain(`<Part id="${id}"`)
    expect(src).toContain('<div className="ak-folds aa-folds aa-folds--grid">')
    // held/all, read left to right in Arabic too (each number is isolated: without dir the fraction reads backwards)
    expect(src).toContain('<small className="num text-muted" dir="ltr">')
    expect(src).toContain('{formatNumber(group.rows.filter((p) => held.has(p.code)).length)}/{formatNumber(group.rows.length)}')
    for (const id of ['taches-people', 'taches-tel', 'taches-kind', 'rights-sites']) expect(src, id).toContain(`id="${id}"`)
    expect(src).toContain('<form action={setUserPermissionsAction} id="rights-form">')
  })

  it('no lede left on the settings pages', () => {
    for (const p of ['compte', 'journal', 'outils', 'sms', 'emails', 'utilisateurs', 'utilisateurs/[id]']) {
      expect(page(p), p).not.toContain('lede=')
      expect(page(p), p).not.toContain('<PageHeader')
    }
  })
})
