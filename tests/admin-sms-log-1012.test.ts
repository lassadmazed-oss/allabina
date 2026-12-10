import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { codeOfLog, fateOf, LOG_LAG_MS, type LoggedCode } from '@/lib/sms-log'

/**
 * /admin/sms «آخر الرسائل» (manager 10/12/2026, live «ما وصلت الكود»): the last 20 SMS, the hour, the number masked, the
 * state, WinSMS's reference, and what became of each code — the team sees a delivery problem. Checked on :3300 with
 * agent 2's test phone: «ما خرجتش» (—), «يستنّى», «دخل بيه» ×2, «عوّضو كود آخر».
 */
const PAGE = readFileSync('app/[locale]/admin/sms/page.tsx', 'utf8')
const AREAS = readFileSync('styles/v4/admin-areas.css', 'utf8')
const P = '90000077'
const code = (created: string, over: Partial<LoggedCode> = {}): LoggedCode => ({ phone: P, created_at: created, used_at: null, expires_at: '2026-12-10T10:21:00.000Z', attempts: 0, ...over })

describe('each SMS and its code', () => {
  it('the code an SMS carried: the newest of its phone written just before it', () => {
    const a = code('2026-12-10T10:11:00.100000+00:00')
    const b = code('2026-12-10T10:13:00.200000+00:00')
    const other = { ...code('2026-12-10T10:12:59+00:00'), phone: '20000000' }
    expect(codeOfLog({ phone: P, created_at: '2026-12-10T10:11:01.9Z' }, [a, b, other])).toBe(a)
    expect(codeOfLog({ phone: P, created_at: '2026-12-10T10:13:08Z' }, [a, b, other])).toBe(b)
    // nothing written for it in the minute before: no code
    expect(codeOfLog({ phone: P, created_at: new Date(Date.parse(b.created_at) + LOG_LAG_MS + 1000).toISOString() }, [a, b])).toBeNull()
  })

  it('what became of it: got in, waiting, never typed, locked, replaced', () => {
    const now = Date.parse('2026-12-10T10:15:00Z')
    const later = '2026-12-10T10:14:00.123456+00:00'
    const newer = code(later)
    expect(fateOf(code('2026-12-10T10:11:00Z', { used_at: '2026-12-10T10:12:30.5Z' }), [newer], now, 5)).toBe('in')
    expect(fateOf(code('2026-12-10T10:11:00Z', { used_at: later }), [newer], now, 5)).toBe('replaced')
    expect(fateOf(code('2026-12-10T10:11:00Z', { attempts: 5 }), [], now, 5)).toBe('locked')
    expect(fateOf(code('2026-12-10T10:11:00Z'), [], now, 5)).toBe('waiting')
    expect(fateOf(code('2026-12-10T10:01:00Z', { expires_at: '2026-12-10T10:11:00Z' }), [], now, 5)).toBe('unused')
  })
})

describe('the page', () => {
  it('the last 20, the number masked, the hour in Tunis', () => {
    expect(PAGE).toContain(".select('id, phone, template, status, segments, sender, error, provider_ref, created_at')")
    expect(PAGE).toContain('.limit(20),')
    expect(PAGE).toContain('phone: <span className="num">{ltr(maskPhone(row.phone))}</span>,')
    expect(PAGE).not.toContain('displayPhone')
    expect(PAGE).toContain("timeZone: 'Africa/Tunis'")
  })

  it('WinSMS reference for a message that went out only: on a development machine the field holds the code', () => {
    expect(PAGE).toContain("row.status === 'sent' && row.provider_ref ? ltr(row.provider_ref) : ''")
  })

  it('the counts: tiles two by two on a phone, one row when wide — nothing cut at the edge (manager 10/12)', () => {
    expect(PAGE).toContain('<dl id="sms-counts" className="aa-strip aa-strip--sums aa-strip--wrap">')
    expect(AREAS).toContain('.aa-strip--wrap {\n  grid-auto-flow: row;\n  grid-template-columns: repeat(2, minmax(0, 1fr));\n  overflow-x: visible;\n}')
    // after the strip's own wide rule, so it wins there too
    expect(AREAS.indexOf('.aa-strip--wrap {')).toBeGreaterThan(AREAS.indexOf('grid-auto-columns: minmax(0, 1fr);'))
  })

  it('a code never typed, locked, or a message that failed is marked', () => {
    expect(PAGE).toContain("tone: row.status === 'failed' || fate === 'unused' || fate === 'locked' ? ('warn' as const) : undefined,")
    expect(PAGE).toContain("const code = isCode && row.status !== 'failed' ? codeOfLog(row, codes) : null")
  })

  it('a payment SMS is not a code: it shows its kind, and the 24h box counts codes only (QA 10/12, #9)', () => {
    // template read, so a payment SMS is told apart from a code
    expect(PAGE).toContain('const isCode = row.template === ')
    expect(PAGE).toContain('data-kind={row.template}')
    expect(PAGE).toContain("payment_client: 'خلاص حريف'")
    expect(PAGE).toContain("payment_client: 'Paiement client'")
    // the «24h N / 100» box is the code cap: count codes only, not payment SMS
    expect(PAGE).toContain(".eq('status', 'sent').eq('template', 'code').gte('created_at', dayAgo)")
  })
})
