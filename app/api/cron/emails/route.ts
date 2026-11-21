import { runDailyEmails } from '@/lib/emails'
import { flushNotificationEmails } from '@/lib/notify-emails'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

/**
 * التذكير اليومي بالإيميل — يناديه Vercel Cron مرّة في اليوم (vercel.json).
 *
 * «الميل يجيه من اللَّبنة» (صاحب المشروع، 19/11/2026): «اشتراكك يقرب من نهايته» و«انتهى» يخرجان
 * بلا يدٍ من الفريق، ثمّ الفريق يتّصل من لوحة المتابعة.
 *
 * الحماية: إن كُتب `CRON_SECRET` في البيئة فالطلب بلا «Bearer» مطابق يُرفض (Vercel يرسله وحده).
 * وإن لم يُكتب فالعنوان مفتوح، لكنّه لا يضرّ: يشتغل مرّة في نصف ساعة على الأكثر، وكلّ رسالة
 * تُبعث مرّة واحدة لكلّ حدث. لا شيء يُقرأ من الطلب ولا يُرجَع منه إلّا أعداد.
 */
export async function GET(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET
  if (secret && request.headers.get('authorization') !== `Bearer ${secret}`) {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }
  const result = await runDailyEmails()
  // ما بقي في طابور إيميلات الإشعار (21/11/2026): عادةً يُبعث بعد كلّ عملية، وهذا احتياط
  const notifications = await flushNotificationEmails(200)
  return Response.json({ ...result, notifications }, { headers: { 'Cache-Control': 'no-store' } })
}
