import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { v4publicAr, v4publicFr } from '@/lib/i18n/v4/public'

const read = (p: string) => readFileSync(p, 'utf8')

/**
 * «فضاءاتك» in cards (owner, 09/12/2026: «I want a better option than this, I don't like it»): the account in one row,
 * every space a card two a row (phone and wide screen) with its 3D icon, its name, one line and what's new, the whole
 * card the link; «اخرج وادخل بحساب آخر» a quiet line. The same component for «إنت داخل أصلاً» with 2+ spaces.
 */
describe('«فضاءاتك»: the space cards', () => {
  const SRC = read('components/ds/auth/AlreadyInDs.tsx')
  const CSS = read('styles/v4/auth-spaces.css')

  it('who: one row — the first letter, the name, the phone (login alias) or the e-mail', () => {
    expect(SRC).toContain('<p className="ax-me" id="already-who">')
    expect(SRC).toContain("{Array.from(session.fullName.trim())[0] ?? '·'}")
    expect(SRC).toContain('const phone = phoneOfAlias(session.email)')
    expect(SRC).not.toContain('className="ax-who"')
    expect(SRC).not.toContain('<Ic3d name="key"')
  })

  it('every space a card: the whole card is the link, its 3D icon, name, line and unread count', () => {
    expect(SRC).toContain("const SPACE_ICONS: Record<SpaceKey, string> = { client: 'house', company: 'shop', admin: 'team' }")
    expect(SRC).toContain('const unread = spaces.length > 1 ? await getUnreadBySpace(session.userId, spaces) : {}')
    expect(SRC).toContain('<Link href={spaceHref(space, locale)} className="ax-space" data-space={space}')
    expect(SRC).toContain('<Ic3d name={SPACE_ICONS[space]} size={56} eager />')
    expect(SRC).toContain('<small>{hints[space]}</small>')
    expect(SRC).toContain('data-space-unread={space}')
    // no space looks switched off: no ghost/primary pair any more
    expect(SRC).not.toMatch(/i === 0 && !client \? 'ax-btn' : 'ax-ghost'/)
    expect(Object.keys(v4publicAr.login.spaceHints).sort()).toEqual(['admin', 'client', 'company'])
    expect(Object.keys(v4publicFr.login.spaceHints).sort()).toEqual(['admin', 'client', 'company'])
    expect(v4publicAr.login.spaceHints.client).toBe('طلباتك ومشاريعك')
  })

  it('two a row on a phone too, a yellow ring on hover and focus, the switch a quiet line of 44px', () => {
    expect(CSS).toContain('.ax-spaces { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr));')
    expect(CSS).not.toMatch(/\.ax-spaces \{[^}]*grid-template-columns: (1fr|minmax\(0, 1fr\));/)
    expect(CSS).toContain('.ax-space:focus-visible { outline: none; box-shadow: inset 0 0 0 2px var(--yellow)')
    expect(CSS).toMatch(/\.ax-switch-b \{\s*min-height: 44px;/)
    expect(SRC).toContain('<form action={logoutAction} className="ax-switch">')
    expect(SRC).toContain("import '@/styles/v4/auth-spaces.css'")
  })

  it('the unread counts: the same query as the space switchers, for every space here', () => {
    const q = read('lib/notification-queries.ts')
    expect(q).toContain('return getUnreadBySpace(userId, spaces.filter((s) => s !== current))')
    expect(q).toContain('export async function getUnreadBySpace(userId: string, spaces: readonly SpaceKey[])')
  })
})
