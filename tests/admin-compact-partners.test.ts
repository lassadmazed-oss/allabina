import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * Admin compact, part B — the partners door (agent 3; owner 08/12/2026, manager 09/12/2026): every admin page fits 1366×768 / 375×812 where it can; long
 * lists scroll in their own box (kit Fit); state and next action first; secondary parts fold behind one line with a count;
 * no ledes; filters in ONE row. Look only: the forms, actions and data stay the same.
 */
const read = (p: string) => readFileSync(p, 'utf8')
const A = 'app/[locale]/admin'

describe('admin compact, partners — batch 1: partners', () => {
  const pages = {
    prestataires: read(`${A}/prestataires/page.tsx`),
    modeles: read(`${A}/modeles/page.tsx`),
    choix: read(`${A}/choix/page.tsx`),
    abonnements: read(`${A}/abonnements/page.tsx`),
    publications: read(`${A}/publications/page.tsx`),
  }
  const board = read('components/admin/areas/partners/PartnersBoard.tsx')

  it('the old header with its lede is gone: the kit head, the kit notice, the list in a box that scrolls', () => {
    for (const [name, page] of Object.entries(pages)) {
      expect(page, name).not.toContain('PageHeader')
      expect(page, name).not.toMatch(/\blede=\{/)
      expect(page, name).not.toContain('<Flash ')
      expect(page, name).toContain('<PageHead')
      expect(page, name).toContain('<Notice ok={sp.ok} err={sp.err} t={t} />')
      expect(page, name).toContain("import Fit from '@/components/admin/kit/Fit'")
      expect(page, name).toMatch(/<Fit [^>]*label=/)
    }
    expect(board).toContain("import Fit from '@/components/admin/kit/Fit'")
    expect(board).toContain('<Fit className="ak-fit--card ak-fit--duo" label={focus ?? tabLabel(tab)} min={260}>')
    expect(board).toContain('<Fit className="ak-fit--card ak-fit--duo" label={a.title} min={260}>')
  })

  it('partners board: no subtitle; search, filters and groups on one row; the 4 counts as small tiles', () => {
    expect(board).not.toContain('sub={w.sub}')
    const bar = board.slice(board.indexOf('<div className="ak-filterbar">'), board.indexOf('</PageHead>'))
    expect(bar).toContain('<Search')
    expect(bar).toContain('<Btn sheet="filters"')
    expect(bar).toContain('<Chips label={w.groupsLabel} items={groupChips} />')
    expect(board).toContain('<div className="akb-tiles">')
    expect(board).toContain("import '@/styles/v4/admin-compact-partners.css'")
    const css = read('styles/v4/admin-compact-partners.css')
    expect(css).toContain('.akb-tiles .ak-stat-h {\n  display: none;')
    expect(css).toContain('grid-template-columns: repeat(4, minmax(0, 1fr));')
    // the search row may shrink: in French on a phone it was 10px wider than the screen
    expect(css).toContain('.ak-filterbar > .aa-search {\n  flex: 1 1 18rem;\n  min-width: 0;')
  })

  it('labs: kinds as one row of chips, a short card each (two in a row), its details and form folded, «add» in a sheet', () => {
    const p = pages.prestataires
    expect(p).toContain('<Chips')
    expect(p).toContain('<ul id="providers" className="grid gap-2 @3xl:grid-cols-2">')
    expect(p).toContain('<details className="mt-1.5 text-sm">')
    expect(p).toContain('<Sheet id="new-provider"')
    expect(p).toContain('<Btn sheet="new-provider"')
    // same actions, same fields
    expect(p).toContain('<form action={setProviderStatusAction}')
    expect(p).toContain('<form action={addProviderAction}>')
    expect(p).toContain('{p.sourceContact}')
  })

  it('models: the cards first, 2 in a row on a phone; the home-page numbers folded with their count; «new» in a sheet', () => {
    const p = pages.modeles
    expect(p).toContain('<details id="model-settings" className="ak-fold')
    expect(p.indexOf('id="model-settings"')).toBeLessThan(p.indexOf('<Fit '))
    expect(p).toContain('className="grid grid-cols-2 gap-2 @3xl:grid-cols-3 @5xl:grid-cols-4"')
    expect(p).toContain('<Sheet id="new-model"')
    expect(p).toContain('<ModelForm locale={locale} t={t} />')
  })

  it('choices: what waits for a decision first; the categories table folded with its count', () => {
    const p = pages.choix
    expect(p.indexOf('id="articles-to-decide"')).toBeLessThan(p.indexOf('id="categories"'))
    expect(p).toContain('<details id="categories" className="ak-fold')
    expect(p).toContain('{c.categoriesTitle} <span className="num text-muted">· {formatQuantity(categories.length)}</span>')
  })

  it('pack requests: the requests in their box; each kind of follow-up and the running ones folded with a count', () => {
    const p = pages.abonnements
    expect(p).toContain('<Fit className="mb-2.5" label={s.requestsTitle} min={300}>')
    expect(p).toContain('<details key={kind} id={`suivi-${kind}`} className="ak-fold scroll-mt-4"')
    expect(p).toContain('{s.runningTitle} <span className="num text-muted">· {formatQuantity(running.length)}</span>')
    // the follow-up's own anchor stays (the note form sends you back to #suivi)
    expect(p).toContain('<div id="suivi" className="ak-folds scroll-mt-4">')
  })

  it('import and pitch: the kit head with a way back, no lede; the pitch names the prospect on the title line', () => {
    const imp = read(`${A}/prospection/import/page.tsx`)
    const pitch = read(`${A}/prospection/presentation/page.tsx`)
    for (const [name, page] of Object.entries({ imp, pitch })) {
      expect(page, name).not.toContain('PageHeader')
      expect(page, name).not.toMatch(/\blede=\{/)
      expect(page, name).toContain('<PageHead')
    }
    expect(imp).toContain('back={{ href: `/${locale}/admin/fournisseurs`, label: t.v4adminAreas.board.title }}')
    expect(imp).toContain('<ImportProspectsForm')
    expect(pitch).toContain('sub={prospect ? `${prospect.company_name} · ${prospect.ref}` : undefined}')
    expect(pitch).toContain('<MoreItem href={`/${locale}/admin/abonnements`} ai="handshake" label={c.toSubs} />')
    expect(pitch).toContain('<CommercialPitch')
  })

  it('posts: the kit tabs; each post its state and buttons first, the three previews folded behind one line', () => {
    const p = pages.publications
    expect(p).toContain('<Tabs label={s.title}')
    expect(p).toContain('<details className="mt-2 rounded-xl border border-line">')
    expect(p).toContain("{shown.map((channel) => s.channels[channel]).join(' · ')}")
  })
})

describe('admin compact, partners — batch 2: the partners sub-pages', () => {
  const opening = read(`${A}/prospection/ouverture/page.tsx`)
  const report = read(`${A}/prospection/rapport/page.tsx`)
  const pack = read(`${A}/prospection/[ref]/pack/page.tsx`)
  const model = read(`${A}/modeles/[id]/page.tsx`)
  const montage = read(`${A}/montage/[id]/page.tsx`)

  it('no old header, no lede: the kit head with a way back', () => {
    for (const [name, page] of Object.entries({ opening, report, pack, model, montage })) {
      expect(page, name).not.toContain('PageHeader')
      expect(page, name).not.toMatch(/\blede=\{/)
      expect(page, name).toContain('<PageHead')
      expect(page, name).toMatch(/back=\{\{ href: /)
    }
  })

  it('opening: the verdict and the two goals first; each of the four conditions folded behind ✓/✗ and its number', () => {
    expect(opening.indexOf('id="opening-verdict"')).toBeLessThan(opening.indexOf('id="opening-suppliers"'))
    expect(opening.match(/<details className="ak-fold"/g)?.length).toBe(4)
    for (const id of ['opening-categories', 'opening-architects-types', 'opening-examples', 'opening-trials']) expect(opening).toContain(`id="${id}"`)
    expect(opening).toContain('<form action={saveOpeningSettingsAction}')
    // the ~45 core categories in columns, 2 on a phone (the picker opens by itself until some are chosen)
    expect(opening).toContain('<div className="grid grid-cols-2 gap-x-3 gap-y-1.5 @3xl:grid-cols-3 @5xl:grid-cols-4">\n                    {SUPPLIER_CATEGORIES.map((c) => (')
  })

  it('weekly report: the week on the title line, arrows and governorate in one row, small tiles; the rest folded, whole on paper', () => {
    expect(report).toContain('sub={period}')
    expect(report).toContain('<nav id="report-week" className="no-print flex flex-wrap items-center gap-2">')
    expect(report).toContain('<ul id="report-contacted" className="grid grid-cols-4 gap-1.5 @3xl:grid-cols-7">')
    expect(report.match(/<details className="ak-fold akb-print-open">/g)?.length).toBe(3)
    expect(read('styles/v4/admin-compact-partners.css')).toContain('.akb-print-open::details-content {\n    content-visibility: visible;')
    expect(report).toContain('id="weekly-send"')
  })

  it('pack offer: denser pack cards, 2 in a row on a phone; the ad spaces folded with their count', () => {
    expect(pack).toContain('<ul className="grid grid-cols-2 gap-2 @2xl:grid-cols-3 @5xl:grid-cols-4">')
    expect(pack).toContain('{pp.ads} <span className="num text-muted">· {formatQuantity(spaces.length)}</span>')
    expect(pack).toContain('<form action={offerPackAction}>')
  })

  it('one model: state and buttons first, photos in small tiles, the text form folded', () => {
    expect(model).toContain('<ul className="grid grid-cols-2 gap-2 @3xl:grid-cols-3 @5xl:grid-cols-4">')
    expect(model).toContain('<details className="ak-fold" style={{ marginBottom: 0 }}>\n        <summary>{t.common.edit}</summary>')
    expect(model).toContain('<ModelForm locale={locale} t={t} model={model} architects={architects} />')
  })

  it('one project in fit-out: «open the story» under the title; the raw media to sort first in a box; the rest folded', () => {
    // under the title (PageHead's children), not as its action: the long label squeezed the title on a phone
    expect(montage).toContain('<Link id="montage-story" href={storyPage} className={`${btnPrimary} ${btnSmall} w-fit`}>')
    expect(montage.indexOf('id="montage-story"')).toBeLessThan(montage.indexOf('</PageHead>'))
    expect(montage).not.toMatch(/action=\{\s*<Link id="montage-story"/)
    expect(montage.indexOf('<Fit className="mb-2.5" label={m.rawTitle} min={280}>')).toBeGreaterThan(0)
    expect(montage.indexOf('label={m.rawTitle}')).toBeLessThan(montage.indexOf('id="final-videos"'))
    expect(montage).toContain('<details id="montage-discarded" className="ak-fold">')
  })
})

describe('admin compact B — the partner file and the email page (manager 09/12/2026)', () => {
  const file = read('components/admin/areas/partners/PartnerFile.tsx')
  const css = read('styles/v4/admin-compact-partners.css')

  it('partner file: on a phone the 2nd and 3rd blocks fold under one line with their state; side by side, plain cards', () => {
    expect(file).toContain("import '@/styles/v4/admin-compact-partners.css'")
    // «الباك والفواتير», or «الباك» for who does not see the invoices (the sales agent, 11/12/2026)
    expect(file).toContain('const packTitle = seesPartnerMoney(session.permissions) ? w.blocks.pack : w.blocks.packOnly')
    expect(file).toContain('<PhoneFold id="pack-fold" title={packTitle} state={packState} ai="handshake">\n        <Card id="pack-block"')
    expect(file).toContain('<PhoneFold id="sells-fold" title={w.blocks.sells} state={sellsState} ai="shop">\n        <Card id="activation"')
    // the first block stays a plain card, open
    expect(file).toContain('        <Card id="contacts" title={w.blocks.log} ai="phone">')
    expect(file).toContain('<details id={id} className="akp-pfold">')
    // where the cards sit side by side (the grid's own 44rem): no line, the card always open, as before
    const wide = css.slice(css.indexOf('@container (min-width: 44rem) {\n  .akp-pfold > summary'))
    expect(wide).toContain('.akp-pfold::details-content {\n    display: block;\n    content-visibility: visible;')
    expect(wide).toContain('.ak-grid--three:has(> .akp-pfold) .ak-facts {\n    grid-template-columns: minmax(0, 1fr);')
  })

  it('email page (partner and client): the kit head with the way back to the file, no lede; the preview folded on a phone', () => {
    const page = read('components/DirectEmailPage.tsx')
    const form = read('components/DirectEmailForm.tsx')
    expect(page).not.toContain('PageHeader')
    expect(page).not.toContain('composeLede')
    expect(page).toContain('<PageHead title={m.composeButton} back={{ href: fileHref, label: target.name }} />')
    expect(page).toContain("const fileHref = audience === 'client' ? `/${locale}/admin/citoyens/${id}` : `/${locale}/admin/fournisseurs/${id}`")
    expect(page).toContain('<Notice ok={sp.ok} err={sp.err} t={t} />')
    expect(form).toContain('<details\n        id="mail-preview-fold"')
    expect(form).toContain('lg:[&::details-content]:block lg:[&::details-content]:[content-visibility:visible]')
    expect(form).toContain('id="mail-preview"')
    expect(form).toContain('rows={5}')
  })
})
