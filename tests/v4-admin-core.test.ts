import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { SHORT_SESSION_COOKIE, sessionOnly } from '@/lib/ds/remember'

const read = (p: string) => readFileSync(p, 'utf8')

/** V4, agent 3: the admin core track (frame, speed, sign-in plumbing) */
describe('«خلّيني داخل في الجهاز هذا»: التجديد والخروج', () => {
  it('the middleware writes the refreshed session without a lifetime when the account unticked the box', () => {
    const mw = read('middleware.ts')
    expect(mw).toContain("import { SHORT_SESSION_COOKIE, sessionOnly } from './lib/ds/remember'")
    expect(mw).toContain('const short = request.cookies.has(SHORT_SESSION_COOKIE)')
    expect(mw).toContain('response.cookies.set(name, value, short && value ? sessionOnly(options) : options)')
    // one place only writes the session cookies in the middleware
    expect(mw.match(/response\.cookies\.set\(name, value/g)).toHaveLength(1)
  })

  it('a refresh with the box unticked drops the lifetime, a deletion keeps maxAge 0', () => {
    const refresh = { path: '/', sameSite: 'lax' as const, maxAge: 400 * 24 * 3600 }
    const pick = (short: boolean, value: string, options: typeof refresh) => (short && value ? sessionOnly(options) : options)
    expect(pick(true, 'token', refresh)).toEqual({ path: '/', sameSite: 'lax' })
    expect(pick(false, 'token', refresh)).toEqual(refresh)
    expect(pick(true, '', { ...refresh, maxAge: 0 })).toEqual({ ...refresh, maxAge: 0 })
  })

  it('logging out also removes the short-session mark', () => {
    const auth = read('lib/actions/auth.ts')
    expect(auth).toContain("import { SHORT_SESSION_COOKIE } from '@/lib/ds/remember'")
    const logout = auth.slice(auth.indexOf('export async function logoutAction'), auth.indexOf('export async function devLoginAction'))
    expect(logout).toContain('store.delete(SHORT_SESSION_COOKIE)')
    expect(logout.indexOf('signOut()')).toBeLessThan(logout.indexOf('store.delete(SHORT_SESSION_COOKIE)'))
    expect(SHORT_SESSION_COOKIE).toBe('labina-short')
  })
})

describe('V4 speed: every section answers at once with its own shape', () => {
  const shapes: Record<string, string> = {
    projets: 'list',
    'projets/[id]': 'file',
    demandes: 'list',
    'demandes/[id]': 'file',
    citoyens: 'list',
    'citoyens/[id]': 'file',
    consultations: 'list',
    'consultations/[id]': 'file',
    devis: 'list',
    'devis/[id]': 'sheet',
    metres: 'sheet',
    suivi: 'board',
    kashf: 'sheet',
    chantiers: 'cards',
    'chantiers/[id]': 'file',
    missions: 'list',
    'missions/[ref]': 'file',
    montage: 'cards',
    'montage/[id]': 'file',
  }
  it.each(Object.entries(shapes))('%s has a loading.tsx shaped "%s", with no data read', (folder, shape) => {
    const src = read(`app/[locale]/admin/${folder}/loading.tsx`)
    expect(src).toContain(`shape="${shape}"`)
    expect(src).toContain('label={LOADING_LABEL}')
    expect(src).not.toMatch(/\bawait\b|\basync\b|sb\(\)/)
  })
})
