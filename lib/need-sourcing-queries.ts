import 'server-only'
import { rankSellers, type Nearness, type Seller, type SourcingLine, type SupplierPrice } from '@/lib/need-lines'
import { tunisToday } from '@/lib/sites'
import { sb } from '@/lib/supabase'

/**
 * طلب السلعة سطور + «شكون يبيع؟» (11/12/2026) — القراءة. الصفحات اللي تنادي من هنا مرّت بباب الحضيرة ولّا بصلاحية
 * الشراءات قبل.
 */

export type CatalogueItem = { id: string; ref: string; name_ar: string; name_fr: string; unit_code: string; is_family: boolean }

/** القائمة اللي يختار منها الشاف: موادّ الكاتالوج المصادق عليها (العائلات ومراجعها) */
export async function needCatalogue(): Promise<CatalogueItem[]> {
  const { data } = await sb().from('materials').select('id, ref, name_ar, name_fr, unit_code, is_family').eq('status', 'validated').order('name_ar').limit(2000)
  return (data ?? []) as CatalogueItem[]
}

export type NeedUnit = { code: string; symbol: string | null; name_ar: string; name_fr: string }
export async function needUnits(): Promise<NeedUnit[]> {
  const { data } = await sb().from('material_units').select('code, symbol, name_ar, name_fr').order('code')
  return (data ?? []) as NeedUnit[]
}

export type NeedLine = { id: string; position: number; material_id: string | null; label: string; quantity: number; unit_code: string | null }
export async function needLines(needId: string): Promise<NeedLine[]> {
  const { data } = await sb().from('site_need_lines').select('id, position, material_id, label, quantity, unit_code').eq('need_id', needId).order('position')
  return ((data ?? []) as NeedLine[]).map((l) => ({ ...l, quantity: Number(l.quantity) }))
}

export type SourcingCompany = { id: string; name: string; governorate: { name_ar: string; name_fr: string } | null; phone: string | null; near: Nearness }
export type Sourcing = {
  governorate: { name_ar: string; name_fr: string } | null
  lines: (NeedLine & { materialIds: string[] })[]
  sellers: (Seller & { company: SourcingCompany })[]
  companies: SourcingCompany[]
}

type SupplierRow = { id: string; company_name: string; phone: string | null; governorate_code: string | null; zones: string[] | null; governorates: { name_ar: string; name_fr: string } | null }

/**
 * «شكون يبيع؟» لطلب فيه سطور: أسوام الشركات المصادق عليها والجارية اليوم على موادّ السطور (العائلة تجيب مراجعها
 * زادة)، والشركات الكلّ مرتّبة بالقرب من الحضيرة: نفس الولاية (المقرّ ولّا فرع)، ثمّ اللي تخدم الجهة، ثمّ الباقي.
 */
export async function needSourcing(projectId: string, lines: NeedLine[]): Promise<Sourcing> {
  const today = tunisToday()
  const picked = [...new Set(lines.map((l) => l.material_id).filter((v): v is string => !!v))]
  const [{ data: project }, { data: supplierData }, { data: children }] = await Promise.all([
    sb().from('projects').select('governorate_code, governorates(name_ar, name_fr)').eq('id', projectId).maybeSingle(),
    sb()
      .from('suppliers')
      .select('id, company_name, phone, governorate_code, zones, governorates!suppliers_governorate_code_fkey(name_ar, name_fr)')
      .eq('status', 'active')
      .is('deleted_at', null)
      .not('trade', 'in', '(architecte,architecteinterieur,banque)')
      .order('company_name')
      .limit(500),
    picked.length > 0 ? sb().from('materials').select('id, parent_id').in('parent_id', picked).eq('status', 'validated') : Promise.resolve({ data: [] as { id: string; parent_id: string }[] }),
  ])
  const gov = (project?.governorate_code as string | null) ?? null
  const suppliers = (supplierData ?? []) as unknown as SupplierRow[]
  const ids = suppliers.map((s) => s.id)

  const [{ data: branches }, { data: zones }] = await Promise.all([
    gov && ids.length > 0 ? sb().from('partner_branches').select('supplier_id').eq('governorate_code', gov).in('supplier_id', ids) : Promise.resolve({ data: [] as { supplier_id: string }[] }),
    gov && ids.length > 0 ? sb().from('supplier_zones').select('supplier_id').eq('governorate_code', gov).in('supplier_id', ids) : Promise.resolve({ data: [] as { supplier_id: string }[] }),
  ])
  const branchHere = new Set((branches ?? []).map((b) => b.supplier_id as string))
  const zoneHere = new Set((zones ?? []).map((z) => z.supplier_id as string))
  const nearOf = (s: SupplierRow): Nearness => (gov && (s.governorate_code === gov || branchHere.has(s.id)) ? 0 : gov && (zoneHere.has(s.id) || (s.zones ?? []).includes(gov)) ? 1 : 2)
  const companies: SourcingCompany[] = suppliers
    .map((s) => ({ id: s.id, name: s.company_name, governorate: s.governorates, phone: s.phone, near: nearOf(s) }))
    .sort((a, b) => a.near - b.near || a.name.localeCompare(b.name, 'ar'))
  const byId = new Map(companies.map((c) => [c.id, c]))

  // العائلة تجيب مراجعها: السوم يكون عادة على المرجع
  const kids = new Map<string, string[]>()
  for (const c of (children ?? []) as { id: string; parent_id: string }[]) kids.set(c.parent_id, [...(kids.get(c.parent_id) ?? []), c.id])
  const withIds = lines.map((l) => ({ ...l, materialIds: l.material_id ? [l.material_id, ...(kids.get(l.material_id) ?? [])] : [] }))
  const allIds = [...new Set(withIds.flatMap((l) => l.materialIds))]

  let prices: SupplierPrice[] = []
  if (allIds.length > 0) {
    const { data } = await sb()
      .from('material_prices')
      .select('supplier_id, material_id, unit_code, amount, transport_included, transport_cost')
      .in('material_id', allIds)
      .eq('price_type', 'fournisseur')
      .eq('status', 'validated')
      .not('supplier_id', 'is', null)
      .lte('valid_from', today)
      .or(`valid_to.is.null,valid_to.gte.${today}`)
      .limit(2000)
    type Row = { supplier_id: string; material_id: string; unit_code: string; amount: number | string; transport_included: boolean | null; transport_cost: number | string | null }
    prices = ((data ?? []) as Row[])
      .filter((r) => byId.has(r.supplier_id))
      .map((r) => ({ supplierId: r.supplier_id, materialId: r.material_id, unit: r.unit_code, unitPrice: Number(r.amount), transport: r.transport_included ? 0 : Number(r.transport_cost ?? 0) }))
  }

  const sourcing: SourcingLine[] = withIds.map((l) => ({ id: l.id, materialIds: l.materialIds, unit: l.unit_code, quantity: l.quantity }))
  const sellers = rankSellers(sourcing, prices, (id) => byId.get(id)?.near ?? 2).map((s) => ({ ...s, company: byId.get(s.supplierId)! }))
  return { governorate: (project?.governorates as unknown as { name_ar: string; name_fr: string } | null) ?? null, lines: withIds, sellers, companies }
}
