import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseWantedStart, wantedStartMonths, WANTED_START_MONTHS } from '@/lib/wanted-start'

/**
 * الحلقة المغلقة (V4، أمر صاحب المشروع B، 07/12/2026): المحاكي ← الكاتالوج ← السلّة ← «ابعث»، وما يضيع شيء.
 * جانب المدير: التقدير المحمول يفتح اللوحة ولو السلّة فارغة، القطع تمشي مع «ابعث مطلبك توّا»، وشهر البداية.
 */
const src = (f: string) => readFileSync(f, 'utf8')

describe('«وقتاش تحبّ تبدا؟»: a month from this one to 24 ahead, Tunis time', () => {
  // 15 December 2026, noon in Tunis
  const now = new Date('2026-12-15T11:00:00Z')

  it('keeps a month in range as its first day', () => {
    expect(parseWantedStart('2026-12', now)).toBe('2026-12-01')
    expect(parseWantedStart('2027-03', now)).toBe('2027-03-01')
    expect(parseWantedStart(' 2028-12 ', now)).toBe('2028-12-01')
  })

  it('drops empty, past, too far and broken values', () => {
    for (const v of ['', null, undefined, 3, '2026-11', '2029-01', '2027-13', '2027-00', '2027-3', '2027-03-01', 'm3']) {
      expect(parseWantedStart(v, now)).toBeNull()
    }
  })

  it('counts the month in Tunis, not UTC: 31 Dec 23:30 UTC is already January there', () => {
    const lateNight = new Date('2026-12-31T23:30:00Z')
    expect(parseWantedStart('2026-12', lateNight)).toBeNull()
    expect(parseWantedStart('2027-01', lateNight)).toBe('2027-01-01')
  })

  it('lists the 25 months the form offers, crossing years', () => {
    const months = wantedStartMonths(now)
    expect(months).toHaveLength(WANTED_START_MONTHS + 1)
    expect(months[0]).toBe('2026-12')
    expect(months[1]).toBe('2027-01')
    expect(months.at(-1)).toBe('2028-12')
    for (const m of months) expect(parseWantedStart(m, now)).toBe(`${m}-01`)
  })
})

describe('the column', () => {
  const sql = src('supabase/migrations/20270408090000_v4_request_wanted_start.sql')
  it('is additive and holds only first days of a month', () => {
    expect(sql).toContain('add column if not exists wanted_start date null')
    expect(sql).toContain("check (wanted_start is null or wanted_start = date_trunc('month', wanted_start)::date)")
    expect(sql).not.toMatch(/\b(drop column|delete from|update housing_requests)\b/i)
  })

  it('both send paths write it, each in its own update so a missing value never blocks the rest', () => {
    for (const f of ['lib/actions/board.ts', 'lib/actions/citizen-portal.ts']) {
      const s = src(f)
      expect(s).toContain("parseWantedStart(str(form, 'wanted_start'))")
      expect(s).toContain(".update({ wanted_start: wantedStart })")
    }
  })
})

describe('an estimate carried at sign-up always opens the board', () => {
  it('an empty basket still opens the board when an estimate was carried', () => {
    const s = src('lib/board-draft.ts')
    expect(s).toMatch(/if \(ids\.length === 0\) \{\s*if \(await readCarried\(\)\) await ensureDraft\(citizenId\)\s*return 0\s*\}/)
  })
})

describe('«ابعث مطلبك توّا» from the estimate takes the board picks with it', () => {
  const portal = src('lib/actions/citizen-portal.ts')
  const draft = src('lib/board-draft.ts')

  it('the estimate path sends the draft board with the new request', () => {
    expect(portal).toMatch(/if \(run\?\.ok\) \{[\s\S]*?sendDraftWithRequest\(session\.citizenId, String\(data\), \{/)
    expect(portal).toContain("from: 'estimate'")
  })

  it('the board is frozen with the same snapshot as «ابعث مشروعي», and only a draft is touched', () => {
    expect(src('lib/actions/board.ts')).toContain('const snapshot = boardSnapshot(board)')
    const body = draft.slice(draft.indexOf('export async function sendDraftWithRequest'))
    // a cart tied to one of his requests stays with it (finishes per project, 08/12/2026)
    expect(body).toContain("if (!draft || draft.work_kind === 'amenagement' || draft.request_id) return null")
    expect(body).toContain('if (ids.length === 0) return null')
    expect(body).toContain("status: 'sent', sent_at: new Date().toISOString(), request_id: requestId, sent_snapshot: snapshot")
    expect(body.match(/\.eq\('status', 'draft'\)/g)?.length).toBe(2)
    expect(body.match(/\.eq\('citizen_id', citizenId\)/g)?.length).toBeGreaterThanOrEqual(3)
  })

  it('the snapshot keeps only the pieces still shown', () => {
    expect(draft).toContain('lines: board.lines.filter((l) => l.available)')
  })
})

describe('«ابدأ مشروعك» resumes where the client stopped', () => {
  const mw = src('middleware.ts')
  const line = "if (page === 'commencer' && [...params.keys()].every(outside) && (signedIn || request.cookies.has(BASKET_COOKIE_NAME) || request.cookies.has(CARRY_COOKIE_NAME))) return to('commencer/suite')"

  it('an account, a basket or a carried estimate goes to /commencer/suite, before the filter pages', () => {
    expect(mw).toContain(line)
    expect(mw.indexOf(line)).toBeLessThan(mw.indexOf('const keys = FILTERED[page]'))
  })

  it('the resume page exists', () => {
    expect(src('app/[locale]/commencer/suite/page.tsx').length).toBeGreaterThan(0)
  })
})
