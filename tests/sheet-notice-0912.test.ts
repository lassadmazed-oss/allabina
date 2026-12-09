import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * A refusal shows inside the sheet that reopens on it (manager 09/12, catalogue sweep finding 1). A sheet that reopens on
 * `?err=` covered the page's <Notice> with its backdrop (dimmed at 1024 px, hidden on a phone): the sheet now carries the
 * message at its top, above the form. The prop is optional: a sheet that passes nothing renders as before.
 */

const read = (p: string) => readFileSync(p, 'utf8')
const sheet = read('components/admin/kit/Sheet.tsx')

describe('the kit Sheet carries a notice (components/admin/kit/Sheet.tsx)', () => {
  it('an optional notice prop, shown at the top of the body, above the children', () => {
    expect(sheet).toMatch(/notice\?: React\.ReactNode\n\s*children: React\.ReactNode/)
    expect(sheet).toMatch(/<div className="ak-sheet-body">\s*\{mounted \? notice : null\}\s*\{mounted \? children : null\}\s*<\/div>/)
  })

  it('no default: a sheet without a notice renders exactly its children, as before', () => {
    expect(sheet).toMatch(/footer,\n\s*notice,\n\s*children,\n\}: \{/)
    expect(sheet).not.toMatch(/notice = /)
  })
})

/** every <Sheet …> opening tag of a page (up to the first `>` that ends a line) */
const sheetTags = (file: string) =>
  file
    .split('<Sheet')
    .slice(1)
    .filter((chunk) => /^\s/.test(chunk))
    .map((chunk) => chunk.slice(0, chunk.indexOf('>\n') + 1))
const reopensOnError = (tag: string) => /defaultOpen=\{[^\n]*sp\.err/.test(tag)

describe('every sheet that reopens on ?err= passes the page Notice', () => {
  const pages: Record<string, number> = {
    'achats/[id]': 3,
    categories: 1,
    depenses: 1,
    devis: 1,
    'factures/[id]': 1,
    kashf: 2,
    lots: 1,
    'materiaux/[id]': 1,
    publicite: 1,
    sms: 1,
  }
  for (const [path, count] of Object.entries(pages)) {
    it(path, () => {
      const file = read(`app/[locale]/admin/${path}/page.tsx`)
      const tags = sheetTags(file).filter(reopensOnError)
      expect(tags).toHaveLength(count)
      for (const tag of tags) expect(tag).toMatch(/notice=\{[^\n]*<Notice err=\{sp\.err\} t=\{t\} \/>/)
      // the message is shown once, by the sheet: no second copy as its first child
      expect(file).not.toMatch(/closeLabel=\{t\.v4admin\.close\}>\s*(<section[^>]*>\s*)?\{sp\.err[^\n]*<Notice err=/)
    })
  }

  it('a sheet that opens on one error only shows that error (devis, expenses, ads); the cancel sheet shows any', () => {
    expect(read('app/[locale]/admin/devis/page.tsx')).toContain("notice={sp.err === 'rate_invalid' ? <Notice err={sp.err} t={t} /> : null}")
    const expenses = read('app/[locale]/admin/depenses/page.tsx')
    expect(expenses).toContain('notice={sp.err && !toCancel ? <Notice err={sp.err} t={t} /> : null}')
    // the cancel sheet is always open when the URL names an expense: its refusal shows in it too
    expect(expenses).toContain('defaultOpen closeHref={here} closeLabel={t.v4admin.close} notice={<Notice err={sp.err} t={t} />}>')
    expect(read('app/[locale]/admin/publicite/page.tsx')).toContain(
      'notice={sp.err && !NOT_NEW_AD.has(sp.err) ? <Notice err={sp.err} t={t} /> : null}',
    )
  })
})
