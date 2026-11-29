import 'server-only'
import { audit } from '@/lib/audit'
import { choiceLabel } from '@/lib/choice-devis'
import { boardRequestOf, sentChoices } from '@/lib/choice-devis-apply'
import { sb } from '@/lib/supabase'

/**
 * الديفي يتحضّر في جدول «حضّر الديفي» (29/11/2026، صاحب المشروع: «ما تبدل حتى شيء في الانترفاس نتاع الدوفيات»).
 * إصدار مازال يتحضّر (مسوّدة ولّا قيد التحضير) عندو ميتري «خدمة» واحد (metres.version_id): الكمّيات وأسوام البيع فيه،
 * و«ابعث للمصادقة» يعمّر نفس الإصدار. أوّل مرّة يتحلّ، الميتري يتعمل ويبدا بسطور الإصدار (بند المكتبة، كمّيتو وسومو).
 */

type VersionItem = {
  work_item_id: string | null
  designation: string
  labor_quantity: number | null
  sale_rate?: number | null
  note: string | null
  materials: readonly unknown[]
  equipment_quantity: number | null
  transport_cost: number
}

/** ميتري الخدمة متاع الإصدار، كان موجود */
export async function workingMetreOf(versionId: string): Promise<string | null> {
  const { data } = await sb().from('metres').select('id').eq('version_id', versionId).eq('status', 'draft').maybeSingle()
  return (data?.id as string | undefined) ?? null
}

/** يعمل ميتري الخدمة ويعمّرو من سطور الإصدار؛ يرجّع معرّفو (ولّا اللي سبق، كان تعمل في نفس الوقت) */
export async function openWorkingMetre(input: {
  versionId: string
  projectId: string
  title: string
  items: readonly VersionItem[]
  actor: { userId: string; fullName: string }
  locale: 'ar' | 'fr'
}): Promise<string | null> {
  const already = await workingMetreOf(input.versionId)
  if (already) return already
  const title = input.title.trim().length >= 2 ? input.title.trim().slice(0, 160) : 'ديفي'
  const { data, error } = await sb()
    .from('metres')
    .insert({ project_id: input.projectId, title, kind: 'approximatif', version_id: input.versionId, created_by: input.actor.userId })
    .select('id, ref')
    .single()
  if (error || !data) return await workingMetreOf(input.versionId)

  const ids = input.items.map((i) => i.work_item_id).filter((x): x is string => !!x)
  if (ids.length > 0) {
    const { data: library } = await sb().from('work_items').select('id, code, work_category_id, name_ar, name_fr, unit').in('id', ids)
    const byId = new Map(((library ?? []) as { id: string; code: string; work_category_id: string; name_ar: string; name_fr: string; unit: string }[]).map((w) => [w.id, w]))
    const seen = new Set<string>()
    const lines = input.items
      .filter((i) => i.work_item_id && byId.has(i.work_item_id) && !seen.has(i.work_item_id) && seen.add(i.work_item_id))
      .map((i, n) => {
        const w = byId.get(i.work_item_id as string) as { id: string; code: string; work_category_id: string; name_ar: string; name_fr: string; unit: string }
        return {
          metre_id: data.id as string,
          work_item_id: w.id,
          work_category_id: w.work_category_id,
          code: w.code,
          designation: (input.locale === 'fr' ? w.name_fr : w.name_ar).slice(0, 200),
          unit: w.unit,
          quantity: i.labor_quantity,
          sale_rate: i.sale_rate ?? null,
          detail: i.note,
          source: 'mesure',
          sort: (n + 1) * 10,
        }
      })
    if (lines.length > 0) await sb().from('metre_lines').insert(lines)
  }

  // التشطيبات اللي خرجت من الجدول قبل (سطر بسوم بيع، باسم القطعة): ترجع بكمّيتها وسومها للقطعة متاعها
  const pickLines = input.items.filter((i) => !i.work_item_id && i.sale_rate !== null && i.sale_rate !== undefined)
  if (pickLines.length > 0) {
    const requestId = await boardRequestOf(input.projectId)
    const sent = requestId ? await sentChoices(requestId) : null
    const byLabel = new Map((sent?.choices ?? []).map((c) => [choiceLabel(c), c.article_id]))
    const rows = pickLines
      .map((i) => ({ article_id: byLabel.get(i.designation), quantity: i.labor_quantity, sale_rate: i.sale_rate ?? null }))
      .filter((r): r is { article_id: string; quantity: number | null; sale_rate: number | null } => !!r.article_id)
      .map((r) => ({ metre_id: data.id as string, ...r, updated_by: input.actor.userId }))
    if (rows.length > 0) await sb().from('metre_choices').upsert(rows, { onConflict: 'metre_id,article_id' })
  }
  await audit(input.actor, 'metre.create', 'metre', data.id as string, { after: { ref: data.ref, project_id: input.projectId, version: input.versionId, from: 'devis' } })
  return data.id as string
}
