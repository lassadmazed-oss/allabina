import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * Speed (manager 09/12/2026, report #9): on the live site (SMS allowed by the server's environment) the SMS door read its
 * settings, then counted the day's codes in a second round — on «ادخل» (/connexion, never cached), «سجّل» and every door
 * that asks codeFlow(). Now the count starts with the settings; it decides only when the settings turn the codes on.
 */
const LIB = readFileSync('lib/phone-codes.ts', 'utf8')
const FLOW = LIB.slice(LIB.indexOf('export const codeFlow = cache('), LIB.indexOf('const hashOf'))

describe('codeFlow: one round', () => {
  it('the settings and the day’s count together, the count only where the environment allows SMS', () => {
    expect(FLOW).toContain('const live = smsEnvAllows(process.env)')
    expect(FLOW).toContain('const [settings, sent] = await Promise.all([getSmsSettings(), live ? codesToday() : Promise.resolve(0)])')
    expect(FLOW.match(/await /g)).toHaveLength(3) // the round, the dev-machine host check, the count's own query
  })

  it('same answers as before: closed by the admin → null; live under the cap; the dev machine otherwise', () => {
    const order = ['if (!settings.enabled) return null', "if (live) return sent < settings.daily_cap ? 'live' : null", "return (await onDevMachine()) ? 'dev' : null"]
    const at = order.map((s) => FLOW.indexOf(s))
    for (const [i, s] of order.entries()) expect(at[i], s).toBeGreaterThan(-1)
    expect([...at].sort((a, b) => a - b)).toEqual(at)
    // the same count as reserve_phone_code: codes reserved in the last 24 hours
    expect(FLOW).toContain(".from('phone_codes').select('id', { count: 'exact', head: true }).gte('created_at', new Date(Date.now() - 24 * 3600_000).toISOString())")
  })
})
