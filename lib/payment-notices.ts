import 'server-only'
import { paymentsStatement, type InstallmentIn, type PaymentIn } from '@/lib/client-space-calc'
import { getPartnerContact, sendEmail, siteUrl, type SendOutcome } from '@/lib/emails'
import { getPackSettings } from '@/lib/partner-queries'
import { clientPaidSms, packPaidSms, partnerPaidSms, type NoticeLocale } from '@/lib/payment-notice-text'
import { contractAmounts } from '@/lib/project-card'
import { withholdingOf } from '@/lib/retenue'
import { sendNoticeSms, type NoticeOutcome } from '@/lib/sms-send'
import { sb } from '@/lib/supabase'

/**
 * «وصلنا خلاصك / Paiement reçu» (owner 10/12/2026: «after payment they should get SMS and the email; make sure this
 * exists and works»). Right after a payment is recorded — the action calls these in `after()`, so the page never waits:
 * 1. a client's payment on his project (addClientPaymentAction) → the client;
 * 2. a company's pack invoice marked paid (markPackInvoicePaidAction) → the company;
 * 3. AL LABINA paying a partner's invoice (recordPaymentAction) → the partner.
 * Each: one SMS (lib/sms-send.ts: off, dev or live as the settings say) and one e-mail through the outbox (lib/emails.ts),
 * each keyed on the payment, so the same payment is never told twice. Read again here, at sending time: a payment
 * cancelled in between tells nothing. Never throws: the payment is already saved; a failed SMS is a «failed» line in
 * /admin/sms, a failed e-mail one in the e-mails list, no address or no phone is skipped.
 */

export type NoticeResult = { sms: NoticeOutcome; email: SendOutcome }

const host = (): string => siteUrl().replace(/^https?:\/\//, '')
const num = (v: unknown): number => Number(v ?? 0)
const localeOf = (v: unknown): NoticeLocale => (v === 'fr' ? 'fr' : 'ar')

/** the client of a project: the citizen whose request became it, else the name and phone written on the project */
async function clientOf(projectId: string, fallback: { name: string | null; phone: string | null }) {
  const { data: request } = await sb().from('housing_requests').select('citizen_id').eq('project_id', projectId).is('deleted_at', null).order('created_at', { ascending: false }).limit(1).maybeSingle()
  const citizenId = (request?.citizen_id as string | null | undefined) ?? null
  const { data: citizen } = citizenId ? await sb().from('citizens').select('id, full_name, phone, email, user_id').eq('id', citizenId).maybeSingle() : { data: null }
  const { data: user } = citizen?.user_id ? await sb().from('users').select('locale').eq('id', citizen.user_id).maybeSingle() : { data: null }
  return {
    citizenId: (citizen?.id as string | undefined) ?? null,
    name: ((citizen?.full_name as string | null | undefined) ?? fallback.name ?? '').trim(),
    phone: (citizen?.phone as string | null | undefined) ?? fallback.phone,
    email: (citizen?.email as string | null | undefined) ?? null,
    locale: localeOf(user?.locale),
  }
}

/** 1. a client paid on his project: amount, project, what he has paid so far and what is left */
export async function notifyClientPayment(paymentId: string, actorId: string | null): Promise<NoticeResult | null> {
  try {
    const { data: pay } = await sb().from('client_payments').select('id, project_id, amount, paid_on, method, cancelled_at').eq('id', paymentId).maybeSingle()
    if (!pay || pay.cancelled_at) return null
    const { data: project } = await sb()
      .from('projects')
      .select('id, ref, name, client_name, client_phone, contract_amount, contract_tax_mode, contract_vat_rate')
      .eq('id', pay.project_id)
      .maybeSingle()
    if (!project) return null
    const [client, { data: ins }, { data: pays }] = await Promise.all([
      clientOf(project.id as string, { name: (project.client_name as string | null) ?? null, phone: (project.client_phone as string | null) ?? null }),
      sb().from('project_installments').select('id, label, amount, due_date, phase_code, sort').eq('project_id', project.id),
      sb().from('client_payments').select('id, installment_id, amount, paid_on, method, reference, cancelled_at').eq('project_id', project.id),
    ])
    // where things stand, as the client's own page counts it (lib/client-space.ts): nothing agreed yet → not said
    const contract = contractAmounts({ amount: project.contract_amount === null ? null : num(project.contract_amount), mode: project.contract_tax_mode as string, vatRate: num(project.contract_vat_rate) })
    const statement = paymentsStatement(
      ((ins ?? []) as InstallmentIn[]).map((r) => ({ ...r, amount: num(r.amount), sort: num(r.sort) })),
      ((pays ?? []) as PaymentIn[]).map((p) => ({ ...p, amount: num(p.amount) })),
      contract?.ttc ?? null,
    )
    const known = statement.agreed > 0 || contract !== null
    const amount = num(pay.amount)
    const ref = project.ref as string
    const sms = await sendNoticeSms({
      phone: client.phone,
      text: clientPaidSms({ amount, projectRef: ref, paid: known ? statement.paid : null, rest: known ? statement.rest : null }, client.locale, host()),
      template: 'payment_client',
      dedupeKey: `payment_client:${pay.id}`,
    })
    const email = await sendEmail({
      kind: 'payment.client',
      to: client.email,
      toName: client.name || null,
      citizenId: client.citizenId,
      locale: client.locale,
      data: {
        company: client.name,
        project: `${ref} · ${project.name as string}`,
        amount,
        paidOn: pay.paid_on as string,
        method: pay.method as string,
        ...(known ? { paidTotal: statement.paid, rest: statement.rest } : {}),
      },
      dedupeKey: `payment.client:${pay.id}`,
      actorId,
    })
    return { sms, email }
  } catch {
    return null
  }
}

/** 2. a company's pack invoice is paid: amount (and the net when there is a withholding), invoice, pack, until when */
export async function notifyPackPaid(invoiceId: string, actorId: string | null): Promise<NoticeResult | null> {
  try {
    const { data } = await sb()
      .from('pack_invoices')
      .select('id, ref, supplier_id, status, pack_name_ar, pack_name_fr, amount_ttc, paid_on, payment_method, partner_subscriptions(ends_on)')
      .eq('id', invoiceId)
      .maybeSingle()
    if (!data || data.status !== 'paid') return null
    const invoice = data as unknown as { id: string; ref: string; supplier_id: string; pack_name_ar: string; pack_name_fr: string; amount_ttc: number | string; paid_on: string | null; payment_method: string | null; partner_subscriptions: { ends_on: string } | null }
    const [c, settings] = await Promise.all([getPartnerContact(invoice.supplier_id), getPackSettings()])
    if (!c) return null
    const amount = num(invoice.amount_ttc)
    const pack = c.locale === 'fr' ? invoice.pack_name_fr : invoice.pack_name_ar
    const until = invoice.partner_subscriptions?.ends_on ?? null
    const rs = withholdingOf(amount, settings.withholding_rate, settings.withholding_threshold)
    const sms = await sendNoticeSms({
      phone: c.phone,
      text: packPaidSms({ amount, invoiceRef: invoice.ref, pack, until }, c.locale, host()),
      template: 'payment_pack',
      dedupeKey: `payment_pack:${invoice.id}`,
    })
    const email = await sendEmail({
      kind: 'payment.pack',
      to: c.email,
      toName: c.company,
      supplierId: c.supplierId,
      locale: c.locale,
      data: {
        company: c.company,
        ref: c.ref,
        pack,
        invoiceRef: invoice.ref,
        amount,
        ...(rs ? { withholdingRate: rs.rate, withholding: rs.amount, net: rs.net } : {}),
        ...(invoice.paid_on ? { paidOn: invoice.paid_on } : {}),
        ...(invoice.payment_method ? { method: invoice.payment_method } : {}),
        ...(until ? { endsOn: until } : {}),
      },
      dedupeKey: `payment.pack:${invoice.id}`,
      actorId,
    })
    return { sms, email }
  } catch {
    return null
  }
}

/** 3. AL LABINA paid a partner's invoice: amount, his invoice (and our order), what is paid on it so far */
export async function notifyPartnerPayment(paymentId: string, actorId: string | null): Promise<NoticeResult | null> {
  try {
    const { data: pay } = await sb().from('payments').select('id, invoice_id, amount, paid_on, method, cancelled_at').eq('id', paymentId).maybeSingle()
    if (!pay || pay.cancelled_at) return null
    const { data: invoice } = await sb().from('invoices').select('id, order_id, supplier_invoice_no, amount_ttc').eq('id', pay.invoice_id).maybeSingle()
    if (!invoice) return null
    const [{ data: order }, { data: paid }] = await Promise.all([
      sb().from('purchase_orders').select('ref, supplier_id').eq('id', invoice.order_id).maybeSingle(),
      sb().from('payments').select('amount').eq('invoice_id', invoice.id).is('cancelled_at', null),
    ])
    if (!order?.supplier_id) return null
    const c = await getPartnerContact(order.supplier_id as string)
    if (!c) return null
    const amount = num(pay.amount)
    const total = num(invoice.amount_ttc)
    const paidTotal = ((paid ?? []) as { amount: number | string }[]).reduce((sum, p) => sum + Math.round(num(p.amount) * 1000), 0) / 1000
    const theirs = ((invoice.supplier_invoice_no as string | null) ?? '').trim()
    const orderRef = (order.ref as string | null) ?? ''
    const sms = await sendNoticeSms({
      phone: c.phone,
      text: partnerPaidSms({ amount, invoiceRef: theirs && orderRef ? `${theirs} (${orderRef})` : theirs || orderRef }, c.locale, host()),
      template: 'payment_partner',
      dedupeKey: `payment_partner:${pay.id}`,
    })
    const email = await sendEmail({
      kind: 'payment.partner',
      to: c.email,
      toName: c.company,
      supplierId: c.supplierId,
      locale: c.locale,
      data: {
        company: c.company,
        ref: c.ref,
        ...(theirs ? { invoiceRef: theirs } : {}),
        ...(orderRef ? { orderRef } : {}),
        invoiceTotal: total,
        amount,
        paidOn: pay.paid_on as string,
        method: pay.method as string,
        paidTotal,
        rest: Math.max(0, Math.round((total - paidTotal) * 1000) / 1000),
      },
      dedupeKey: `payment.partner:${pay.id}`,
      actorId,
    })
    return { sms, email }
  } catch {
    return null
  }
}
