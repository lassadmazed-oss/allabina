import { parseDecimal } from '@/lib/format'
import { offerTotal } from '@/lib/tache'

/**
 * طلب السلعة سطور (11/12/2026، صاحب المشروع: «الشاف ينجم يختار السلعة من قائمة فيها برشا، وإذا حاجة موش موجودة في
 * القائمة يكتبها بيدو … الديفي نطلبوه من برشا شركات … تظهر لنا أقرب شركة للشانتي»). الحساب هنا بلا قاعدة: قراية
 * السطور من الفورم، نصّ الطلب، والشركات اللي تبيع مرتّبة (الأقرب، ثمّ اللي عندها أكثر سطور، ثمّ الأرخص).
 */

export const MAX_NEED_LINES = 40

export type ParsedNeedLine = { label: string; quantity: number; unit: string | null }
export type NeedLinesError = 'need_required' | 'line_label' | 'line_qty' | 'line_unit' | 'lines_many'

/**
 * السطور كيما جاو من الفورم (نفس الترتيب في الثلاثة): سطر فارغ يتنحّى؛ سطر فيه كمّية بلا سلعة، ولّا سلعة بلا كمّية
 * صحيحة ← غلطة. الوحدة لازم من القائمة (ولّا فارغة).
 */
export function parseNeedLines(labels: readonly string[], qtys: readonly string[], units: readonly string[], unitCodes: ReadonlySet<string>): { lines: ParsedNeedLine[] } | { error: NeedLinesError } {
  const lines: ParsedNeedLine[] = []
  const count = Math.max(labels.length, qtys.length)
  for (let i = 0; i < count; i++) {
    const label = (labels[i] ?? '').replace(/\s+/g, ' ').trim()
    const qtyText = (qtys[i] ?? '').trim()
    const unit = (units[i] ?? '').trim()
    if (!label && !qtyText) continue
    if (!label) return { error: 'line_label' }
    const quantity = parseDecimal(qtyText)
    if (quantity === null || !(quantity > 0) || quantity > 9999999) return { error: 'line_qty' }
    if (unit && !unitCodes.has(unit)) return { error: 'line_unit' }
    lines.push({ label: label.slice(0, 200), quantity: Math.round(quantity * 1000) / 1000, unit: unit || null })
  }
  if (lines.length === 0) return { error: 'need_required' }
  if (lines.length > MAX_NEED_LINES) return { error: 'lines_many' }
  return { lines }
}

/** الكمّية كيما تتكتب في نصّ الطلب: «8»، «2,5» */
const qtyText = (n: number): string => String(n).replace('.', ',')

/**
 * نصّ الطلب (site_needs.need) من السطور: «كوع PVC 125/45 — 8 قطعة»، سطر تحت سطر، والملاحظة في الآخر. اسم السلعة
 * معزول باتّجاهو (FSI … PDI) والكمّية يسار-يمين (LRI … PDI): «coude pvc d 125/45 — 8 قطعة» في سطر عربي ما ينقلبش
 * (قبل كانت الـ8 تطيح بعيد على «قطعة»).
 */
const FSI = '\u2068'
const LRI = '\u2066'
const PDI = '\u2069'
export function needSummary(lines: readonly ParsedNeedLine[], unitName: (code: string) => string, note: string): string {
  const body = lines.map((l) => `${FSI}${l.label}${PDI} — ${LRI}${qtyText(l.quantity)}${PDI}${l.unit ? ` ${unitName(l.unit)}` : ''}`).join('\n')
  const extra = note.replace(/\s+$/g, '').trim()
  return (extra ? `${body}\n${extra}` : body).slice(0, 1000)
}

/** السلعة اللي كتبها الشاف تطابق مادّة من القائمة؟ نفس الاسم بالعربي ولّا بالفرنسي (بلا فرق الحروف الكبار والفراغات) */
const key = (s: string): string => s.replace(/\s+/g, ' ').trim().toLocaleLowerCase('fr')
export function matchMaterial<T extends { id: string; name_ar: string; name_fr: string }>(label: string, catalogue: readonly T[]): T | null {
  const k = key(label)
  if (!k) return null
  const hits = catalogue.filter((m) => key(m.name_ar) === k || key(m.name_fr) === k)
  return hits.length === 1 ? hits[0] : null
}

// ───────────────────────────────────────────────── شكون يبيع؟

/** 0 = في نفس الولاية (المقرّ ولّا فرع)، 1 = تخدم الجهة، 2 = بعيدة */
export type Nearness = 0 | 1 | 2

export type SourcingLine = { id: string; materialIds: readonly string[]; unit: string | null; quantity: number }
export type SupplierPrice = { supplierId: string; materialId: string; unit: string; unitPrice: number; transport: number }
export type SellerLine = { unitPrice: number; total: number }
export type Seller = { supplierId: string; near: Nearness; covered: number; total: number; lines: Record<string, SellerLine> }

/**
 * لكلّ شركة: أرخص سوم عندها على كلّ سطر (نفس الوحدة؛ سطر بلا وحدة يقبل أيّ وحدة)، قدّاش من سطر عندها، والمجموع.
 * الترتيب: الأقرب، ثمّ اللي عندها أكثر سطور، ثمّ الأرخص.
 */
export function rankSellers(lines: readonly SourcingLine[], prices: readonly SupplierPrice[], nearOf: (supplierId: string) => Nearness): Seller[] {
  const bySupplier = new Map<string, Seller>()
  for (const line of lines) {
    const ids = new Set(line.materialIds)
    for (const p of prices) {
      if (!ids.has(p.materialId) || !(p.unitPrice > 0)) continue
      if (line.unit && p.unit !== line.unit) continue
      const total = offerTotal({ unitPrice: p.unitPrice, transport: p.transport }, line.quantity)
      const seller = bySupplier.get(p.supplierId) ?? { supplierId: p.supplierId, near: nearOf(p.supplierId), covered: 0, total: 0, lines: {} }
      const had = seller.lines[line.id]
      if (!had || total < had.total) seller.lines[line.id] = { unitPrice: p.unitPrice, total }
      bySupplier.set(p.supplierId, seller)
    }
  }
  const sellers = [...bySupplier.values()].map((s) => {
    const got = Object.values(s.lines)
    return { ...s, covered: got.length, total: Math.round(got.reduce((sum, l) => sum + l.total * 1000, 0)) / 1000 }
  })
  return sellers.sort((a, b) => a.near - b.near || b.covered - a.covered || a.total - b.total)
}

/** أرخص شركة على كلّ سطر، وقدّاش من شركة عندها سوم عليه */
export function cheapestPerLine(lines: readonly SourcingLine[], sellers: readonly Seller[]): Record<string, { supplierId: string; total: number; unitPrice: number; count: number } | null> {
  const out: Record<string, { supplierId: string; total: number; unitPrice: number; count: number } | null> = {}
  for (const line of lines) {
    let best: { supplierId: string; total: number; unitPrice: number; count: number } | null = null
    let count = 0
    for (const s of sellers) {
      const got = s.lines[line.id]
      if (!got) continue
      count++
      if (!best || got.total < best.total) best = { supplierId: s.supplierId, total: got.total, unitPrice: got.unitPrice, count: 0 }
    }
    out[line.id] = best ? { ...best, count } : null
  }
  return out
}

// ───────────────────────────────────────────────── اطلب ديفي (القطعة 2)

/** قدّاش من شركة مختارة من الأوّل، والحدّ في طلب ديفي واحد (Saif: «اي ابنيها بالاقتراحات هذي»: 3، حتّى 10) */
export const QUOTE_PRESELECT = 3
export const QUOTE_MAX_SUPPLIERS = 10

/**
 * الشركات المختارة من الأوّل: الأقرب اللي عندها أسوام على سلعة الطلب (بترتيب «شكون يبيع؟»)، وكان ما يكمّلوش،
 * الأقرب من الباقي. `companies` مرتّبة بالقرب.
 */
export function preselectSuppliers(sellers: readonly { supplierId: string }[], companies: readonly { id: string }[], n: number = QUOTE_PRESELECT): string[] {
  const out: string[] = []
  for (const s of sellers) {
    if (out.length >= n) break
    if (!out.includes(s.supplierId)) out.push(s.supplierId)
  }
  for (const c of companies) {
    if (out.length >= n) break
    if (!out.includes(c.id)) out.push(c.id)
  }
  return out
}

/** الشركات اللي جات من الفورم: معرّفات صحيحة، بلا تكرار. الحدّ يتثبّت في الأكشن */
export function pickedSuppliers(values: readonly string[], isId: (v: string) => boolean): string[] {
  return [...new Set(values.map((v) => v.trim()).filter(isId))]
}

/**
 * سطر المطلب كيما يتقرا: سلعة من الكاتالوج، ولّا الاسم اللي كتبو الشيف. الصفحات القديمة تستنّى `materials`
 * {ref, name_ar, name_fr}؛ السطر المكتوب باليد ياخذ اسمو في الزوز لغات وref فارغ.
 */
export type NamedMaterial = { ref: string; name_ar: string; name_fr: string }
export function lineMaterial(materials: { ref?: string; name_ar: string; name_fr: string } | null | undefined, label: string | null | undefined): NamedMaterial {
  if (materials) return { ...materials, ref: materials.ref ?? '' }
  const name = (label ?? '').trim() || '—'
  return { ref: '', name_ar: name, name_fr: name }
}
