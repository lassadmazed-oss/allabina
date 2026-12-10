import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * One payment per form (manager 10/12/2026: «A double-clicked client payment or partner payment must record ONE payment
 * (and so one SMS/email)»). Each payment form carries a one-time key made when the page is drawn
 * (20270417120000_payment_once.sql): the payment keeps it, unique; the same key again records nothing, audits nothing,
 * notifies nothing, and the page says «recorded» once. The two real actions run here against a small in-memory table
 * that has the unique index and the function's «already recorded».
 */

type Row = Record<string, unknown>
const db: { client_payments: Row[]; payments: Row[] } = { client_payments: [], payments: [] }
const audit = vi.fn(async () => {})
const afterCalls: (() => unknown)[] = []
let seq = 0

vi.mock('server-only', () => ({}))
vi.mock('@/lib/revalidate', () => ({ revalidatePath: () => {} }))
vi.mock('@/lib/audit', () => ({ audit }))
vi.mock('next/server', () => ({ after: (fn: () => unknown) => afterCalls.push(fn) }))
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`)
  },
}))
vi.mock('@/lib/auth', () => ({ requireStaff: async () => ({ userId: 'u-staff', permissions: new Set(['projects.read', 'projects.contract', 'expenses.pay']) }) }))
vi.mock('@/lib/payment-notices', () => ({ notifyClientPayment: vi.fn(), notifyPartnerPayment: vi.fn(), notifyPackPaid: vi.fn() }))
vi.mock('@/lib/supabase', () => ({
  sb: () => ({
    from: (table: string) => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: table === 'projects' ? { id: PROJECT, status: 'active' } : null }) }) }),
      insert: (row: Row) => ({
        select: () => ({
          single: async () => {
            const rows = db.client_payments
            if (row.request_key != null && rows.some((r) => r.request_key === row.request_key)) {
              return { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint "client_payments_request_key_idx"' } }
            }
            const saved = { id: `cp-${++seq}`, ...row }
            rows.push(saved)
            return { data: { id: saved.id }, error: null }
          },
        }),
      }),
    }),
    // record_payment as 20270417120000_payment_once.sql: the key first, then «exceeds», then the payment
    rpc: async (fn: string, args: Row) => {
      if (fn !== 'record_payment') return { data: null, error: { message: `unknown ${fn}` } }
      if (args.p_request != null && db.payments.some((r) => r.request_key === args.p_request)) return { data: null, error: { code: 'P0001', message: 'payment already recorded' } }
      const paid = db.payments.reduce((sum, r) => sum + Number(r.amount), 0)
      if (paid + Number(args.p_amount) > 4000) return { data: null, error: { code: 'P0001', message: 'payment exceeds the invoice amount' } }
      const id = `pay-${++seq}`
      db.payments.push({ id, amount: args.p_amount, request_key: args.p_request })
      return { data: id, error: null }
    },
  }),
}))

const PROJECT = '00000000-0000-4000-8000-00000000aa01'
const INVOICE = '00000000-0000-4000-8000-00000000bb01'
const KEY = '00000000-0000-4000-8000-00000000cc01'
const { addClientPaymentAction } = await import('@/lib/actions/projects')
const { recordPaymentAction } = await import('@/lib/actions/expenses')

const run = (action: (f: FormData) => Promise<void>, form: FormData) => action(form).then(
  () => 'no redirect',
  (e: Error) => e.message,
)
function clientForm(key: string | null, amount = '5000') {
  const f = new FormData()
  for (const [k, v] of Object.entries({ locale: 'ar', project_id: PROJECT, amount, paid_on: '2026-12-10', method: 'virement' })) f.set(k, v)
  if (key !== null) f.set('request_key', key)
  return f
}
function partnerForm(key: string | null, amount = '4000') {
  const f = new FormData()
  for (const [k, v] of Object.entries({ locale: 'ar', back: `/ar/admin/commandes/${PROJECT}`, invoice_id: INVOICE, amount, paid_on: '2026-12-01', method: 'cheque' })) f.set(k, v)
  if (key !== null) f.set('request_key', key)
  return f
}

beforeEach(() => {
  db.client_payments = []
  db.payments = []
  afterCalls.length = 0
  audit.mockClear()
})

describe('a client payment sent twice from the same form → one payment, one SMS and e-mail', () => {
  it('the second finds the key taken: «recorded», no second line, no second audit, no second notice', async () => {
    const first = await run(addClientPaymentAction, clientForm(KEY))
    const second = await run(addClientPaymentAction, clientForm(KEY))
    expect(first).toContain('ok=payment_added')
    expect(second).toBe(first)
    expect(db.client_payments).toHaveLength(1)
    expect(db.client_payments[0].request_key).toBe(KEY)
    expect(audit).toHaveBeenCalledTimes(1)
    expect(afterCalls).toHaveLength(1)
  })

  it('two payments of the same amount from two drawings of the form (two keys): both recorded, both told', async () => {
    await run(addClientPaymentAction, clientForm(KEY))
    await run(addClientPaymentAction, clientForm('00000000-0000-4000-8000-00000000cc02'))
    expect(db.client_payments).toHaveLength(2)
    expect(afterCalls).toHaveLength(2)
  })

  it('a form without a key (a tab opened before the change) or with a bad one still records, as before', async () => {
    expect(await run(addClientPaymentAction, clientForm(null))).toContain('ok=payment_added')
    expect(await run(addClientPaymentAction, clientForm('not-a-uuid'))).toContain('ok=payment_added')
    expect(db.client_payments.map((r) => r.request_key)).toEqual([null, null])
  })
})

describe('AL LABINA paying a partner, sent twice from the same form → one payment, one SMS and e-mail', () => {
  it('«pay the rest» clicked twice: «recorded» once, not «more than the invoice»', async () => {
    const first = await run(recordPaymentAction, partnerForm(KEY))
    const second = await run(recordPaymentAction, partnerForm(KEY))
    expect(first).toContain('ok=payment_recorded')
    expect(second).toBe(first)
    expect(second).not.toContain('payment_exceeds')
    expect(db.payments).toHaveLength(1)
    expect(audit).toHaveBeenCalledTimes(1)
    expect(afterCalls).toHaveLength(1)
  })

  it('a part payment clicked twice: one payment', async () => {
    await run(recordPaymentAction, partnerForm(KEY, '1000'))
    await run(recordPaymentAction, partnerForm(KEY, '1000'))
    expect(db.payments).toHaveLength(1)
  })

  it('a real «more than the invoice» (another key) is still refused', async () => {
    await run(recordPaymentAction, partnerForm(KEY, '3000'))
    expect(await run(recordPaymentAction, partnerForm('00000000-0000-4000-8000-00000000cc02', '3000'))).toContain('err=payment_exceeds')
    expect(db.payments).toHaveLength(1)
  })

  it('the key reaches record_payment as p_request; no key → null, as before', async () => {
    await run(recordPaymentAction, partnerForm(null, '10'))
    expect(db.payments[0].request_key).toBeNull()
  })
})

describe('wired: the forms, the actions and the database', () => {
  const read = (p: string) => readFileSync(p, 'utf8')
  it('each payment form draws a new key and its button stays shut while it saves', () => {
    for (const [file, action] of [
      ['components/client/ClientPaymentsCard.tsx', 'addClientPaymentAction'],
      ['app/[locale]/admin/commandes/[id]/page.tsx', 'recordPaymentAction'],
    ] as const) {
      const src = read(file)
      const form = src.slice(src.indexOf(`<form action={${action}}`), src.indexOf('</form>', src.indexOf(`<form action={${action}}`)))
      expect(form, file).toContain('<input type="hidden" name="request_key" value={crypto.randomUUID()} />')
      expect(form, file).toContain('<SubmitOnce ')
      expect(form, file).not.toContain('type="submit"')
    }
  })

  it('the migration: a unique key on both payment tables; record_payment checks it after the lock, before «exceeds»; same rights', () => {
    const sql = read('supabase/migrations/20270417120000_payment_once.sql')
    for (const t of ['client_payments', 'payments']) {
      expect(sql).toContain(`alter table ${t} add column if not exists request_key uuid;`)
      expect(sql).toContain(`create unique index if not exists ${t}_request_key_idx on ${t} (request_key) where request_key is not null;`)
    }
    expect(sql).toContain('p_request uuid default null')
    const lock = sql.indexOf('from invoices where id = p_invoice for update')
    const again = sql.indexOf("raise exception 'payment already recorded'")
    const exceeds = sql.indexOf("raise exception 'payment exceeds the invoice amount'")
    expect(lock).toBeGreaterThan(0)
    expect(again).toBeGreaterThan(lock)
    expect(exceeds).toBeGreaterThan(again)
    expect(sql).toContain('values (p_invoice, p_paid_on, p_amount, p_method, p_reference, p_note, p_actor, p_request)')
    // the new record_payment: the server only, like every function (the blanket pair after it is created)
    expect(sql.indexOf('revoke execute on all functions in schema public from public, anon, authenticated;')).toBeGreaterThan(sql.indexOf('create function record_payment('))
    expect(sql).toContain('grant execute on all functions in schema public to service_role;')
  })
})
