import 'server-only'
import { cache } from 'react'
import type { ConstructionMethod, MethodDetail, MethodOffering } from '@/lib/construction'
import { sb } from '@/lib/supabase'

const METHOD = 'code, name_ar, name_fr, summary_ar, summary_fr, principle_ar, principle_fr, discount_rate, time_note_ar, time_note_fr, duration_gain_rate, sort, is_active'

const toMethod = (m: ConstructionMethod): ConstructionMethod => ({
  ...m,
  discount_rate: Number(m.discount_rate),
  duration_gain_rate: m.duration_gain_rate === null ? null : Number(m.duration_gain_rate),
})

/** طرق البناء من القاعدة — مرّة واحدة في الطلب. `activeOnly`: ما يُعرض للعموم ويُحسب به. */
export const getConstructionMethods = cache(async (activeOnly = true): Promise<ConstructionMethod[]> => {
  let query = sb().from('construction_methods').select(METHOD).order('sort')
  if (activeOnly) query = query.eq('is_active', true)
  const { data } = await query
  return ((data ?? []) as unknown as ConstructionMethod[]).map(toMethod)
})

/**
 * طريقة بناء بكلّ ما يُعرض عنها للعموم: تاريخها، حدودها الفنّية، ومصنّعوها بوثائقهم وعناصرهم.
 * «العرض» (مصنّع × طريقة × جزء من المبنى) يُعرض متى كان منشوراً: المسودّة لم تكتمل وثائقها.
 */
export async function getMethodDetail(code: string): Promise<MethodDetail | null> {
  const { data: method, error } = await sb().from('construction_methods').select(`${METHOD}, history, constraints`).eq('code', code).eq('is_active', true).maybeSingle()
  // قراءة فشلت ≠ طريقة موش موجودة (أوديت 05/12/2026 العشية): ترمي، وما يتحفظش 404
  if (error) throw new Error(`construction_methods: ${error.code ?? 'read failed'}`)
  if (!method) return null

  const { data: offeringRows } = await sb()
    .from('method_offerings')
    .select('id, element_scope, label_ar, status, method_manufacturers(code, name_ar, name_fr, address, website, governorates(name_ar, name_fr))')
    .eq('method_code', code)
    .eq('status', 'published')
    .order('element_scope')
  const offerings = (offeringRows ?? []) as unknown as (Omit<MethodOffering, 'documents' | 'components' | 'spans' | 'rules' | 'manufacturer'> & { method_manufacturers: MethodOffering['manufacturer'] })[]
  const ids = offerings.map((o) => o.id)

  const [{ data: documents }, { data: components }, { data: spans }, { data: rules }] =
    ids.length === 0
      ? [{ data: [] }, { data: [] }, { data: [] }, { data: [] }]
      : await Promise.all([
          sb().from('method_documents').select('id, offering_id, doc_kind, ref_code, title, version, issued_on, storage_path, source_url').in('offering_id', ids).order('id'),
          sb().from('method_components').select('id, offering_id, ref_fabricant, name_ar, length_mm, width_mm, height_mm, role_ar, is_load_bearing, name_fr, role_fr').in('offering_id', ids).order('sort').order('id'),
          sb().from('method_span_limits').select('id, offering_id, usage_code, usage_ar, load_kn_m2, assembly_code, span_max_m, reinforcement, usage_fr').in('offering_id', ids).order('id'),
          sb().from('method_quantity_rules').select('id, offering_id, rule_key, variant, value, unit_ar, condition_ar, unit_fr, condition_fr').in('offering_id', ids).order('id'),
        ])

  type Owned = { offering_id: number }
  const of = <T extends Owned>(rows: unknown, id: number): T[] => ((rows ?? []) as T[]).filter((r) => r.offering_id === id)
  const raw = method as unknown as ConstructionMethod & { history: unknown; constraints: unknown }
  return {
    method: toMethod(raw),
    history: Array.isArray(raw.history) ? (raw.history as MethodDetail['history']) : [],
    constraints: raw.constraints && typeof raw.constraints === 'object' ? (raw.constraints as MethodDetail['constraints']) : {},
    offerings: offerings.map(({ method_manufacturers, ...o }) => ({
      ...o,
      manufacturer: method_manufacturers ?? null,
      documents: of<MethodOffering['documents'][number] & Owned>(documents, o.id).map((d) => ({ ...d, has_file: !!(d as unknown as { storage_path: string | null }).storage_path })),
      components: of<MethodOffering['components'][number] & Owned>(components, o.id),
      spans: of<MethodOffering['spans'][number] & Owned>(spans, o.id).map((s) => ({ ...s, load_kn_m2: Number(s.load_kn_m2), span_max_m: Number(s.span_max_m) })),
      rules: of<MethodOffering['rules'][number] & Owned>(rules, o.id).map((r) => ({ ...r, value: Number(r.value) })),
    })),
  }
}
