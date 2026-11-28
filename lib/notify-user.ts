import 'server-only'
import { sb } from '@/lib/supabase'

/**
 * إشعارات من العمليات (الدفعة الخامسة من «ديما تجي نوتيفيكاسيون أي حاجة»، 28/11/2026): كي القاعدة ما تعرفش شكون عمل
 * الحاجة (الحقوق)، ولّا كي الحدث يتسجّل قطعة قطعة (صور القصّة وحدة وحدة). الإشعار ما يكسرش العملية.
 */

/** لشخص بعينو */
export async function notifyUser(userId: string, kind: string, payload: Record<string, unknown>, link: string | null): Promise<void> {
  try {
    await sb().from('notifications').insert({ user_id: userId, kind, payload, link })
  } catch {
    // الإشعار ما يكسرش العملية
  }
}

/** لمن عندو صلاحية النوع (طريقو في notification_routes)، بلا اللي عمل الحاجة — notify_staff_except في القاعدة */
export async function notifyStaffExcept(permission: string, kind: string, payload: Record<string, unknown>, link: string, skip: string | null): Promise<void> {
  try {
    await sb().rpc('notify_staff_except', { p_permission: permission, p_kind: kind, p_payload: payload, p_link: link, p_skip1: skip, p_skip2: null })
  } catch {
    // الإشعار ما يكسرش العملية
  }
}

/** نفس الحضيرة في نصف الساعة الأخيرة: إشعار واحد يكفي (الصور تتبعث وحدة وحدة) */
export const STORY_NOTICE_MINUTES = 30

/** صور ولّا فيديو تزادو لقصّة النجاح: لمسؤول المونتاج والنشر، مرّة في نصف ساعة لكلّ حضيرة */
export async function notifyStoryMedia(projectId: string, uploader: string): Promise<void> {
  try {
    const since = new Date(Date.now() - STORY_NOTICE_MINUTES * 60_000).toISOString()
    const { count } = await sb()
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('kind', 'staff.story_media')
      .eq('payload->>project', projectId)
      .gte('created_at', since)
    if ((count ?? 0) > 0) return
    const { data: project } = await sb().from('projects').select('name').eq('id', projectId).maybeSingle()
    await notifyStaffExcept('media.publish', 'staff.story_media', { project: projectId, site: (project?.name as string | undefined) ?? null }, `/admin/montage/${projectId}`, uploader)
  } catch {
    // الإشعار ما يكسرش الرفع
  }
}
