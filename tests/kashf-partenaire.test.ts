import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { partnerStatement } from '@/lib/invoices'

/**
 * «كشف حساب الشريك» (04/12/2026، سيف: «زيد الخصم والصافي في كشف الحساب زادة» ← اختار «كشف حساب للشريك»):
 * اختيار ثالث في «كشف الحساب»، فواتير الباكات إلى غاية نهار، بالأداء والخصم من المورد والصافي.
 */
const read = (rel: string) => readFileSync(join(__dirname, '..', rel), 'utf8')
const RS = { rate: 1, threshold: 1000 }
type Inv = { id: string; ref: string; issued_on: string; status: 'issued' | 'paid' | 'cancelled'; paid_on: string | null; amount_ttc: number }
const INVOICES: Inv[] = [
  { id: 'c', ref: 'FAC-2026-00003', issued_on: '2026-11-19', status: 'paid', paid_on: '2026-12-03', amount_ttc: 1486.905 },
  { id: 'a', ref: 'FAC-2026-00001', issued_on: '2026-11-18', status: 'paid', paid_on: '2026-11-20', amount_ttc: 2486.505 },
  { id: 'b', ref: 'FAC-2026-00002', issued_on: '2026-11-19', status: 'issued', paid_on: null, amount_ttc: 737.205 },
  { id: 'd', ref: 'FAC-2026-00004', issued_on: '2026-11-25', status: 'cancelled', paid_on: null, amount_ttc: 1500 },
  { id: 'e', ref: 'FAC-2026-00005', issued_on: '2026-12-02', status: 'issued', paid_on: null, amount_ttc: 2273.376 },
]

describe('كشف حساب الشريك: الحساب', () => {
  it('إلى غاية 01/12: الأقدم أوّلاً، اللي بعد التاريخ ما يدخلش، والملغاة تبان بلا مبالغ', () => {
    const st = partnerStatement(INVOICES, RS, '2026-12-01')
    expect(st.lines.map((l) => l.invoice.ref)).toEqual(['FAC-2026-00001', 'FAC-2026-00002', 'FAC-2026-00003', 'FAC-2026-00004'])
    expect(st.lines.map((l) => l.state)).toEqual(['paid', 'issued', 'issued', 'cancelled'])
    expect(st.lines[3]).toMatchObject({ withholding: null, net: null })
    // تحت السقف: بلا خصم والصافي = بالأداء
    expect(st.lines[1]).toMatchObject({ withholding: null, net: 737.205 })
  })

  it('المجاميع بالملّيم: الخصم فاتورة بفاتورة، «خلّص» و«باقي» بالصافي', () => {
    expect(partnerStatement(INVOICES, RS, '2026-12-01')).toMatchObject({
      count: 3,
      ttc: 4710.615,
      withholding: 39.734,
      net: 4670.881,
      paidNet: 2461.64,
      dueNet: 2209.241,
    })
  })

  it('فاتورة تخلّصت بعد «إلى غاية» تقعد تستنّى في الكشف؛ نهار خلاصها ولّا بعدو ولّات خالصة', () => {
    const st = partnerStatement(INVOICES, RS, '2026-12-03')
    expect(st.lines.find((l) => l.invoice.id === 'c')?.state).toBe('paid')
    // FAC-2026-00005 (02/12) تدخل زادة: 737,205 + 2 250,642
    expect(st).toMatchObject({ paidNet: 3933.676, dueNet: 2987.847 })
  })

  it('ما فمّاش نسبة (0): ما فمّاش خصم، والصافي = بالأداء', () => {
    expect(partnerStatement(INVOICES, { rate: 0, threshold: 1000 }, '2026-12-01')).toMatchObject({ withholding: 0, net: 4710.615 })
  })
})

describe('كشف حساب الشريك: الشاشة', () => {
  const page = read('app/[locale]/admin/kashf/page.tsx')

  it('اختيار ثالث لمن يشوف الشركاء برك (suppliers.read)، بـ?type=partenaire', () => {
    expect(page).toContain("const canPartners = session.permissions.has('suppliers.read')")
    expect(page).toContain("const partnerMode = canPartners && sp.type === 'partenaire'")
    expect(page).toContain('href={`/${locale}/admin/kashf?type=partenaire`}')
    // نفس الأزرار في الكشف القديم
    expect(page.split('{modes}').length - 1).toBe(2)
  })

  it('نفس حساب الفاتورة والإعدادات، والشركاء اللي عندهم فواتير برك', () => {
    expect(page).toContain('partnerStatement(invoices, { rate: settings.withholding_rate, threshold: settings.withholding_threshold }, until)')
    expect(page).toContain('getInvoices({ supplierId: partner.id, limit: 2000 })')
    expect(read('lib/partner-queries.ts')).toContain("from('pack_invoices').select('supplier_id, suppliers(ref, company_name)')")
  })

  it('الكشف يتطبع: الجدول بالأداء ثمّ الخصم ثمّ الصافي، كلّ مبلغ بحروفه، والملاحظة', () => {
    expect(page).toContain('<article id="kashf-partner-doc" className="print-doc')
    const ttc = page.indexOf('<th className="ui-th">{p.totalTTC}</th>')
    const rs = page.indexOf('<th className="ui-th">{p.withholding}</th>')
    expect(rs).toBeGreaterThan(ttc)
    expect(page.indexOf('<th className="ui-th">{p.netToPay}</th>')).toBeGreaterThan(rs)
    expect(page).toContain('<AmountWords amount={withholding} locale={locale} />')
    expect(page).toContain('<AmountWords amount={net} locale={locale} />')
    expect(page).toContain('{k.partnerNote}')
    // الأزرار والاختيار ما يتطبعوش
    expect(page).toContain('<div className="no-print">\n          <PageHeader title={k.title} lede={k.partnerLede} />')
  })

  it('الكلام باللغتين، نفس المفاتيح', () => {
    const keys = ['modes', 'modeSite', 'modePartner', 'partnerLede', 'partner', 'pickPartner', 'noPartners', 'pickPartnerHint', 'partnerTitle', 'partnerLabel', 'openPartner', 'invoicesTitle', 'paidNet', 'dueNet', 'partnerNote'] as const
    for (const key of keys) {
      expect(ar.kashf[key], key).toBeTruthy()
      expect(fr.kashf[key], key).toBeTruthy()
    }
    expect(ar.kashf.partnerNote).toContain('منصّة «تاج»')
    expect(fr.kashf.partnerNote).toContain('TEJ')
  })
})
