import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CHOICE_UNIT, choiceItemCodes, installationOf, planChoices, unitFits, type ChoiceInput, type LibraryItem } from '@/lib/choice-devis'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * الاختيارات في نفس الديفي (26/11/2026) — مراجعة الكرّاس: «الـmétré والكاتالوج يصبّوا في نفس الديفي …
 * وخلي القطعة المختارة تعوّض مرجع المادة في بندها. بيّن هل التركيب داخل السعر أو في سطر وحده» ·
 * «إذا الحريف زاد جليز لشطر التشطيب، المادة والتركيب يظهروا كل واحد مرّة واحدة». ثمّ كلمته: «باهي كمّل
 * الاختيارات في نفس الديفي».
 */

const read = (file: string) => readFileSync(file, 'utf8')
const migration = readdirSync('supabase/migrations').find((f) => f.endsWith('_choix_devis.sql')) as string
const sql = migration ? read(`supabase/migrations/${migration}`) : ''

const tile = (over: Partial<ChoiceInput> = {}): ChoiceInput => ({
  article_id: 'a-tile',
  ref: 'ART-0001',
  name: 'جليز 60×60',
  company_name: 'مثال',
  category_code: 'revetement-sol',
  quantity_mode: 'area',
  price: 45,
  quantity: 120,
  ...over,
})

const item32: LibraryItem = {
  id: 'w-32',
  code: '3.2',
  work_category_id: 'lot-rev',
  name_ar: 'تركيب الجليز في القاعة',
  name_fr: 'Pose de carrelage au sol',
  unit: 'm2',
  labor_min: 10,
  labor_max: 14,
  labor_rate: null,
  supply_min: 30,
  supply_max: 59,
  supply_rate: null,
  supply_provisional: true,
}

const rules = [
  { code: 'revetement-sol', lot_code: 'revetements', work_item_code: '3.2' },
  { code: 'eclairage', lot_code: 'electricite', work_item_code: null },
]
const lots = [
  { id: 'lot-gros', code: 'structure' },
  { id: 'lot-rev', code: 'revetements' },
  { id: 'lot-elec', code: 'electricite' },
]

describe('القطعة في سطر بندها: المادّة والتركيب كلّ واحد مرّة', () => {
  it('البند في الديفي (من الميتري): القطعة تتزاد فيه بكمّية الميتري، وسلعة المكتبة تتنحّى', () => {
    const plan = planChoices({
      choices: [tile()],
      rules,
      library: [item32],
      lots,
      existing: [{ id: 'line-32', work_item_id: 'w-32', labor_quantity: 102.24 }],
      present: new Set(),
      locale: 'ar',
    })
    expect(plan.create).toEqual([])
    expect(plan.attach).toEqual([
      { lineId: 'line-32', materials: [{ article_id: 'a-tile', label: 'جليز 60×60 — مثال (ART-0001)', unit_code: 'M2', quantity: 102.24, unit_price: 45 }], gap: null },
    ])
    expect(plan.added).toBe(1)
  })

  it('البند موش في الديفي: سطر البند بالتركيب من المكتبة وكمّية الاختيار، والقطعة فيه، بلا سلعة مكتبة', () => {
    const plan = planChoices({ choices: [tile()], rules, library: [item32], lots, existing: [], present: new Set(), locale: 'ar' })
    expect(plan.attach).toEqual([])
    expect(plan.create).toHaveLength(1)
    const line = plan.create[0]
    expect(line).toMatchObject({ work_item_id: 'w-32', work_category_id: 'lot-rev', designation: 'تركيب الجليز في القاعة', labor_unit: 'm2', labor_quantity: 120 })
    expect(line.prices).toEqual({ labor_rate: 12, supply_rate: null, labor_price_status: 'provisional', supply_price_status: 'none' })
    expect(line.materials).toEqual([{ article_id: 'a-tile', label: 'جليز 60×60 — مثال (ART-0001)', unit_code: 'M2', quantity: 120, unit_price: 45 }])
  })

  it('زوز قطع في نفس الصنف: كلّ وحدة بكمّيتها، في نفس سطر التركيب', () => {
    const plan = planChoices({
      choices: [tile(), tile({ article_id: 'a-tile2', ref: 'ART-0002', name: 'جليز 30×30', quantity: 20 })],
      rules,
      library: [item32],
      lots,
      existing: [{ id: 'line-32', work_item_id: 'w-32', labor_quantity: 102.24 }],
      present: new Set(),
      locale: 'ar',
    })
    expect(plan.attach[0].materials.map((m) => m.quantity)).toEqual([120, 20])
    // زوز أنواع: كلّ وحدة بكمّيتها، والفرق مع الميتري يتقال
    expect(plan.attach[0].gap).toEqual({ measured: 102.24, chosen: 140 })
    expect(plan.added).toBe(2)
  })

  it('بالعدد (صحّي): كمّية الحريف موش عدد الميتري، والفرق يتقال', () => {
    const wc = tile({ article_id: 'a-wc', ref: 'ART-0005', name: 'طقم صحّي', category_code: 'sanitaire', quantity_mode: 'count', price: 650, quantity: 3 })
    const item64: LibraryItem = { ...item32, id: 'w-64', code: '6.4', work_category_id: 'lot-san', unit: 'u' }
    const plan = planChoices({
      choices: [wc],
      rules: [...rules, { code: 'sanitaire', lot_code: 'sanitaires', work_item_code: '6.4' }],
      library: [item32, item64],
      lots,
      existing: [{ id: 'line-64', work_item_id: 'w-64', labor_quantity: 6 }],
      present: new Set(),
      locale: 'ar',
    })
    expect(plan.attach).toEqual([
      { lineId: 'line-64', materials: [{ article_id: 'a-wc', label: 'طقم صحّي — مثال (ART-0005)', unit_code: 'U', quantity: 3, unit_price: 650 }], gap: { measured: 6, chosen: 3 } },
    ])
    expect(read('lib/choice-devis-apply.ts')).toContain('t.choiceDevis.gapAction')
  })

  it('صنف بلا بند: سطر لكلّ قطعة في لوط الصنف، بلا تركيب', () => {
    const lamp = tile({ article_id: 'a-lamp', ref: 'ART-0009', name: 'ثريّا', category_code: 'eclairage', quantity_mode: 'count', price: 300, quantity: 4 })
    const plan = planChoices({ choices: [lamp], rules, library: [item32], lots, existing: [], present: new Set(), locale: 'ar' })
    expect(plan.create).toEqual([
      {
        work_item_id: null,
        work_category_id: 'lot-elec',
        designation: 'ثريّا',
        labor_unit: null,
        labor_quantity: null,
        prices: { labor_rate: null, supply_rate: null, labor_price_status: 'none', supply_price_status: 'none' },
        materials: [{ article_id: 'a-lamp', label: 'ثريّا — مثال (ART-0009)', unit_code: 'U', quantity: 4, unit_price: 300 }],
      },
    ])
  })

  it('القطعة الموجودة في الديفي ما تتعاودش', () => {
    const plan = planChoices({ choices: [tile()], rules, library: [item32], lots, existing: [], present: new Set(['a-tile']), locale: 'ar' })
    expect(plan).toEqual({ attach: [], create: [], already: 1, added: 0 })
  })

  it('الوحدات: متر مربّع مع متر مربّع، قطعة مع وحدة', () => {
    expect(unitFits('area', 'm2')).toBe(true)
    expect(unitFits('count', 'u')).toBe(true)
    expect(unitFits('area', 'u')).toBe(false)
    expect(CHOICE_UNIT).toEqual({ area: 'M2', count: 'U', fixed: 'FORFAIT' })
  })

  it('بنود الاختيارات تدخل حتّى برّا الأشغال المطلوبة', () => {
    expect([...choiceItemCodes([tile()], rules)]).toEqual(['3.2'])
    expect([...choiceItemCodes([tile({ category_code: 'eclairage' })], rules)]).toEqual([])
    const action = read('lib/actions/metres.ts')
    expect(action).toContain('inScope(partOf.get(l.work_category_id), scope) || (!!l.work_item_id && choiceItems.has(l.work_item_id))')
  })

  it('التركيب يبان في السطر', () => {
    expect(installationOf({ labor_quantity: 102, labor_rate: 12, materials: [{ price_origin: 'choice' }] })).toBe('included')
    expect(installationOf({ labor_quantity: null, labor_rate: null, materials: [{ price_origin: 'choice' }] })).toBe('separate')
    expect(installationOf({ labor_quantity: 10, labor_rate: 12, materials: [{ price_origin: 'reference' }] })).toBeNull()
    expect(read('components/EstimateParts.tsx')).toContain('id={`item-${item.id}-install`}')
  })
})

describe('الربط والأفعال', () => {
  it('الترحيل: كلّ صنف ببندو، والربط الأوّل', () => {
    expect(sql).toContain('add column work_item_code text references work_items (code) on update cascade on delete set null;')
    for (const [category, code] of [['peinture', '5.1'], ['revetement-sol', '3.2'], ['faience', '3.5'], ['portes', '7.1'], ['fenetres', '8.1'], ['sanitaire', '6.4']]) {
      expect(sql).toContain(`('${category}', '${code}')`)
    }
  })

  it('الميتري ← الديفي يزيد قطع الحريف ويربط «مشروعي» بالديفي', () => {
    const action = read('lib/actions/metres.ts')
    expect(action).toContain('added = (await applyChoices(String(version), sent.choices, locale)).added')
    expect(action).toContain("await sb().from('client_projects').update({ estimate_id: estimate.estimate_id }).eq('id', sent.boardId)")
    expect(action).toContain("${made.added > 0 ? `&choix=${made.added}` : ''}")
  })

  it('زرّ المطلب: يزيد للإصدار المفتوح؛ المصادق عليه يستنّى إصدار جديد', () => {
    const action = read('lib/actions/board-admin.ts')
    expect(action).toContain("if (latest && !isEditable(latest.status)) redirect(`${withFlash(page, 'err', 'choices_frozen')}#choix`)")
    expect(read('app/[locale]/admin/demandes/[id]/page.tsx')).toContain('id="choices-to-devis"')
  })

  it('«كاتالوج الاختيارات»: بند التركيب يتبدّل، ونموذج بلاه ما يمسّوش', () => {
    const action = read('lib/actions/articles.ts')
    expect(action).toContain("const itemTouched = form.has('work_item_code')")
    expect(action).toContain('...(itemTouched ? { work_item_code: itemCode || null } : {}),')
    expect(read('app/[locale]/admin/choix/page.tsx')).toContain('name="work_item_code"')
  })

  it('القراءة من وحدة server-only، والأفعال تنادي عليها', () => {
    expect(read('lib/choice-devis-apply.ts')).toContain("import 'server-only'")
    expect(read('lib/actions/board-admin.ts')).not.toContain('export async function applyChoices')
  })

  it('النصوص باللغتين', () => {
    for (const dict of [ar, fr]) {
      for (const key of ['added', 'add', 'addHint', 'installIncluded', 'installSeparate', 'workItem', 'workItemHint', 'noWorkItem'] as const) {
        expect(dict.choiceDevis[key].length, key).toBeGreaterThan(1)
      }
      expect(dict.err.choices_failed).toBeTruthy()
      expect(dict.err.choices_frozen).toBeTruthy()
      expect(dict.msg.choices_none_new).toBeTruthy()
    }
  })
})
