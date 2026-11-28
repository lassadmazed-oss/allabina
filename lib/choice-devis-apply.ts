import 'server-only'
import { getBoardByRequest } from '@/lib/board-queries'
import { planChoices, type CategoryRule, type ChoiceInput, type LibraryItem } from '@/lib/choice-devis'
import { getDict, type Locale } from '@/lib/i18n'
import { sb } from '@/lib/supabase'

/**
 * الاختيارات في نفس الديفي (26/11/2026): يقرا «مشروعي» اللي بعثو الحريف ويحطّ قطعو في إصدار مفتوح —
 * القطعة في سطر بندها (التركيب من المكتبة) ولّا في سطر وحدها. القطع اللي في الديفي من قبل ما تتعاودش.
 */

const LIBRARY = 'id, code, work_category_id, name_ar, name_fr, unit, labor_min, labor_max, labor_rate, supply_min, supply_max, supply_rate, supply_provisional'

/** اختيارات الحريف المبعوثة لمطلب (اللقطة يوم البعث) — فارغة إذا ما بعثش مشروعو */
export async function sentChoices(requestId: string): Promise<{ choices: ChoiceInput[]; boardId: string } | null> {
  const board = await getBoardByRequest(requestId)
  if (!board || board.project.status !== 'sent') return null
  const choices = board.lines
    .filter((l) => l.available)
    .map((l) => ({
      article_id: l.article_id,
      ref: l.ref,
      name: l.name,
      company_name: l.company_name,
      category_code: l.category_code,
      quantity_mode: l.quantity_mode,
      price: Number(l.price),
      quantity: Number(l.quantity),
    }))
  return { choices, boardId: board.project.id }
}

/** المطلب المربوط بالمشروع اللي عندو «مشروعي» مبعوث */
export async function boardRequestOf(projectId: string): Promise<string | null> {
  const { data: requests } = await sb().from('housing_requests').select('id').eq('project_id', projectId).order('created_at')
  const ids = ((requests ?? []) as { id: string }[]).map((r) => r.id)
  if (ids.length === 0) return null
  const { data: boards } = await sb().from('client_projects').select('request_id').in('request_id', ids).eq('status', 'sent')
  return ((boards ?? []) as { request_id: string }[])[0]?.request_id ?? null
}

export async function categoryRules(): Promise<CategoryRule[]> {
  const { data } = await sb().from('choice_categories').select('code, lot_code, work_item_code')
  return (data ?? []) as CategoryRule[]
}

/** يحطّ اختيارات الحريف في الإصدار؛ يرجّع كم قطعة دخلت وكم كانت موجودة */
export async function applyChoices(versionId: string, choices: readonly ChoiceInput[], locale: Locale): Promise<{ added: number; already: number }> {
  if (choices.length === 0) return { added: 0, already: 0 }
  const rules = await categoryRules()
  const codes = [...new Set(rules.map((r) => r.work_item_code).filter((c): c is string => !!c))]
  const [{ data: libraryData }, { data: lotData }, { data: lineData }] = await Promise.all([
    codes.length ? sb().from('work_items').select(LIBRARY).in('code', codes).eq('is_active', true) : Promise.resolve({ data: [] }),
    sb().from('work_categories').select('id, code').eq('is_active', true).order('sort'),
    sb().from('estimate_items').select('id, work_item_id, labor_quantity, sort, note').eq('version_id', versionId),
  ])
  const lines = (lineData ?? []) as { id: string; work_item_id: string | null; labor_quantity: number | null; sort: number; note: string | null }[]
  const { data: present } = lines.length
    ? await sb().from('estimate_item_materials').select('article_id').in('item_id', lines.map((l) => l.id)).not('article_id', 'is', null)
    : { data: [] }

  const plan = planChoices({
    choices,
    rules,
    library: ((libraryData ?? []) as LibraryItem[]).map((w) => ({ ...w })),
    lots: (lotData ?? []) as { id: string; code: string }[],
    existing: lines.map((l) => ({ id: l.id, work_item_id: l.work_item_id, labor_quantity: l.labor_quantity === null ? null : Number(l.labor_quantity) })),
    present: new Set(((present ?? []) as { article_id: string }[]).map((p) => p.article_id)),
    locale,
  })

  const t = getDict(locale)
  const note = t.priceStatus.fromLibrary
  const insertMaterials = async (itemId: string, materials: (typeof plan.create)[number]['materials']) => {
    if (materials.length === 0) return
    const { error } = await sb()
      .from('estimate_item_materials')
      .insert(materials.map((m, i) => ({ item_id: itemId, material_id: null, label: m.label, article_id: m.article_id, unit_code: m.unit_code, quantity: m.quantity, waste_rate: 0, unit_price: m.unit_price, price_origin: 'choice', sort: i })))
    if (error) throw new Error(`choice materials: ${error.message}`)
  }

  for (const a of plan.attach) {
    // القطعة تعوّض سلعة المكتبة في نفس السطر: السلعة تولّي القطع (مادّة «اختيار الحريف»). عدد الحريف موش
    // عدد الميتري: يتكتب في ملاحظة السطر باش التقني يكمّل الباقي ولّا يصلّح الكمّية
    const before = lines.find((l) => l.id === a.lineId)?.note ?? null
    const gap = a.gap ? `${t.choiceDevis.gapChosen} ${a.gap.chosen}، ${t.choiceDevis.gapMeasured} ${a.gap.measured} — ${t.choiceDevis.gapAction}` : null
    const { error } = await sb()
      .from('estimate_items')
      // سوم بيع من البوردرو (28/11/2026) كان فيه السلعة: يتنحّى، والسطر يرجع لليد بسوم المكتبة + القطعة (بلا ما تتحسب السلعة مرّتين)
      .update({ supply_rate: null, supply_price_status: 'none', sale_rate: null, ...(gap ? { note: (before ? `${before} · ${gap}` : gap).slice(0, 1000) } : {}) })
      .eq('id', a.lineId)
    if (error) throw new Error(`choice attach: ${error.message}`)
    await insertMaterials(a.lineId, a.materials)
  }

  let sort = lines.reduce((max, l) => Math.max(max, l.sort ?? 0), 0)
  for (const line of plan.create) {
    sort += 10
    const { data: item, error } = await sb()
      .from('estimate_items')
      .insert({
        version_id: versionId,
        work_category_id: line.work_category_id,
        work_item_id: line.work_item_id,
        designation: line.designation,
        labor_unit: line.labor_unit,
        labor_quantity: line.labor_quantity,
        ...line.prices,
        price_note: line.work_item_id ? note : null,
        sort,
      })
      .select('id')
      .single()
    if (error || !item) throw new Error(`choice line: ${error?.message ?? 'no row'}`)
    await insertMaterials(item.id as string, line.materials)
  }
  return { added: plan.added, already: plan.already }
}
