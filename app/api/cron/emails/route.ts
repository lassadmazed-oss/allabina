import { timingSafeEqual } from 'node:crypto'
import { runDailyEmails } from '@/lib/emails'
import { sweepPendingUploads } from '@/lib/large-files'
import { flushNotificationEmails } from '@/lib/notify-emails'
import { runDueSocialPosts } from '@/lib/social-publish'
import { runSiteAlerts } from '@/lib/site-alerts'
import { runTrialNotices } from '@/lib/trial-notices'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

function sameBearer(header: string | null, secret: string): boolean {
  const expected = Buffer.from(`Bearer ${secret}`)
  const actual = Buffer.from(header ?? '')
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

/**
 * التذكير اليومي بالإيميل — يناديه Vercel Cron مرّة في اليوم (vercel.json).
 *
 * «الميل يجيه من اللَّبنة» (صاحب المشروع، 19/11/2026): «اشتراكك يقرب من نهايته» و«انتهى» يخرجان
 * بلا يدٍ من الفريق، ثمّ الفريق يتّصل من لوحة المتابعة.
 *
 * الحماية: الطلب بلا «Bearer» مطابق لـ`CRON_SECRET` يُرفض (Vercel يرسله وحده). السرّ ناقص في الإنتاج: يُرفض
 * زادة — العنوان ما يقعدش مفتوح لأيّ واحد (السيكيوريتي، 24/11/2026). على حاسوب التطوير بلا سرّ: مفتوح للتجربة.
 */
export async function GET(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET
  if (!secret && process.env.NODE_ENV === 'production') {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }
  if (secret && !sameBearer(request.headers.get('authorization'), secret)) {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }
  const result = await runDailyEmails()
  // ما بقي في طابور إيميلات الإشعار (21/11/2026): عادةً يُبعث بعد كلّ عملية، وهذا احتياط
  const notifications = await flushNotificationEmails(200)
  // المنشورات المبرمجة اللي جا وقتها وما حلّ حتّى واحد الإدارة (30/11/2026)
  const social = await runDueSocialPosts(5).catch(() => 0)
  // الحضيرة (30/11/2026): نهار البارح بلا تقرير ← الإدارة؛ السبت ← اللي يخلّصو الخدّامة
  const site = await runSiteAlerts().catch(() => ({ missing: 0, payDay: 0 }))
  // الملفّات الكبار اللي طلعت وما تسجّلتش، أقدم من نهار (أوديت 06/12/2026)
  const pending = await sweepPendingUploads().catch(() => ({ removed: 0 }))
  // «التجربة 3 شهور» (14/12/2026): قبل ما توفى بـ15 يوم، جرس للشركة وللعون المسؤول عليها، مرّة لكلّ تجربة
  const trials = await runTrialNotices().catch(() => ({ partners: 0, agents: 0 }))
  return Response.json({ ...result, notifications, social, site, pending, trials }, { headers: { 'Cache-Control': 'no-store' } })
}
