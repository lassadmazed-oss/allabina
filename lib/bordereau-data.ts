import 'server-only'
import {
  type BordereauItem,
  type BordereauLine,
  type BordereauRow,
  type BordereauTotals,
  type PickInput,
  type PickOverride,
  type PickRow,
  DEVIS_VAT_RATE,
  bordereauRows,
  bordereauTotals,
  pickRows,
} from '@/lib/bordereau'
import { type CategoryRule, choiceItemCodes } from '@/lib/choice-devis'
import { boardRequestOf, categoryRules, sentChoices } from '@/lib/choice-devis-apply'
import { getLots } from '@/lib/estimates'
import { getBordereauLibrary } from '@/lib/metre-queries'
import { cleanScope, inScope } from '@/lib/price-status'
import { sb } from '@/lib/supabase'

export { DEVIS_VAT_RATE }

/** نسبة الأداء متاع الإدارة (estimate_settings.vat_rate)؛ 19 كي الإعداد غايب */
export async function getVatRate(): Promise<number> {
  const { data } = await sb().from('estimate_settings').select('vat_rate').eq('id', true).maybeSingle()
  const v = Number(data?.vat_rate)
  return data && Number.isFinite(v) ? v : DEVIS_VAT_RATE
}

/** نسبة الأداء متاع ديفي الميتري (الإصدار يحفظها)، وإلّا متاع الإدارة */
async function vatOfMetre(metreId: string): Promise<number> {
  const { data: metre } = await sb().from('metres').select('version_id').eq('id', metreId).maybeSingle()
  if (metre?.version_id) {
    const { data: version } = await sb().from('estimate_versions').select('vat_rate').eq('id', metre.version_id).maybeSingle()
    const v = Number(version?.vat_rate)
    if (version && Number.isFinite(v)) return v
  }
  return getVatRate()
}

export type BordereauData = {
  margin_rate: number
  /** نسبة الأداء: متاع الإصدار كي الجدول مربوط بديفي، وإلّا متاع الإدارة */
  vat_rate: number
  choice_margin_rate: number
  scope: string[] | null
  /** بنود الجدول: الشطر، وزيد عليه البنود اللي تطلبها قطع الحريف (التركيب) — مرتّبين باللوطات */
  items: BordereauItem[]
  lines: Map<string, BordereauLine & { id: string }>
  /** بنود سلعتها في التشطيبات: البارام فيها اليد برك */
  laborOnly: Set<string>
  rows: BordereauRow[]
  /** التشطيبات: قطع الحريف من «مشروعي» */
  picks: PickRow[]
  totals: BordereauTotals
  rules: CategoryRule[]
  board: { requestId: string; boardId: string } | null
}

/**
 * كلّ ما يلزم «حضّر الديفي» (الشاشة والأزرار بنفس الحساب): بنود الشطر بكمّية الميتري وسوم بيعو، والتشطيبات اللي
 * اختارها الحريف في «مشروعي» بكمّيتها وسومها — كيما اختارها ولّا كيما تبدّلت للمشروع هذا (metre_choices).
 */
export async function loadBordereau(metre: { id: string; project_id: string }): Promise<BordereauData> {
  const [library, lots, { data: lineData }, { data: project }, rules, requestId, { data: settings }, { data: overrideData }, vatRate] = await Promise.all([
    getBordereauLibrary(),
    getLots(),
    sb().from('metre_lines').select('id, work_item_id, quantity, sale_rate, detail, source').eq('metre_id', metre.id),
    sb().from('projects').select('work_scope').eq('id', metre.project_id).maybeSingle(),
    categoryRules(),
    boardRequestOf(metre.project_id),
    sb().from('estimate_settings').select('choice_margin_rate').eq('id', true).maybeSingle(),
    sb().from('metre_choices').select('article_id, quantity, sale_rate').eq('metre_id', metre.id),
    vatOfMetre(metre.id),
  ])
  const sent = requestId ? await sentChoices(requestId) : null
  const picks: PickInput[] = sent?.choices ?? []
  const pickCodes = choiceItemCodes(picks, rules)

  const scope = cleanScope(project?.work_scope as string[] | null | undefined)
  const partOf = new Map(lots.map((l) => [l.id, l.stage_part]))
  const lotOrder = new Map(lots.map((l, i) => [l.id, i]))
  const items = scope
    ? library.items
        .map((w, i) => ({ w, i }))
        .filter(({ w }) => inScope(partOf.get(w.work_category_id), scope) || pickCodes.has(w.code))
        .sort((x, y) => (lotOrder.get(x.w.work_category_id) ?? 0) - (lotOrder.get(y.w.work_category_id) ?? 0) || x.i - y.i)
        .map(({ w }) => w)
    : []
  const laborOnly = new Set(items.filter((w) => pickCodes.has(w.code)).map((w) => w.id))

  const lines = new Map<string, BordereauLine & { id: string }>()
  for (const l of (lineData ?? []) as { id: string; work_item_id: string | null; quantity: number | null; sale_rate: number | null; detail: string | null; source: string | null }[]) {
    if (!l.work_item_id) continue
    lines.set(l.work_item_id, { id: l.id, quantity: l.quantity === null ? null : Number(l.quantity), sale_rate: l.sale_rate === null ? null : Number(l.sale_rate), detail: l.detail, source: l.source })
  }

  // الصنف ← كمّية بندو المقيسة (جليز بالمتر المربّع ياخو مساحة الميتري)
  const itemByCode = new Map(library.items.map((w) => [w.code, w.id]))
  const measuredByCategory = new Map<string, number>()
  for (const r of rules) {
    const id = r.work_item_code ? itemByCode.get(r.work_item_code) : undefined
    const q = id ? lines.get(id)?.quantity : null
    if (q !== null && q !== undefined) measuredByCategory.set(r.code, q)
  }
  const overrides = new Map<string, PickOverride>(
    ((overrideData ?? []) as { article_id: string; quantity: number | null; sale_rate: number | null }[]).map((o) => [
      o.article_id,
      { quantity: o.quantity === null ? null : Number(o.quantity), sale_rate: o.sale_rate === null ? null : Number(o.sale_rate) },
    ])
  )
  const choiceMargin = Number(settings?.choice_margin_rate ?? 0)

  const rows = scope ? bordereauRows(items, lines, library.margin_rate, laborOnly) : []
  const pickList = scope ? pickRows(picks, overrides, choiceMargin, measuredByCategory) : []
  return {
    margin_rate: library.margin_rate,
    vat_rate: vatRate,
    choice_margin_rate: choiceMargin,
    scope,
    items,
    lines,
    laborOnly,
    rows,
    picks: pickList,
    totals: bordereauTotals(rows, vatRate, pickList),
    rules,
    board: requestId && sent ? { requestId, boardId: sent.boardId } : null,
  }
}
