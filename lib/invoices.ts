import type { PackInvoice } from '@/lib/partner-queries'
import { withholdingOf } from '@/lib/retenue'

/**
 * الفواتير للمحاسب (صاحب المشروع، 21/11/2026: «نعطي للكونتابل من بعد، الفاكتيراسيون تبدا مريقله»).
 * دوالّ صافية: المجاميع فوق الشاشة، والملفّ اللي ينزل ويتحلّ في Excel.
 */

const m = (n: number): number => Math.round((Number.isFinite(n) ? n : 0) * 1000)

export type InvoiceTotals = { count: number; ht: number; vat: number; ttc: number; withholding: number; net: number; paid: number; due: number }

/**
 * المجاميع بالملّيم (لا كسور عائمة). الملغاة لا تُحسب: لا في العدد ولا في المبالغ.
 * الخصم من المورد والصافي (04/12/2026، «زيد الخصم والصافي في مجاميع شاشة الفواتير زادة»): فاتورة بفاتورة
 * بنفس حساب الورقة (withholdingOf)، كي تتعطى النسبة والسقف؛ بلاهم خصم 0 والصافي = بالأداء.
 */
export function invoiceTotals(
  invoices: readonly Pick<PackInvoice, 'status' | 'amount_ht' | 'amount_vat' | 'amount_ttc'>[],
  retenue?: { rate: number; threshold: number }
): InvoiceTotals {
  let ht = 0
  let vat = 0
  let ttc = 0
  let withholding = 0
  let paid = 0
  let due = 0
  let count = 0
  for (const i of invoices) {
    if (i.status === 'cancelled') continue
    count++
    ht += m(i.amount_ht)
    vat += m(i.amount_vat)
    ttc += m(i.amount_ttc)
    const w = retenue ? withholdingOf(i.amount_ttc, retenue.rate, retenue.threshold) : null
    if (w) withholding += m(w.amount)
    if (i.status === 'paid') paid += m(i.amount_ttc)
    else due += m(i.amount_ttc)
  }
  return { count, ht: ht / 1000, vat: vat / 1000, ttc: ttc / 1000, withholding: withholding / 1000, net: (ttc - withholding) / 1000, paid: paid / 1000, due: due / 1000 }
}

export type StatementState = 'issued' | 'paid' | 'cancelled'
export type PartnerStatementLine<T> = { invoice: T; state: StatementState; withholding: number | null; net: number | null }
export type PartnerStatement<T> = { lines: PartnerStatementLine<T>[]; count: number; ttc: number; withholding: number; net: number; paidNet: number; dueNet: number }

/**
 * «كشف حساب الشريك» (04/12/2026، «زيد الخصم والصافي في كشف الحساب زادة» ← اختار «كشف حساب للشريك»):
 * فواتير الباكات متاعو إلى غاية نهار، الأقدم أوّلاً، كلّ وحدة بالأداء والخصم من المورد والصافي (نفس حساب الورقة).
 * الحالة نهار «إلى غاية»: «خالصة» كان تخلّصت قبلو ولّا فيه، وإلّا «تنتظر الخلاص»؛ الملغاة تبان وما تتحسبش.
 * «خلّص» و«باقي» بالصافي: الشريك يخلّص الصافي ويسلّم شهادة الخصم. بالملّيم.
 */
export function partnerStatement<T extends Pick<PackInvoice, 'issued_on' | 'ref' | 'status' | 'paid_on' | 'amount_ttc'>>(
  invoices: readonly T[],
  retenue: { rate: number; threshold: number },
  until: string
): PartnerStatement<T> {
  const lines = invoices
    .filter((i) => i.issued_on <= until)
    .slice()
    .sort((a, b) => (a.issued_on === b.issued_on ? a.ref.localeCompare(b.ref) : a.issued_on < b.issued_on ? -1 : 1))
    .map((i): PartnerStatementLine<T> => {
      if (i.status === 'cancelled') return { invoice: i, state: 'cancelled', withholding: null, net: null }
      const state: StatementState = i.status === 'paid' && (!i.paid_on || i.paid_on <= until) ? 'paid' : 'issued'
      const w = withholdingOf(i.amount_ttc, retenue.rate, retenue.threshold)
      return { invoice: i, state, withholding: w ? w.amount : null, net: w ? w.net : i.amount_ttc }
    })
  let count = 0
  let ttc = 0
  let withholding = 0
  let paid = 0
  let due = 0
  for (const l of lines) {
    if (l.state === 'cancelled') continue
    count++
    ttc += m(l.invoice.amount_ttc)
    withholding += m(l.withholding ?? 0)
    if (l.state === 'paid') paid += m(l.net ?? 0)
    else due += m(l.net ?? 0)
  }
  return { lines, count, ttc: ttc / 1000, withholding: withholding / 1000, net: (ttc - withholding) / 1000, paidNet: paid / 1000, dueNet: due / 1000 }
}

export type CsvLabels = {
  ref: string
  date: string
  partner: string
  partnerRef: string
  taxId: string
  pack: string
  months: string
  /** the welcome months the invoice gives at 0 (owner 10/12/2026), after «months» */
  freeMonths: string
  from: string
  to: string
  discount: string
  ht: string
  vatRate: string
  vat: string
  ttc: string
  withholding: string
  net: string
  status: string
  paidOn: string
  method: string
  note: string
}

/** مبلغ كما يقراه Excel بالفرنسية: فاصلة عشرية، ثلاثة أرقام بعدها، بلا فاصل آلاف */
const amount = (n: number): string => (m(n) / 1000).toFixed(3).replace('.', ',')
const day = (iso: string | null | undefined): string => (iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '')

/**
 * خانة نصّ: ما يبداش بعلامة تخلّي Excel يحسبها معادلة (= + - @)، وتتحطّ بين علامتين كان فيها فاصل
 * أو علامة أو رجوع للسطر.
 */
export function csvCell(value: string | null | undefined): string {
  let v = (value ?? '').replace(/\r?\n/g, ' ').trim()
  if (/^[=+\-@\t]/.test(v)) v = `'${v}`
  return /[;"]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v
}

/**
 * الجدول كما ينزل: سطر عناوين ثمّ سطر لكلّ فاتورة. الفاصل «;» وBOM في الأوّل: Excel يحلّو مباشرة
 * بالعربي وبالفرنسي. المبالغ أرقام (تتجمّع في Excel)، والتواريخ يوم/شهر/عام.
 */
export function invoicesCsv(
  invoices: readonly PackInvoice[],
  labels: CsvLabels,
  words: { statuses: Record<string, string>; methods: Record<string, string> },
  locale: 'ar' | 'fr',
  retenue: { rate: number; threshold: number }
): string {
  const head = [labels.ref, labels.date, labels.partner, labels.partnerRef, labels.taxId, labels.pack, labels.months, labels.freeMonths, labels.from, labels.to, labels.discount, labels.ht, labels.vatRate, labels.vat, labels.ttc, labels.withholding, labels.net, labels.status, labels.paidOn, labels.method, labels.note]
  // الخصم من المورد والصافي (04/12/2026، «زيد الخصم والصافي في ملفّ CSV زادة»): كيما الفاتورة،
  // تحت السقف خصم 0 والصافي = بالأداء (يتجمّعو في Excel)، والملغاة فارغين
  const rs = (i: PackInvoice): [string, string] => {
    if (i.status === 'cancelled') return ['', '']
    const w = withholdingOf(i.amount_ttc, retenue.rate, retenue.threshold)
    return w ? [amount(w.amount), amount(w.net)] : [amount(0), amount(i.amount_ttc)]
  }
  const lines = invoices.map((i) =>
    [
      csvCell(i.ref),
      day(i.issued_on),
      csvCell(i.suppliers?.company_name),
      csvCell(i.suppliers?.ref),
      csvCell(i.suppliers?.tax_id),
      csvCell(locale === 'ar' ? i.pack_name_ar : i.pack_name_fr),
      String(i.months),
      String(i.free_months ?? 0),
      day(i.partner_subscriptions?.starts_on),
      day(i.partner_subscriptions?.ends_on),
      amount(i.discount_amount),
      amount(i.amount_ht),
      amount(i.vat_rate).replace(/,?0+$/, ''),
      amount(i.amount_vat),
      amount(i.amount_ttc),
      ...rs(i),
      csvCell(words.statuses[i.status] ?? i.status),
      day(i.paid_on),
      csvCell(i.payment_method ? (words.methods[i.payment_method] ?? i.payment_method) : ''),
      csvCell(i.status === 'cancelled' ? i.cancel_reason : i.payment_note),
    ].join(';')
  )
  return `﻿${[head.map(csvCell).join(';'), ...lines].join('\r\n')}\r\n`
}
