import 'server-only'
import { baremePrice, laborBaremePrice } from '@/lib/bordereau'
import { loadBordereau } from '@/lib/bordereau-data'
import { type Ratio, ratioDetail, ratioQuantity } from '@/lib/estimate-ratios'
import { getDict, type Locale } from '@/lib/i18n'
import { sb } from '@/lib/supabase'

/**
 * الديفي التقديري والنهائي في «حضّر الديفي» (29/11/2026، صاحب المشروع: «تجربة الميتري والبوردورو والدوفي والكلهم يكونوا
 * فرد انترفاس … اي مطلب نجمو نرجعو دوفي استيماتيف كيما نجمو نرجعو دوفي فينال»).
 * كلّ ديفي = إصدار + ميتري «خدمة» مربوط بيه (metres.version_id): التقديري kind approximatif، النهائي kind definitif.
 */

type Line = { work_item_id: string; quantity: number | null; sale_rate: number | null; detail: string | null }

/** ديفي جديد للمشروع + ميتري الخدمة متاعو بالسطور المعطاة؛ يرجّع معرّف الميتري */
export async function createWorkingDevis(input: {
  projectId: string
  title: string
  kind: 'approximatif' | 'definitif'
  actorId: string
  locale: Locale
  lines: readonly Line[]
}): Promise<{ metreId: string; versionId: string } | null> {
  const { data: version, error } = await sb().rpc('create_estimate', { p_project: input.projectId, p_title: input.title.slice(0, 160), p_actor: input.actorId })
  if (error || !version) return null
  const { data: metre, error: metreError } = await sb()
    .from('metres')
    .insert({ project_id: input.projectId, title: input.title.slice(0, 160), kind: input.kind, version_id: String(version), created_by: input.actorId })
    .select('id')
    .single()
  if (metreError || !metre) return null
  const ids = input.lines.map((l) => l.work_item_id)
  if (ids.length > 0) {
    const { data: library } = await sb().from('work_items').select('id, code, work_category_id, name_ar, name_fr, unit').in('id', ids)
    const byId = new Map(((library ?? []) as { id: string; code: string; work_category_id: string; name_ar: string; name_fr: string; unit: string }[]).map((w) => [w.id, w]))
    const rows = input.lines
      .filter((l) => byId.has(l.work_item_id))
      .map((l, n) => {
        const w = byId.get(l.work_item_id) as { id: string; code: string; work_category_id: string; name_ar: string; name_fr: string; unit: string }
        return {
          metre_id: metre.id as string,
          work_item_id: w.id,
          work_category_id: w.work_category_id,
          code: w.code,
          designation: (input.locale === 'fr' ? w.name_fr : w.name_ar).slice(0, 200),
          unit: w.unit,
          quantity: l.quantity,
          sale_rate: l.sale_rate,
          detail: l.detail,
          source: input.kind === 'approximatif' ? 'estime' : 'mesure',
          sort: (n + 1) * 10,
        }
      })
    if (rows.length > 0) await sb().from('metre_lines').insert(rows)
  }
  return { metreId: metre.id as string, versionId: String(version) }
}

/** السطور التقديرية: نسبة كلّ بند × مساحة المشروع */
export async function estimativeLines(area: number, locale: Locale): Promise<Line[]> {
  const t = getDict(locale).metres.estimative
  const { data } = await sb().from('estimate_ratios').select('work_item_id, per_m2, fixed, work_items!inner(unit, is_active)').eq('work_items.is_active', true)
  return ((data ?? []) as unknown as { work_item_id: string; per_m2: number | null; fixed: number | null; work_items: { unit: string } }[])
    .map((r) => {
      const ratio: Ratio = { per_m2: r.per_m2 === null ? null : Number(r.per_m2), fixed: r.fixed === null ? null : Number(r.fixed) }
      return { work_item_id: r.work_item_id, quantity: ratioQuantity(ratio, r.work_items.unit, area), sale_rate: null, detail: ratioDetail(ratio, area, t.detailWords) }
    })
    .filter((l) => l.quantity !== null)
}

/** «جيب الأسوام من البارام» للسطور بلا سوم (بند سلعتو في قطعة الحريف ← اليد برك) — يرجّع قدّاش تعمّر */
export async function fillBaremePrices(metre: { id: string; project_id: string }, locale: Locale): Promise<number | 'frozen' | 'error'> {
  const data = await loadBordereau(metre)
  let filled = 0
  const { data: tail } = await sb().from('metre_lines').select('sort').eq('metre_id', metre.id).order('sort', { ascending: false }).limit(1).maybeSingle()
  let sort = ((tail?.sort as number | undefined) ?? 0) + 10
  for (const w of data.items) {
    const line = data.lines.get(w.id)
    if (line && (line.sale_rate !== null || line.quantity === 0)) continue
    const price = data.laborOnly.has(w.id) ? laborBaremePrice(w, data.margin_rate) : baremePrice(w, data.margin_rate)
    if (price === null) continue
    const { error } = line
      ? await sb().from('metre_lines').update({ sale_rate: price }).eq('id', line.id)
      : await sb()
          .from('metre_lines')
          .insert({ metre_id: metre.id, work_item_id: w.id, work_category_id: w.work_category_id, code: w.code, designation: (locale === 'fr' ? w.name_fr : w.name_ar).slice(0, 200), unit: w.unit, quantity: null, sale_rate: price, source: 'mesure', sort: (sort += 10) })
    if (error) return error.message.includes('frozen') ? 'frozen' : 'error'
    filled++
  }
  return filled
}
