import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseRatio, ratioDetail, ratioQuantity } from '@/lib/estimate-ratios'
import { getDict } from '@/lib/i18n'

/**
 * صاحب المشروع، 29/11/2026: «اي مطلب نجمو نرجعو دوفي استيماتيف كيما نجمو نرجعو دوفي فينال اما دوفي استيماتيف … بالليزارتيكل
 * نتاع البوردورو كاملة … تجربة الميتري والبوردورو والدوفي والكلهم يكونوا فرد انترفاس»؛ ثمّ «تبعث كعرض تقديري وقت اللي نحبو
 * احنا … ما يمشيش اوتوماتيك … ديما ثم طباعه البوردورو ولا الديفي». اختار: «من دار مرجع 120 م²»، «بزرّ من المطلب».
 */
const read = (p: string) => readFileSync(p, 'utf8')
const SQL = read('supabase/migrations/20270214090000_devis_taqdiri.sql')
const REQ = read('lib/actions/request-project.ts')
const METRES = read('lib/actions/metres.ts')
const HELPER = read('lib/devis-taqdiri.ts')
const STEPS = read('components/DevisSteps.tsx')
const PAGE = read('app/[locale]/admin/metres/[id]/page.tsx')
const PRINT = read('app/[locale]/admin/metres/[id]/imprimer/page.tsx')
const CARD = read('components/RequestPathCard.tsx')
const RATIOS = read('app/[locale]/admin/postes/nisab/page.tsx')
const words = getDict('ar').metres.estimative.detailWords

describe('الكمّية التقديرية = النسبة × المساحة', () => {
  it('الدار المرجع 120 م² ترجع نفس كمّياتها', () => {
    expect(ratioQuantity({ per_m2: 0.395167, fixed: null }, 'm3', 120)).toBe(47.42)
    expect(ratioQuantity({ per_m2: 2.974833, fixed: null }, 'm2', 120)).toBe(356.98)
    expect(ratioQuantity({ per_m2: 0.058333, fixed: null }, 'u', 120)).toBe(7)
  })
  it('دار 150 م²: بالنسبة؛ العدد يتدوّر، وواحد على الأقلّ', () => {
    expect(ratioQuantity({ per_m2: 0.395167, fixed: null }, 'm3', 150)).toBe(59.28)
    expect(ratioQuantity({ per_m2: 0.058333, fixed: null }, 'u', 150)).toBe(9)
    expect(ratioQuantity({ per_m2: 0.05, fixed: null }, 'u', 10)).toBe(1)
  })
  it('الثابتة (تركيز الحظيرة، الأتربة، اللوحة) ما تتبدّلش بالمساحة؛ بلا مساحة ← null', () => {
    expect(ratioQuantity({ per_m2: null, fixed: 1 }, 'forfait', 300)).toBe(1)
    expect(ratioQuantity({ per_m2: 1.4, fixed: null }, 'm2', 0)).toBeNull()
  })
  it('«كيفاش تحسبت» تتكتب في السطر', () => {
    expect(ratioDetail({ per_m2: 0.395167, fixed: null }, 150, words)).toBe('تقدير: 0,395 للمتر × 150 م²')
    expect(ratioDetail({ per_m2: null, fixed: 1 }, 150, words)).toBe(words.fixed)
  })
  it('خانة النسبة: فارغة ← null، فاصل عشري بالفاصلة ولّا النقطة، الغالط ← bad', () => {
    expect(parseRatio('')).toBeNull()
    expect(parseRatio('0,395')).toBe(0.395)
    expect(parseRatio('1.4')).toBe(1.4)
    expect(parseRatio('-2')).toBe('bad')
    expect(parseRatio('abc')).toBe('bad')
  })
})

describe('النسب من الدار المرجع', () => {
  it('35 بند، كلّ واحد كمّيتو ÷ 120 (ولّا ثابتة)', () => {
    const rows = [...SQL.matchAll(/\('([0-9.]+)', (null::numeric|[0-9.]+|null), (1::numeric|1|null), '/g)]
    expect(rows.length).toBe(35)
    // واللي ما فماش في الدار المرجع (اختيار الحريف، موش في البلان) ← 0 «ما يلزمش»
    expect([...SQL.matchAll(/\('([0-9.]+)', null, 0, 'ما يلزمش في الدار المرجع/g)].length).toBe(15)
    expect(SQL).toContain("('1.2', 0.395167, null, 'دار مرجع 120 م²: 47,42 م³')")
    expect(SQL).toContain("('0.1', null::numeric, 1::numeric, 'مرّة وحدة للمشروع')")
    expect(SQL).toContain('check (per_m2 is not null or fixed is not null)')
  })
})

describe('بزرّ من المطلب: المشروع، الديفي، والجدول معمّر', () => {
  it('«اعمل ديفي تقديري» في بطاقة المسار', () => {
    expect(CARD).toContain('action={estimativeFromRequestAction}')
    expect(CARD).toContain('id="path-estimative"')
  })
  it('المشروع كان ما فماش (نفس «اعمل مشروع من المطلب»)، والمساحة لازمة', () => {
    const fn = REQ.slice(REQ.indexOf('export async function estimativeFromRequestAction('))
    expect(fn).toContain("await requireStaff(locale, 'estimates.prepare')")
    expect(fn).toContain('projectId = (await makeProject(')
    expect(fn).toContain("'err', 'estimative_no_area'")
    expect(fn).toContain("kind: 'approximatif'")
    expect(fn).toContain('lines: await estimativeLines(area, locale)')
    expect(fn).toContain('await fillBaremePrices(')
  })
  it('موش أوتوماتيك للحريف: يمشي للجدول، والعرض يتبعث كيما ديما من «ابعث العرض» وقت اللي نحبّو', () => {
    const fn = REQ.slice(REQ.indexOf('export async function estimativeFromRequestAction('))
    expect(fn).toContain("redirect(withFlash(`/${locale}/admin/metres/${made.metreId}`, 'ok', 'estimative_ready'))")
    expect(fn).not.toContain('send_client_offer')
    expect(HELPER).not.toContain('send_client_offer')
  })
})

describe('الديفي النهائي من التقديري', () => {
  it('نفس الأسوام، الكمّيات فارغة، ميتري «نهائي»', () => {
    const fn = METRES.slice(METRES.indexOf('export async function finalFromEstimativeAction('))
    expect(fn).toContain("if (metre.kind !== 'approximatif')")
    expect(fn).toContain("kind: 'definitif'")
    expect(fn).toContain('quantity: null,')
    expect(fn).toContain('sale_rate: l.sale_rate === null ? null : Number(l.sale_rate)')
  })
})

describe('شاشة وحدة: المسار والطباعة', () => {
  it('المطلب ← تقديري ← نهائي، وين وصلنا', () => {
    expect(PAGE).toContain('<DevisSteps')
    expect(STEPS).toContain("chip(2, e.stepEstimative, estimative, kind === 'approximatif')")
    expect(STEPS).toContain("chip(3, e.stepFinal, final, kind === 'definitif')")
    expect(STEPS).toContain('id="make-final"')
  })
  it('«اطبع البوردرو» ديما، و«اطبع الديفي» كي يتبعث', () => {
    expect(STEPS).toContain('id="print-bordereau"')
    expect(STEPS).toContain('/imprimer`}')
    expect(STEPS).toContain('{sent && versionId && (')
    expect(PRINT).toContain('<PrintButton')
    // نافذة الطباعة وحدها، والرجوع بالسهم برك (29/11/2026: «ما تطبعليش … يرجع للتابلو»)
    expect(PRINT).toContain('<AutoPrint />')
    expect(PRINT).not.toContain('{b.backToTable}')
    expect(PRINT).toContain('id="print-empty"')
    expect(PRINT).toContain('{b.finishes}')
    expect(PRINT).toContain("await requireStaff(locale, 'estimates.read')")
  })
  it('النسب تتبدّل من الإدارة', () => {
    expect(RATIOS).toContain("await requireStaff(locale, 'rates.workitems')")
    expect(RATIOS).toContain('action={saveEstimateRatiosAction}')
  })
  it('النصوص', () => {
    const ar = getDict('ar').metres.estimative
    expect(ar.create).toBe('اعمل ديفي تقديري')
    expect(ar.makeFinal).toBe('اعمل الديفي النهائي')
    expect(ar.print).toBe('اطبع البوردرو')
    expect(getDict('fr').metres.estimative.printDevis).toBe('Imprimer le devis')
  })
})
