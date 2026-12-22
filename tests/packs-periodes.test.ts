import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { csvCell, invoiceTotals, invoicesCsv } from '@/lib/invoices'
import type { PackInvoice } from '@/lib/partner-queries'
import { annualPriceFor, followupOf, isPeriod, packPeriods, periodMonths, periodPrice, quoteSubscription } from '@/lib/partners'

/**
 * صاحب المشروع، 21/11/2026: «دخل، سجّل، بعث لنا الديتاي واختار باك … كيفاش انا ماشي نقول له اوكي هذايا؟ …
 * الباك وحدها … والفاكتيراسيون وحدها … نعطي للكونتابل … نصنع له باك نتاع شهر وباك نتاع عام وهو يختار …
 * كلّ شيء بارامترابل».
 */

const read = (f: string) => readFileSync(f, 'utf8')
const SQL = read('supabase/migrations/20261217090000_packs_periodes.sql')
const ACTIONS = read('lib/actions/partners.ts')
const bodyOf = (name: string) => {
  const start = ACTIONS.indexOf(`export async function ${name}(`)
  const next = ACTIONS.indexOf('\nexport async function ', start + 10)
  return ACTIONS.slice(start, next < 0 ? undefined : next)
}

describe('الباك بالشهر ولّا بالعام', () => {
  it('ثمن العام يكتبو هو: لا رقم مزروع، والباك المدفوع لازمو طريقة بيع', () => {
    expect(SQL).toContain('add column annual_price numeric(12, 3) check (annual_price is null or annual_price >= 0)')
    expect(SQL).toContain('add column sells_monthly boolean not null default true')
    expect(SQL).toContain('add column sells_annual boolean not null default true')
    expect(SQL).toContain('check (is_free or sells_monthly or sells_annual)')
    expect(SQL).not.toMatch(/update packs set annual_price/)
    expect(SQL).toContain("requested_period text check (requested_period in ('month', 'year'))")
  })

  it('الطرق المعروضة، والمدّة اللي تتقترح عند القبول', () => {
    expect(packPeriods({ is_free: false, sells_monthly: true, sells_annual: true })).toEqual(['month', 'year'])
    expect(packPeriods({ is_free: false, sells_monthly: false, sells_annual: true })).toEqual(['year'])
    expect(packPeriods({ is_free: true, sells_monthly: true, sells_annual: true })).toEqual([])
    expect(periodMonths('year')).toBe(12)
    expect(periodMonths('month')).toBe(1)
    expect(periodMonths(null)).toBe(1)
    expect(isPeriod('year')).toBe(true)
    expect(isPeriod('semester')).toBe(false)
  })

  it('ثمن العام المكتوب يتطبّق على السنين الكاملة، ويغلب النسبة العامّة', () => {
    // 59 للشهر، 600 للعام: 708 − 108
    expect(quoteSubscription(59, 12, 19, null, 0, 600)).toEqual({ freeMonths: 0, full: 708, discount: 108, branches: 0, ht: 600, vat: 114, ttc: 714, discountMonths: 12, kind: 'annual' })
    expect(quoteSubscription(59, 24, 19, null, 0, 600).ht).toBe(1200)
    // النسبة العامّة مكتوبة زادة: ثمن الباك هو اللي يتطبّق
    expect(quoteSubscription(59, 12, 19, null, 50, 600).ht).toBe(600)
    // مدّة موش سنين كاملة: ثمن الشهر (والنسبة العامّة إن كُتبت)
    expect(quoteSubscription(59, 6, 19, null, 0, 600).discount).toBe(0)
    expect(quoteSubscription(59, 18, 19, null, 10, 600)).toMatchObject({ discount: 106.2, kind: 'annual' })
    // ثمن عام يساوي 12 شهراً: لا تخفيض
    expect(quoteSubscription(59, 12, 19, null, 0, 708)).toMatchObject({ discount: 0, ht: 708, kind: null })
  })

  it('لا يُجمع مع عرض الانطلاق: الأكبر وحده', () => {
    // الانطلاق 50% على 6 أشهر = 177 > 108
    expect(quoteSubscription(59, 12, 19, { rate: 50, months: 6 }, 0, 600)).toMatchObject({ discount: 177, discountMonths: 6, kind: 'launch' })
    // الانطلاق 50% على شهر = 29,5 < 108
    expect(quoteSubscription(59, 12, 19, { rate: 50, months: 1 }, 0, 600)).toMatchObject({ discount: 108, discountMonths: 12, kind: 'annual' })
  })

  it('ما يشوفو الشريك: شهر، أو عام (المكتوب، وإلّا 12 شهراً ناقص النسبة العامّة)', () => {
    const pack = { monthly_price: 119, annual_price: 1190, sells_annual: true }
    expect(periodPrice(pack, 'month')).toBe(119)
    expect(periodPrice(pack, 'year')).toBe(1190)
    expect(periodPrice({ ...pack, annual_price: null }, 'year')).toBe(1428)
    expect(periodPrice({ ...pack, annual_price: null }, 'year', 10)).toBe(1285.2)
    // باك ما يتباعش بالعام: ثمن العام المكتوب ما يتطبّقش
    expect(annualPriceFor({ annual_price: 1190, sells_annual: false })).toBeNull()
  })

  it('القاعدة تحسب نفس الشيء، وتحفظ ثمن العام في الاشتراك', () => {
    expect(SQL).toContain('if p_months % 12 = 0 and pk.sells_annual and pk.annual_price is not null then')
    expect(SQL).toContain('v_annual := greatest(v_full - round(pk.annual_price * (p_months / 12), 3), 0);')
    expect(SQL).toContain('elsif p_months >= 12 and st.annual_discount_rate > 0 then')
    expect(SQL).toContain('v_annual_price := pk.annual_price;')
    expect(SQL).toContain("raise exception 'pack sold by the year only'")
    // الفاتورة تقول ثمن العام، لا نسبة مدوَّرة
    expect(read('components/PackInvoice.tsx')).toContain('sub.annual_price !== null && sub.annual_price !== undefined ? (')
  })

  it('الإدارة تكتب ثمن العام وطرق البيع؛ ما يفوتش 12 شهراً', () => {
    expect(ACTIONS).toContain("if (raw !== '' && (annual === null || annual < 0 || annual > Math.round(monthly * 12 * 1000) / 1000)) return { error: 'annual_price_invalid' }")
    expect(ACTIONS).toContain("if (!sellsMonthly && !sellsAnnual) return { error: 'pack_period_required' }")
    const page = read('app/[locale]/admin/packs/page.tsx')
    for (const field of ['name="annual_price"', "['sells_monthly', s.sellsMonthly, pack.sells_monthly]", "['sells_annual', s.sellsAnnual, pack.sells_annual]"]) expect(page).toContain(field)
    for (const code of ['annual_price_invalid', 'pack_period_required', 'pack_year_only'] as const) {
      expect(ar.err[code]).toBeTruthy()
      expect(fr.err[code]).toBeTruthy()
    }
  })

  it('الشريك يختار في طلبو، من الطرق المعروضة وحدها', () => {
    const request = bodyOf('requestPackAction')
    expect(request).toContain('const period = isPeriod(asked) && offered.includes(asked) ? asked : offered[0]')
    expect(request).toContain('requested_period: period')
    // اختيار الباك في شاشتو «اختار الباك» (P5، 07/12/2026)
    const page = read('app/[locale]/fournisseur/(portal)/abonnement/packs/page.tsx')
    expect(page).toContain('type="radio" name="period" value={period}')
    expect(page).toContain('<PackPrice pack={pack} annualRate={settings.annual_discount_rate}')
    // الصفحة العمومية = packs.html (07/12/2026): ثمن العام كان الباك يتباع بالعام، والشهر كان يتباع بالشهر
    // «سعر يُثبّت بعد التجربة» (Packs v2): بلا ثمن عام
    expect(read('app/[locale]/packs/packs-view.tsx')).toContain("year: p.sells_annual && !p.price_on_request ? periodPrice(p, 'year', settings.annual_discount_rate) : null,")
    const ds = read('components/ds/packs/PacksDs.tsx')
    expect(ds).toContain("if (year && p.sellsAnnual && p.year !== null) return { v: p.year, per: 'year' }")
    expect(ds).toContain("if (p.sellsMonthly || p.year === null) return { v: p.monthly, per: 'month' }")
  })
})

describe('طلبات الباكات: «اوكي هذايا» في نقرة', () => {
  it('حساب ينتظر التفعيل وطلب باك: مكانو «الطلبات»، موش «ينتظر التفعيل»', () => {
    expect(followupOf({ status: 'pending', requested_pack: 'pro' }, [], '2026-11-21', 30)).toEqual({ kind: 'requested', date: null })
    expect(followupOf({ status: 'pending', requested_pack: null }, [], '2026-11-21', 30)).toEqual({ kind: 'pending', date: null })
  })

  it('القبول: يتثبّت، يفعّل الحساب إذا مازال، يشترك ويخرّج الفاتورة، ويحلّها', () => {
    const approve = bodyOf('approvePackRequestAction')
    expect(approve).toContain("await requireStaff(locale, 'suppliers.subscribe')")
    // والتفعيل علامة وحدها (25/11/2026): حسابٌ ينتظر لا يفعّله من لا يحمل «يفعّل حساب الشريك»
    expect(approve).toContain("if (supplier.status === 'pending' && !actor.permissions.has('suppliers.approve')) redirect(fail('partner_inactive'))")
    expect(approve.indexOf("!actor.permissions.has('suppliers.approve')")).toBeLessThan(approve.indexOf("update({ status: 'active' })"))
    // كلّ شيء يتثبّت قبل التفعيل
    expect(approve.indexOf("redirect(fail('pack_trade'))")).toBeLessThan(approve.indexOf("update({ status: 'active' })"))
    expect(approve).toContain("const activated = supplier.status === 'pending'")
    expect(approve.indexOf("update({ status: 'active' })")).toBeLessThan(approve.indexOf('await subscribe(supplierId, pack, start, months, actor.userId)'))
    expect(approve).toContain("afterAnswer('pack-subscribed', () => emailPackSubscribed(result.invoice, actor.userId))")
    expect(approve).toContain("redirect(withFlash(`/${locale}/admin/factures/${result.invoice}`, 'ok', 'pack_approved'))")
    // الطلب يتنحّى بسبب، والسبب يتكتب في متابعة الشريك
    const dismiss = bodyOf('dismissPackRequestAction')
    expect(dismiss).toContain("if (reason.length < 3)")
    expect(dismiss).toContain("from('partner_followups').insert(")
  })

  it('الشاشة: الطلبات فوق بمعاينة الفاتورة، ثمّ المتابعة، ثمّ الاشتراكات الجارية', () => {
    const page = read('app/[locale]/admin/abonnements/page.tsx')
    // the partners' money: not the sales agent's (lib/partner-office.ts, 11/12/2026)
    expect(page).toContain('await requirePartnerMoney(locale)')
    expect(page.indexOf('id="pack-requests"')).toBeLessThan(page.indexOf('id="suivi"'))
    expect(page.indexOf('id="suivi"')).toBeLessThan(page.indexOf('id="running-subscriptions"'))
    expect(page).toContain('approve: pending ? s.approveActivate : s.approve,')
    // المعاينة بنفس حساب القاعدة
    expect(read('components/ApproveRequestForm.tsx')).toContain('quoteSubscription(pack.monthly, chosen, vatRate, launch, annualRate, pack.annual, branches, firstPaid ? (pack.welcome ?? 0) : 0)')
    // الإشعار والإيميل يحلّو نفس الشاشة
    expect(SQL).toContain("'/admin/abonnements');")
    expect(read('lib/email-templates.ts')).toContain('links: [[w.linkRequests, `${base}/admin/abonnements`]],')
  })

  it('القائمة: الطلبات، الفواتير، الأثمان — كلّ وحدة وحدها', () => {
    const layout = (read('app/[locale]/admin/layout.tsx') + read('lib/admin-nav.ts'))
    const order = ['/abonnements`', '/factures`', '/packs`'].map((x) => layout.indexOf(x))
    for (const i of order) expect(i).toBeGreaterThan(0)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    for (const dict of [ar, fr]) for (const key of ['packRequests', 'invoices', 'packs'] as const) expect(dict.nav[key]).toBeTruthy()
    expect(read('lib/today-queue.ts')).toContain('d.todoPacks, `${base}/abonnements`)')
  })
})

describe('الفواتير وحدها، وللمحاسب', () => {
  const invoice = (over: Partial<PackInvoice>): PackInvoice => ({
    id: 'i1',
    ref: 'FAC-2026-00001',
    subscription_id: 's1',
    supplier_id: 'p1',
    issued_on: '2026-11-21',
    pack_name_ar: 'المهني',
    pack_name_fr: 'Pro',
    months: 12,
    monthly_price: 119,
    discount_amount: 238,
    extra_branches: 0,
    branch_monthly_price: 0,
    branches_amount: 0,
    amount_ht: 1190,
    vat_rate: 19,
    amount_vat: 226.1,
    amount_ttc: 1416.1,
    status: 'issued',
    paid_on: null,
    payment_method: null,
    payment_note: null,
    cancel_reason: null,
    suppliers: { ref: 'FRN-0001', company_name: 'شركة; "التجربة"', tax_id: '1234567A', address: null, governorate_code: null },
    partner_subscriptions: { starts_on: '2026-11-21', ends_on: '2027-11-21', launch_offer: false, discount_rate: 16.67, discount_months: 12, annual_price: 1190 },
    ...over,
  })

  it('المجاميع بالملّيم، والملغاة ما تتحسبش', () => {
    const totals = invoiceTotals([invoice({}), invoice({ status: 'paid', amount_ht: 59, amount_vat: 11.21, amount_ttc: 70.21 }), invoice({ status: 'cancelled' })])
    expect(totals).toEqual({ count: 2, ht: 1249, vat: 237.31, ttc: 1486.31, withholding: 0, net: 1486.31, paid: 70.21, due: 1416.1 })
  })

  it('الملفّ: يتحلّ في Excel بالعربي، بأرقام تتجمّع، وبلا معادلة مدسوسة', () => {
    const csv = invoicesCsv([invoice({ status: 'paid', paid_on: '2026-11-25', payment_method: 'cheque' })], ar.subs.csv, { statuses: ar.partners.statuses, methods: ar.purchases.methods as Record<string, string> }, 'ar', { rate: 1, threshold: 1000 })
    expect(csv.charCodeAt(0)).toBe(0xfeff)
    const [head, line] = csv.slice(1).trimEnd().split('\r\n')
    // + «الأشهر المجّانية» after «الأشهر» (10/12/2026)
    expect(head.split(';')).toHaveLength(21)
    expect(line).toContain('FAC-2026-00001;21/11/2026;"شركة; ""التجربة""";FRN-0001;1234567A;المهني;12;0;21/11/2026;21/11/2027;238,000;1190,000;19;226,100;1416,100;14,161;1401,939;')
    expect(line).toContain(';25/11/2026;')
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`)
    expect(csvCell('+216 20 000 000')).toBe("'+216 20 000 000")
    for (const dict of [ar, fr]) expect(Object.keys(dict.subs.csv)).toHaveLength(21)
  })

  it('الشاشة والتنزيل لمن يشوف الفواتير؛ العنوان القديم يحوّل', () => {
    // «يشوف الشركاء» وحقّ فلوس (lib/partner-office-guard.ts): العون التجاري ما يشوفش الفواتير (11/12/2026)
    expect(read('app/[locale]/admin/factures/page.tsx')).toContain('await requirePartnerMoney(locale)')
    const route = read('app/[locale]/admin/factures/export/route.ts')
    expect(route.indexOf('await requirePartnerMoney(locale)')).toBeGreaterThan(0)
    expect(route.indexOf('await requirePartnerMoney(locale)')).toBeLessThan(route.indexOf('getInvoices('))
    expect(route).toContain("'Cache-Control': 'private, no-store'")
    const old = read('app/[locale]/admin/packs/factures/[id]/page.tsx')
    expect(old.indexOf("await requireStaff(locale, 'suppliers.read')")).toBeLessThan(old.indexOf('redirect(isUuid(id)'))
    // الخلاص والإلغاء يرجعو لشاشة الفواتير
    expect(bodyOf('markPackInvoicePaidAction')).toContain('const page = `/${locale}/admin/factures/${id}`')
    // صفحة «الباكات والأثمان» ما عاد فيها لا متابعة ولا فواتير
    const packs = read('app/[locale]/admin/packs/page.tsx')
    expect(packs).not.toContain('id="pack-invoices"')
    expect(packs).not.toContain('id="suivi"')
  })
})
