import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderEmail } from '@/lib/email-templates'
import { clientPaidSms, packPaidSms, partnerPaidSms, smsAmount, smsDate } from '@/lib/payment-notice-text'
import { isPlain, segmentCount } from '@/lib/sms'

/**
 * «وصلنا خلاصك / Paiement reçu» (owner 10/12/2026: «after payment they should get SMS and the email; make sure this
 * exists and works»). The real notifier (lib/payment-notices.ts), SMS sender (lib/sms-send.ts on lib/phone-codes.ts),
 * e-mail outbox (lib/emails.ts) and templates run here against a small in-memory database; WinSMS is a stub, e-mail is
 * not configured (so nothing leaves: the outbox line is written, then «skipped»).
 */

type Row = Record<string, unknown>
const db: Record<string, Row[]> = {}
const state = { down: false, dev: true }
let seq = 0

class Q {
  private filters: ((r: Row) => boolean)[] = []
  private max = Infinity
  private rows = false
  constructor(
    private table: string,
    private op: 'select' | 'insert' | 'update',
    private vals: Row = {},
  ) {}
  select() {
    this.rows = true
    return this
  }
  eq(k: string, v: unknown) {
    this.filters.push((r) => r[k] === v)
    return this
  }
  neq(k: string, v: unknown) {
    this.filters.push((r) => r[k] !== v)
    return this
  }
  is(k: string, v: unknown) {
    this.filters.push((r) => (r[k] ?? null) === v)
    return this
  }
  gt(k: string, v: string) {
    this.filters.push((r) => String(r[k]) > v)
    return this
  }
  gte(k: string, v: string) {
    this.filters.push((r) => String(r[k]) >= v)
    return this
  }
  lt(k: string, v: number) {
    this.filters.push((r) => Number(r[k]) < v)
    return this
  }
  in(k: string, vs: unknown[]) {
    this.filters.push((r) => vs.includes(r[k]))
    return this
  }
  order() {
    return this
  }
  limit(n: number) {
    this.max = n
    return this
  }
  private run(): { data: unknown; error: { code: string; message: string } | null } {
    const table = (db[this.table] ??= [])
    const hits = () => table.filter((r) => this.filters.every((f) => f(r)))
    if (this.op === 'insert') {
      if (this.vals.dedupe_key != null && table.some((r) => r.dedupe_key === this.vals.dedupe_key)) return { data: null, error: { code: '23505', message: 'duplicate key' } }
      const row = { id: `id-${++seq}`, created_at: new Date().toISOString(), attempts: 0, ...this.vals }
      table.push(row)
      return { data: this.rows ? [row] : null, error: null }
    }
    if (this.op === 'update') {
      const found = hits()
      for (const r of found) Object.assign(r, this.vals)
      return { data: this.rows ? found : null, error: null }
    }
    return { data: hits().slice(0, this.max), error: null }
  }
  async maybeSingle() {
    const res = this.run()
    return { data: Array.isArray(res.data) ? (res.data[0] ?? null) : res.data, error: res.error }
  }
  async single() {
    const res = this.run()
    const row = Array.isArray(res.data) ? (res.data[0] ?? null) : res.data
    return { data: row, error: res.error ?? (row ? null : { code: 'PGRST116', message: 'no row' }) }
  }
  then<T>(ok: (v: { data: unknown; error: unknown }) => T, bad?: (e: unknown) => T) {
    return Promise.resolve()
      .then(() => this.run())
      .then(ok, bad)
  }
}

vi.mock('server-only', () => ({}))
vi.mock('react', async (orig) => ({ ...(await orig<typeof import('react')>()), cache: <F,>(f: F) => f }))
vi.mock('next/headers', () => ({ headers: async () => new Headers({ host: 'localhost:3300' }) }))
vi.mock('@/lib/dev-login', () => ({ devLoginEnabled: () => state.dev }))
vi.mock('@/lib/form-limits', () => ({ clientIpHash: async () => 'ip-hash' }))
vi.mock('@/lib/supabase', () => ({
  sb: () => {
    if (state.down) throw new Error('database down')
    return {
      from: (t: string) => ({ select: () => new Q(t, 'select'), insert: (v: Row) => new Q(t, 'insert', v), update: (v: Row) => new Q(t, 'update', v) }),
    }
  },
}))

const { notifyClientPayment, notifyPackPaid, notifyPartnerPayment } = await import('@/lib/payment-notices')

const fetchStub = vi.fn()

function seed() {
  for (const k of Object.keys(db)) delete db[k]
  Object.assign(db, {
    sms_settings: [{ id: true, enabled: true, gate_estimate: false, sender: 'ALLABINA', code_ttl_minutes: 10, per_phone_hour: 3, per_phone_day: 6, per_ip_hour: 10, daily_cap: 100 }],
    sms_log: [],
    email_outbox: [],
    users: [{ id: 'u1', locale: 'ar' }],
    citizens: [{ id: 'c1', full_name: 'علي بن صالح', phone: '20 111 222', email: 'ali@example.tn', user_id: 'u1' }],
    housing_requests: [{ id: 'r1', citizen_id: 'c1', project_id: 'p1', deleted_at: null }],
    projects: [{ id: 'p1', ref: 'PRJ-0007', name: 'دار علي', client_name: null, client_phone: null, contract_amount: 100000, contract_tax_mode: 'TTC', contract_vat_rate: 19 }],
    project_installments: [{ id: 'i1', project_id: 'p1', label: 'الأساسات', amount: 30000, due_date: null, phase_code: null, sort: 1 }],
    client_payments: [
      { id: 'cp0', project_id: 'p1', installment_id: 'i1', amount: 10000, paid_on: '2026-11-02', method: 'cheque', reference: null, cancelled_at: null },
      { id: 'cp1', project_id: 'p1', installment_id: 'i1', amount: 5000, paid_on: '2026-12-10', method: 'virement', reference: null, cancelled_at: null },
    ],
    suppliers: [{ id: 's1', ref: 'FRN-0001', company_name: 'Marbrerie de Sfax', trade: 'materiaux', email: 'contact@marbre.tn', phone: '+216 74 454 814', requested_pack: null, users: { email: null, locale: 'fr' } }],
    pack_settings: [],
    email_senders: [],
    roles: [],
    pack_invoices: [
      { id: 'pi1', ref: 'FAC-2026-00042', supplier_id: 's1', status: 'paid', pack_name_ar: 'بريميوم', pack_name_fr: 'Premium', amount_ttc: 3569.64, paid_on: '2026-12-10', payment_method: 'cheque', partner_subscriptions: { ends_on: '2027-12-31' } },
      { id: 'pi2', ref: 'FAC-2026-00043', supplier_id: 's1', status: 'issued', pack_name_ar: 'برو', pack_name_fr: 'Pro', amount_ttc: 236.81, paid_on: null, payment_method: null, partner_subscriptions: null },
    ],
    payments: [
      { id: 'pay1', invoice_id: 'inv1', amount: 2500, paid_on: '2026-12-10', method: 'virement', cancelled_at: null },
      { id: 'pay0', invoice_id: 'inv1', amount: 1000, paid_on: '2026-12-01', method: 'cheque', cancelled_at: null },
    ],
    invoices: [{ id: 'inv1', order_id: 'po1', supplier_invoice_no: 'F-123', amount_ttc: 4000 }],
    purchase_orders: [{ id: 'po1', ref: 'BC-2026-0012', supplier_id: 's1' }],
  })
}

beforeEach(() => {
  seed()
  state.down = false
  state.dev = true
  for (const k of ['SMS_ENABLED', 'WINSMS_API_KEY', 'EMAIL_PROVIDER', 'EMAIL_API_KEY', 'EMAIL_FROM', 'SMTP_HOST', 'SMTP_USER', 'SMTP_PASSWORD', 'SMTP_PORT']) vi.stubEnv(k, '')
  vi.stubEnv('SITE_URL', 'https://www.allabina.site')
  fetchStub.mockReset()
  vi.stubGlobal('fetch', fetchStub)
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

const sms = () => db.sms_log
const outbox = () => db.email_outbox

describe('1. a client pays on his project → the client', () => {
  it('one SMS line and one e-mail, in his language, with the amount, the project, paid so far and what is left', async () => {
    expect(await notifyClientPayment('cp1', 'staff-1')).toEqual({ sms: 'dev', email: 'skipped' })
    expect(sms()).toHaveLength(1)
    expect(sms()[0]).toMatchObject({ phone: '20111222', template: 'payment_client', status: 'dev', sender: 'ALLABINA', dedupe_key: 'payment_client:cp1' })
    expect(outbox()).toHaveLength(1)
    const mail = outbox()[0]
    expect(mail).toMatchObject({ kind: 'payment.client', to_email: 'ali@example.tn', locale: 'ar', citizen_id: 'c1', dedupe_key: 'payment.client:cp1', status: 'skipped', created_by: 'staff-1' })
    expect(String(mail.subject)).toContain('وصلنا خلاصك')
    expect(String(mail.subject)).toContain('PRJ-0007')
    const body = String(mail.body_text)
    expect(body).toContain('مرحباً علي بن صالح')
    expect(body).toContain('PRJ-0007 · دار علي')
    for (const word of ['المبلغ', 'خلّصت إلى توّا', 'الباقي', 'تحويل بنكي']) expect(body).toContain(word)
    expect(body).toContain('https://www.allabina.site/ar/citoyen/chantier')
  })

  it('the same payment twice (a double submit, a retry): still one SMS and one e-mail', async () => {
    await notifyClientPayment('cp1', null)
    expect(await notifyClientPayment('cp1', null)).toEqual({ sms: 'duplicate', email: 'duplicate' })
    expect(sms()).toHaveLength(1)
    expect(outbox()).toHaveLength(1)
  })

  it('a payment cancelled before the notice leaves: nothing', async () => {
    db.client_payments[1].cancelled_at = new Date().toISOString()
    expect(await notifyClientPayment('cp1', null)).toBeNull()
    expect(sms()).toHaveLength(0)
    expect(outbox()).toHaveLength(0)
  })

  it('no e-mail on file: the SMS still goes, the e-mail is skipped cleanly (no line)', async () => {
    db.citizens[0].email = null
    expect(await notifyClientPayment('cp1', null)).toEqual({ sms: 'dev', email: 'no_address' })
    expect(sms()).toHaveLength(1)
    expect(outbox()).toHaveLength(0)
  })

  it('no citizen behind the project: the name and phone written on the project, Arabic', async () => {
    db.housing_requests = []
    db.projects[0].client_name = 'Sami'
    db.projects[0].client_phone = '29000001'
    expect(await notifyClientPayment('cp1', null)).toEqual({ sms: 'dev', email: 'no_address' })
    expect(sms()[0].phone).toBe('29000001')
  })
})

describe('2. a pack invoice is marked paid → the company', () => {
  it('one SMS and one e-mail in French (its account), with the invoice, the pack, until when, the withholding and net', async () => {
    expect(await notifyPackPaid('pi1', 'staff-2')).toEqual({ sms: 'dev', email: 'skipped' })
    expect(sms()).toEqual([expect.objectContaining({ phone: '74454814', template: 'payment_pack', dedupe_key: 'payment_pack:pi1' })])
    const mail = outbox()[0]
    expect(mail).toMatchObject({ kind: 'payment.pack', to_email: 'contact@marbre.tn', locale: 'fr', supplier_id: 's1' })
    expect(String(mail.subject)).toBe('Paiement de votre facture reçu · FAC-2026-00042')
    const body = String(mail.body_text)
    for (const word of ['Premium', 'Total TTC', 'Net', 'Chèque', 'Abonnement valable jusqu’au', '31/12/2027']) expect(body).toContain(word)
  })

  it('an invoice not paid (still issued): nothing', async () => {
    expect(await notifyPackPaid('pi2', null)).toBeNull()
    expect(sms()).toHaveLength(0)
    expect(outbox()).toHaveLength(0)
  })
})

describe('3. AL LABINA pays a partner → the partner', () => {
  it('one SMS «nous vous avons payé» and one e-mail: amount, his invoice, our order, paid so far and what is left', async () => {
    expect(await notifyPartnerPayment('pay1', null)).toEqual({ sms: 'dev', email: 'skipped' })
    expect(sms()).toEqual([expect.objectContaining({ template: 'payment_partner', dedupe_key: 'payment_partner:pay1' })])
    const mail = outbox()[0]
    expect(mail).toMatchObject({ kind: 'payment.partner', to_email: 'contact@marbre.tn', locale: 'fr' })
    expect(String(mail.subject)).toContain('Nous vous avons payé')
    expect(String(mail.subject)).toContain('F-123')
    const body = String(mail.body_text)
    for (const word of ['Votre facture: F-123', 'Bon de commande: BC-2026-0012', 'Payé sur la facture à ce jour', 'Reste à payer', 'Virement bancaire']) expect(body).toContain(word)
  })
})

describe('the SMS goes out only as the settings say, and a failure never breaks the payment', () => {
  it('SMS off in /admin/sms: no SMS, the e-mail still', async () => {
    db.sms_settings[0].enabled = false
    expect(await notifyClientPayment('cp1', null)).toEqual({ sms: 'off', email: 'skipped' })
    expect(sms()).toHaveLength(0)
    expect(outbox()).toHaveLength(1)
  })

  it('neither the live switch nor the dev machine (a preview, a script): no SMS', async () => {
    state.dev = false
    expect((await notifyClientPayment('cp1', null))?.sms).toBe('off')
    expect(fetchStub).not.toHaveBeenCalled()
  })

  it('live: one WinSMS call from the sender in the settings, «sent» with its reference', async () => {
    vi.stubEnv('SMS_ENABLED', 'true')
    vi.stubEnv('WINSMS_API_KEY', 'k-secret')
    fetchStub.mockResolvedValue(new Response('{"code":"ok","reference":"ref-9"}', { status: 200 }))
    expect((await notifyPackPaid('pi1', null))?.sms).toBe('sent')
    expect(fetchStub).toHaveBeenCalledTimes(1)
    const url = new URL(String(fetchStub.mock.calls[0][0]))
    expect(url.searchParams.get('to')).toBe('21674454814')
    expect(url.searchParams.get('from')).toBe('ALLABINA')
    expect(url.searchParams.get('sms')).toContain('FAC-2026-00042')
    expect(sms()[0]).toMatchObject({ status: 'sent', provider_ref: 'ref-9', template: 'payment_pack' })
  })

  it('live and WinSMS fails: a «failed» line (shown in /admin/sms), the key never in it, the notice returns', async () => {
    vi.stubEnv('SMS_ENABLED', 'true')
    vi.stubEnv('WINSMS_API_KEY', 'k-secret')
    fetchStub.mockRejectedValue(new Error('connect refused k-secret'))
    expect(await notifyPartnerPayment('pay1', null)).toEqual({ sms: 'failed', email: 'skipped' })
    expect(sms()[0]).toMatchObject({ status: 'failed', template: 'payment_partner' })
    expect(String(sms()[0].error)).not.toContain('k-secret')
  })

  it('the database down: the notice gives up quietly (the payment was saved before it ran)', async () => {
    state.down = true
    await expect(notifyClientPayment('cp1', null)).resolves.toBeNull()
    await expect(notifyPackPaid('pi1', null)).resolves.toBeNull()
    await expect(notifyPartnerPayment('pay1', null)).resolves.toBeNull()
  })
})

describe('the SMS texts: short, the amount in DT, the reference, the site', () => {
  const host = 'www.allabina.site'
  it('amounts with plain spaces and a comma', () => {
    expect(smsAmount(5000)).toBe('5 000')
    expect(smsAmount(1699.32)).toBe('1 699,32')
    expect(smsAmount(125000.5)).toBe('125 000,50')
    expect(smsAmount(12.125)).toBe('12,125')
    expect(smsDate('2027-01-20')).toBe('20/01/2027')
  })

  it('Arabic within two parts, French within one plain part (no ç, no ’), even with big amounts', () => {
    const big = { amount: 125_000.5, projectRef: 'PRJ-2026-0007', paid: 1_250_000, rest: 3_750_000.75 }
    const texts = {
      ar: [clientPaidSms(big, 'ar', host), packPaidSms({ amount: 3569.64, invoiceRef: 'FAC-2026-00042', pack: 'بريميوم', until: '2027-01-20' }, 'ar', host), partnerPaidSms({ amount: 12500.25, invoiceRef: 'F-2026/1234 (BC-2026-0012)' }, 'ar', host)],
      fr: [clientPaidSms(big, 'fr', host), packPaidSms({ amount: 3569.64, invoiceRef: 'FAC-2026-00042', pack: 'Premium', until: '2027-01-20' }, 'fr', host), partnerPaidSms({ amount: 12500.25, invoiceRef: 'F-2026/1234 (BC-2026-0012)' }, 'fr', host)],
    }
    for (const t of texts.ar) expect(segmentCount(t), t).toBeLessThanOrEqual(2)
    for (const t of texts.fr) {
      expect(isPlain(t), t).toBe(true)
      expect(segmentCount(t), t).toBe(1)
    }
    for (const t of [...texts.ar, ...texts.fr]) expect(t).toContain(host)
  })

  it('what each says', () => {
    expect(clientPaidSms({ amount: 5000, projectRef: 'PRJ-0007', paid: 15000, rest: 85000 }, 'ar', host)).toBe('اللبنة: وصلنا خلاصك 5 000 د.ت (PRJ-0007). خلّصت 15 000، والباقي 85 000 د.ت. www.allabina.site/ar/citoyen/chantier')
    expect(clientPaidSms({ amount: 5000, projectRef: 'PRJ-0007', paid: 100000, rest: 0 }, 'fr', host)).toBe('AL LABINA: paiement de 5 000 DT enregistré (PRJ-0007). Tout est réglé. www.allabina.site/fr/citoyen/chantier')
    // nothing agreed yet: the amount and the project only
    expect(clientPaidSms({ amount: 5000, projectRef: 'PRJ-0007', paid: null, rest: null }, 'ar', host)).toBe('اللبنة: وصلنا خلاصك 5 000 د.ت (PRJ-0007). www.allabina.site/ar/citoyen/chantier')
    expect(packPaidSms({ amount: 236.81, invoiceRef: 'FAC-2026-00043', pack: 'Pro', until: null }, 'fr', host)).toBe('AL LABINA: facture FAC-2026-00043 payée, 236,81 DT. Pack Pro. www.allabina.site')
    expect(partnerPaidSms({ amount: 2500, invoiceRef: 'F-123 (BC-2026-0012)' }, 'ar', host)).toBe('اللبنة: دفعنالك 2 500 د.ت، فاتورة F-123 (BC-2026-0012). www.allabina.site')
  })
})

describe('the three e-mails, in both languages', () => {
  const site = 'https://www.allabina.site'
  it('each renders a subject, the summary and its link, Arabic and French', () => {
    for (const locale of ['ar', 'fr'] as const) {
      const client = renderEmail('payment.client', locale, { company: 'Ali', project: 'PRJ-0007 · Villa', amount: 5000, paidOn: '2026-12-10', method: 'virement', paidTotal: 15000, rest: 0 }, site)
      expect(client.subject).toContain('PRJ-0007')
      expect(client.text).toContain(locale === 'fr' ? 'Tout est réglé' : 'خلّصت الكلّ')
      expect(client.html).toContain(`${site}/${locale}/citoyen/chantier`)
      const pack = renderEmail('payment.pack', locale, { company: 'Marbrerie', ref: 'FRN-0001', pack: 'Pro', invoiceRef: 'FAC-2026-00043', amount: 236.81, endsOn: '2027-01-20' }, site)
      expect(pack.subject).toContain('FAC-2026-00043')
      expect(pack.html).toContain(`${site}/${locale}/fournisseur/abonnement`)
      const partner = renderEmail('payment.partner', locale, { company: 'Marbrerie', ref: 'FRN-0001', invoiceRef: 'F-123', orderRef: 'BC-2026-0012', invoiceTotal: 4000, amount: 2500, paidTotal: 3500, rest: 500 }, site)
      expect(partner.subject).toContain('F-123')
      expect(partner.text).toContain('BC-2026-0012')
    }
  })
})

describe('wired in the three payments, and only there', () => {
  const read = (p: string) => readFileSync(p, 'utf8')
  const slice = (src: string, from: string, to: string) => src.slice(src.indexOf(from), src.indexOf(to, src.indexOf(from)))
  it('after the payment is saved and audited, in after(): the page never waits', () => {
    const client = slice(read('lib/actions/projects.ts'), 'export async function addClientPaymentAction', 'export async function cancelClientPaymentAction')
    expect(client.indexOf("sb().from('client_payments').insert(row)")).toBeLessThan(client.indexOf('after(() => notifyClientPayment(paymentId, actor.userId))'))
    expect(client.indexOf("await audit(actor, 'project.payment_add'")).toBeLessThan(client.indexOf('after(() => notifyClientPayment'))
    const pack = slice(read('lib/actions/partners.ts'), 'export async function markPackInvoicePaidAction', 'export async function cancelPackInvoiceAction')
    // only the request that really turned it paid: a double submit finds it paid and tells nothing
    expect(pack).toContain(".eq('status', 'issued')\n    .select('id')")
    expect(pack).toContain('if ((marked ?? []).length > 0) after(() => notifyPackPaid(id, actor.userId))')
    const partner = slice(read('lib/actions/expenses.ts'), 'export async function recordPaymentAction', 'export async function cancelPaymentAction')
    expect(partner.indexOf("sb().rpc('record_payment'")).toBeLessThan(partner.indexOf('after(() => notifyPartnerPayment(paymentId, actor.userId))'))
  })

  it('nothing on a cancel', () => {
    for (const [file, from, to] of [
      ['lib/actions/projects.ts', 'export async function cancelClientPaymentAction', '// ─'],
      ['lib/actions/partners.ts', 'export async function cancelPackInvoiceAction', 'export async function addPartnerFollowupAction'],
      ['lib/actions/expenses.ts', 'export async function cancelPaymentAction', '// ─'],
    ] as const)
      expect(slice(read(file), from, to)).not.toMatch(/notify(Client|Pack|Partner)/)
  })

  it('the codes keep their own sender; the notices reuse its one WinSMS call', () => {
    const codes = read('lib/phone-codes.ts')
    expect(codes).toContain('export async function sendViaWinSms(to: string, text: string, sender: string)')
    expect(codes).toContain("eq('template', 'code').eq('status', 'dev')")
    const notices = read('lib/sms-send.ts')
    expect(notices).toContain("import { getSmsSettings, onDevMachine, sendViaWinSms } from '@/lib/phone-codes'")
    expect(notices).not.toContain('winsmspro')
  })
})
