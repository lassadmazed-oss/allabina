import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { FLOW_STEPS, PROSPECT_STEP, partnerFlowOf, stepNumber, type SubscriptionInput } from '@/components/admin/areas/partners/flow'
import { PROSPECT_STATUSES } from '@/lib/prospects'

const SQL = readFileSync('supabase/migrations/20270402100004_v4_4_admin_areas_partner_flow.sql', 'utf8')

/**
 * V4 (agent 4): الشريك في خمس خطوات. The step is read from stored data, never typed:
 * the 10 CRM stages map onto the 5 steps + exits (manager's decision for the owner, 07/12),
 * and an active company stays live on the free pack (today's behaviour, kept).
 */

const TODAY = '2026-12-07'
const NOTICE = 30
const flow = (p: Parameters<typeof partnerFlowOf>[0], s: Parameters<typeof partnerFlowOf>[1], subs: SubscriptionInput[] = []) =>
  partnerFlowOf(p, s, subs, TODAY, NOTICE)

describe('the five steps', () => {
  it('are candidate → contacted → shown → paying → live, numbered 1 to 5', () => {
    expect(FLOW_STEPS).toEqual(['candidate', 'contacted', 'shown', 'paying', 'live'])
    expect(FLOW_STEPS.map(stepNumber)).toEqual([1, 2, 3, 4, 5])
  })
})

describe('a CRM card alone', () => {
  const step = (status: string) => flow({ status }, null).step

  it('maps every stored stage onto a step or an exit (no stage is lost)', () => {
    for (const status of PROSPECT_STATUSES) {
      const f = flow({ status }, null)
      expect(f.step !== null || f.exit !== null, status).toBe(true)
    }
  })

  it('new and qualified are candidates; contacted and meeting are contacted', () => {
    expect([step('new'), step('qualified')]).toEqual(['candidate', 'candidate'])
    expect([step('contacted'), step('meeting')]).toEqual(['contacted', 'contacted'])
  })

  it('agreed, invited and review mean the pack was shown', () => {
    expect([step('agreed'), step('invited'), step('review')]).toEqual(['shown', 'shown', 'shown'])
  })

  it('recording the pitch moves an early card to "shown"', () => {
    expect(flow({ status: 'contacted', pack_shown_at: '2026-12-01T10:00:00Z' }, null).step).toBe('shown')
  })

  it('postponed and refused leave the flow', () => {
    expect(flow({ status: 'postponed' }, null)).toMatchObject({ step: null, exit: 'postponed' })
    expect(flow({ status: 'refused' }, null)).toMatchObject({ step: null, exit: 'refused' })
  })

  it('a card alone is never visible to the public', () => {
    expect(flow({ status: 'review' }, null).visible).toBe(false)
  })
})

describe('a company that signed up', () => {
  it('pending with no pack asked is a candidate, unless the card is further on', () => {
    expect(flow(null, { status: 'pending', requested_pack: null }).step).toBe('candidate')
    expect(flow({ status: 'invited' }, { status: 'pending', requested_pack: null }).step).toBe('shown')
  })

  it('pending with a pack asked waits for the team at "shown"', () => {
    expect(flow(null, { status: 'pending', requested_pack: 'pro' })).toMatchObject({ step: 'shown', waiting: 'pack_request', visible: false })
  })

  it('rejected and suspended leave the flow, whatever the card says', () => {
    expect(flow({ status: 'active' }, { status: 'rejected', requested_pack: null })).toMatchObject({ step: null, exit: 'rejected' })
    expect(flow({ status: 'active' }, { status: 'suspended', requested_pack: null })).toMatchObject({ step: null, exit: 'suspended' })
  })

  it('an active company whose card says refused is still live: the account wins', () => {
    expect(flow({ status: 'refused' }, { status: 'active', requested_pack: null }).step).toBe('live')
  })
})

describe('an active company and its pack', () => {
  const active = { status: 'active', requested_pack: null }
  const sub = (over: Partial<SubscriptionInput>): SubscriptionInput => ({ status: 'active', starts_on: '2026-11-01', ends_on: '2027-11-01', invoice_status: 'paid', ...over })

  it('is live on the free pack, visible, before any invoice (owner rule kept)', () => {
    expect(flow(null, active)).toMatchObject({ step: 'live', visible: true, free: true, waiting: null })
  })

  it('is paying while the running pack\'s invoice is issued and not paid', () => {
    expect(flow(null, active, [sub({ invoice_status: 'issued' })])).toMatchObject({ step: 'paying', waiting: 'invoice', visible: true })
  })

  it('an invoice for a pack booked after the current one also means paying', () => {
    expect(flow(null, active, [sub({}), sub({ starts_on: '2027-11-01', ends_on: '2028-11-01', invoice_status: 'issued' })]).step).toBe('paying')
  })

  it('is live and not free once the running pack is paid', () => {
    expect(flow(null, active, [sub({})])).toMatchObject({ step: 'live', free: false, renewal: null })
  })

  it('cancelled invoices and cancelled or ended packs do not count', () => {
    expect(flow(null, active, [sub({ status: 'cancelled', invoice_status: 'cancelled' })])).toMatchObject({ step: 'live', free: true })
    expect(flow(null, active, [sub({ starts_on: '2025-11-01', ends_on: '2026-11-01' })])).toMatchObject({ step: 'live', free: true })
  })

  it('flags the renewal when the pack ends within the notice days, with nothing booked after', () => {
    expect(flow(null, active, [sub({ ends_on: '2026-12-20' })]).renewal).toBe('2026-12-20')
    expect(flow(null, active, [sub({ ends_on: '2026-12-20' }), sub({ starts_on: '2026-12-20', ends_on: '2027-12-20' })]).renewal).toBeNull()
  })

  it('a pack asked for from the partner space waits for the team, without leaving "live"', () => {
    expect(flow(null, { status: 'active', requested_pack: 'premium' }, [sub({})])).toMatchObject({ step: 'live', waiting: 'pack_request' })
  })

  it('a free pack subscription is still "free"', () => {
    expect(flow(null, active, [sub({ is_free: true, invoice_status: null })]).free).toBe(true)
  })
})

describe('the view v4_partner_flow says the same as flow.ts', () => {
  it('maps the CRM stages to the same step numbers', () => {
    const sqlMap = Object.fromEntries([...SQL.matchAll(/when '([a-z]+)' then (\d)\n/g)].map((m) => [m[1], Number(m[2])]))
    const tsMap = Object.fromEntries(Object.entries(PROSPECT_STEP).map(([stage, step]) => [stage, stepNumber(step)]))
    expect(sqlMap).toEqual(tsMap)
  })

  it('names the steps in the same order', () => {
    expect(SQL).toContain(`(array[${FLOW_STEPS.map((s) => `'${s}'`).join(', ')}])[f.flow_n]`)
  })

  it('is additive only: no drop of a table or column, no rename, no delete', () => {
    expect(SQL).not.toMatch(/drop\s+(table|column|view)|rename|delete\s+from|truncate/i)
  })

  it('is closed to the public key', () => {
    expect(SQL).toMatch(/with \(security_invoker = true\)/)
    expect(SQL).toMatch(/revoke all on v4_partner_flow from anon, authenticated/)
  })
})
