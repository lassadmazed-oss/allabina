import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { withholdingOf } from '@/lib/retenue'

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
    expect(q).toContain('free_photos, withholding_rate, withholding_threshold\').maybeSingle()')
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
