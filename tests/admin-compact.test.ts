import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * Admin compact (owner 08/12/2026, part A: «today», «clients», «sites»): each page fits 1366×768 and 375×812 where the
 * content allows; long lists scroll inside their own box while the title, the filters and the totals stay put; no ledes.
 */

const read = (p: string) => readFileSync(p, 'utf8')
const page = (p: string) => read(`app/[locale]/admin/${p}/page.tsx`)

describe('the box a long list scrolls in (components/admin/kit/Fit.tsx)', () => {
  const fit = read('components/admin/kit/Fit.tsx')
  const css = read('styles/v4/admin-fit.css')

  it('takes what is left of the screen, counting what sits above and under it, never less than a useful height', () => {
    expect(fit).toContain("box.style.setProperty('--fit-off', off)")
    expect(fit).toContain('new ResizeObserver(fit)')
    expect(fit).toContain("parseFloat(getComputedStyle(main).paddingBottom)")
    expect(css).toContain('max-height: max(var(--fit-min, 220px), calc(100dvh - var(--fit-off, 0px)));')
    expect(css).toContain('overscroll-behavior: contain;')
  })

  it('a table keeps its header row on top: its frame clips without becoming a scroller', () => {
    expect(css).toMatch(/\.ak-fit \.ak-table-wrap \{[^}]*overflow: clip;/)
    expect(css).toMatch(/\.ak-fit \.ak-table thead th \{[^}]*position: sticky;/)
  })

  it('on phones the rows can sit two in a row', () => {
    expect(css).toMatch(/@container \(max-width: 40rem\) \{[\s\S]*?\.ak-fit--duo \.ak-table tbody \{[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/)
  })

  it('is a region screen readers can name and keyboards can scroll', () => {
    expect(fit).toContain("role={label ? 'region' : undefined}")
    expect(fit).toContain('tabIndex={label ? 0 : undefined}')
  })
})

describe('batch 1: notifications, follow-up, requests', () => {
  it('no lede on the compacted pages', () => {
    for (const p of ['notifications', 'suivi', 'demandes']) {
      const src = page(p)
      expect(src, p).not.toContain('lede=')
      expect(src, p).toContain('<PageHead')
    }
  })

  it('the long lists scroll in their own box', () => {
    expect(page('notifications')).toMatch(/<Fit className="ak-fit--card" label=\{t\.notify\.title\}>\s*<ul id="staff-notifications">/)
    expect(page('suivi')).toContain('<Fit label={t.nav.pipeline}>')
    expect(page('demandes')).toContain('<Fit className="ak-fit--card ak-fit--duo" label={t.requests.title}>')
  })

  it('notifications: how many are unread first, the button on the title row', () => {
    const src = page('notifications')
    expect(src).toContain('sub={unread > 0 ? `${unread} ${t.notify.unread}` : undefined}')
    expect(src).toMatch(/action=\{\s*unread > 0 \? \(\s*<form action=\{markMyNotificationsReadAction\}>/)
  })

  it('follow-up: the eight counts on top, only the stages that hold someone below', () => {
    const src = page('suivi')
    expect(src).toContain('className="mb-3 grid grid-cols-4 gap-1.5 xl:grid-cols-8"')
    expect(src).toContain('const shown = stages.filter((s) => cards.some((c) => c.stage === s))')
    // «show the closed ones» moved up to the title row
    expect(src).toMatch(/<PageHead[\s\S]*?closed > 0 \?[\s\S]*?p\.showClosed/)
  })

  it('requests: the statuses as ONE row of chips, the same ?status= the old form sent', () => {
    const src = page('demandes')
    expect(src).toContain("withParam(path, sp, 'status', s)")
    expect(src).not.toContain('<select id="f-status"')
  })

  it('one file: a lower photo and denser «شنوّة صار» lines', () => {
    const css = read('styles/v4/admin.css')
    expect(css).toMatch(/\.ak-hero \{[^}]*height: 170px;/)
    // 170px since batch 4 (a file with 5 story lines was 776 px on a laptop)
    expect(css).toMatch(/@media \(min-width: 1024px\) \{\s*\.ak-hero \{\s*height: 170px;/)
    // 5px since batch 4 (a file with 5 story lines was 819 px on a phone)
    expect(css).toMatch(/\.ak-story li \{[^}]*padding: 5px 14px;/)
  })
})

describe('batch 2: clients, consultations, quotes', () => {
  it('no lede, the kit head, the lists in their own box', () => {
    for (const p of ['citoyens', 'consultations', 'devis']) {
      const src = page(p)
      expect(src, p).not.toContain('lede=')
      expect(src, p).toContain('<PageHead')
      expect(src, p).toMatch(/<Fit className="ak-fit--card ak-fit--duo"/)
    }
  })

  it('clients: the search under the title; «new client» and «new request» open in a sheet', () => {
    expect(page('citoyens')).toContain('<Search action={base} q={q}')
    expect(page('citoyens')).toContain('<Sheet id={NEW_SHEET} title={t.citizens.new}')
    expect(page('citoyens/[id]')).toContain('<Sheet id={REQUEST_SHEET} title={t.citizens.newRequest}')
  })

  it('a client: projects and requests first; identity, account, money, estimates, e-mails folded with their counts', () => {
    const src = page('citoyens/[id]')
    expect(src.indexOf('id="client-projects"')).toBeLessThan(src.indexOf('{t.citizens.identity}</summary>'))
    expect(src).toContain('<details className="ak-fold" open={!!pendingReset}>')
    expect(src).toContain('<div id="finance" className="scroll-mt-4">')
    // speed (11/12/2026): the same history, its read (this citizen, the last 20) started with the page's first reads
    expect(src).toContain('<MailHistory citizenId={id} t={t} fold read={early.mail} />')
    expect(src).toContain('const mail = startMailHistory({ citizenId: id })')
    expect(read('components/MailHistory.tsx')).toContain('const read = getOutbox({ ...filter, limit: 20 })')
    expect(read('components/MailHistory.tsx')).toContain('const lines = await (read ?? getOutbox({ citizenId, supplierId, limit: 20 }))')
    expect(read('components/MailHistory.tsx')).toContain('{m.history} (<span className="num">{lines.length}</span>)')
  })

  it('quotes: the rates on one line, their form in a sheet that opens itself on a wrong rate; search and statuses on one row', () => {
    const src = page('devis')
    expect(src).toContain("defaultOpen={sp.err === 'rate_invalid'}")
    expect(src).toContain('<div className="ak-filterbar">')
    expect(src).toContain('keep={{ status }}')
    expect(read('styles/v4/admin-fit.css')).toMatch(/\.ak-filterbar \{[^}]*flex-wrap: wrap;/)
  })
})

describe('batch 3: offer answers, offers, missions', () => {
  it('no lede; the lists in their own box', () => {
    for (const p of ['reponses', 'offres', 'missions']) {
      const src = page(p)
      expect(src, p).not.toContain('lede=')
      expect(src, p).toContain('<PageHead')
      expect(src, p).toMatch(/<Fit /)
    }
  })

  it('offer answers: the doors as one row of chips with their counts (zero hides)', () => {
    expect(page('reponses')).toContain('count: countOf(k), on: k === tab')
  })

  it('offers: «new offer» in a sheet; one offer: state first, its edit form folded', () => {
    expect(page('offres')).toContain('<Sheet id={NEW_SHEET} title={t.offers.new} size="wide"')
    const one = page('offres/[id]')
    expect(one.indexOf('<OfferStatusPill status={offer.status}')).toBeLessThan(one.indexOf('<summary>{t.common.edit}</summary>'))
  })

  it('missions: «new mission» in a sheet that opens by itself when a partner page sends an architect (#new-mission)', () => {
    const src = page('missions')
    expect(src).toContain('defaultOpen={!!architect || !!project}')
    expect(src).toContain('<section id="new-mission">')
    expect(read('components/admin/areas/partners/PartnerFile.tsx')).toContain('missions?architecte=${partner.id}#new-mission')
  })
})

describe('batch 4: a project’s budget', () => {
  it('no lede; the kit head', () => {
    for (const p of ['projets/[id]/budget']) {
      const src = page(p)
      expect(src, p).not.toContain('lede=')
      expect(src, p).toContain('<PageHead')
    }
  })

  it('budget: the state first (over line, adopt, the budget by lot), then everything else folded with its count', () => {
    const src = page('projets/[id]/budget')
    expect(src.indexOf('{t.budget.overBanner}')).toBeLessThan(src.indexOf('<div className="ak-folds mt-3">'))
    expect(src.indexOf('<BudgetTable ')).toBeLessThan(src.indexOf('<div className="ak-folds mt-3">'))
    expect(src).toContain('{t.expenses.title} (<span className="num">{expenses.length}</span>)')
    expect(src).toContain('{t.budget.revisions} (<span className="num">{revisions.length}</span>)')
    expect(src).toContain('<Fit min={240} label={t.expenses.title}>')
    expect(src).toContain('<AdvancesCard fold ')
  })

  it('the floats fold opens by itself when a request waits; elsewhere the card is as it was', () => {
    const card = read('components/SiteDay.tsx').slice(read('components/SiteDay.tsx').indexOf('export function AdvancesCard('))
    expect(card).toContain('<details id="avances-fold" className="ak-fold" open={waiting.length > 0}>')
    expect(card).toContain('<Card title={f.title} hint={f.hint} className="mt-5">')
  })
})

describe('batch 4: one quote, the offer to the client, the quantity sheet', () => {
  it('quote: kit head, no lede; the totals on one line (HT · TTC) with the table folded; the lines in their own box', () => {
    const src = page('devis/[id]')
    expect(src).not.toContain('lede=')
    expect(src).toContain('<PageHead')
    expect(src).toContain('<details id="devis-totals" className="ak-fold">')
    expect(src).toContain('<Fit label={estimate.title}>')
    // the next step stays on top, and the gold button may point at the folded offers: it opens by itself then
    expect(src.indexOf('id="devis-next-offer"')).toBeLessThan(src.indexOf('<details id="devis-totals"'))
    expect(src).toContain('<details id="offre" className="ak-fold scroll-mt-4" open={offerTargets.length > 1}>')
  })

  it('offer to the client: no lede, HT and TTC side by side', () => {
    const src = page('devis/[id]/offre')
    expect(src).not.toContain('lede=')
    expect(src).toContain('<PageHead')
    expect(src).toContain('grid grid-cols-2 gap-x-4 rounded-lg bg-gold-soft')
  })

  it('quantity sheet: its lines scroll in their own box with the header row on top', () => {
    expect(read('components/BordereauTable.tsx')).toContain('<Fit min={240} label={b.title}>')
    expect(read('styles/v4/admin-fit.css')).toMatch(/\.ak-fit \.bordereau-grid thead th \{[^}]*position: sticky;/)
  })
})

describe('one offer names and links its list (manager 09/12: the frame line only says «الحرفاء»)', () => {
  it('a kicker link to the offers list, not a second back arrow', () => {
    const src = page('offres/[id]')
    expect(src).toContain('<Link id="offer-list" href={`/${locale}/admin/offres`}')
    expect(src).not.toContain('back={')
  })
})

describe('batch 4: the budget’s lots in their own box', () => {
  it('the header row on top and the total row at the bottom stay in view while the lots scroll', () => {
    expect(page('projets/[id]/budget')).toContain('<Fit min={240} label={t.budget.title}>')
    expect(read('components/gestion.tsx')).toContain("data-total={strong ? '' : undefined}")
    const css = read('styles/v4/admin-fit.css')
    expect(css).toMatch(/\.ak-fit \.table-wrap \{\s*overflow: visible;/)
    expect(css).toMatch(/\.ak-fit tr\[data-total\] > td \{[^}]*position: sticky;[^}]*bottom: 0;/)
  })
})

describe('batch 5: the worksite pages (chantiers)', () => {
  const SITE_PAGES = [
    'chantiers', 'chantiers/[id]', 'chantiers/[id]/ahda', 'chantiers/[id]/besoin', 'chantiers/[id]/besoin/[need]', 'chantiers/[id]/dossier',
    'chantiers/[id]/equipe', 'chantiers/[id]/etapes', 'chantiers/[id]/histoire', 'chantiers/[id]/histoire/photos', 'chantiers/[id]/histoire/video',
    'chantiers/[id]/kashf', 'chantiers/[id]/khlas', 'chantiers/[id]/khlas/[wid]', 'chantiers/[id]/rapport/[date]', 'chantiers/[id]/rapport/[date]/video',
    'chantiers/[id]/reception/[order]', 'chantiers/[id]/taches/[task]', 'chantiers/[id]/taches/nouvelle', 'chantiers/[id]/tasleem',
    'chantiers/[id]/transport', 'chantiers/[id]/transport/[transport]',
  ]
  it('every worksite page: the kit head, «ref · name» as its sub line, no lede, the kit notice', () => {
    for (const p of SITE_PAGES) {
      const src = page(p)
      expect(src, p).toContain('<PageHead')
      expect(src, p).not.toContain('<PageHeader')
      expect(src, p).not.toContain('lede=')
      expect(src, p).not.toContain('<Flash ')
    }
  })

  it('the worksite page: state and next actions on top, every list one line with its count', () => {
    const src = page('chantiers/[id]')
    expect(src).not.toContain('<NextBanner')
    // batch 8: two by two on every screen; an opened one takes the whole row
    expect(src).toContain('<details id="site-tasks" className="ak-fold open:col-span-2" open={mine.length > 0}>')
    for (const id of ['site-phases', 'site-team', 'site-reports']) expect(src).toContain(`<details id="${id}" className="ak-fold open:col-span-2">`)
    // the three doors: three buttons side by side on a phone
    expect(src).toContain('<div id="site-cards" className="mb-2 grid grid-cols-3 gap-2">')
    expect(src.indexOf('id="site-stages"')).toBeLessThan(src.indexOf('<div className="ak-folds ak-folds--tight mt-2 grid-flow-dense grid-cols-2 items-start">'))
    // the stage strip lives in today's card: the current phase is said once
    expect(src.indexOf('id="site-stage-of"')).toBeLessThan(src.indexOf('id="site-stages"'))
    expect(src).not.toContain('t.chantier.phaseNow')
    expect(src).toContain("import '@/styles/v4/admin-fit.css'")
    expect(src).toContain('<details id="site-handover" className="ak-fold open:col-span-2" open={!handover && canHandover}>')
    for (const card of ['<SiteNeedsCard fold ', '<SiteTransportsCard fold ', '<IncomingGoodsCard fold ']) expect(src).toContain(card)
    // the other pages keep the cards as they were
    const day = read('components/SiteDay.tsx')
    expect(day).toContain('export function FoldOrCard(')
    expect(day).toContain('fold = false }: { needs: SiteNeed[]')
    expect(read('components/SiteReception.tsx')).toContain('  fold = false,\n')
  })

  it('phases, team and dossier: long lists two by two on a wide screen, in their own box', () => {
    expect(page('chantiers/[id]/etapes')).toContain('<Fit min={240} label={c.phasesTitle}>')
    expect(page('chantiers/[id]/etapes')).toContain('<ul id="phases-form" className="grid gap-1.5 @4xl:grid-cols-2">')
    expect(page('chantiers/[id]/equipe')).toContain('<Fit min={200} label={c.teamAdd}>')
    expect(page('chantiers/[id]/dossier')).toContain('<div id="dossier-phases" className="mt-3 grid gap-2 @4xl:grid-cols-2">')
  })
})

describe('batch 6: story, pay and new task', () => {
  it('the story: photos | checks, one-line «add» tiles, the team and (once filled) the info behind one line each', () => {
    const src = page('chantiers/[id]/histoire')
    expect(src).toContain('<div className="grid items-start gap-3 @4xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">')
    // batch 8 (manager 09/12): while the title form is open, the publish card and the photos are one-line rows too
    expect(src).toContain("const infoOpen = !closed && steps.info !== 'done'")
    expect(src).toContain('<details id="story-info" className="ak-fold scroll-mt-4 open:col-span-full" open={infoOpen}>')
    expect(src).toContain('<details id="story-publish" className="ak-fold scroll-mt-4 open:col-span-full">')
    // no photo yet: the photos stay one row (the add tiles above say what to do)
    expect(src).toContain('<details id="story-media" className="ak-fold scroll-mt-4 open:col-span-full" open={!infoOpen && media.length > 0}>')
    expect(src).toContain('<Fit min={240} label={t.chantier.pickTitle}>')
    expect(read('components/StoryTeam.tsx')).toContain('<details id="equipe-histoire" className="ak-fold scroll-mt-24 open:col-span-full">')
  })

  it('the pay page: the crew in its own box; «record» and «add a worker» behind one line each', () => {
    const src = page('chantiers/[id]/khlas')
    expect(src).toContain('<Fit min={240} label={p.forqaTitle}>')
    expect(src).toContain('<details id="record" className="ak-fold scroll-mt-4">')
    expect(src).toContain('<details id="worker-add" className="ak-fold" open={rows.length === 0}>')
    // the quick «advance / pay the rest» buttons open the folded form before filling it
    expect(read('components/QuickWorkerMove.tsx')).toContain('if (section instanceof HTMLDetailsElement) section.open = true')
  })

  it('a new task: each form in fewer rows on a wide screen', () => {
    const src = page('chantiers/[id]/taches/nouvelle')
    expect(src).toContain('@4xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]')
    expect(src).toContain('<div className="grid gap-3 sm:grid-cols-2 @4xl:grid-cols-3">')
  })
})

describe('batch 7: the worker and the task', () => {
  it('a worker: the three forms behind one line each (the advance open), money and days side by side in their own boxes', () => {
    const src = page('chantiers/[id]/khlas/[wid]')
    expect(src).toContain('<FoldCard id="worker-advance-fold" title={p.advanceTitle} hint={p.advanceHint} open>')
    expect(src).toContain('<FoldCard id="worker-rate-fold"')
    expect(src).toContain('<FoldCard id="worker-edit-fold"')
    expect(src).toContain('<Fit min={200} label={p.moneyTitle}>')
    expect(src).toContain('<Fit min={200} label={p.daysTitle}>')
  })

  it('a task: «start» beside the finish form on a wide screen', () => {
    expect(page('chantiers/[id]/taches/[task]')).toContain('@4xl:grid-cols-[auto_minmax(0,1fr)] @4xl:items-end')
  })
})


describe('admin compact, batch 9 (09/12/2026): the project form, the bin, the cash given', () => {
  it('the project form: contract, calendar and building are one row of folds with a count; a missing lead opens the calendar', () => {
    const form = read('components/ProjectForm.tsx')
    expect(form).toContain('<div className="ak-folds grid-flow-dense grid-cols-2 items-start sm:grid-cols-3">')
    expect(form).toContain('<details id="prj-calendar" className="ak-fold open:col-span-full" open={!values.technical_lead_id}>')
    for (const n of ['{count(contracted)}', '{count(planned)}', '{count(building)}']) expect(form, n).toContain(n)
    // the only required field inside a fold is the lead, and its fold opens when it is empty
    const folds = form.slice(form.indexOf('<div className="ak-folds'), form.indexOf('{/* الأشغال المطلوبة'))
    expect(folds.match(/ required/g)).toHaveLength(1)
    expect(folds).toContain('name="technical_lead_id" required')
  })
  it('the project form on a phone: the fields two per row, the work scope and the notes folded with their count', () => {
    const form = read('components/ProjectForm.tsx')
    expect(form).toContain("const group = 'grid grid-cols-2 gap-3 lg:grid-cols-3'")
    expect(form).toContain('<details id="prj-scope-fold" className="ak-fold open:col-span-full">')
    expect(form).toContain('<details id="prj-notes-fold" className="ak-fold open:col-span-full">')
    expect(form).toContain('{count(values.work_scope?.length ?? 0)}')
  })
  it('the bin: each part one line with its count, open when it holds something, its list in its own box', () => {
    const bin = read('app/[locale]/admin/corbeille/page.tsx')
    expect(bin).toContain('<PageHead title={x.title} />')
    expect(bin).toContain('<details id={id} className="ak-fold open:col-span-full" open={n > 0}>')
    // + الشركاء في السلّة (09/12/2026)
    expect(bin.match(/<Fit min=\{200\}/g)).toHaveLength(4)
  })
  it('the cash given: the form on one row on a computer, the holders in their own box', () => {
    const give = read('app/[locale]/admin/projets/[id]/ahda/page.tsx')
    expect(give).toContain('className="grid grid-cols-2 gap-3 @4xl:grid-cols-4">')
    expect(give).toContain('<Fit min={200} label={f.holdersNow}>')
  })
})

describe('admin compact, batch 10 (09/12/2026): reception, a mission, an advance request, a deleted project', () => {
  it('reception: the lines in their own box, date, note and button on one row; photo and history are counted folds', () => {
    const src = read('app/[locale]/admin/chantiers/[id]/reception/[order]/page.tsx')
    expect(src).toContain('<Fit min={160} label={g.formTitle}>')
    expect(src).toContain('@4xl:grid-cols-[repeat(3,minmax(0,1fr))_auto] @4xl:items-end')
    expect(src).toContain('<details id="reception-photo" className="ak-fold" open={!canRecord && order.notes === 0}>')
    expect(src).toContain('<details id="reception-history" className="ak-fold" open={!canRecord}>')
  })
  it('a mission: the kit head, the messages open when the architect wrote last, cancelling alone sits behind one line', () => {
    const src = read('app/[locale]/admin/missions/[ref]/page.tsx')
    expect(src).toContain('<PageHead')
    expect(src).not.toContain('<PageHeader')
    expect(src).toContain("const waitingReply = messages.length > 0 && messages[messages.length - 1].sender_kind !== 'team'")
    expect(src).toContain('<details id="messages" className="ak-fold scroll-mt-4 open:col-span-full" open={waitingReply}>')
    expect(src).toContain('<CancelOnly fold={onlyCancel} label={m.decide.cancel}>')
    for (const id of ['id="offer"', 'id="documents"', 'id="delivery"']) expect(src, id).toContain(id)
  })
  it('an advance request: giving first, refusing behind one line', () => {
    const src = read('app/[locale]/admin/projets/[id]/budget/ahda/[rid]/page.tsx')
    expect(src).toContain('<PageHead title={f.decideTitle}')
    expect(src).toContain('<details id="ahda-refuse-fold" className="ak-fold mb-0">')
  })
  it('a deleted project: no lede, the counts in three columns', () => {
    expect(read('app/[locale]/admin/corbeille/projet/[id]/page.tsx')).toContain('<PageHead title={x.purgeProjectTitle} />')
    expect(read('components/ProjectFootprint.tsx')).toContain('className="grid grid-cols-3 gap-x-3 gap-y-2 text-sm"')
  })
  it('the project list: the cards scroll inside their own box', () => {
    expect(read('app/[locale]/admin/projets/page.tsx')).toContain('<Fit min={260} label={v.nav.files}>')
  })
  it('the metre import: the file first on one row, pasting from a table behind one line', () => {
    const src = read('app/[locale]/admin/metres/[id]/import/page.tsx')
    expect(src).toContain('back={{ href: table, label: b.crumbDevis }}')
    expect(src).toContain('<details id="import-paste-fold" className="ak-fold mb-0">')
  })
})

describe('the three calculators’ settings (manager 09/12/2026: lbina, hasiba, simulateur)', () => {
  const folds = 'className="ak-folds aa-folds aa-folds--grid aa-in-folds'

  it('the kit head without a lede, the state and its switch in one row, the sample in one strip with its words', () => {
    for (const [p, state, strip] of [
      ['lbina', 'l-status', 'l-try'],
      ['hasiba', 'h-status', 'h-try'],
      ['simulateur', 'sim-state', 'sim-up-to'],
    ] as const) {
      const src = page(p)
      expect(src, p).toContain('<PageHead')
      expect(src, p).not.toContain('<PageHeader')
      expect(src, p).not.toContain('lede=')
      expect(src, p).toContain(`<div id="${state}" className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">`)
      expect(src, p).toContain(`<dl id="${strip}" className="aa-strip aa-strip--sums"`)
      expect(src, p).toContain('<AmountWords amount=')
      expect(src, p).toContain(folds)
    }
  })

  it('each settings form folded behind its title with a count; its anchor (where the action comes back) inside the fold', () => {
    const anchors: Record<string, string[]> = {
      lbina: ['l-base', 'l-stages', 'l-texts', 'l-reset'],
      hasiba: ['h-rates', 'h-regions', 'h-durations', 'h-phases', 'h-quantities', 'h-defaults', 'h-reset'],
      simulateur: ['methodes', 'options', 'cloture-rate'],
    }
    for (const [p, ids] of Object.entries(anchors)) {
      const src = page(p)
      for (const id of ids) {
        const at = src.indexOf(`id="${id}"`)
        expect(at, `${p} #${id}`).toBeGreaterThan(-1)
        // the nearest fold opened before the anchor is not closed before it
        const open = src.lastIndexOf('<details className="ak-fold"', at)
        expect(open, `${p} #${id}`).toBeGreaterThan(-1)
        expect(src.slice(open, at), `${p} #${id}`).not.toContain('</details>')
      }
    }
    expect(page('simulateur')).toContain("const rateErr = ['rate_invalid', 'amount_invalid', 'factor_invalid', 'simulator_incomplete'].includes(sp.err ?? '')")
  })

  it('hasiba: no «default walls» choice that does nothing — the walls follow the method; the saved value kept as it is', () => {
    const src = page('hasiba')
    expect(src).not.toContain('<select name="defaults.walls"')
    expect(src).toContain('<input type="hidden" name="defaults.walls" value={p.defaults.walls} />')
    expect(src).toContain('الحيوط تتبع طريقة البناء: تقليدي ← آجور، بلوك ← بلوك.')
    expect(src).toContain('Les murs suivent la méthode de construction : traditionnelle → briques, blocs → agglos.')
    // the action still reads it (old addresses without walls), so it stays in the form
    expect(read('lib/actions/hasiba.ts')).toContain("walls: oneOf(WALLS, str(form, 'defaults.walls'), d.walls),")
  })

  it('simulateur: the methods’ «shown» switch is still there (off = one card in the simulator)', () => {
    const src = page('simulateur')
    expect(src).toContain('<input id={`m-active-${x.code}`} name="is_active" type="checkbox" defaultChecked={x.is_active}')
    expect(src).toContain('<form key={x.code} action={saveConstructionMethodAction}')
  })
})

describe('montage (manager 09/12/2026, the last part-A pages)', () => {
  it('no lede; the feedback folded with its count, open again after its actions; the projects scroll in their own box', () => {
    const src = page('montage')
    expect(src).toContain('<PageHead title={m.title} />')
    expect(src).not.toContain('lede=')
    expect(src).toContain("<details className=\"ak-fold mb-3\" open={sp.ok === 'saved' || sp.err === 'invalid'}>")
    expect(src).toContain('<span className="num text-muted"> ({formatNumber(feedbacks.length)})</span>')
    expect(src).toContain('<Fit min={260} label={m.title}>')
    // the feedback's actions come back to the page with ?ok=saved (or ?err=invalid), with no hash
    expect(read('lib/actions/iqtirahi.ts')).toContain('redirect(`/${locale}/admin/montage?ok=saved`)')
  })
})

describe('a saved fold opens again (sweep 09/12/2026: a server action’s redirect loses its #anchor)', () => {
  const keep = read('components/admin/kit/KeepFold.tsx')

  it('on submit, keeps which fold (and which fold with an id inside it) in the tab; the ?ok= / ?err= page opens them, once', () => {
    expect(keep).toContain("document.addEventListener('submit', onSubmit, true)")
    expect(keep).toContain('const open = all.filter((d) => d.contains(from)).map((d) => all.indexOf(d))')
    expect(keep).toContain('if (Date.now() - kept.at < FRESH_MS) {')
    expect(keep).toContain('window.sessionStorage.removeItem(key)')
    expect(keep).toContain("if (raw && (q.has('ok') || q.has('err'))) {")
  })

  it('the three calculators’ settings use it, under their message', () => {
    for (const p of ['lbina', 'hasiba', 'simulateur']) expect(page(p), p).toContain('      <Notice ok={sp.ok} err={sp.err} t={t} />\n      <KeepFold />\n')
  })
})

describe('KeepFold everywhere a form sits in a fold (manager 09/12/2026: «roll it out»)', () => {
  it('the admin pages with a form inside a fold put it under their message', () => {
    const pages = ['abonnements', 'achats/[id]', 'chantiers/[id]/histoire', 'chantiers/[id]/khlas', 'choix', 'citoyens/[id]', 'commandes/[id]', 'devis/[id]', 'materiaux/[id]', 'metres/[id]/import', 'missions/[ref]', 'modeles', 'montage/[id]', 'packs', 'prestataires', 'projets/[id]/budget/ahda/[rid]', 'projets/[id]/budget', 'prospection/ouverture', 'publications', 'publicite', 'tarifs', 'chantiers/[id]/reception/[order]', 'modeles/[id]', 'offres/[id]', 'projets/[id]', 'lbina', 'hasiba', 'simulateur']
    for (const p of pages) {
      const src = page(p)
      expect(src, p).toContain("import KeepFold from '@/components/admin/kit/KeepFold'")
      expect(src.match(/<KeepFold \/>/g)?.length, p).toBe(1)
    }
  })
})
