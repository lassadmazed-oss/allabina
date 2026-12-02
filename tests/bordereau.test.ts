import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { itemSaleTotals, versionTotals } from '@/lib/calc'
import { type BordereauItem, type BordereauLine, SCOPE_CHOICES, baremePrice, bordereauRows, bordereauTotals, firstMissing, scopeChoiceOf, stateOf } from '@/lib/bordereau'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * «حضّر الديفي» في جدول واحد (صاحب المشروع، 28/11/2026، مع الماكيت):
 *   1. نفس الجدول، كلّ واحد في اختصاصو؛ سوم البيع HT للمشروع هذا وحدو، وما يتزادش فوقو هامش.
 *   2. الشطر يحدّد البنود؛ بلا شطر يتطلب الاختيار؛ كلّ بند يقعد بحالتو؛ المجموع «جزئي» والـTTC فارغ حتّى يكمل.
 *   3. زرّ واحد حسب الحالة: «كمّل الناقص» ولّا «ابعث للمصادقة»؛ نسخة الحريف بنفس المجاميع.
 * (والبوردرو الأوّل متاع نفس النهار: الجدول، «ما يشملش»، البندين الجداد.)
 */

const read = (p: string) => readFileSync(p, 'utf8')
const SQL = read('supabase/migrations/20270207090000_devis_tableau.sql')
const SQL_BORDEREAU = read('supabase/migrations/20270205090000_bordereau.sql')
const PAGE = read('app/[locale]/admin/metres/[id]/page.tsx')
const TABLE = read('components/BordereauTable.tsx')
const ACTIONS = read('lib/actions/metres.ts')
const DOC = read('components/EstimateDocument.tsx')
const CHOICES = read('lib/choice-devis-apply.ts')
const slice = (src: string, from: string, to = '\n}\n') => src.slice(src.indexOf(from), src.indexOf(to, src.indexOf(from)) + to.length)

const item = (over: Partial<BordereauItem>): BordereauItem => ({
  id: over.code ?? 'x',
  code: 'x',
  work_category_id: 'lot',
  unit: 'm3',
  name_ar: 'بند',
  name_fr: 'Ouvrage',
  excludes_ar: null,
  excludes_fr: null,
  labor_min: null,
  labor_max: null,
  labor_rate: null,
  supply_min: null,
  supply_max: null,
  supply_rate: null,
  supply_provisional: false,
  ...over,
})
const lines = (entries: [string, BordereauLine][]) => new Map(entries)

describe('سوم البيع للسطر: بلا هامش فوقو، والكلفة تقعد للإدارة', () => {
  const base = { work_category_id: 'lot', labor_quantity: 12, equipment_quantity: null, equipment_rate: null, transport_cost: 0, materials: [] }
  it('السطر بسوم بيع = الكمّية × السوم، مهما كان الهامش', () => {
    expect(itemSaleTotals({ ...base, labor_rate: 150, supply_rate: 470, sale_rate: 320 }, { margin_rate: 50 }).total).toBe(3840)
    expect(itemSaleTotals({ ...base, labor_rate: 150, supply_rate: 470 }, { margin_rate: 50 }).total).toBe(11_160)
  })
  it('الهامش = البيع − الكلفة، والمجموع = سوم البيع (نفس estimate_version_margin)', () => {
    const v = versionTotals([{ ...base, labor_rate: 100, supply_rate: 150, sale_rate: 320 }], { tax_mode: 'HT', vat_rate: 19, indirect_rate: 0, reserve_rate: 0, margin_rate: 50 })
    expect(v.subtotal).toBe(3000)
    expect(v.margin).toBe(840)
    expect(v.ht).toBe(3840)
    expect(v.ttc).toBe(4569.6)
  })
  it('القاعدة: نفس الحساب في الهامش، الإصدار الجديد ينسخ السوم، والكمّية تنجم تكون فارغة', () => {
    expect(SQL).toContain('case when i.sale_rate is not null then')
    expect(SQL).toContain('round(coalesce(i.labor_quantity, 0) * i.sale_rate, 3)')
    expect(SQL).toContain('r.priced_at, r.sale_rate')
    expect(SQL).toContain('alter table metre_lines alter column quantity drop not null')
    expect(SQL).toContain('alter table metre_lines add column if not exists sale_rate')
    expect(SQL).toContain('alter table estimate_items add column if not exists sale_rate')
  })
  it('قطعة الحريف على سطر بسوم بيع: السوم يتنحّى (السلعة ما تتحسبش مرّتين)', () => {
    expect(CHOICES).toContain("supply_price_status: 'none', sale_rate: null")
  })
  it('ورقة الديفي تكتب سوم البيع كيما هو', () => {
    expect(DOC).toContain('item.sale_rate !== null && item.sale_rate !== undefined')
  })
  it('نسخة الحريف: سطر بسوم بيع ما يورّيش تفصيل الكلفة (السلعة، المعدّات، النقل)', () => {
    expect(DOC).toContain('{!sold && item.labor_quantity !== null && item.supply_rate !== null && (')
    expect(DOC).toContain('{!sold && item.equipment_quantity !== null && (')
    expect(DOC).toContain('{!sold && item.transport_cost > 0 && (')
    expect(DOC).toContain('unitCells(sold ? (item.sale_rate as number) : sellRate(item.labor_rate))')
  })
})

describe('الحالات والمجموع', () => {
  const go3 = item({ id: 'g3', code: 'GO-03', labor_rate: 25, supply_rate: 0 })
  const go7 = item({ id: 'g7', code: 'GO-07', labor_rate: 150, supply_rate: 470 })
  const go8 = item({ id: 'g8', code: 'GO-08' })
  const go15 = item({ id: 'g15', code: 'GO-15' })
  const go17 = item({ id: 'g17', code: 'GO-17' })
  const all = [go3, go7, go8, go15, go17]

  it('كمّية فارغة ← «كمّية ناقصة»؛ 0 ← «ما يلزمش»؛ بلا سوم ← «سوم ناقص»؛ الزوز ← «جاهز»', () => {
    expect(stateOf(undefined)).toBe('qty_missing')
    expect(stateOf({ quantity: null, sale_rate: 50 })).toBe('qty_missing')
    expect(stateOf({ quantity: 0, sale_rate: null })).toBe('not_needed')
    expect(stateOf({ quantity: 850, sale_rate: null })).toBe('price_missing')
    expect(stateOf({ quantity: 12, sale_rate: 320 })).toBe('ready')
  })

  it('مثال الماكيت: 3 من 5 جاهزين، المجموع الجزئي 21 820، والأداء والـTTC فارغين', () => {
    const rows = bordereauRows(
      all,
      lines([
        ['g3', { quantity: 42, sale_rate: 40 }],
        ['g7', { quantity: 12, sale_rate: 320 }],
        ['g8', { quantity: 850, sale_rate: null }],
        ['g15', { quantity: null, sale_rate: 50 }],
        ['g17', { quantity: 100, sale_rate: 163 }],
      ]),
      15
    )
    const t = bordereauTotals(rows, 19)
    expect(t.ht).toBe(21_820)
    expect(t.ready).toBe(3)
    expect(t.counted).toBe(5)
    expect(t.qtyMissing).toBe(1)
    expect(t.priceMissing).toBe(1)
    expect(t.complete).toBe(false)
    expect(t.vat).toBeNull()
    expect(t.ttc).toBeNull()
    expect(firstMissing(rows)?.item.code).toBe('GO-08')
  })

  it('كي يكمل: الأداء والـTTC يتحسبو؛ «ما يلزمش» ما يمنعش', () => {
    const rows = bordereauRows(all, lines([['g3', { quantity: 42, sale_rate: 40 }], ['g7', { quantity: 12, sale_rate: 320 }], ['g8', { quantity: 0, sale_rate: null }], ['g15', { quantity: 0, sale_rate: null }], ['g17', { quantity: 0, sale_rate: null }]]), 15)
    const t = bordereauTotals(rows, 19)
    expect(t.complete).toBe(true)
    expect(t.ht).toBe(5520)
    expect(t.vat).toBe(1048.8)
    expect(t.ttc).toBe(6568.8)
    expect(firstMissing(rows)).toBeUndefined()
  })

  it('سوم البارام = (اليد + السلعة) × (1 + الهامش)؛ بند بلا سوم ← null', () => {
    expect(baremePrice(go7, 15)).toBe(713)
    expect(baremePrice(go8, 15)).toBeNull()
  })

  it('الشطر: الاختيارات ترجع لنفس الأشطر، وتركيبة أخرى ولّا فارغ ← null', () => {
    for (const [c, parts] of Object.entries(SCOPE_CHOICES)) expect(scopeChoiceOf([...parts])).toBe(c)
    expect(scopeChoiceOf(['second_oeuvre', 'gros_oeuvre'])).toBe('semi_fini')
    expect(scopeChoiceOf(null)).toBeNull()
    expect(scopeChoiceOf(['finitions'])).toBeNull()
  })
})

describe('العمليات', () => {
  it('«احفظ مسوّدة»: الكمّية لمن عندو الميتري، السوم لمن عندو أسوام الديفي؛ السوم في سطر الميتري (المشروع هذا وحدو)', () => {
    const save = slice(ACTIONS, 'export async function saveBordereauAction(')
    expect(save).toContain("const canQty = actor.permissions.has('estimates.metre')")
    expect(save).toContain("const canPrice = actor.permissions.has('estimates.prices')")
    expect(save).toContain('if (canQty && form.has(`q_${id}`)) {')
    expect(save).toContain('if (canPrice && form.has(`p_${id}`)) {')
    expect(save).not.toContain("from('work_items').update")
  })
  it('«جيب الأسوام من البارام»: السطور بلا سوم برك، بالهامش متاع الإدارة', () => {
    const fill = slice(ACTIONS, 'export async function fillBaremeAction(')
    expect(fill).toContain("requireStaff(locale, 'estimates.prices')")
    // نفس الحساب في lib/devis-taqdiri.ts (الزرّ والديفي التقديري، 29/11/2026)
    expect(fill).toContain('const filled = await fillBaremePrices(metre, locale)')
    const helper = readFileSync('lib/devis-taqdiri.ts', 'utf8')
    expect(helper).toContain('if (line && (line.sale_rate !== null || line.quantity === 0)) continue')
    expect(helper).toContain('baremePrice(w, data.margin_rate)')
    // التشطيبات (29/11/2026): بند سلعتو في قطعة الحريف ← اليد برك
    expect(helper).toContain('data.laborOnly.has(w.id) ? laborBaremePrice(w, data.margin_rate)')
  })
  it('«ابعث للمصادقة»: الجدول كامل والشطر محدّد، الكمّيات تتجمّد، الديفي بنفس الأسوام، ومنو للإدارة', () => {
    expect(slice(ACTIONS, 'export async function sendBordereauAction(')).toContain("requireStaff(locale, 'estimates.prepare')")
    // «صادق على الديفي» (V3، 02/12/2026): نفس الطريق، لمن يحضّر ويصادق زوز، ثمّ «صادق» بنفس الدالّة والسجلّ
    const approve = slice(ACTIONS, 'export async function approveBordereauAction(')
    expect(approve).toContain("requireStaff(locale, 'estimates.validate')")
    expect(approve).toContain("if (!actor.permissions.has('estimates.prepare')) redirect(`/${locale}/interdit`)")
    const send = slice(ACTIONS, 'async function sendBordereau(form')
    expect(send).toContain("p_to: 'validated'")
    expect(send).toContain("await audit(actor, 'estimate.validate'")
    expect(send).toContain("if (!totals.complete) redirect(back('err', 'bordereau_incomplete'))")
    expect(send).toContain("if (!data.scope) redirect(back('err', 'scope_required'))")
    expect(send.indexOf("status: 'validated'")).toBeLessThan(send.indexOf('createDevisFromMetre('))
    expect(send).toContain("p_to: 'pending_validation'")
    const make = slice(ACTIONS, 'async function createDevisFromMetre(')
    expect(make).toContain("const sale = l.sale_rate !== null ? { sale_rate: l.sale_rate, labor_price_status: 'confirmed' as const, supply_price_status: 'confirmed' as const } : {}")
  })
  it('الشطر يتبدّل من الشاشة', () => {
    const scope = slice(ACTIONS, 'export async function setBordereauScopeAction(')
    expect(scope).toContain("requireStaff(locale, 'estimates.metre')")
    expect(scope).toContain('work_scope: [...SCOPE_CHOICES[choice]]')
  })
})

describe('الشاشة كيما الماكيت', () => {
  it('«حضّر الديفي»، الشطر فوق، والجدول يتطلب الشطر', () => {
    expect(PAGE).toContain('{b.heading}')
    expect(PAGE).toContain('scope={choice}')
    expect(TABLE).toContain('{b.scopeAsk}')
    expect(TABLE).toContain('{b.fillBareme}')
    expect(TABLE).toContain('{b.importQty}')
  })
  it('الأعمدة، الخانات الناقصة صفرة، والحالة', () => {
    for (const k of ['item', 'unit', 'quantity', 'unitPrice', 'amount', 'state'] as const) expect(TABLE).toContain(`{b.${k}}`)
    expect(TABLE).toContain("r.state === 'qty_missing' ? missingCls : ''")
    expect(TABLE).toContain("r.sale_rate === null ? missingCls : ''")
  })
  it('المجموع «جزئي» حتّى يكمل، والأداء والـTTC «—»؛ زرّ واحد حسب الحالة', () => {
    expect(TABLE).toContain('{totals.complete ? b.total : b.subtotal}')
    expect(TABLE).toContain("totals.ttc !== null ? amount(totals.ttc) : '—'")
    expect(TABLE).toContain("totals.vat !== null ? amount(totals.vat) : '—'")
    expect(TABLE).toContain('{draft && !totals.complete && missing && (')
    // «صادق على الديفي» لمن يصادق، «ابعث للمصادقة» للباقي (V3، 02/12/2026): زرّ واحد دايما
    expect(TABLE).toContain('{draft && totals.complete && canSend && canValidate && (')
    expect(TABLE).toContain('{draft && totals.complete && canSend && !canValidate && (')
    expect(TABLE).toContain('action={approveBordereauAction}')
    expect(TABLE).toContain('{b.complete} ‹')
    expect(TABLE).toContain('{b.send}')
  })
  it('النصوص بالعربي والفرنسي', () => {
    expect(ar.metres.table.heading).toBe('حضّر الديفي')
    expect(ar.metres.table.states.qty_missing).toBe('كمّية ناقصة')
    expect(ar.metres.table.states.price_missing).toBe('سوم ناقص')
    expect(ar.metres.table.complete).toBe('كمّل الناقص')
    expect(ar.metres.table.send).toBe('ابعث للمصادقة')
    for (const d of [ar, fr]) for (const v of Object.values(d.metres.table)) if (typeof v === 'string') expect(v.length).toBeGreaterThan(0)
  })
})

describe('البوردرو الأوّل (نفس النهار): «ما يشملش» والبندين الجداد', () => {
  it('«ما يشملش» تحت السطر في ورقة الديفي، بلا كود بند', () => {
    expect(DOC).toContain('{t.metres.table.excludes} {excludes[item.work_item_id]}')
    expect(SQL_BORDEREAU).not.toMatch(/البند \d|poste \d/)
  })
  it('البندين الجداد بلا سوم', () => {
    expect(SQL_BORDEREAU).toMatch(/'0\.1', c\.id, 'تركيز الحظيرة/)
    expect(SQL_BORDEREAU).not.toMatch(/labor_rate|supply_rate/)
  })
})

describe('كيما الماكيت بالضبط (29/11/2026: «نحب الديزاين هذايا كل شيء هكا مع بعضه»)', () => {
  const IMPORT = read('app/[locale]/admin/metres/[id]/import/page.tsx')
  it('المسار فوق، المشروع («دار فردية • 100 م² • صفاقس» والمرجع)، الحالة والنسخة', () => {
    for (const k of ['crumbProjects', 'crumbProject', 'crumbDevis', 'version'] as const) expect(PAGE).toContain(`{b.${k}}`)
    expect(PAGE).toContain('id="metre-project"')
    expect(PAGE).toContain("project.project_type_code")
    expect(PAGE).toContain('project.built_area_m2')
    expect(PAGE).toContain('project.governorate_code')
    expect(PAGE).toContain('{ltr(project.ref)}')
  })
  it('الصفحة ما فيهاش البلان ولا البانر ولا اللصق: «استورد الكمّيات» شاشة وحدها', () => {
    expect(PAGE).not.toContain('m.draftBanner')
    expect(PAGE).not.toContain('importMetreAction')
    expect(PAGE).not.toContain('saveMetreAction')
    expect(TABLE).toContain('href={`/${locale}/admin/metres/${metreId}/import`}')
    expect(IMPORT).toContain('importMetreAction')
    expect(IMPORT).toContain('saveMetreAction')
    expect(IMPORT).toContain("redirect(withFlash(table, 'err', 'metre_frozen'))")
    expect(ACTIONS).toContain("redirect(withFlash(`${page}/import`, 'err', 'metre_paste_empty'))")
  })
  it('كارت وحدة: الشطر يتبدّل بالقائمة وحدها، والجدول بلا عناوين لوطات', () => {
    expect(TABLE).toContain('<SubmitOnChange')
    expect(TABLE).not.toContain('lots.map(')
    expect(TABLE).toContain('{rows.map((r) => {')
  })
  it('شريط المجاميع في سطر، والمبالغ بالحروف تحتو', () => {
    expect(TABLE).toContain('id="bordereau-totals"')
    expect(TABLE).toContain('id="bordereau-words"')
    expect(TABLE).toContain('<AmountWords amount={totals.ht} locale={locale} label />')
  })
  it('«ناقص: كمّية في بند وسوم في بند»', () => {
    expect(ar.metres.table.countOne).toBe('بند')
    expect(ar.metres.table.countTwo).toBe('بندين')
    expect(TABLE).toContain("n === 2 && locale === 'ar'")
  })
})
