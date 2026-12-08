import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { picksToSend, startOptions, startPreset } from '@/components/espaces/client/send'
import type { Board } from '@/lib/board-queries'
import { v4espacesAr, v4espacesFr } from '@/lib/i18n/v4/espaces'

/**
 * V4 agent 2, step 5 of the closed loop (owner order B): the «ابعثلنا» page asks when the client wants to start, shows
 * who the team will call (from the account, never asked again) and lists the pieces that go with the request.
 */
// «ابعثلنا» order F (07/12/2026): the page loads, SendView draws the form
const PAGE = readFileSync('app/[locale]/citoyen/(espace)/demandes/nouvelle/page.tsx', 'utf8') + readFileSync('components/espaces/client/SendView.tsx', 'utf8')
const PICKS = readFileSync('components/espaces/client/SendPicks.tsx', 'utf8')
const NOW = new Date('2026-12-07T10:00:00Z')

describe('«وقتاش تحبّ تبدا؟»', () => {
  it('this month and the next 24, month name and year, in both languages', () => {
    const ar = startOptions(v4espacesAr.send.months, NOW)
    const fr = startOptions(v4espacesFr.send.months, NOW)
    expect(ar).toHaveLength(25)
    expect(ar[0]).toEqual({ value: '2026-12', label: 'ديسمبر 2026' })
    expect(ar[1]).toEqual({ value: '2027-01', label: 'جانفي 2027' })
    expect(fr[0]).toEqual({ value: '2026-12', label: 'décembre 2026' })
    expect(fr[24]).toEqual({ value: '2028-12', label: 'décembre 2028' })
  })

  it('a month in the link is chosen only when it is in range', () => {
    expect(startPreset('2027-03', NOW)).toBe('2027-03')
    expect(startPreset(' 2027-03 ', NOW)).toBe('2027-03')
    for (const bad of [undefined, '', '2026-11', '2029-01', '2027-13', 'm3']) expect(startPreset(bad, NOW), String(bad)).toBe('')
  })

  it('the page: a select named wanted_start, «I don’t know yet» first and empty, in every form', () => {
    expect(PAGE).toContain('<select id="nr-start" name="wanted_start" defaultValue={startPreset(sp.wanted_start)} className="ui-input">')
    expect(PAGE).toContain('<option value="">{s.startUnknown}</option>')
    expect(PAGE).toContain('{startOptions(s.months).map((o) => (')
    // construction, fence, shop, on plan: asked when the link has no month, else in «بدّل»
    expect(PAGE.split('{asks.start && startField}').length - 1).toBe(4)
    expect(PAGE.split('{known.start && startField}').length - 1).toBe(4)
    expect(v4espacesAr.send.startUnknown).toBe('ما نعرفش توّا')
    expect(v4espacesAr.send.start).toBe('وقتاش تحبّ تبدا؟')
  })
})

describe('the contact line comes from the account', () => {
  it('name and phone are read, never asked; «بدّل» leads to the profile', () => {
    expect(PAGE).toContain("sb().from('citizens').select('governorate_code, full_name, phone')")
    expect(PAGE).toContain('{displayPhone(phone)}')
    expect(PAGE).toContain('href={`${base}/profil`}')
    expect(PAGE.split('{contactLine}').length - 1).toBe(4)
    expect(PAGE).not.toMatch(/name="(full_name|phone|email)"/)
  })
})

const line = (id: string, code: string, available = true) => ({
  article_id: id,
  ref: `ART-${id}`,
  name: `piece ${id}`,
  category_code: code,
  quantity_mode: code === 'paint' ? ('area' as const) : ('count' as const),
  price: 10,
  quantity: 1,
  amount: 10,
  partner_ref: 'P-1',
  company_name: 'Firm',
  cover: null,
  available,
})
const board = (over: Partial<Board['project']> = {}, lines = [line('a', 'paint'), line('b', 'door'), line('c', 'door', false)]) =>
  ({
    project: { status: 'draft', work_kind: 'construction', details_confirmed: true, ...over },
    lines,
    categories: [
      { code: 'paint', quantity_mode: 'area', area_factor: 3, count_per_100m2: 0 },
      { code: 'door', quantity_mode: 'count', area_factor: 0, count_per_100m2: 8 },
    ],
  }) as unknown as Board

describe('the pieces that go with the request', () => {
  it('only the listed ones, with their total; the withdrawn are counted apart', () => {
    const picks = picksToSend(board(), null)
    expect(picks.lines.map((l) => l.article_id)).toEqual(['a', 'b'])
    expect(picks.total).toBe(20)
    expect(picks.left).toBe(1)
  })

  it('a board opened with a suggested area gets its quantities on the house, as the server does', () => {
    const picks = picksToSend(board({ details_confirmed: false }), 120)
    expect(picks.lines.map((l) => l.quantity)).toEqual([360, 10])
    expect(picks.total).toBe(3700)
  })

  it('nothing goes from a shop board, a sent board or no board', () => {
    for (const b of [board({ work_kind: 'amenagement' }), board({ status: 'sent' }), null]) expect(picksToSend(b, 120).lines).toEqual([])
  })

  it('the page reads the board from both doors: «مشروعي» and the estimate', () => {
    expect(PAGE).toContain('const estimateBoard = estimate && !draft ? await getMyBoard(session.citizenId) : null')
    expect(PAGE).toContain('const picks = picksToSend(draft ?? estimateBoard, draft ? null : (estimate?.input.area ?? null))')
    expect(PAGE).toContain('<SendPicksList picks={picks} locale={locale} t={t} />')
    expect(PAGE).toContain('{j.noFinishes}')
  })

  it('each piece shows its photo, name, quantity and firm; the total says its words', () => {
    expect(PICKS).toContain('fileImage(`/api/files/partner/${l.cover}`')
    expect(PICKS).toContain('{l.name}')
    expect(PICKS).toContain('{qty(l)}</span> · {l.company_name}')
    expect(PICKS).toContain('<AmountWords amount={picks.total} locale={locale} />')
  })

  it('both languages say it', () => {
    for (const dict of [v4espacesAr, v4espacesFr]) {
      expect(dict.send.months).toHaveLength(12)
      for (const key of ['start', 'startUnknown', 'contact', 'contactChange', 'picks', 'picksAll', 'picksTotal', 'picksLeft', 'qtyArea', 'qtyCount', 'qtyFixed'] as const) {
        expect(dict.send[key], key).toBeTruthy()
      }
    }
  })
})
