import { describe, expect, it } from 'vitest'
import { getDict } from '@/lib/i18n'
import { invoicesCsv } from '@/lib/invoices'
import type { PackInvoice } from '@/lib/partner-queries'

// The accountant's CSV (manager 10/12/2026): the welcome months an invoice gives at 0, beside its paid months
const inv = (over: Partial<PackInvoice>): PackInvoice =>
  ({
    id: 'i', ref: 'FAC-2026-00009', subscription_id: 's', supplier_id: 'p', issued_on: '2026-12-10', pack_name_ar: 'المميّز', pack_name_fr: 'Premium',
    months: 1, free_months: 4, monthly_price: 299, discount_amount: 0, extra_branches: 0, branch_monthly_price: null, branches_amount: 0,
    amount_ht: 299, vat_rate: 19, amount_vat: 56.81, amount_ttc: 355.81, status: 'issued', paid_on: null, payment_method: null, payment_note: null,
    cancel_reason: null, suppliers: null, partner_subscriptions: null, ...over,
  }) as PackInvoice

describe('the invoices CSV: «Mois offerts» after «Mois»', () => {
  for (const locale of ['ar', 'fr'] as const) {
    it(locale, () => {
      const t = getDict(locale)
      const csv = invoicesCsv([inv({}), inv({ ref: 'FAC-2026-00010', free_months: undefined })], t.subs.csv, { statuses: t.partners.statuses, methods: t.purchases.methods as Record<string, string> }, locale, { rate: 1, threshold: 1000 })
      const [head, first, second] = csv.slice(1).trimEnd().split('\r\n').map((l) => l.split(';'))
      const at = head.indexOf(t.subs.csv.freeMonths)
      expect(head[at - 1]).toBe(t.subs.csv.months)
      expect(t.subs.csv.freeMonths).toBe(locale === 'fr' ? 'Mois offerts' : 'الأشهر المجّانية')
      expect([first[at - 1], first[at]]).toEqual(['1', '4'])
      // an invoice from before the welcome months: 0, never empty or «undefined»
      expect(second[at]).toBe('0')
      expect(csv).not.toMatch(/undefined|NaN|Infinity/)
    })
  }
})
