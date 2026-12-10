import { readdirSync, readFileSync } from 'node:fs'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * «ما وصلت الكود» (live, 10/12/2026): WinSMS was slow, and each «عاود ابعث» killed the code already on its way, so the
 * late SMS carried a dead code. Now a late code of the same request still works, a dead one does not, and the limits
 * hold: every code is tried 5 times at most, as before.
 *
 * lib/phone-codes.ts runs here against a small in-memory phone_codes that does what the database does:
 * reserve_phone_code and claim_phone_code_attempt as written in supabase/migrations/20261224090000_securite_sms.sql
 * (the last migration to define them, checked below). Development flow: the code is read from sms_log, no SMS.
 */

type Row = Record<string, unknown>
const db: Record<string, Row[]> = { phone_codes: [], sms_log: [], sms_settings: [] }
const SETTINGS = { id: true, enabled: true, gate_estimate: false, sender: 'LBINA', code_ttl_minutes: 10, per_phone_hour: 5, per_phone_day: 10, per_ip_hour: 20, daily_cap: 100 }
const nowIso = () => new Date().toISOString()
const t = (v: unknown) => Date.parse(String(v))

class Q implements PromiseLike<{ data: unknown; error: null; count?: number }> {
  private tests: ((r: Row) => boolean)[] = []
  private one = false
  private returning = false
  private max = Infinity
  constructor(
    private table: string,
    private op: 'select' | 'update' | 'insert',
    private vals: Row = {},
  ) {}
  eq(c: string, v: unknown) { this.tests.push((r) => String(r[c]) === String(v)); return this }
  neq(c: string, v: unknown) { this.tests.push((r) => String(r[c]) !== String(v)); return this }
  is(c: string, v: null) { this.tests.push((r) => (r[c] ?? null) === v); return this }
  gt(c: string, v: unknown) { this.tests.push((r) => t(r[c]) > t(v)); return this }
  gte(c: string, v: unknown) { this.tests.push((r) => t(r[c]) >= t(v)); return this }
  lt(c: string, v: number) { this.tests.push((r) => Number(r[c]) < v); return this }
  in(c: string, vs: unknown[]) { this.tests.push((r) => vs.includes(r[c])); return this }
  order() { return this }
  limit(n: number) { this.max = n; return this }
  select() { this.returning = true; return this }
  maybeSingle() { this.one = true; return this }
  private run() {
    if (this.op === 'insert') { db[this.table].push({ ...this.vals }); return { data: null, error: null } }
    const rows = db[this.table].filter((r) => this.tests.every((f) => f(r))).slice(0, this.max)
    if (this.op === 'update') for (const r of rows) Object.assign(r, this.vals)
    const out = this.op === 'update' && !this.returning ? null : rows.map((r) => ({ ...r }))
    return { data: this.one ? (out?.[0] ?? null) : out, error: null }
  }
  then<A, B>(ok?: ((v: { data: unknown; error: null }) => A | PromiseLike<A>) | null, no?: ((e: unknown) => B | PromiseLike<B>) | null) {
    return Promise.resolve(this.run()).then(ok, no)
  }
}

const rpc = async (name: string, p: Record<string, unknown>) => {
  const now = nowIso()
  if (name === 'claim_phone_code_attempt') {
    const r = db.phone_codes.find((x) => x.id === p.p_id && x.used_at === null && t(x.expires_at) > t(now) && Number(x.attempts) < Number(p.p_max))
    if (!r) return { data: null, error: null }
    r.attempts = Number(r.attempts) + 1
    return { data: r.code_hash, error: null }
  }
  if (name === 'reserve_phone_code') {
    const mine = db.phone_codes.filter((x) => x.phone === p.p_phone && t(x.created_at) >= t(now) - 86_400_000)
    const last = Math.max(...mine.map((x) => t(x.created_at)), -Infinity)
    if (last > t(now) - Number(p.p_resend_seconds) * 1000) return { data: 'code_wait', error: null }
    if (mine.filter((x) => t(x.created_at) >= t(now) - 3_600_000).length >= Number(p.p_per_phone_hour) || mine.length >= Number(p.p_per_phone_day)) return { data: 'code_too_many', error: null }
    // كود جديد يُبطل ما قبله لنفس الرقم — at now(), the instant the new row is written
    for (const x of db.phone_codes) if (x.phone === p.p_phone && x.used_at === null) x.used_at = now
    db.phone_codes.push({ id: p.p_id, phone: p.p_phone, full_name: p.p_full_name, email: p.p_email, code_hash: p.p_code_hash, expires_at: new Date(t(now) + Number(p.p_ttl_minutes) * 60_000).toISOString(), ip_hash: p.p_ip_hash, next: p.p_next, locale: p.p_locale, attempts: 0, used_at: null, created_at: now })
    return { data: null, error: null }
  }
  throw new Error(name)
}

vi.mock('server-only', () => ({}))
vi.mock('react', async (orig) => ({ ...(await orig<typeof import('react')>()), cache: <F,>(f: F) => f }))
vi.mock('next/headers', () => ({ headers: async () => new Headers({ host: 'localhost:3300' }) }))
vi.mock('@/lib/dev-login', () => ({ devLoginEnabled: () => true }))
vi.mock('@/lib/emails', () => ({ siteUrl: () => 'https://allabina.site' }))
vi.mock('@/lib/form-limits', () => ({ clientIpHash: async () => 'ip-hash' }))
vi.mock('@/lib/supabase', () => ({
  sb: () => ({
    from: (table: string) => ({
      select: () => new Q(table, 'select'),
      update: (vals: Row) => new Q(table, 'update', vals),
      insert: (vals: Row) => new Q(table, 'insert', { ...vals, created_at: nowIso() }),
    }),
    rpc,
  }),
}))

const { requestCode, verifyCode } = await import('@/lib/phone-codes')

const PHONE = '98124111'
const ask = async (over: Partial<{ fullName: string | null; next: string | null }> = {}) => {
  const r = await requestCode({ phone: PHONE, fullName: 'تجربة', email: null, next: null, locale: 'ar', ...over })
  if (!r.ok) throw new Error(r.error)
  const code = String(db.sms_log.filter((l) => l.status === 'dev').at(-1)?.provider_ref)
  return { id: r.id, code }
}
const row = (id: string) => db.phone_codes.find((x) => x.id === id) as Row
const wrong = (code: string) => String((Number(code) + 1) % 1_000_000).padStart(6, '0')
const later = (seconds: number) => vi.setSystemTime(Date.now() + seconds * 1000)

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-10T10:11:00Z'))
  db.phone_codes = []
  db.sms_log = []
  db.sms_settings = [{ ...SETTINGS }]
})
afterAll(() => vi.useRealTimers())

describe('a late SMS still opens the door', () => {
  it('the code of the first SMS works on the screen of the second (asked at 10:11, again at 10:13)', async () => {
    const first = await ask()
    later(120)
    const second = await ask()
    expect(row(first.id).used_at).toBeNull()
    const pending = await verifyCode(second.id, first.code)
    expect(pending?.phone).toBe(PHONE)
    expect(pending?.full_name).toBe('تجربة')
    // used once: both are dead now, the late second SMS opens nothing
    expect(await verifyCode(second.id, second.code)).toBeNull()
    expect(await verifyCode(first.id, first.code)).toBeNull()
  })

  it('the newest code works too, and takes the older ones with it', async () => {
    const first = await ask()
    later(70)
    const second = await ask()
    later(70)
    const third = await ask()
    expect(await verifyCode(third.id, third.code)).not.toBeNull()
    for (const c of [first, second, third]) expect(row(c.id).used_at).not.toBeNull()
  })

  it('a code typed on an older screen works the same', async () => {
    const first = await ask()
    later(70)
    const second = await ask()
    expect(await verifyCode(first.id, second.code)).not.toBeNull()
  })
})

describe('a dead code stays dead', () => {
  it('past its time (10 minutes)', async () => {
    const first = await ask()
    later(9 * 60)
    const second = await ask()
    later(2 * 60)
    expect(await verifyCode(second.id, first.code)).toBeNull()
    expect(await verifyCode(second.id, second.code)).not.toBeNull()
  })

  it('of another request: another next page, another name', async () => {
    const elsewhere = await ask({ next: '/ar/citoyen/projet' })
    later(70)
    const here = await ask()
    expect(await verifyCode(here.id, elsewhere.code)).toBeNull()
    later(70)
    const other = await ask({ fullName: 'اسم آخر' })
    expect(await verifyCode(other.id, here.code)).toBeNull()
  })

  it('a wrong code, a code with letters, an unknown request', async () => {
    const first = await ask()
    expect(await verifyCode(first.id, wrong(first.code))).toBeNull()
    expect(await verifyCode(first.id, 'abc123')).toBeNull()
    expect(await verifyCode('00000000-0000-4000-8000-000000000000', first.code)).toBeNull()
    expect(await verifyCode(first.id, first.code)).not.toBeNull()
  })
})

describe('the limits hold', () => {
  it('5 wrong tries lock every live code of the request; each was tried 5 times, no more', async () => {
    const first = await ask()
    later(70)
    const second = await ask()
    for (let i = 0; i < 5; i++) expect(await verifyCode(second.id, wrong(second.code))).toBeNull()
    expect(await verifyCode(second.id, second.code)).toBeNull()
    expect(await verifyCode(second.id, first.code)).toBeNull()
    expect([row(first.id).attempts, row(second.id).attempts]).toEqual([5, 5])
  })

  it('tries made before a resend still count on the older code', async () => {
    const first = await ask()
    for (let i = 0; i < 4; i++) await verifyCode(first.id, wrong(first.code))
    later(70)
    const second = await ask()
    await verifyCode(second.id, wrong(second.code))
    // the first code is spent (5), the new one has 4 tries left
    expect(await verifyCode(second.id, first.code)).toBeNull()
    expect(row(first.id).attempts).toBe(5)
    expect(await verifyCode(second.id, second.code)).not.toBeNull()
  })

  it('a thousand guesses at once eat 5 tries per code', async () => {
    const first = await ask()
    later(70)
    const second = await ask()
    await Promise.all(Array.from({ length: 40 }, (_, i) => verifyCode(second.id, String(i).padStart(6, '9'))))
    expect([row(first.id).attempts, row(second.id).attempts]).toEqual([5, 5])
  })

  it('the per-phone limits still answer: too soon, too many', async () => {
    await ask()
    expect(await requestCode({ phone: PHONE, fullName: 'تجربة', email: null, next: null, locale: 'ar' })).toEqual({ ok: false, error: 'code_wait' })
    for (let i = 0; i < 4; i++) { later(70); await ask() }
    later(70)
    expect(await requestCode({ phone: PHONE, fullName: 'تجربة', email: null, next: null, locale: 'ar' })).toEqual({ ok: false, error: 'code_too_many' })
  })
})

describe('what the fix leans on', () => {
  const MIG = 'supabase/migrations'
  const defining = (fn: string) => readdirSync(MIG).filter((f) => f.endsWith('.sql') && readFileSync(`${MIG}/${f}`, 'utf8').includes(`function ${fn}(`))

  it('reserve_phone_code marks the earlier codes used at now(), and writes the new one with created_at = now()', () => {
    // a later migration that redefines it must keep this, or drop the kill (then keepEarlierCodes has nothing to do)
    expect(defining('reserve_phone_code')).toEqual(['20261224090000_securite_sms.sql'])
    expect(defining('claim_phone_code_attempt')).toEqual(['20261224090000_securite_sms.sql'])
    const sql = readFileSync(`${MIG}/20261224090000_securite_sms.sql`, 'utf8')
    expect(sql).toContain('update phone_codes set used_at = now() where phone = p_phone and used_at is null;')
    expect(sql).toContain('insert into phone_codes (id, phone, full_name, email, code_hash, expires_at, ip_hash, next, locale)')
    expect(readFileSync(`${MIG}/20261220090000_code_sms.sql`, 'utf8')).toContain('created_at timestamptz not null default now()')
  })
})
