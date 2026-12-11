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

// ───────────────────────────────────────────────── اختار الشركة، وكيفاش نخلّصوها (القطعة 3أ)

/** كيفاش تتخلّص الطلبية (11/12/2026، «نعطيوها فلوس … ولا نخلصوهم بالفيرمون ولا بالشيك ولا بالكمبيال») */
export const PAYMENT_WAYS = ['ahda', 'virement', 'cheque', 'traite'] as const
export type PaymentWay = (typeof PAYMENT_WAYS)[number]
export const isPaymentWay = (v: unknown): v is PaymentWay => typeof v === 'string' && (PAYMENT_WAYS as readonly string[]).includes(v)

/** كيفاش تجي السلعة: الشيف يمشي ياخوها (الأصل) ولّا الشركة توصّل */
export const COLLECT_MODES = ['pickup', 'delivery'] as const
export type CollectMode = (typeof COLLECT_MODES)[number]
export const isCollectMode = (v: unknown): v is CollectMode => typeof v === 'string' && (COLLECT_MODES as readonly string[]).includes(v)

/** طريقة الدفع في شاشة الخلاص اللي موجودة: العهدة فلوس كاش في يد الشيف */
export const wayMethod = (way: string | null | undefined): 'virement' | 'cheque' | 'especes' | 'traite' =>
  way === 'ahda' ? 'especes' : way === 'cheque' || way === 'traite' ? way : 'virement'

const millimes = (v: number): number => Math.round(v * 1000)

/** عرض شركة على طلب الديفي، مقارن بسطور المطلب: المجموع (بالأداء) على السطور اللي سعّرتها، وقدّاش ناقص */
export type QuoteCompared = { supplierId: string; total: number; covered: number; missing: string[]; deliveryDays: number | null }

/**
 * المقارنة (القطعة 3أ): اللي تغطّي سطور أكثر الأوّلين، ثمّ الأرخص، ثمّ الأسرع. السطر بلا سوم (ولّا بسوم 0) ما
 * يتحسبش. `missing` = معرّفات سطور المطلب اللي الشركة ما عطاتش فيها سوم.
 */
export function compareQuotes(
  items: readonly { id: string; quantity: number }[],
  quotes: readonly { supplierId: string; deliveryDays: number | null; prices: ReadonlyMap<string, number> }[],
): QuoteCompared[] {
  return quotes
    .map((q) => {
      let total = 0
      let covered = 0
      const missing: string[] = []
      for (const i of items) {
        const price = q.prices.get(i.id)
        if (price && price > 0) {
          total += millimes(price * i.quantity)
          covered += 1
        } else missing.push(i.id)
      }
      return { supplierId: q.supplierId, total: total / 1000, covered, missing, deliveryDays: q.deliveryDays }
    })
    .sort((a, b) => b.covered - a.covered || a.total - b.total || (a.deliveryDays ?? 999) - (b.deliveryDays ?? 999))
}

/** قدّاش ناقص في عهدة الشيف باش يخلّص الطلبية (0 كان تكفّي) */
export const floatShortfall = (left: number, amount: number): number => Math.max(0, millimes(amount) - millimes(left)) / 1000

// ───────────────────────────────────────────────── «أخذت السلعة وخلّصت من عهدتي» (الشراءات 3ب-1، 11/12/2026)

/** أكبر مبلغ يتكتب (كيما الخلاص في المصاريف) */
export const PICKUP_MAX = 1_000_000_000

/**
 * المبلغ اللي خلّصو الشيف من عهدتو: أكثر من صفر، والملّيم آخر حدّ، وما يفوتش اللي قاعد في عهدتو (Saif: «نمنعوه،
 * ويبانلو اطلب عهدة»). null = مقبول.
 */
export function pickupAmountError(amount: number | null, left: number): 'amount_invalid' | 'float_short' | null {
  if (amount === null || !Number.isFinite(amount) || amount <= 0 || amount > PICKUP_MAX) return 'amount_invalid'
  if (Math.abs(amount * 1000 - Math.round(amount * 1000)) > 1e-6) return 'amount_invalid'
  if (Math.round(amount * 1000) > Math.round(left * 1000)) return 'float_short'
  return null
}

// ───────────────────────────────────────────────── «عمّر السوم اللي عطاتهولنا الشركة» (الشراءات 3ب-2، 11/12/2026)

/** أكبر سوم وحدة يتكتب (كيما عرض الشركة في فضاءها) */
export const OFFICE_PRICE_MAX = 10_000_000

export type OfficeLine = { item: string; price: number }

/**
 * أسوام السطور اللي عمّرها المكتب في بلاصة الشركة: خانة `price_<سطر>` فارغة = ما عطاتش فيه سوم؛ السوم بالأداء أكثر
 * من صفر، والملّيم آخر حدّ؛ سطر موش من طلب الديفي يتنحّى. لازم سطر واحد على الأقلّ.
 */
export function officeQuoteLines(entries: Iterable<[string, unknown]>, items: ReadonlySet<string>): { lines: OfficeLine[]; error: 'amount_invalid' | 'quote_empty' | null } {
  const lines: OfficeLine[] = []
  for (const [key, value] of entries) {
    if (!key.startsWith('price_') || typeof value !== 'string' || !value.trim()) continue
    const item = key.slice(6)
    if (!items.has(item) || lines.some((l) => l.item === item)) continue
    const price = parseDecimal(value)
    if (price === null || !Number.isFinite(price) || price <= 0 || price > OFFICE_PRICE_MAX) return { lines: [], error: 'amount_invalid' }
    if (Math.abs(price * 1000 - Math.round(price * 1000)) > 1e-6) return { lines: [], error: 'amount_invalid' }
    lines.push({ item, price })
  }
  return lines.length === 0 ? { lines: [], error: 'quote_empty' } : { lines, error: null }
}

/** السوم عمّرو المكتب (موش الشركة من فضاءها): اللي سجّلو موش حساب الشركة (حساب واحد لكلّ شركة) */
export const byOffice = (submittedBy: string | null, companyUser: string | null): boolean => !!submittedBy && submittedBy !== companyUser

/** وثيقة «ديفي الشركة» تتسمّى بمرجع العرض أوّلاً: هكّا نلقاوها للعرض هذا */
export const quoteDocTitle = (quoteRef: string, company: string): string => `${quoteRef} · ${company}`.slice(0, 200)
export const quoteRefOfDoc = (title: string): string => title.split(' · ')[0] ?? ''
