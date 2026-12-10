import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/** «خلّيني داخل» (V4، 07/12/2026): كلّ دخول يحطّ العلامة «عندو حساب» بنفسو، والجلسة القصيرة تقعد قصيرة. */
const src = (f: string) => readFileSync(f, 'utf8')

describe('every sign-in sets the header hint itself', () => {
  it.each([
    // the old «تبديل كلمة السرّ» left for «الإعدادات» (08/12/2026): it signs in again there.
    // 4th: استرجاع كلمة السرّ بكود SMS (redeemSmsCode، 10/12/2026)
    ['lib/actions/citizen-portal.ts', 4],
    ['lib/actions/citizen-account.ts', 1],
    ['lib/actions/auth.ts', 2],
    ['lib/actions/account.ts', 1],
    ['lib/phone-login.ts', 3],
  ])('%s', (file, n) => {
    const s = src(file)
    expect(s.match(/await markSignedIn\(\)/g)?.length).toBe(n)
    // the result of a sign-in is always checked before the hint is set
    expect(s).not.toMatch(/^\s*await client\.auth\.signInWithPassword\(/m)
  })

  it('the helper uses the same options as the login form', () => {
    const s = src('lib/signed-in-hint.ts')
    expect(s).toContain("store.set(HINT_COOKIE, '1', hintOptions(false))")
    expect(s).toContain('400 * 24 * 60 * 60')
  })

  it('sign-out removes the hint with the short marker', () => {
    const s = src('lib/actions/auth.ts')
    expect(s).toContain('store.delete(SHORT_SESSION_COOKIE)\n  store.delete(HINT_COOKIE)')
  })
})

describe('a short session stays short', () => {
  it('authClient writes refreshed cookies without a lifetime when labina-short is there', () => {
    const s = src('lib/supabase.ts')
    expect(s).toContain('const short = store.has(SHORT_SESSION_COOKIE)')
    expect(s).toContain('short && value ? sessionOnly(options) : options')
  })

  it('a ticked sign-in over an old marker gets its 400 days back', () => {
    const s = src('lib/ds/login-action.ts')
    expect(s).toContain('{ ...base, maxAge: FULL_SESSION_MAX_AGE }')
  })
})
