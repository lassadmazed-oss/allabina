import 'server-only'
import { sb } from '@/lib/supabase'

export type FeedbackStatus = 'new' | 'montage' | 'published' | 'archived'

export type CitizenFeedbackRow = {
  id: string
  citizen_id: string
  rating: number
  message: string
  video_path: string | null
  video_mime: string | null
  video_size: number | null
  allow_social: boolean
  status: FeedbackStatus
  created_at: string
  citizen_name?: string
  citizen_phone?: string | null
}

/** تقييمات واقتراحات حريف واحد (فضاء الحريف). يرجّع [] بأمان إن لم تُطبَّق الترحيلة بعد. */
export async function getCitizenFeedback(citizenId: string): Promise<CitizenFeedbackRow[]> {
  try {
    const { data, error } = await sb()
      .from('citizen_feedback')
      .select('id, citizen_id, rating, message, video_path, video_mime, video_size, allow_social, status, created_at')
      .eq('citizen_id', citizenId)
      .order('created_at', { ascending: false })
      .limit(8)
    if (error || !data) return []
    return data as CitizenFeedbackRow[]
  } catch {
    return []
  }
}

/** صندوق وارد «اقتراحي وتجربتي» لفريق المونتاج والإدارة (الأحدث أوّلاً، ما عدا المؤرشف). */
export async function getMontageFeedback(): Promise<CitizenFeedbackRow[]> {
  try {
    const { data, error } = await sb()
      .from('citizen_feedback')
      .select('id, citizen_id, rating, message, video_path, video_mime, video_size, allow_social, status, created_at, citizens(full_name, phone)')
      .neq('status', 'archived')
      .order('created_at', { ascending: false })
      .limit(24)
    if (error || !data) return []
    return (data as unknown as (CitizenFeedbackRow & { citizens: { full_name: string; phone: string | null } | null })[]).map((r) => ({
      id: r.id,
      citizen_id: r.citizen_id,
      rating: r.rating,
      message: r.message,
      video_path: r.video_path,
      video_mime: r.video_mime,
      video_size: r.video_size,
      allow_social: r.allow_social,
      status: r.status,
      created_at: r.created_at,
      citizen_name: r.citizens?.full_name ?? '',
      citizen_phone: r.citizens?.phone ?? null,
    }))
  } catch {
    return []
  }
}
