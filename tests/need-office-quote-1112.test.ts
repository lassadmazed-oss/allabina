import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { OFFICE_PRICE_MAX, byOffice, officeQuoteLines, quoteDocTitle, quoteRefOfDoc } from '@/lib/need-lines'

// «عمّر السوم اللي عطاتهولنا الشركة» — الشراءات، القطعة 3ب-2 (11/12/2026، Saif: «ابدا بالقطعة 3ب-2 متاع الشراءات»، ثمّ
// «اي ابنيها بالاقتراحات هذي»: اللي يبعث طلب الديفي يعمّر، حتّى الشركة اللي عندها فضاء وما ردّتش، الديفي متاعهم ماهوش
// لازم، والشركة اللي موش في القائمة موش في القطعة هاذي).

const read = (p: string): string => readFileSync(p, 'utf8')
const A = '11111111-1111-4111-8111-111111111111'
const B = '22222222-2222-4222-8222-222222222222'
const items = new Set([A, B])

describe('أسوام السطور اللي عمّرها المكتب', () => {
  it('الفارغ = ما عطاتش فيه سوم؛ الفاصلة والنقطة؛ سطر موش من الطلب يتنحّى', () => {
    const r = officeQuoteLines(
      [
        ['price_' + A, '27,5'],
        ['price_' + B, '  '],
        ['price_33333333-3333-4333-8333-333333333333', '10'],
        ['note', 'x'],
      ],
      items
    )
    expect(r).toEqual({ lines: [{ item: A, price: 27.5 }], error: null })
  })
  it('السوم أكثر من صفر، بالملّيم، وتحت الحدّ', () => {
    expect(officeQuoteLines([['price_' + A, '0']], items).error).toBe('amount_invalid')
    expect(officeQuoteLines([['price_' + A, '26,1234']], items).error).toBe('amount_invalid')
    expect(officeQuoteLines([['price_' + A, 'abc']], items).error).toBe('amount_invalid')
    expect(officeQuoteLines([['price_' + A, String(OFFICE_PRICE_MAX + 1)]], items).error).toBe('amount_invalid')
    expect(officeQuoteLines([['price_' + A, '0,125']], items)).toEqual({ lines: [{ item: A, price: 0.125 }], error: null })
  })
  it('لازم سطر واحد على الأقلّ', () => {
    expect(officeQuoteLines([['price_' + A, '']], items)).toEqual({ lines: [], error: 'quote_empty' })
    expect(officeQuoteLines([], items).error).toBe('quote_empty')
  })
  it('شكون عمّر: موش حساب الشركة = المكتب', () => {
    expect(byOffice('staff', null)).toBe(true)
    expect(byOffice('staff', 'company')).toBe(true)
    expect(byOffice('company', 'company')).toBe(false)
    expect(byOffice(null, 'company')).toBe(false)
  })
  it('وثيقة الديفي تتلقى بمرجع العرض', () => {
    expect(quoteRefOfDoc(quoteDocTitle('OF-00006', 'مستودع البلوك'))).toBe('OF-00006')
  })
})

describe('الأكشن', () => {
  const src = read('lib/actions/need-office-quote.ts')
  it('اللي يبعث طلب الديفي، والحضيرة موش مؤرشفة', () => {
    expect(src).toContain("requireStaff(locale, 'purchases.request')")
    expect(src).toContain("if (!project || project.status === 'archived') return { ok: false, error: 'quote_closed' }")
  })
  it('الطلب مازال يقبل عروض، وما تعملتش منو طلبية', () => {
    expect(src).toContain("if (request.status !== 'submitted' && request.status !== 'validated') return { ok: false, error: 'quote_closed' }")
    expect(src).toContain(".neq('status', 'cancelled')")
  })
  it('عرض الشركة من فضاءها ما يتبدّلش من المكتب', () => {
    expect(src).toContain("if (target.quote && !target.quote.byOffice) return { ok: false, error: 'quote_by_company' }")
  })
  it('«زيد شركة»: تتزاد للطلب قبل السوم، ثمّ نفس submit_supplier_quote متاع الشركات', () => {
    const add = src.indexOf("from('purchase_request_suppliers').insert({ request_id: request.id, supplier_id: supplierId })")
    const rpc = src.indexOf("sb().rpc('submit_supplier_quote', {")
    expect(add).toBeGreaterThan(0)
    expect(rpc).toBeGreaterThan(add)
    expect(src).toContain('if (!target.consulted) {')
  })
  it('الديفي ماهوش لازم؛ يتحطّ «ديفي مزوّد» على الطلب، وكي تطيح العملية يتنحّى', () => {
    expect(src).toContain('if (file instanceof File && file.size > 0) {')
    expect(src).toContain("kind: 'devis_fournisseur',")
    expect(src).toContain('title: quoteDocTitle(quoteRef, target.supplier.name),')
    expect(src).toContain("if (stored) await removeStored('project', stored.path)")
  })
  it('بلا SMS ولا إيميل؛ «وصل عرض» يتقرا وحدو للي عمّر', () => {
    expect(src).not.toMatch(/sendSms|notifyPartner|email_outbox|notifyStaff/)
    expect(src).toContain(".eq('kind', 'purchase_quote_received')")
    expect(src).toContain(".eq('user_id', actor.userId)")
  })
  it("ملفّ 'use server': الأكشن وحدو يتصدّر", () => {
    expect(src.match(/^export /gm)?.length).toBe(1)
  })
})

describe('القراية', () => {
  const q = read('lib/need-sourcing-queries.ts')
  it('الشركة تبيع سلعة وخدّامة (كيما «شكون يبيع؟»)', () => {
    expect(q).toContain("if (!s || s.status !== 'active' || s.deleted_at || NOT_SELLER_TRADES.includes((s.trade as string | null) ?? '')) return null")
    expect(q).toContain('export const NOT_SELLERS = `(${NOT_SELLER_TRADES.join(\',\')})`')
  })
  it('المقارنة تعرف شكون عمّر، وفين الديفي', () => {
    expect(q).toContain('byOffice: byOffice(q.submitted_by, q.suppliers?.user_id ?? null),')
    expect(q).toContain('docId: docs.get(q.ref) ?? null,')
  })
  it('اللي ما ردّتش الأوّلين', () => {
    expect(q).toContain('.sort((a, b) => Number(!!a.quote) - Number(!!b.quote) || a.name.localeCompare(b.name, \'ar\'))')
  })
})

describe('الشاشات', () => {
  it('صفحة الطلب: «عمّر سومها» ما دام يقبل عروض، للي يبعث طلب الديفي', () => {
    const page = read('app/[locale]/admin/chantiers/[id]/besoin/[need]/page.tsx')
    expect(page).toContain("const canEnter = choosable && open && has('purchases.request')")
    const s = read('components/NeedSourcing.tsx')
    expect(s).toContain('{ask.canEnter && (!a.quote || a.quote.byOffice) && (')
    expect(s).toContain('href={`${here}/sawm/${a.supplierId}`}')
    expect(s).toContain('id="qv-add" href={`${here}/sawm`}')
  })
  it('الشاشتين: نفس الباب، وعرض الشركة يبان بلا فورم', () => {
    for (const p of ['app/[locale]/admin/chantiers/[id]/besoin/[need]/sawm/page.tsx', 'app/[locale]/admin/chantiers/[id]/besoin/[need]/sawm/[supplier]/page.tsx']) {
      expect(read(p), p).toContain("await requireStaff(locale, 'purchases.request')")
      expect(read(p), p).toContain('const open = takes && project.status !== \'archived\'')
    }
    const form = read('app/[locale]/admin/chantiers/[id]/besoin/[need]/sawm/[supplier]/page.tsx')
    expect(form).toContain(') : fromCompany ? (')
    expect(read('app/[locale]/admin/chantiers/[id]/besoin/[need]/sawm/page.tsx')).toContain('!already.has(c.id)')
  })
  it('النموذج: المجموع بالحروف، التصويرة تتصغّر، والـPDF حتّى 4 MB', () => {
    const f = read('components/OfficeQuoteForm.tsx')
    expect(f).toContain('<AmountWords amount={total} locale={locale} />')
    expect(f).toContain('await shrinkBatch([doc],')
    expect(f).toContain('const PDF_MAX = 4 * 1024 * 1024')
    expect(f).toContain('accept="image/*,application/pdf"')
    expect(f).toContain("disabled={busy !== '' || totalMillimes === 0}")
  })
  it('صفحة المطلب: «عمّرو المكتب» زادة', () => {
    const p = read('app/[locale]/admin/achats/[id]/page.tsx')
    expect(p).toContain('{quote && byOffice(quote.submitted_by, supplier.user_id) && (')
  })
})

describe('النصوص AR + FR', () => {
  const ar = read('lib/i18n/ar.ts')
  const fr = read('lib/i18n/fr.ts')
  it('كلّ مفتاح في الزوز', () => {
    for (const k of ['askedTitle', 'byOffice', 'notAsked', 'byCompany', 'addIntro', 'docLink', 'quote_by_company', 'office_quote_saved', "'purchase.office_quote'"]) {
      expect(ar, k).toContain(`${k}:`)
      expect(fr, k).toContain(`${k}:`)
    }
  })
  it('الفرنسي بفراغ رفيع قبل «:» و«?»', () => {
    expect(fr).toContain('Livraison en combien de jours ?')
    expect(fr).toContain('Total TTC :')
  })
})
