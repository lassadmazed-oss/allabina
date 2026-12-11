import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { cheapestPerLine, matchMaterial, needSummary, parseNeedLines, rankSellers } from '@/lib/need-lines'

// طلب السلعة سطور + «شكون يبيع؟» (11/12/2026، صاحب المشروع: «الشاف ينجم يختار السلعة من قائمة … وإذا حاجة موش
// موجودة في القائمة يكتبها بيدو … تظهر لنا اقرب شركة للشانتي»)

const UNITS = new Set(['U', 'ML', 'SAC'])

describe('سطور الطلب من الفورم', () => {
  it('السطر الفارغ يتنحّى، الكمّية بالفاصلة ولّا بالأرقام العربية، والوحدة اختيارية', () => {
    const r = parseNeedLines(['coude pvc d 125/45', '', 'tube multicouche 16 ', 'إسمنت'], ['8', '', '50,5', '٢٠'], ['U', '', 'ML', ''], UNITS)
    expect(r).toEqual({
      lines: [
        { label: 'coude pvc d 125/45', quantity: 8, unit: 'U' },
        { label: 'tube multicouche 16', quantity: 50.5, unit: 'ML' },
        { label: 'إسمنت', quantity: 20, unit: null },
      ],
    })
  })
  it('الغلطات: بلا سطور، كمّية بلا سلعة، سلعة بلا كمّية، وحدة موش من القائمة، أكثر من 40', () => {
    expect(parseNeedLines(['', ''], ['', ''], ['', ''], UNITS)).toEqual({ error: 'need_required' })
    expect(parseNeedLines([''], ['3'], [''], UNITS)).toEqual({ error: 'line_label' })
    expect(parseNeedLines(['رمل'], [''], [''], UNITS)).toEqual({ error: 'line_qty' })
    expect(parseNeedLines(['رمل'], ['0'], [''], UNITS)).toEqual({ error: 'line_qty' })
    expect(parseNeedLines(['رمل'], ['-2'], [''], UNITS)).toEqual({ error: 'line_qty' })
    expect(parseNeedLines(['رمل'], ['2'], ['KM'], UNITS)).toEqual({ error: 'line_unit' })
    const many = Array.from({ length: 41 }, (_, i) => `سلعة ${i}`)
    expect(parseNeedLines(many, many.map(() => '1'), many.map(() => ''), UNITS)).toEqual({ error: 'lines_many' })
  })
})

describe('نصّ الطلب والمطابقة مع الكاتالوج', () => {
  it('سطر تحت سطر بالكمّية والوحدة، والملاحظة في الآخر', () => {
    const text = needSummary(
      [
        { label: 'coude pvc', quantity: 8, unit: 'U' },
        { label: 'رمل', quantity: 2.5, unit: null },
      ],
      (c) => (c === 'U' ? 'قطعة' : c),
      ' قبل الثمانية الصباح ',
    )
    const [fsi, lri, pdi] = [0x2068, 0x2066, 0x2069].map((c) => String.fromCharCode(c))
    expect(text).toBe(`${fsi}coude pvc${pdi} — ${lri}8${pdi} قطعة\n${fsi}رمل${pdi} — ${lri}2,5${pdi}\nقبل الثمانية الصباح`)
  })
  it('نفس الاسم بالعربي ولّا بالفرنسي (بلا فرق الحروف الكبار)، واسمين كيف كيف ← لا شيء', () => {
    const cat = [
      { id: 'a', name_ar: 'إسمنت CEM I', name_fr: 'Ciment CEM I' },
      { id: 'b', name_ar: 'رمل', name_fr: 'Sable' },
      { id: 'c', name_ar: 'رمل', name_fr: 'Sable lavé' },
    ]
    expect(matchMaterial('ciment  cem i', cat)?.id).toBe('a')
    expect(matchMaterial('إسمنت CEM I', cat)?.id).toBe('a')
    expect(matchMaterial('رمل', cat)).toBeNull()
    expect(matchMaterial('Sable lavé', cat)?.id).toBe('c')
    expect(matchMaterial('coude pvc', cat)).toBeNull()
  })
})

describe('شكون يبيع؟', () => {
  const lines = [
    { id: 'L1', materialIds: ['m1'], unit: 'SAC', quantity: 10 },
    { id: 'L2', materialIds: ['m2', 'm2a'], unit: 'U', quantity: 4 },
    { id: 'L3', materialIds: [], unit: null, quantity: 1 },
  ]
  const prices = [
    { supplierId: 'far', materialId: 'm1', unit: 'SAC', unitPrice: 10, transport: 0 },
    { supplierId: 'far', materialId: 'm2', unit: 'U', unitPrice: 1, transport: 0 },
    { supplierId: 'near', materialId: 'm1', unit: 'SAC', unitPrice: 15, transport: 5 },
    { supplierId: 'near', materialId: 'm2a', unit: 'U', unitPrice: 3, transport: 0 },
    { supplierId: 'near', materialId: 'm2a', unit: 'U', unitPrice: 2, transport: 0 },
    { supplierId: 'zone', materialId: 'm1', unit: 'T', unitPrice: 1, transport: 0 },
  ]
  const near = (id: string) => (id === 'near' ? 0 : id === 'zone' ? 1 : 2) as 0 | 1 | 2
  it('الأقرب الأوّلين، أرخص سوم عند كلّ شركة، والوحدة لازم كيف كيف', () => {
    const sellers = rankSellers(lines, prices, near)
    expect(sellers.map((s) => s.supplierId)).toEqual(['near', 'far'])
    expect(sellers[0]).toMatchObject({ near: 0, covered: 2, total: 163 })
    expect(sellers[0].lines.L2).toEqual({ unitPrice: 2, total: 8 })
    expect(sellers[1]).toMatchObject({ near: 2, covered: 2, total: 104 })
  })
  it('أرخص شركة على كلّ سطر وقدّاش من شركة عندها سوم؛ المكتوب باليد بلا سوم', () => {
    const per = cheapestPerLine(lines, rankSellers(lines, prices, near))
    expect(per.L1).toEqual({ supplierId: 'far', total: 100, unitPrice: 10, count: 2 })
    expect(per.L2).toEqual({ supplierId: 'far', total: 4, unitPrice: 1, count: 2 })
    expect(per.L3).toBeNull()
  })
})

describe('الربط في الشاشات', () => {
  it('فورم الشاف بالسطور، والملاحظة بدل الخانة الكبيرة', () => {
    const form = readFileSync('app/[locale]/admin/chantiers/[id]/besoin/page.tsx', 'utf8')
    expect(form).toContain('<NeedLinesEditor')
    expect(form).not.toContain('name="need"')
    expect(form).toContain('name="note"')
    const editor = readFileSync('components/NeedLinesEditor.tsx', 'utf8')
    for (const name of ['name="line_label"', 'name="line_qty"', 'name="line_unit"', 'list="need-catalogue"']) expect(editor).toContain(name)
    expect(editor).not.toMatch(/localStorage|document\.cookie/)
  })
  it('الخادم يقرا السطور ويكتبهم في site_need_lines', () => {
    const action = readFileSync('lib/actions/sites.ts', 'utf8')
    expect(action).toContain("parseNeedLines(read('line_label'), read('line_qty'), read('line_unit')")
    expect(action).toContain(".from('site_need_lines')")
  })
  it('«شكون يبيع؟» للمكتب برك، ورابط من قائمة الطلبات', () => {
    const page = readFileSync('app/[locale]/admin/chantiers/[id]/besoin/[need]/page.tsx', 'utf8')
    expect(page).toContain("const buyer = has('purchases.needs') || has('purchases.request')")
    expect(page).toContain('{sourcing && <NeedSourcing')
    expect(readFileSync('components/SiteDay.tsx', 'utf8')).toContain('#qui-vend`}')
  })
  it('الترحيل يزيد جدول برك', () => {
    const sql = readFileSync('supabase/migrations/20270426090000_site_need_lines.sql', 'utf8')
    expect(sql).toContain('create table if not exists site_need_lines')
    expect(sql).not.toMatch(/\bdrop table\b|\balter table site_needs\b/)
  })
})
