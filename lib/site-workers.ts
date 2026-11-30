import 'server-only'
import { cleanWorkerName, workerKey } from '@/lib/sites'
import { sb } from '@/lib/supabase'

/**
 * خدّامة الحضيرة (30/11/2026، صاحب المشروع: «الشيف هو اللي يزيد الخدامة»، «الأجرة: الشيف يكتبها كي يزيد الخدّام،
 * والإدارة تنجّم تصلّحها»). خدّام بالاسم في كلّ حضيرة: موجود ← يرجع كيما هو (أجرتو متاع القائمة)؛ جديد ← يتزاد
 * بالاختصاص والأجرة اللي كتبهم الشيف. أجرتو 0 والشيف كتب أجرة ← تتعمّر (الإدارة تصلّحها كان لازم).
 */
export type EnsuredWorker = {
  id: string
  name: string
  day_rate: number
  labor_category_id: string | null
}

export async function ensureSiteWorker(projectId: string, rawName: string, trade: { id: string; unit: string }, rate: number, userId: string): Promise<EnsuredWorker | null> {
  const name = cleanWorkerName(rawName)
  if (name.length < 2) return null
  const find = async () => {
    const { data } = await sb().from('site_workers').select('id, name, day_rate, labor_category_id').eq('project_id', projectId).eq('name_key', workerKey(name)).maybeSingle()
    return data
      ? {
          ...(data as EnsuredWorker),
          day_rate: Number((data as EnsuredWorker).day_rate),
        }
      : null
  }
  const found = await find()
  if (found) {
    if (found.day_rate === 0 && rate > 0) {
      await sb()
        .from('site_workers')
        .update({
          day_rate: rate,
          rate_set_by: userId,
          rate_set_at: new Date().toISOString(),
        })
        .eq('id', found.id)
      return { ...found, day_rate: rate }
    }
    if (!found.labor_category_id) await sb().from('site_workers').update({ labor_category_id: trade.id }).eq('id', found.id)
    return found
  }
  const { data, error } = await sb()
    .from('site_workers')
    .insert({
      project_id: projectId,
      name,
      labor_category_id: trade.id,
      unit: trade.unit === 'm2' ? 'm2' : 'jour',
      day_rate: Math.max(0, rate),
      created_by: userId,
    })
    .select('id, name, day_rate, labor_category_id')
    .single()
  // زوز في نفس اللحظة: الثاني يلقى الأوّل
  if (error?.code === '23505') return find()
  if (error || !data) return null
  return {
    ...(data as EnsuredWorker),
    day_rate: Number((data as EnsuredWorker).day_rate),
  }
}
