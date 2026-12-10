import 'server-only'
import { photoMeta } from '@/lib/photo-meta'
import { readStored } from '@/lib/storage'
import { sb } from '@/lib/supabase'

/**
 * الصور القديمة (قبل U1، المدير 10/12/2026): مقاسها ومغبّشتها، من /api/cron/photo-sizes مرّة في النهار (03:30،
 * vercel.json): حتّى 100 صورة في الطلب، وفي حدود ~40 ثانية (الموقع فيه 96 صورة: يكملو في أوّل ليلة، ومن بعد الطلب
 * يرجع فارغ، فهرس صغير على اللي مازالو في الهجرة). الرفع يعمّر الأعمدة وحدو. الأجدد قبل (هوما اللي في «قصص النجاح»).
 * ملفّ ما يتقراش ياخو blur = '' وما يتعاودش يتجرّب.
 */
export const BACKFILL_BATCH = 100
export const BACKFILL_BUDGET_MS = 40_000

export async function sizeOldPhotos(): Promise<{ sized: number; unreadable: number; more: boolean } | null> {
  const started = Date.now()
  const { data, error } = await sb()
    .from('site_media')
    .select('id, storage_path')
    .eq('kind', 'photo')
    .is('blur', null)
    .not('storage_path', 'is', null)
    .order('created_at', { ascending: false })
    .limit(BACKFILL_BATCH)
  // الأعمدة مازالت ما وصلتش للقاعدة (الكود قبل الهجرة): ما نعملو شيء، والمرّة الجاية نعاودو
  if (error || !data) return null
  let sized = 0
  let unreadable = 0
  for (const row of data) {
    // الوقت كمل (maxDuration 60): الباقي غدوة
    if (Date.now() - started > BACKFILL_BUDGET_MS) return { sized, unreadable, more: true }
    const blob = row.storage_path ? await readStored('site', row.storage_path) : null
    const meta = blob ? await photoMeta(new Uint8Array(await blob.arrayBuffer())) : null
    const { error: failed } = await sb()
      .from('site_media')
      .update(meta ?? { width: null, height: null, blur: '' })
      .eq('id', row.id)
    if (failed) return { sized, unreadable, more: true }
    if (meta) sized += 1
    else unreadable += 1
  }
  return { sized, unreadable, more: data.length === BACKFILL_BATCH }
}
