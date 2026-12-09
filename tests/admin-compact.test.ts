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
    expect(css).toMatch(/@media \(min-width: 1024px\) \{\s*\.ak-hero \{\s*height: 180px;/)
    expect(css).toMatch(/\.ak-story li \{[^}]*padding: 6px 14px;/)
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
    expect(src).toContain('<MailHistory citizenId={id} t={t} fold />')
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
