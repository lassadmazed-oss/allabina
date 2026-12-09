import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * «مهامي» (/tache) compact, 09/12/2026 (manager: the team task pages, one screen at 375×812 and 1366×768): the hub and
 * the eight task pages. Measured as the director on an empty site (PRJ-0002) and on the site with data (PRJ-0001).
 */

const read = (file: string) => readFileSync(file, 'utf8')
const CSS = read('styles/v4/tache.css')
const LAYOUT = read('app/[locale]/tache/layout.tsx')
const PARTS = read('components/tache/Parts.tsx')
const CARDS = read('components/tache/TaskCards.tsx')
const UPLOAD = read('components/tache/FieldUpload.tsx')
const page = (name: string) => read(`app/[locale]/tache/${name}/page.tsx`)

describe('the shared parts', () => {
  it('the header: the buttons keep only their icon on a phone, their name stays for screen readers', () => {
    expect(LAYOUT).toContain("import '@/styles/v4/tache.css'")
    expect(LAYOUT.match(/<span className="max-sm:sr-only">/g)?.length).toBeGreaterThanOrEqual(4)
    expect(LAYOUT).toContain('px-4 py-4 sm:px-6 sm:py-6')
  })
  it('the steps hold one line on a phone: the current one named, the others by their number', () => {
    expect(PARTS).toContain("<span className={now ? 'max-sm:truncate' : 'max-sm:sr-only'}>{s}</span>")
    expect(PARTS).toContain('mb-3 flex gap-1.5 sm:mb-4 sm:flex-wrap sm:gap-2')
  })
  it('the site picker: its name beside the sites, one line that scrolls sideways on a phone', () => {
    expect(PARTS).toContain('flex min-w-0 gap-2 max-sm:overflow-x-auto max-sm:pb-1 sm:flex-wrap')
  })
  it('the task line shows from 640px', () => {
    expect(PARTS).toContain('text-sm leading-6 text-ink-soft max-sm:hidden">{lede}</p>')
  })
  it('Fold: folded on a phone under its name and count, always open from 1024px', () => {
    expect(PARTS).toContain('export function Fold(')
    expect(PARTS).toContain('tc-fold card scroll-mt-4 rounded-[22px]')
    expect(CSS).toMatch(/@media \(min-width: 1024px\) \{\s*\.tc-fold:not\(\[data-keep\]\)::details-content \{ display: block; content-visibility: visible; \}/)
    expect(PARTS).toContain("data-keep={keep ? '' : undefined}")
  })
  it('the task cards: two a row on a phone, without their line or link (the whole card opens the task)', () => {
    expect(CARDS).toContain("grid grid-cols-2 gap-2 ${wide ? 'sm:gap-3 lg:grid-cols-4' : ''}")
    expect(CARDS).toContain('max-sm:hidden')
  })
  it('the photo tiles: three a row, their hint from 640px', () => {
    expect(UPLOAD).toContain('grid grid-cols-3 gap-2 sm:gap-3')
    expect(UPLOAD).toContain('grid grid-cols-2 items-end gap-3')
  })
})

describe('the task pages', () => {
  it('photo: the site is named once (in the picker) when there are several', () => {
    expect(page('photo')).toContain("className={sites.length > 1 ? '[&>div:first-child]:hidden' : ''}")
  })
  it('histoires: what arrived and the testimonials folded, the two languages side by side', () => {
    const p = page('histoires')
    expect(p).toContain('<Fold id="tache-story-media-fold"')
    expect(p).toContain('<Fold id="tache-feedback-fold"')
    expect(p).toContain('<Fold id="tache-social-fold" title={x.social} hint={x.socialHint} keep>')
    expect(p).toContain("${fresh === 0 && newFeedback === 0 ? 'max-sm:hidden' : ''}")
    expect(p.match(/<div className="grid grid-cols-2 items-end gap-3">/g)?.length).toBe(2)
  })
  it('histoires: save and publish side by side, the save button still sends the story form', () => {
    const p = page('histoires')
    expect(p).toContain('<form id="story-form" action={tacheStorySaveAction}')
    expect(p).toContain('<button id="story-save" type="submit" form="story-form"')
  })
  it('besoins: what, how much and in what on one row from 640px, the date and note side by side, the requests folded', () => {
    const p = page('besoins')
    expect(p).toContain('<Fold id="t5-needs-fold" title={x.list} count={needs.length}>')
    expect(p).toContain('flex min-h-11 flex-col sm:min-h-14')
    expect(p).toContain('grid grid-cols-2 items-end gap-3 sm:grid-cols-3')
  })
  it('rapport: the reports to approve and the past ones folded, the photos one line on a phone', () => {
    const p = page('rapport')
    expect(p).toContain('<Fold title={x.toValidate} count={pending.length}>')
    expect(p).toContain('<Fold id="t6-history" title={x.history} count={board.history.length}>')
    expect(p).toContain('flex gap-2 overflow-x-auto pb-1 sm:grid sm:grid-cols-6')
  })
  it('khlas: the two sums side by side on a phone', () => {
    expect(page('khlas')).toContain('grid grid-cols-2 gap-x-3 gap-y-2 rounded-[22px]')
  })
  it('commercial: name and phone side by side, the packs three a row', () => {
    const p = page('commercial')
    expect(p).toContain('<ul id="t3-packs" className="grid grid-cols-3 gap-2 sm:gap-3">')
    expect(p).toContain('<div className="grid grid-cols-2 items-end gap-3">')
  })
  it('commercial, facing a company: two columns on a computer, the visit result folded on a phone, the counts give way there', () => {
    const p = page('commercial')
    expect(p).toContain('<div className="grid gap-3 sm:gap-4 lg:grid-cols-2 lg:items-start">')
    expect(p).toContain('<Card title={x.packs} className="lg:row-span-2">')
    expect(p).toContain('<Fold id="visite" title={x.result}>')
    expect(p).toContain("${prospect ? 'max-sm:hidden' : ''}")
  })
})
