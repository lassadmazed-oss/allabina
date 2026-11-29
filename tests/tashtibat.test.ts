import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { type BordereauItem, type PickInput, bordereauRows, bordereauTotals, laborBaremePrice, baremePrice, pickRows } from '@/lib/bordereau'
import { getDict } from '@/lib/i18n'
import { metreFileKind, parsePastedMetre } from '@/lib/metres'
import { xlsxSheets } from '@/lib/xlsx-rows'
import { xlsxFromRows } from '@/lib/xlsx-write'

/**
 * صاحب المشروع، 29/11/2026: «التشطيبات يظهروا ديما في نفس البيج … وقت اللي نحل التشطيبات نلقى فيها شنو اختار، ولاكسي
 * باش انا نبدل الاسوام … كل سوم قابل للتعديل … اعطيني باج نهبطوا فيها الكونتيتي».
 */
const read = (p: string) => readFileSync(p, 'utf8')
const SQL = read('supabase/migrations/20270209090000_metre_choix.sql')
const ACTIONS = read('lib/actions/metres.ts')
const DATA = read('lib/bordereau-data.ts')
const TABLE = read('components/BordereauTable.tsx')
const IMPORT = read('app/[locale]/admin/metres/[id]/import/page.tsx')
const ROUTE = read('app/[locale]/admin/metres/[id]/modele/route.ts')
const slice = (src: string, from: string) => {
  const start = src.indexOf(from)
  const next = src.indexOf('\nexport async function ', start + 10)
  return src.slice(start, next < 0 ? undefined : next)
}

const item = (over: Partial<BordereauItem> = {}): BordereauItem => ({
  id: 'w1',
  code: '3.1',
  work_category_id: 'lot',
  unit: 'm2',
  name_ar: 'تركيب جليز',
  name_fr: 'Pose carrelage',
  excludes_ar: null,
  excludes_fr: null,
  labor_min: null,
  labor_max: null,
  labor_rate: 20,
  supply_min: null,
  supply_max: null,
  supply_rate: 30,
  supply_provisional: false,
  ...over,
})
const pick = (over: Partial<PickInput> = {}): PickInput => ({
  article_id: 'a1',
  ref: 'ART-1',
  name: 'جليز 60×60',
  company_name: 'شركة',
  category_code: 'carrelage',
  quantity_mode: 'area',
  price: 40,
  quantity: 100,
  ...over,
})

describe('التشطيبات في نفس الجدول', () => {
  it('القطعة: كمّية الحريف وسوم الكاتالوج بهامش الاختيارات، والمبلغ = الكمّية × السوم', () => {
    const [r] = pickRows([pick({ quantity_mode: 'count', quantity: 3, price: 250 })], new Map(), 10)
    expect(r.quantity).toBe(3)
    expect(r.sale_rate).toBe(275)
    expect(r.amount).toBe(825)
    expect(r.unit).toBe('u')
    expect(r.state).toBe('ready')
    expect(r.edited).toEqual({ quantity: false, sale_rate: false })
  })
  it('بالمتر المربّع ووحدها في صنفها: تاخو مساحة الميتري المقيسة', () => {
    const [r] = pickRows([pick()], new Map(), 0, new Map([['carrelage', 118.5]]))
    expect(r.quantity).toBe(118.5)
    expect(r.defaults.quantity).toBe(118.5)
    // زوز قطع في نفس الصنف: كلّ وحدة بكمّيتها
    const two = pickRows([pick(), pick({ article_id: 'a2', ref: 'ART-2', quantity: 20 })], new Map(), 0, new Map([['carrelage', 118.5]]))
    expect(two.map((x) => x.quantity)).toEqual([100, 20])
  })
  it('كلّ سوم يتبدّل: الكمّية والسوم للمشروع هذا، و0 = ما يلزمش', () => {
    const [r] = pickRows([pick()], new Map([['a1', { quantity: 80, sale_rate: 35.5 }]]), 10)
    expect(r.quantity).toBe(80)
    expect(r.sale_rate).toBe(35.5)
    expect(r.amount).toBe(2840)
    expect(r.edited).toEqual({ quantity: true, sale_rate: true })
    const [off] = pickRows([pick()], new Map([['a1', { quantity: 0, sale_rate: null }]]), 10)
    expect(off.state).toBe('not_needed')
    expect(off.amount).toBe(0)
  })
  it('المجموع فيه الأشغال والتشطيبات — نفس مجموع الديفي', () => {
    const rows = bordereauRows([item()], new Map([['w1', { quantity: 100, sale_rate: 25 }]]), 0)
    const picks = pickRows([pick()], new Map(), 0)
    const totals = bordereauTotals(rows, 19, picks)
    expect(totals.ht).toBe(2500 + 4000)
    expect(totals.counted).toBe(2)
    expect(totals.complete).toBe(true)
    expect(totals.ttc).toBe(7735)
  })
  it('البند اللي سلعتو في قطعة الحريف: البارام اليد برك (السلعة ما تتحسبش مرّتين)', () => {
    const w = item()
    expect(baremePrice(w, 10)).toBe(55)
    expect(laborBaremePrice(w, 10)).toBe(22)
    const [r] = bordereauRows([w], new Map(), 10, new Set(['w1']))
    expect(r.bareme).toBe(22)
  })
  it('الشاشة: سطر «التشطيبات» في نفس الجدول، والخانات تتبدّل', () => {
    expect(TABLE).toContain('id="bordereau-finishes"')
    expect(TABLE).toContain('name={`cq_${id}`}')
    expect(TABLE).toContain('name={`cp_${id}`}')
    expect(TABLE).toContain('<input type="hidden" name="pick" value={id} />')
    expect(TABLE).not.toContain('clientPicks')
    expect(DATA).toContain("inScope(partOf.get(w.work_category_id), scope) || pickCodes.has(w.code)")
  })
  it('الحفظ: الكمّية لمن عندو الميتري، السوم لمن عندو الأسوام؛ كيما اختارها الحريف = بلا تبديل', () => {
    const save = slice(ACTIONS, 'export async function saveBordereauAction(')
    expect(save).toContain('if (canQty && form.has(`cq_${id}`)) {')
    expect(save).toContain('if (canPrice && form.has(`cp_${id}`)) {')
    expect(save).toContain('quantity = q === null || q === row.defaults.quantity ? null : q')
    expect(save).toContain("onConflict: 'metre_id,article_id'")
  })
  it('«ابعث للمصادقة»: التشطيبات تدخل للديفي بأسوام الجدول (سوم البيع، والكاتالوج كلفة)', () => {
    const send = slice(ACTIONS, 'export async function sendBordereauAction(')
    expect(send).toContain('{ picks: data.picks, rules: data.rules }')
    const make = ACTIONS.slice(ACTIONS.indexOf('async function createDevisFromMetre('))
    expect(make).toContain('supply_rate: p.pick.price,')
    expect(make).toContain('sale_rate: p.sale_rate,')
    expect(make).toContain(".filter((p) => p.state === 'ready')")
  })
  it('القاعدة: جدول metre_choices للمشروع، يتجمّد مع الميتري', () => {
    expect(SQL).toContain('create table if not exists metre_choices')
    expect(SQL).toContain('unique (metre_id, article_id)')
    expect(SQL).toContain('for each row execute function metre_lines_guard()')
  })
})

describe('صفحة تهبيط الكمّيات', () => {
  it('Excel: الملفّ اللي ينزل يرجع يتقرا، والكود يقعد نصّ (1.1 موش تاريخ)', () => {
    const file = xlsxFromRows(
      [
        ['الكود', 'البند', 'الوحدة', 'الكمّية'],
        ['1.1', 'تخطيط الأرض & تقشير <التربة>', 'م²', 168],
        ['1.14', 'تحميل الأتربة', 'جملة', null],
        ['0.1', 'تركيز الحظيرة', 'جملة', 1],
      ],
      { sheet: 'بوردرُو الأشغال', rtl: true, widths: [10, 60, 10, 14] }
    )
    const [rows] = xlsxSheets(file)
    expect(rows[1]).toEqual(['1.1', 'تخطيط الأرض & تقشير <التربة>', 'م²', '168'])
    expect(rows[2]).toEqual(['1.14', 'تحميل الأتربة', 'جملة', ''])
    const parsed = parsePastedMetre(rows.map((r) => r.join('\t')).join('\n'))
    expect(parsed.lines.map((l) => [l.code, l.quantity])).toEqual([
      ['1.1', 168],
      ['0.1', 1],
    ])
    expect(parsed.skipped.map((x) => x.code)).toEqual(['1.14'])
  })
  it('نوع الملفّ: xlsx ولّا csv برك', () => {
    expect(metreFileKind('Metre.XLSX')).toBe('xlsx')
    expect(metreFileKind('metre.csv')).toBe('csv')
    expect(metreFileKind('metre.xls')).toBeNull()
    expect(metreFileKind('metre.pdf')).toBeNull()
  })
  it('ملفّ موش zip: غلطة مفهومة، موش انهيار', () => {
    expect(() => xlsxSheets(Buffer.from('not a zip'))).toThrow(/xlsx/)
  })
  it('العملية: لمن عندو الميتري، الحجم محدود، والورقة اللي فيها أكثر بنود', () => {
    const up = slice(ACTIONS, 'export async function uploadMetreAction(')
    expect(up).toContain("requireStaff(locale, 'estimates.metre')")
    expect(up).toContain("if (file.size > METRE_FILE_MAX) redirect(withFlash(screen, 'err', 'metre_file_big'))")
    expect(up).toContain('parsed = bestSheet(sheets)')
    expect(up).toContain("if (metre.status !== 'draft') redirect(withFlash(page, 'err', 'metre_frozen'))")
  })
  it('الشاشة: «نزّل الجدول» ثمّ «هبّط»؛ والرابط لمن عندو الميتري', () => {
    expect(IMPORT).toContain('id="import-template"')
    expect(IMPORT).toContain('id="import-file"')
    expect(IMPORT).toContain('action={uploadMetreAction}')
    expect(ROUTE).toContain("await requireStaff(locale, 'estimates.metre')")
    expect(ROUTE).toContain("'Cache-Control': 'private, no-store'")
  })
  it('النصوص بالعربي والفرنسي', () => {
    const ar = getDict('ar')
    const fr = getDict('fr')
    expect(ar.metres.table.finishes).toBe('التشطيبات')
    expect(ar.metres.table.uploadTitle).toBe('هبّط ملفّ الكمّيات')
    expect(fr.metres.table.downloadTemplate).toContain('Excel')
    for (const k of ['metre_file_missing', 'metre_file_big', 'metre_file_type', 'metre_file_bad', 'metre_file_empty'] as const) {
      expect((ar.err as Record<string, string>)[k]).toBeTruthy()
      expect((fr.err as Record<string, string>)[k]).toBeTruthy()
    }
  })
})
