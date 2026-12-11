import 'server-only'
import { convertTax, scalePrice, type TaxMode } from '@/lib/calc'
import { getConversions } from '@/lib/queries'
import { sb } from '@/lib/supabase'
import { convertQuantity } from '@/lib/units'

/**
 * قراءة إصدار ديفي كاملاً — نفس القراءة لصفحة التحضير ولنسخة الطباعة،
 * فما يُطبع هو ما حُضِّر.
 */

export type VersionRow = {
  id: string
  estimate_id: string
  version_no: number
  status: string
  tax_mode: TaxMode
  vat_rate: number
  indirect_rate: number
  reserve_rate: number
  /** ربح الشركة ٪ (على كلّ السطور) و٪ على قطع اختارها الحريف */
  margin_rate: number
  choice_margin_rate: number
  notes: string | null
  project_snapshot: Record<string, string | number | null> | null
  total_materials: number | null
  total_labor: number | null
  total_equipment: number | null
  total_transport: number | null
  subtotal: number | null
  indirect_amount: number | null
  reserve_amount: number | null
  margin_amount: number | null
  total: number | null
  created_at: string
  submitted_at: string | null
  decided_at: string | null
  decision_note: string | null
  creator: { full_name: string } | null
  decider: { full_name: string } | null
}

export type ProjectRow = {
  id: string
  ref: string
  name: string
  address: string | null
  governorate_code: string
  /** تفاصيل البناء اختيارية (بطاقة المشروع، 24/11/2026): سورٌ لا مساحة مبنية له ولا طوابق */
  built_area_m2: number | null
  floors: number | null
  dwellings: number | null
  status: string
  project_types: { name_ar: string; name_fr: string } | null
  governorates: { name_ar: string; name_fr: string } | null
  finishing_levels: { name_ar: string; name_fr: string } | null
  lead: { full_name: string } | null
}

export type MaterialRow = {
  id: string
  item_id: string
  /** null: قطعة اختارها الحريف من كاتالوج الشركاء — اسمها في `label` */
  material_id: string | null
  label: string | null
  article_id: string | null
  unit_code: string
  quantity: number
  waste_rate: number
  unit_price: number
  price_origin: string
  materials: { ref: string; name_ar: string; name_fr: string } | null
}

export type ItemRow = {
  id: string
  version_id: string
  work_category_id: string
  sort: number
  designation: string
  labor_category_id: string | null
  labor_unit: string | null
  labor_quantity: number | null
  labor_rate: number | null
  /** سوم السلعة لوحدة الشغل */
  supply_rate: number | null
  /** سوم السلعة جاء من سوم «مؤقّت» في المكتبة (من الإنترنت، 26/11/2026) وما تبدّلش بعد */
  supply_provisional: boolean
  /** سوم البيع للوحدة دون أداء من البوردرو (28/11/2026): بلا هامش فوقو */
  sale_rate: number | null
  /** بند المكتبة اللي جا منه السطر («حدّث الأسوام»)، وحالة سوم اليد والسلعة (26/11/2026) */
  work_item_id: string | null
  labor_price_status: string
  supply_price_status: string
  price_note: string | null
  priced_at: string
  equipment_rate_id: string | null
  equipment_label: string | null
  equipment_quantity: number | null
  equipment_rate: number | null
  transport_cost: number
  note: string | null
  labor_categories: { name_ar: string; name_fr: string } | null
  materials: MaterialRow[]
}

/** stage_part: شطر اللوط (الأشغال الكبرى · الثانوية · التشطيبات · الخارج) — 26/11/2026 */
export type Lot = { id: string; code: string; name_ar: string; name_fr: string; sort: number; is_active: boolean; stage_part: string }

export type LoadedVersion = {
  version: VersionRow
  estimate: { id: string; ref: string; title: string; project_id: string }
  project: ProjectRow
  items: ItemRow[]
  lots: Lot[]
  siblings: { id: string; version_no: number; status: string; total: number | null; created_at: string }[]
}

const num = (v: unknown): number => Number(v ?? 0)
const numOrNull = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v))

export async function getLots(): Promise<Lot[]> {
  const { data } = await sb().from('work_categories').select('id, code, name_ar, name_fr, sort, is_active, stage_part').order('sort').order('name_fr')
  return (data ?? []) as Lot[]
}

export async function loadVersion(versionId: string): Promise<LoadedVersion | null> {
  const { data: versionData } = await sb()
    .from('estimate_versions')
    .select(
      '*, creator:users!estimate_versions_created_by_fkey(full_name), decider:users!estimate_versions_decided_by_fkey(full_name), cost_estimates(id, ref, title, project_id)'
    )
    .eq('id', versionId)
    .maybeSingle()
  if (!versionData) return null
  const estimate = versionData.cost_estimates as unknown as LoadedVersion['estimate']

  // السرعة (09/12/2026، تقرير السرعة #7): موادّ الأسطر تتقرا مع الأسطر، بالإصدار (estimate_items!inner) — كانت جولة
  // بعدها بمعرّفات الأسطر. نفس الأعمدة ونفس الترتيب؛ الربط يتنحّى من السطر قبل ما يمشي للصفحة
  const [{ data: projectData }, { data: itemData }, lots, { data: siblingData }, { data: materialData }] = await Promise.all([
    sb()
      .from('projects')
      .select(
        'id, ref, name, address, governorate_code, built_area_m2, floors, dwellings, status, project_types(name_ar, name_fr), governorates(name_ar, name_fr), finishing_levels(name_ar, name_fr), lead:users!projects_technical_lead_id_fkey(full_name)'
      )
      .eq('id', estimate.project_id)
      .maybeSingle(),
    sb()
      .from('estimate_items')
      .select('*, labor_categories(name_ar, name_fr)')
      .eq('version_id', versionId)
      .order('sort')
      .order('created_at'),
    getLots(),
    sb()
      .from('estimate_versions')
      .select('id, version_no, status, total, created_at')
      .eq('estimate_id', estimate.id)
      .order('version_no', { ascending: false }),
    sb()
      .from('estimate_item_materials')
      .select('id, item_id, material_id, label, article_id, unit_code, quantity, waste_rate, unit_price, price_origin, materials(ref, name_ar, name_fr), estimate_items!inner(version_id)')
      .eq('estimate_items.version_id', versionId)
      .order('sort')
      .order('created_at'),
  ])
  if (!projectData) return null

  const rawItems = (itemData ?? []) as Record<string, unknown>[]
  const materials = ((materialData ?? []) as unknown as (MaterialRow & { estimate_items?: unknown })[]).map(({ estimate_items: _join, ...m }) => ({
    ...m,
    quantity: num(m.quantity),
    waste_rate: num(m.waste_rate),
    unit_price: num(m.unit_price),
  }))

  const items: ItemRow[] = rawItems.map((i) => ({
    ...(i as unknown as ItemRow),
    labor_quantity: numOrNull(i.labor_quantity),
    labor_rate: numOrNull(i.labor_rate),
    supply_rate: numOrNull(i.supply_rate),
    supply_provisional: i.supply_provisional === true,
    sale_rate: numOrNull(i.sale_rate),
    equipment_quantity: numOrNull(i.equipment_quantity),
    equipment_rate: numOrNull(i.equipment_rate),
    transport_cost: num(i.transport_cost),
    materials: materials.filter((m) => m.item_id === i.id),
  }))

  const v = versionData as unknown as VersionRow
  const project = projectData as unknown as ProjectRow
  return {
    version: {
      ...v,
      vat_rate: num(v.vat_rate),
      indirect_rate: num(v.indirect_rate),
      reserve_rate: num(v.reserve_rate),
      margin_rate: num(v.margin_rate),
      choice_margin_rate: num(v.choice_margin_rate),
      total_materials: numOrNull(v.total_materials),
      total_labor: numOrNull(v.total_labor),
      total_equipment: numOrNull(v.total_equipment),
      total_transport: numOrNull(v.total_transport),
      subtotal: numOrNull(v.subtotal),
      indirect_amount: numOrNull(v.indirect_amount),
      reserve_amount: numOrNull(v.reserve_amount),
      margin_amount: numOrNull(v.margin_amount),
      total: numOrNull(v.total),
    },
    estimate,
    project: { ...project, built_area_m2: numOrNull(project.built_area_m2) },
    items,
    lots,
    siblings: ((siblingData ?? []) as LoadedVersion['siblings']).map((s) => ({ ...s, total: numOrNull(s.total) })),
  }
}

/**
 * السعر الفردي لسطر مادّة حين لا يكتبه التقني: المرجعي أوّلاً، ثمّ
 * الاسترشادي؛ سعر الولاية يسبق الوطني. وحدة أخرى تُقبل فقط بمعامل مصادَق
 * عليه، وصيغة الأداء تُحوَّل بنسبة الإصدار. ما لا سعر له يرجع null —
 * يُكتب باليد، ولا يُخمَّن.
 */
export async function resolveUnitPrice(args: {
  materialId: string
  unit: string
  governorate: string
  taxMode: TaxMode
  vatRate: number
}): Promise<{ price: number; origin: 'reference' | 'indicative'; refId: string } | null> {
  // العائلة (الـ47 متاع المرجع الشامل) سومها يجمع برشا منتوجات: ما يتعبّاش وحدو، يتختار مرجع تحتها
  // ولّا يتكتب باليد (المراجعة، 26/11/2026: «ما نعرفوش لأيّ واحد»)
  // السرعة (11/12/2026): «عائلة؟» والأسوام يتقراو مع بعضهم (كانوا رحلتين وحدة ورا وحدة)؛ النتيجة هي هي
  const [{ data: material }, { data }, conversions] = await Promise.all([
    sb().from('materials').select('is_family').eq('id', args.materialId).maybeSingle(),
    sb()
      .from('material_prices')
      .select('id, price_type, governorate_code, unit_code, amount, tax_mode, is_reference, status, proposed_at')
      .eq('material_id', args.materialId)
      .eq('status', 'validated')
      .in('price_type', ['verifie', 'indicatif'])
      // سوم «منتهي» (صالح حتّى فات) ما يتعبّاش في الديفي (المرحلة 2، 26/11/2026)
      .or(`valid_to.is.null,valid_to.gte.${new Date().toISOString().slice(0, 10)}`)
      .order('proposed_at', { ascending: false }),
    getConversions(),
  ])
  if (material?.is_family) return null
  type P = { id: string; price_type: string; governorate_code: string | null; unit_code: string; amount: number; tax_mode: TaxMode; is_reference: boolean }
  const rows = ((data ?? []) as P[]).filter(
    (p) => (p.price_type === 'verifie' ? p.is_reference : true) && (p.governorate_code === null || p.governorate_code === args.governorate)
  )

  const rank = (p: P) => (p.price_type === 'verifie' ? 0 : 2) + (p.governorate_code === args.governorate ? 0 : 1)
  for (const p of [...rows].sort((a, b) => rank(a) - rank(b))) {
    // كم من وحدة السعر في واحدة من وحدة السطر
    const factor = convertQuantity(1, args.unit, p.unit_code, conversions, args.materialId)
    if (!factor.ok) continue
    const perUnit = scalePrice(Number(p.amount), factor.value)
    return {
      price: convertTax(perUnit, p.tax_mode, args.taxMode, args.vatRate),
      origin: p.price_type === 'verifie' ? 'reference' : 'indicative',
      refId: p.id,
    }
  }
  return null
}

/** التعريفة الجارية لاختصاص بوحدة شغل: تعريفة الولاية تسبق الوطنية */
export async function currentLaborRate(categoryId: string, unit: string, governorate: string): Promise<number | null> {
  const { data } = await sb()
    .from('labor_rates')
    .select('amount, governorate_code')
    .eq('labor_category_id', categoryId)
    .eq('unit', unit)
    .eq('is_current', true)
  const rows = (data ?? []) as { amount: number; governorate_code: string | null }[]
  const hit = rows.find((r) => r.governorate_code === governorate) ?? rows.find((r) => r.governorate_code === null)
  return hit ? Number(hit.amount) : null
}
