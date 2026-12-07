import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * إيميل «مطلب جديد» للفريق (V4، وجدها agent 3، 07/12/2026): كان يتجمّد وقت الإنشاء، قبل ما توصل الطوابق والميزانية
 * ونوع الأشغال وشهر البداية. توّا يتقرا المطلب من جديد وقت البعث، ويزيد سطر «يحبّ يبدا».
 */
const rpc = vi.fn()
vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase', () => ({ sb: () => ({ rpc }) }))
vi.mock('@/lib/emails', () => ({ sendEmail: async () => 'sent', siteUrl: () => 'https://www.allabina.site', teamAddress: async () => 'team@x' }))
vi.mock('@/lib/queries', () => ({ getGovernorates: async () => [] }))

const { freshPayload } = await import('@/lib/notify-emails')
const { buildNotice } = await import('@/lib/notify-email-text')
const { getDict } = await import('@/lib/i18n')

const ID = '0b9f3c1e-1d2a-4c5b-8e7f-123456789abc'
const stored = { ref: 'DEM-2026-0007', housing_type: 'villa', governorate: '61', area: 220, client: 'حريف', phone: '29000001' }

describe('the team email reads the request again at send time', () => {
  beforeEach(() => rpc.mockReset())

  it('request_new: the fresh digest (floors, budget, work kind, start month) wins over the frozen one', async () => {
    rpc.mockResolvedValue({ data: { ...stored, floors: 2, budget: 300000, work_kind: 'cloture', linear_meters: 60, wanted_start: '2027-03-01' }, error: null })
    const p = await freshPayload({ audience: 'team', kind: 'request_new', link: `/admin/demandes/${ID}`, payload: stored })
    expect(rpc).toHaveBeenCalledWith('request_digest_by_id', { p_request: ID })
    expect(p).toMatchObject({ ref: 'DEM-2026-0007', floors: 2, budget: 300000, work_kind: 'cloture', wanted_start: '2027-03-01' })
  })

  it('complement is read again too', async () => {
    rpc.mockResolvedValue({ data: { ...stored, floors: 3 }, error: null })
    expect(await freshPayload({ audience: 'team', kind: 'complement', link: `/admin/demandes/${ID}`, payload: stored })).toMatchObject({ floors: 3 })
  })

  it('a failed read, a broken link or another kind keeps the stored payload, never an empty email', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'x' } })
    expect(await freshPayload({ audience: 'team', kind: 'request_new', link: `/admin/demandes/${ID}`, payload: stored })).toEqual(stored)
    rpc.mockRejectedValue(new Error('down'))
    expect(await freshPayload({ audience: 'team', kind: 'request_new', link: `/admin/demandes/${ID}`, payload: stored })).toEqual(stored)
    rpc.mockReset()
    expect(await freshPayload({ audience: 'team', kind: 'request_new', link: '/admin/demandes/not-an-id', payload: stored })).toEqual(stored)
    expect(await freshPayload({ audience: 'citizen', kind: 'request_status', link: `/admin/demandes/${ID}`, payload: stored })).toEqual(stored)
    expect(await freshPayload({ audience: 'team', kind: 'offer_answered', link: `/admin/demandes/${ID}`, payload: stored })).toEqual(stored)
    expect(rpc).not.toHaveBeenCalled()
  })
})

describe('«يحبّ يبدا» in the new-request email', () => {
  const ctx = (locale: 'ar' | 'fr') => ({ t: getDict(locale), locale, site: 'https://www.allabina.site', governorate: () => null, name: null })

  it('shows the month in ar and fr, and nothing when unknown', () => {
    const q = { audience: 'team' as const, kind: 'request_new', link: `/admin/demandes/${ID}`, payload: { ...stored, wanted_start: '2027-03-01' } }
    const ar = buildNotice(q, ctx('ar'))!.recap
    const fr = buildNotice(q, ctx('fr'))!.recap
    expect(ar.find(([k]) => k === 'يحبّ يبدا')?.[1]).toMatch(/2027/)
    expect(fr.find(([k]) => k === 'Début souhaité')?.[1]).toBe('mars 2027')
    const none = buildNotice({ ...q, payload: stored }, ctx('ar'))!.recap
    expect(none.some(([k]) => k === 'يحبّ يبدا')).toBe(false)
  })
})

describe('the migration', () => {
  const sql = readFileSync('supabase/migrations/20270408100000_v4_request_digest_fresh.sql', 'utf8')
  it('adds wanted_start to the digest, reads by id, and is never callable from the browser', () => {
    expect(sql).toContain("'wanted_start', r.wanted_start")
    expect(sql).toContain('create or replace function request_digest_by_id(p_request uuid) returns jsonb')
    expect(sql).toContain('revoke execute on function request_digest_by_id(uuid) from public, anon, authenticated;')
    expect(sql).toContain('revoke execute on function request_digest(housing_requests) from public, anon, authenticated;')
  })

  it('the sender uses the fresh payload', () => {
    expect(readFileSync('lib/notify-emails.ts', 'utf8')).toContain('buildNotice({ ...q, payload: await freshPayload(q) }')
  })
})
