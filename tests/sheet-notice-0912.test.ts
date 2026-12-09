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
