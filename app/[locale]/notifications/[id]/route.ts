import { getSession } from '@/lib/auth'
import { getDict, toLocale } from '@/lib/i18n'
import { notificationLine, type NotificationRow } from '@/lib/notifications'
import { sb } from '@/lib/supabase'

/**
 * فتح إشعار من الجرس (29/11/2026، سيف: «كي ننزل عليها تطلع لي… كلشي تتخبّى»): يتعلّم مقروء، ثمّ يمشي لصفحتو.
 * الإشعار إشعار صاحب الجلسة وحدو (إشعار غيره ← الصفحة الرئيسية، بلا ما يتقال إذا موجود)، والوجهة هي نفس
 * رابط الجرس (`notificationLine` ← `localizedLink`): داخل الموقع برك.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale: raw, id } = await params
  const locale = toLocale(raw)
  // تحويل نسبي (Location: /ar/…): يقعد على نفس العنوان اللي جا منو، مهما كان اسم المضيف وراء الوكيل
  const to = (path: string) => new Response(null, { status: 303, headers: { Location: path, 'Cache-Control': 'no-store' } })
  if (!/^\d{1,15}$/.test(id)) return to(`/${locale}`)

  const session = await getSession()
  if (!session) return to(`/${locale}/connexion`)

  const { data } = await sb()
    .from('notifications')
    .select('id, kind, request_id, payload, link, read_at, seen_at, created_at')
    .eq('id', Number(id))
    .eq('user_id', session.userId)
    .maybeSingle()
  if (!data) return to(`/${locale}`)

  if (!data.read_at) {
    const now = new Date().toISOString()
    await sb().from('notifications').update({ read_at: now, seen_at: data.seen_at ?? now }).eq('id', data.id).eq('user_id', session.userId).is('read_at', null)
  }
  const line = notificationLine(data as NotificationRow, getDict(locale), locale)
  return to(line.href ?? `/${locale}`)
}
