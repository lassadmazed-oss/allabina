import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { withholdingOf } from '@/lib/retenue'
import { invoiceTotals, invoicesCsv } from '@/lib/invoices'
import { emailWords, renderEmail, type EmailData } from '@/lib/email-templates'
import type { PackInvoice } from '@/lib/partner-queries'

/**
 * فاتورة الباك: الخصم من المورد ونهاية الاشتراك (04/12/2026، سيف على FAC-2026-00005:
 * «ربي يعمل له فيها ديكسبيراسيون وقتاش توفق … فما حاجة احنا عندنا 1% نتاع التاج … زيدها»).
 */
const read = (rel: string) => readFileSync(join(__dirname, '..', rel), 'utf8')

describe('الخصم من المورد: الحساب', () => {
  it('فاتورته: 2 273,376 بالأداء ← خصم 22,734 وصافي 2 250,642', () => {
    expect(withholdingOf(2273.376, 1, 1000)).toEqual({ rate: 1, amount: 22.734, net: 2250.642 })
  })

  it('السقف داخل: 1000 بالضبط فيها خصم، وتحتها لا', () => {
    expect(withholdingOf(1000, 1, 1000)).toEqual({ rate: 1, amount: 10, net: 990 })
    expect(withholdingOf(999.999, 1, 1000)).toBeNull()
  })

  it('نسبة صفر، مبلغ صفر ولّا غالط = بلا سطر', () => {
    expect(withholdingOf(5000, 0, 1000)).toBeNull()
    expect(withholdingOf(0, 1, 0)).toBeNull()
    expect(withholdingOf(Number.NaN, 1, 0)).toBeNull()
  })

  it('بالمليم، ونصف المليم يطلع؛ والخصم والصافي يرجعو للمجموع', () => {
    // 1 234,550 × 1,5 % = 18,51825 ← 18,518
    const r = withholdingOf(1234.55, 1.5, 1000)
    expect(r).toEqual({ rate: 1.5, amount: 18.518, net: 1216.032 })
    // 1 050 × 1 % = 10,5 ← 10,500
    expect(withholdingOf(1050, 1, 1000)?.amount).toBe(10.5)
    for (const ttc of [1000.001, 1999.995, 2273.376, 45678.9]) {
      const x = withholdingOf(ttc, 1, 1000)!
      expect(Math.round((x.amount + x.net) * 1000)).toBe(Math.round(ttc * 1000))
    }
  })
})

describe('الخصم من المورد: الإعداد والفاتورة', () => {
  it('الترحيل: النسبة 1 والسقف 1000 بالأصل، وبحدود', () => {
    const sql = read('supabase/migrations/20270315090000_facture_retenue.sql')
    expect(sql).toContain('withholding_rate numeric(5, 2) not null default 1 check (withholding_rate between 0 and 100)')
    expect(sql).toContain('withholding_threshold numeric(12, 3) not null default 1000 check (withholding_threshold between 0 and 1000000)')
  })

  it('الإعدادات تقراهم وتحفظهم من الإدارة', () => {
    const q = read('lib/partner-queries.ts')
    expect(q).toContain('free_photos, withholding_rate, withholding_threshold, trial_months\').maybeSingle()')
    expect(q).toContain('withholding_rate: num(data?.withholding_rate ?? 1)')
    expect(q).toContain('withholding_threshold: num(data?.withholding_threshold ?? 1000)')
    const action = read('lib/actions/partners.ts')
    expect(action).toContain("const withholding = rate(form, 'withholding_rate')")
    expect(action).toContain('    withholding_rate: withholding,\n    withholding_threshold: threshold,')
    expect(action).toContain('|| withholding === null) redirect(withFlash(back, \'err\', \'rate_invalid\'))')
    const admin = read('app/[locale]/admin/packs/page.tsx')
    expect(admin).toContain('id="ps-withholding" name="withholding_rate"')
    expect(admin).toContain('id="ps-withholding-threshold" name="withholding_threshold"')
  })

  it('الفاتورة: نهاية الاشتراك فوق، والخصم والصافي تحت المجموع بحروفهم؛ الملغاة بلا خصم', () => {
    const doc = read('components/PackInvoice.tsx')
    expect(doc).toContain('{p.endsOn}: {formatDate(sub.ends_on)}')
    expect(doc).toContain("const rs = invoice.status === 'cancelled' ? null : withholdingOf(invoice.amount_ttc, settings.withholding_rate, settings.withholding_threshold)")
    expect(doc).toContain('<AmountWords amount={rs.amount} locale={locale} />')
    expect(doc).toContain('<AmountWords amount={rs.net} locale={locale} />')
    // الخصم والصافي بعد المجموع بالأداء
    expect(doc.indexOf('id="invoice-withholding"')).toBeGreaterThan(doc.indexOf('<AmountWords amount={invoice.amount_ttc}'))
    expect(doc.indexOf('id="invoice-net"')).toBeGreaterThan(doc.indexOf('id="invoice-withholding"'))
    // المبالغ المحفوظة ما تتبدّلش: الخصم يتحسب في العرض برك
    expect(read('supabase/migrations/20270315090000_facture_retenue.sql')).not.toMatch(/pack_invoices/)
  })

  it('النصوص بالعربي والفرنسي', () => {
    for (const d of [ar, fr]) {
      for (const k of ['endsOn', 'withholding', 'withholdingNote', 'netToPay', 'withholdingRate', 'withholdingThreshold', 'withholdingHint'] as const) {
        expect(d.partners[k], k).toBeTruthy()
      }
    }
    expect(ar.partners.netToPay).toBe('الصافي للخلاص')
    expect(fr.partners.withholding).toBe('Retenue à la source')
  })
})

describe('الخصم من المورد في ملفّ CSV (04/12/2026، «زيد الخصم والصافي في ملفّ CSV زادة»)', () => {
  const inv = (ref: string, ttc: number, status: PackInvoice['status']): PackInvoice => ({
    id: ref,
    ref,
    subscription_id: 's',
    supplier_id: 'p',
    issued_on: '2026-12-04',
    pack_name_ar: 'المميّز',
    pack_name_fr: 'Premium',
    months: 12,
    monthly_price: 199,
    discount_amount: 0,
    extra_branches: 0,
    branch_monthly_price: 0,
    branches_amount: 0,
    amount_ht: 0,
    vat_rate: 19,
    amount_vat: 0,
    amount_ttc: ttc,
    status,
    paid_on: null,
    payment_method: null,
    payment_note: null,
    cancel_reason: null,
    suppliers: null,
    partner_subscriptions: null,
  })
  const words = (d: typeof ar | typeof fr) => ({ statuses: d.partners.statuses, methods: d.purchases.methods as Record<string, string> })
  const cols = (csv: string) => csv.slice(1).trimEnd().split('\r\n').map((l) => l.split(';'))

  it('بعد «بالأداء»: الخصم ثمّ الصافي؛ تحت السقف خصم 0 والصافي = بالأداء؛ الملغاة فارغين', () => {
    const rows = cols(invoicesCsv([inv('A', 2273.376, 'paid'), inv('B', 674.016, 'paid'), inv('C', 2000, 'cancelled')], ar.subs.csv, words(ar), 'ar', { rate: 1, threshold: 1000 }))
    const at = rows[0].indexOf(ar.subs.csv.ttc)
    expect(rows[0].slice(at, at + 3)).toEqual(['بالأداء', 'الخصم من المورد', 'الصافي للخلاص'])
    expect(rows[1].slice(at, at + 3)).toEqual(['2273,376', '22,734', '2250,642'])
    expect(rows[2].slice(at, at + 3)).toEqual(['674,016', '0,000', '674,016'])
    expect(rows[3].slice(at, at + 3)).toEqual(['2000,000', '', ''])
  })

  it('نسبة صفر من الإدارة: خصم 0 والصافي = بالأداء؛ والعناوين بالفرنسية', () => {
    const rows = cols(invoicesCsv([inv('A', 2273.376, 'issued')], fr.subs.csv, words(fr), 'fr', { rate: 0, threshold: 1000 }))
    const at = rows[0].indexOf('TTC')
    expect(rows[0].slice(at, at + 3)).toEqual(['TTC', 'Retenue à la source', 'Net à payer'])
    expect(rows[1].slice(at, at + 3)).toEqual(['2273,376', '0,000', '2273,376'])
  })

  it('التنزيل ياخذ النسبة والسقف من إعدادات الباكات', () => {
    const route = read('app/[locale]/admin/factures/export/route.ts')
    expect(route).toContain('getPackSettings()')
    expect(route).toContain('rate: settings.withholding_rate,')
    expect(route).toContain('threshold: settings.withholding_threshold,')
  })
})

describe('الخصم من المورد في مجاميع شاشة الفواتير (04/12/2026)', () => {
  const row = (amount_ttc: number, status: 'issued' | 'paid' | 'cancelled') => ({ status, amount_ht: 0, amount_vat: 0, amount_ttc })

  it('فاتورة بفاتورة: اللي فوق السقف برك، والملغاة ما تتحسبش؛ الصافي = بالأداء − الخصم', () => {
    const totals = invoiceTotals([row(2273.376, 'paid'), row(1486.905, 'issued'), row(674.016, 'paid'), row(5000, 'cancelled')], { rate: 1, threshold: 1000 })
    // 22,734 + 14,869 = 37,603 (لا 1 % من المجموع: 44,343)
    expect(totals.withholding).toBe(37.603)
    expect(totals.ttc).toBe(4434.297)
    expect(totals.net).toBe(4396.694)
  })

  it('بلا نسبة ولّا بنسبة صفر: خصم 0 والصافي = بالأداء', () => {
    for (const retenue of [undefined, { rate: 0, threshold: 1000 }]) {
      const totals = invoiceTotals([row(2273.376, 'paid')], retenue)
      expect(totals.withholding).toBe(0)
      expect(totals.net).toBe(2273.376)
    }
  })

  it('الشاشة: بلاطتين بعد «المجموع بالأداء»، بالنسبة والسقف من الإعدادات، وكلّ مبلغ بحروفه', () => {
    const page = read('app/[locale]/admin/factures/page.tsx')
    expect(page).toContain('invoiceTotals(invoices, { rate: settings.withholding_rate, threshold: settings.withholding_threshold })')
    const ttc = page.indexOf('[s.sumTTC,')
    expect(page.indexOf('[s.sumWithholding, formatMoney(totals.withholding, locale)')).toBeGreaterThan(ttc)
    expect(page.indexOf('[s.sumNet, formatMoney(totals.net, locale)')).toBeGreaterThan(page.indexOf('[s.sumWithholding,'))
    expect(page).toContain('<AmountWords amount={amount} locale={locale} />')
    expect(ar.subs.sumWithholding).toBe('الخصم من المورد')
    expect(fr.subs.sumNet).toBe('Net à payer')
  })
})

describe('الخصم من المورد في فضاء الشريك (04/12/2026، «زيد الخصم والصافي في فضاء الشريك زادة»)', () => {
  const page = read('app/[locale]/fournisseur/(portal)/abonnement/page.tsx')

  it('جدول «فواتيري»: الخصم والصافي بعد «المجموع بالأداء»، بنفس حساب الفاتورة والإعدادات', () => {
    expect(page).toContain("i.status === 'cancelled' ? null : withholdingOf(i.amount_ttc, settings.withholding_rate, settings.withholding_threshold)")
    const ttc = page.indexOf('<th className="ui-th">{p.totalTTC}</th>')
    expect(page.indexOf('<th className="ui-th">{p.withholding}</th>')).toBeGreaterThan(ttc)
    expect(page.indexOf('<th className="ui-th">{p.netToPay}</th>')).toBeGreaterThan(page.indexOf('<th className="ui-th">{p.withholding}</th>'))
    // كلّ مبلغ بحروفه؛ الملغاة بلا صافي، وتحت السقف الصافي = بالأداء
    expect(page).toContain('<AmountWords amount={rs.amount} locale={locale} />')
    expect(page).toContain('<AmountWords amount={net} locale={locale} />')
    expect(page).toContain("const net = i.status === 'cancelled' ? null : rs ? rs.net : i.amount_ttc")
  })

  it('الملاحظة للشريك تبان كان فمّا خصم، والورقة نفسها (PackInvoiceDoc) فيها الخصم من قبل', () => {
    expect(page).toContain('{anyWithholding && <p id="my-invoices-withholding"')
    expect(ar.partners.withholdingPartnerNote).toContain('منصّة «تاج»')
    expect(fr.partners.withholdingPartnerNote).toContain('TEJ')
    expect(read('app/[locale]/fournisseur/(portal)/abonnement/facture/[id]/page.tsx')).toContain('<PackInvoiceDoc invoice={invoice} settings={settings}')
  })
})

describe('الخصم من المورد في إيميل «اشتراكك بدأ» (04/12/2026، «زيد الخصم والصافي في الإيميل زادة»)', () => {
  const SITE = 'https://www.allabina.site'
  const DATA: EmailData = {
    company: 'FATISKA design',
    ref: 'FRN-0032',
    pack: 'المميّز',
    startsOn: '2026-12-04',
    endsOn: '2027-12-04',
    months: 12,
    invoiceRef: 'FAC-2026-00005',
    discount: 477.6,
    amountHt: 1910.4,
    amountVat: 362.976,
    amountTtc: 2273.376,
  }

  it('فوق السقف: الخصم بالنسبة والصافي بعد «المجموع بالأداء»، وجملة «تاج» في الخطوة الجاية — باللغتين', () => {
    for (const locale of ['ar', 'fr'] as const) {
      const w = emailWords(locale)
      const mail = renderEmail('pack.subscribed', locale, { ...DATA, withholdingRate: 1, withholding: 22.734, net: 2250.642 }, SITE)
      const ttc = mail.text.indexOf('2 273,376')
      expect(ttc, locale).toBeGreaterThan(-1)
      expect(mail.text.indexOf(w.withholding)).toBeGreaterThan(ttc)
      expect(mail.text).toContain('22,734')
      expect(mail.text.indexOf('2 250,642')).toBeGreaterThan(mail.text.indexOf('22,734'))
      expect(mail.text).toContain(w.net)
      expect(mail.text).toContain(w.withholdingNext)
      expect(mail.html).toContain('22,734')
    }
  })

  it('تحت السقف (بلا خصم): لا سطر خصم ولا صافي ولا جملة «تاج»، كيما قبل', () => {
    const w = emailWords('ar')
    const mail = renderEmail('pack.subscribed', 'ar', { ...DATA, amountTtc: 674.016 }, SITE)
    expect(mail.text).not.toContain(w.withholding)
    expect(mail.text).not.toContain(w.net)
    expect(mail.text).not.toContain(w.withholdingNext)
  })

  it('الباعث ياخذ الخصم من الإعدادات وبنفس حساب الفاتورة', () => {
    const src = read('lib/emails.ts')
    expect(src).toContain('withholdingOf(Number(invoice.amount_ttc), settings.withholding_rate, settings.withholding_threshold)')
    expect(src).toContain('...(rs ? { withholdingRate: rs.rate, withholding: rs.amount, net: rs.net } : {}),')
  })
})

describe('الخصم من المورد في جدول شاشة الفواتير (04/12/2026، «زيد الخصم والصافي في شاشة الفواتير زادة»)', () => {
  const page = read('app/[locale]/admin/factures/page.tsx')

  it('عمودين بعد «المجموع بالأداء»: الخصم ثمّ الصافي، بنفس حساب الفاتورة والإعدادات', () => {
    expect(page).toContain("import { withholdingOf } from '@/lib/retenue'")
    expect(page).toContain("const rs = i.status === 'cancelled' ? null : withholdingOf(i.amount_ttc, settings.withholding_rate, settings.withholding_threshold)")
    // compact (08/12/2026): the columns are the kit table's `cols`, in the same order
    const ttc = page.indexOf("{ key: 'ttc', label: p.totalTTC")
    const rs = page.indexOf("{ key: 'withholding', label: p.withholding")
    expect(ttc).toBeGreaterThan(-1)
    expect(rs).toBeGreaterThan(ttc)
    expect(page.indexOf("{ key: 'net', label: p.netToPay")).toBeGreaterThan(rs)
    expect(page.indexOf("{ key: 'net', label: p.netToPay")).toBeLessThan(page.indexOf("{ key: 'status', label: t.common.status"))
  })

  it('الجدول يقعد في الشاشة: زرّ «سجّل الخلاص» تحت الحالة في نفس الخانة، بلا عمود فارغ', () => {
    expect(page).not.toContain('<th className="ui-th" />')
    const pill = page.indexOf('<Pill tone={tone[i.status]}>')
    const btn = page.indexOf("{i.status === 'issued' ? p.markPaid : s.open}")
    expect(btn).toBeGreaterThan(pill)
    expect(page.slice(pill, btn)).not.toContain('<td')
  })

  it('كلّ مبلغ بحروفه؛ الملغاة «—» و«—»، وتحت السقف الصافي = بالأداء', () => {
    expect(page).toContain('<AmountWords amount={rs.amount} locale={locale} />')
    expect(page).toContain('<AmountWords amount={net} locale={locale} />')
    expect(page).toContain("const net = i.status === 'cancelled' ? null : rs ? rs.net : i.amount_ttc")
  })

  it('السطر والمجموع يتّفقو: مجموع خصم السطور = بلاطة الخصم', () => {
    const inv = (amount_ttc: number, status: 'issued' | 'paid' | 'cancelled' = 'issued') => ({ amount_ttc, status })
    const rows = [inv(2486.505, 'paid'), inv(737.205), inv(2273.376), inv(1500, 'cancelled')]
    const sum = rows.reduce((a, i) => a + (i.status === 'cancelled' ? 0 : withholdingOf(i.amount_ttc, 1, 1000)?.amount ?? 0), 0)
    expect(Math.round(sum * 1000) / 1000).toBe(47.599)
  })
})

describe('الخصم من المورد في صفحة الفاتورة عند الإدارة (04/12/2026، «زيد الخصم والصافي في صفحة الفاتورة عند الإدارة زادة»)', () => {
  const page = read('app/[locale]/admin/factures/[id]/page.tsx')

  it('الورقة نفسها فيها الخصم والصافي (PackInvoiceDoc بالإعدادات)', () => {
    expect(page).toContain('<PackInvoiceDoc invoice={invoice} settings={settings}')
  })

  it('خانة «سجّل الخلاص»: الخصم ثمّ الصافي بحروفهم، بنفس الحساب؛ تحت السقف الصافي = بالأداء', () => {
    expect(page).toContain("const rs = invoice.status === 'cancelled' ? null : withholdingOf(invoice.amount_ttc, settings.withholding_rate, settings.withholding_threshold)")
    expect(page).toContain('const net = rs ? rs.net : invoice.amount_ttc')
    const form = page.indexOf('<form action={markPackInvoicePaidAction}')
    const box = page.indexOf('<dl id="pay-expected"')
    expect(box).toBeGreaterThan(form)
    expect(box).toBeLessThan(page.indexOf('<form action={cancelPackInvoiceAction}'))
    expect(page.indexOf('id="pay-net"')).toBeGreaterThan(page.indexOf('id="pay-withholding"'))
    expect(page).toContain('<AmountWords amount={rs.amount} locale={locale} />')
    expect(page).toContain('<AmountWords amount={net} locale={locale} />')
    // الجملة تحت الصافي، وتبان كان فمّا خصم برك
    expect(page).toContain('{rs && <dd className="basis-full pt-1 text-xs leading-5 text-muted">{p.withholdingAdminNote}</dd>}')
    expect(page.indexOf('{p.withholdingAdminNote}')).toBeGreaterThan(page.indexOf('<AmountWords amount={net} locale={locale} />'))
  })

  it('الجملة للإدارة باللغتين', () => {
    expect(ar.partners.withholdingAdminNote).toContain('منصّة «تاج»')
    expect(ar.partners.withholdingAdminNote).toContain('«الصافي للخلاص»')
    expect(fr.partners.withholdingAdminNote).toContain('TEJ')
  })
})
