import type { QuantityMode } from '@/lib/choices'
import { libraryPrices, type PricedLine } from '@/lib/price-status'

/**
 * الاختيارات في نفس الديفي (26/11/2026) — دوال صافية.
 *
 * مراجعة صاحب المشروع للكرّاس: «الـmétré والكاتالوج يصبّوا في نفس الديفي … وخلي القطعة المختارة تعوّض
 * مرجع المادة في بندها. بيّن هل التركيب داخل السعر أو في سطر وحده» · «إذا الحريف زاد جليز لشطر التشطيب،
 * المادة والتركيب يظهروا كل واحد مرّة واحدة».
 *
 * كلّ صنف اختيارات يتربط ببند من المكتبة (choice_categories.work_item_code): البند يعطي التركيب (اليد)،
 * والقطعة تولّي «مادّة» في نفس السطر (اختيار الحريف) وتعوّض سلعة المكتبة. صنف بلا بند: سطر وحدو للقطعة،
 * بلا تركيب محسوب. اختيارات الحريف تدخل ديما، حتّى برّا الأشغال المطلوبة: هو اللي طلبها.
 */

/** وحدة القطعة في الديفي حسب صنفها، ووحدة البند اللي تتماشى معاها */
export const CHOICE_UNIT: Record<QuantityMode, string> = { area: 'M2', count: 'U', fixed: 'FORFAIT' }
const ITEM_UNIT: Record<QuantityMode, string> = { area: 'm2', count: 'u', fixed: 'forfait' }

/** القطعة تتماشى مع وحدة البند؟ (متر مربّع مع متر مربّع، وحدة مع وحدة) */
export const unitFits = (mode: QuantityMode, itemUnit: string): boolean => ITEM_UNIT[mode] === itemUnit.toLowerCase()

export type ChoiceInput = {
  article_id: string
  ref: string
  name: string
  company_name: string
  category_code: string
  quantity_mode: QuantityMode
  price: number
  quantity: number
}

export type CategoryRule = { code: string; lot_code: string | null; work_item_code: string | null }

export type LibraryItem = {
  id: string
  code: string
  work_category_id: string
  name_ar: string
  name_fr: string
  unit: string
  labor_min: number | null
  labor_max: number | null
  labor_rate: number | null
  supply_min: number | null
  supply_max: number | null
  supply_rate: number | null
  supply_provisional: boolean
}

export type ExistingLine = { id: string; work_item_id: string | null; labor_quantity: number | null }

export type ChoiceMaterial = { article_id: string; label: string; unit_code: string; quantity: number; unit_price: number }

export type NewLine = {
  work_item_id: string | null
  work_category_id: string
  designation: string
  labor_unit: string | null
  labor_quantity: number | null
  prices: PricedLine
  materials: ChoiceMaterial[]
}

/** كمّية الميتري موش كمّية الحريف (قطع بالعدد): يتقال في السطر باش التقني يكمّل */
export type QuantityGap = { measured: number; chosen: number }

export type ChoicePlan = {
  /** سطور موجودة (من الميتري): القطعة تتزاد «مادّةً» وسلعة المكتبة تتنحّى */
  attach: { lineId: string; materials: ChoiceMaterial[]; gap: QuantityGap | null }[]
  /** سطور جديدة: بند المكتبة بتركيبو والقطعة، ولّا سطر القطعة وحدها */
  create: NewLine[]
  /** قطع موجودة في الديفي من قبل: ما تتعاودش */
  already: number
  /** كم قطعة دخلت */
  added: number
}

const NO_PRICE: PricedLine = { labor_rate: null, supply_rate: null, labor_price_status: 'none', supply_price_status: 'none' }

export const choiceLabel = (c: Pick<ChoiceInput, 'name' | 'company_name' | 'ref'>): string => `${c.name} — ${c.company_name} (${c.ref})`.slice(0, 200)

const material = (c: ChoiceInput, quantity: number): ChoiceMaterial => ({
  article_id: c.article_id,
  label: choiceLabel(c),
  unit_code: CHOICE_UNIT[c.quantity_mode],
  quantity: Math.round(quantity * 1000) / 1000,
  unit_price: c.price,
})

/** بنود المكتبة اللي تطلبها اختيارات الحريف: تدخل للديفي حتّى برّا الأشغال المطلوبة */
export function choiceItemCodes(choices: readonly Pick<ChoiceInput, 'category_code'>[], rules: readonly CategoryRule[]): Set<string> {
  const byCode = new Map(rules.map((r) => [r.code, r.work_item_code]))
  const out = new Set<string>()
  for (const c of choices) {
    const item = byCode.get(c.category_code)
    if (item) out.add(item)
  }
  return out
}

/**
 * من الاختيارات للديفي. صنف مربوط ببند:
 *  - البند في الديفي (من الميتري) ← القطعة تتزاد في نفس السطر. قطعة وحدة بالمتر المربّع (جليز، دهن):
 *    كمّيتها كمّية الميتري (المقيسة). بالعدد (أبواب، صحّي) ولّا أكثر من قطعة: كلّ وحدة بكمّيتها من
 *    «مشروعي» — الميتري يعدّ أنواع مختلفة (6 تجهيزات صحّية موش 6 من نفس القطعة)؛ وكي يختلف العدد يتقال.
 *  - البند موش في الديفي ← سطر البند (التركيب بسوم المكتبة) بكمّية الاختيارات، والقطع فيه.
 * صنف بلا بند ← سطر لكلّ قطعة في لوط الصنف، بلا تركيب.
 */
export function planChoices(input: {
  choices: readonly ChoiceInput[]
  rules: readonly CategoryRule[]
  library: readonly LibraryItem[]
  lots: readonly { id: string; code: string }[]
  existing: readonly ExistingLine[]
  present: ReadonlySet<string>
  locale: 'ar' | 'fr'
}): ChoicePlan {
  const { choices, rules, library, lots, existing, present, locale } = input
  const plan: ChoicePlan = { attach: [], create: [], already: 0, added: 0 }
  const ruleOf = new Map(rules.map((r) => [r.code, r]))
  const itemByCode = new Map(library.map((w) => [w.code, w]))
  const lotByCode = new Map(lots.map((l) => [l.code, l.id]))
  const firstLot = lots[0]?.id

  // بالصنف، بترتيب أوّل ظهور
  const groups = new Map<string, ChoiceInput[]>()
  for (const c of choices) {
    if (present.has(c.article_id)) {
      plan.already++
      continue
    }
    const list = groups.get(c.category_code) ?? []
    list.push(c)
    groups.set(c.category_code, list)
  }

  for (const [category, list] of groups) {
    const rule = ruleOf.get(category)
    const item = rule?.work_item_code ? itemByCode.get(rule.work_item_code) : undefined
    if (item) {
      const line = existing.find((l) => l.work_item_id === item.id)
      // بالمتر المربّع وقطعة وحدة: الكمّية المقيسة في الميتري
      const byArea = list.length === 1 && list[0].quantity_mode === 'area' && unitFits('area', item.unit)
      if (line) {
        const measured = byArea && line.labor_quantity !== null && line.labor_quantity > 0 ? line.labor_quantity : null
        const chosen = Math.round(list.reduce((sum, c) => sum + c.quantity, 0) * 1000) / 1000
        const gap = measured === null && line.labor_quantity !== null && Math.round(line.labor_quantity * 1000) !== Math.round(chosen * 1000) ? { measured: line.labor_quantity, chosen } : null
        plan.attach.push({ lineId: line.id, materials: list.map((c) => material(c, measured ?? c.quantity)), gap })
      } else {
        const quantity = list.reduce((sum, c) => sum + (unitFits(c.quantity_mode, item.unit) ? c.quantity : 0), 0)
        const labor = libraryPrices(item)
        plan.create.push({
          work_item_id: item.id,
          work_category_id: item.work_category_id,
          designation: (locale === 'fr' ? item.name_fr : item.name_ar).slice(0, 200),
          labor_unit: item.unit,
          labor_quantity: quantity > 0 ? Math.round(quantity * 1000) / 1000 : null,
          // التركيب من المكتبة؛ السلعة هي القطع
          prices: quantity > 0 ? { ...labor, supply_rate: null, supply_price_status: 'none' } : NO_PRICE,
          materials: list.map((c) => material(c, c.quantity)),
        })
      }
      plan.added += list.length
      continue
    }
    const lot = (rule?.lot_code ? lotByCode.get(rule.lot_code) : undefined) ?? firstLot
    if (!lot) continue
    for (const c of list) {
      plan.create.push({
        work_item_id: null,
        work_category_id: lot,
        designation: c.name.slice(0, 160),
        labor_unit: null,
        labor_quantity: null,
        prices: NO_PRICE,
        materials: [material(c, c.quantity)],
      })
      plan.added++
    }
  }
  return plan
}

/** التركيب في السطر: يد عاملة محسوبة مع قطعة اختارها الحريف، ولّا القطعة وحدها */
export function installationOf(item: { labor_quantity: number | null; labor_rate: number | null; materials: readonly { price_origin: string }[] }): 'included' | 'separate' | null {
  if (!item.materials.some((m) => m.price_origin === 'choice')) return null
  return item.labor_quantity !== null && item.labor_quantity > 0 && item.labor_rate !== null ? 'included' : 'separate'
}
