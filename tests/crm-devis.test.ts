/**
 * الـCRM، الدفعة السادسة (25/11/2026): طلب سعر من بطاقة المزوّد نيشان. الخطّة: «فضاء المزوّد … يشوف طلبات الأسعار
 * الموجّهة ليه ويجاوب عليها؛ ما يشوفش عروض المنافسين ولا هوامش اللبنة»، و«النشط جاوب على طلب سعر». طلبات الأسعار
 * موجودة في «المشتريات» من 19/11: البطاقة تورّيها وتحلّ واحد جديد والمزوّد مستشار فيه.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

const read = (file: string) => readFileSync(file, 'utf8')
const PURCHASES = read('lib/actions/purchases.ts')
const QUERIES = read('lib/prospect-queries.ts')
/** V4 (agent 4): the CRM card and the account are one partner file now (both addresses render PartnerFile) */
const CARD = [read('app/[locale]/admin/prospection/[ref]/page.tsx'), read('components/admin/areas/partners/PartnerFile.tsx'), read('components/admin/areas/partners/FileSection.tsx')].join('\n')
const bodyOf = (source: string, name: string) => {
  const start = source.indexOf(`export async function ${name}(`)
  const next = source.indexOf('\nexport async function ', start + 10)
  return source.slice(start, next < 0 ? undefined : next)
}

describe('طلب سعر من البطاقة', () => {
  it('نفس عملية المشتريات، بنفس الصلاحية، والمزوّد مستشار من الأوّل كان مقبول وفضاؤو فضاء مزوّد', () => {
    const body = bodyOf(PURCHASES, 'createRequestAction')
    expect(body).toContain("await requireStaff(locale, 'purchases.request')")
    expect(body).toContain("if (supplier && supplier.status === 'active' && partnerSpaceOf(supplier.trade as string | null) === 'supplier')")
    expect(body).toContain(".from('purchase_request_suppliers').insert({ request_id: data.id, supplier_id: supplier.id })")
    // المطلب يقعد مسودّة: الفريق يزيد الموادّ ويبعثو من صفحتو (المزوّد ما يشوفش المسودّة)
    expect(body).not.toContain("status: 'submitted'")
  })

  it('الرجوع للبطاقة كي فمّا غلطة، كان العنوان متاع بطاقة برك', () => {
    expect(PURCHASES).toContain('fromCard.startsWith(`/${locale}/admin/prospection/PRS-`) && fromCard.length < 60')
  })

  it('في البطاقة: الطلبات وأجوبتها لمن يشوف الشراءات، والاستمارة لمن يحلّ مطلب، للمزوّد برك', () => {
    expect(CARD).toContain("const canSeeQuotes = session.permissions.has('purchases.read')")
    expect(CARD).toContain("const canAskQuote = session.permissions.has('purchases.request')")
    expect(CARD).toContain("quotes: !!partner && partnerSpaceOf(partner.trade) === 'supplier' && (canSeeQuotes || canAskQuote),")
    expect(CARD).toContain("{canAskQuote && partner.status === 'active' && (")
    expect(CARD).toContain('<input type="hidden" name="supplier_id" value={partner.id} />')
  })

  it('القراءة: المطالب اللي استُشير فيها، وعرضو هو برك على كلّ واحد', () => {
    const body = QUERIES.slice(QUERIES.indexOf('export async function getPartnerQuoteRequests'))
    expect(body).toContain(".from('purchase_request_suppliers')")
    expect(body).toContain(".eq('supplier_id', supplierId)")
    expect(body).toContain(".from('supplier_quotes').select('request_id, ref, status, submitted_at').eq('supplier_id', supplierId)")
  })

  it('الكلمات باللغتين', () => {
    for (const d of [ar, fr]) {
      expect(d.prospects.quotes.answers.none).toBeTruthy()
      expect(d.prospects.quotes.submit).toBeTruthy()
    }
  })
})
