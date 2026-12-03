import { getSession } from '@/lib/auth'
import { getDict, toLocale } from '@/lib/i18n'
import { getMyNotification, markMyNotificationRead, markMyNotificationSeen } from '@/lib/notification-queries'
import { notificationLine } from '@/lib/notifications'

/**
 * فتح إشعار (29/11/2026، سيف: «كي ننزل عليها تطلع لي… كلشي تتخبّى»): يتعلّم مقروء، ثمّ يمشي لصفحتو.
 * الإشعار إشعار صاحب الجلسة وحدو (إشعار غيره ← الصفحة الرئيسية، بلا ما يتقال إذا موجود)، والوجهة هي نفس
 * رابط الجرس (`notificationLine` ← `localizedLink`، والطلب بعينو: `withPreciseLinks`): داخل الموقع برك.
 *
 * 03/12/2026 (صاحب المشروع: «كي ننزل على النوتيفيكاسيون … ما يتحليش»): الجرس ما عادش يمرّ من هنا — يحلّ الصفحة
 * مباشرة (انتقال داخل التطبيق، بلا تحميل الصفحة كاملة) ويعلّم الإشعار مقروء بـPOST. هذا يقعد للروابط القديمة.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale: raw, id } = await params
  const locale = toLocale(raw)
  // تحويل نسبي (Location: /ar/…): يقعد على نفس العنوان اللي جا منو، مهما كان اسم المضيف وراء الوكيل
  const to = (path: string) => new Response(null, { status: 303, headers: { Location: path, 'Cache-Control': 'no-store' } })
  if (!/^\d{1,15}$/.test(id)) return to(`/${locale}`)

  const session = await getSession()
  if (!session) return to(`/${locale}/connexion`)

  const row = await getMyNotification(session.userId, Number(id))
  if (!row) return to(`/${locale}`)
  if (!row.read_at) await markMyNotificationRead(session.userId, row.id)
  const line = notificationLine(row, getDict(locale), locale)
  return to(line.href ?? `/${locale}`)
}

/**
 * من الجرس (03/12/2026): الضغطة ← يتعلّم مقروء، والصفحة تتحلّ في نفس الوقت من المتصفّح؛ النافذة طلعت وحدها
 * (`?as=seen`) ← يتعلّم مشوف برك، ما تطلعش وحدها مرّة أخرى (والرقم يقعد). من نفس الموقع برك (Origin)، إشعار صاحب
 * الجلسة وحدو. الجواب فارغ ديما (204): ما يتقالش إذا الإشعار موجود.
 */
export async function POST(request: Request, { params }: { params: Promise<{ locale: string; id: string }> }) {
  const { id } = await params
  const done = new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } })
  if (!/^\d{1,15}$/.test(id) || !sameOrigin(request)) return done
  const session = await getSession()
  if (!session) return done
  if (new URL(request.url).searchParams.get('as') === 'seen') await markMyNotificationSeen(session.userId, Number(id))
  else await markMyNotificationRead(session.userId, Number(id))
  return done
}

/** الطلب جاي من صفحة في الموقع: Origin هو نفس المضيف (وراء Vercel: x-forwarded-host) */
function sameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin')
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host')
  if (!origin || !host) return false
  try {
    return new URL(origin).host === host
  } catch {
    return false
  }
}
