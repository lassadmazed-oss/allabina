import { sendWeeklyReport } from '@/lib/weekly-report'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

/**
 * تقرير الجمعة بالإيميل للمدير العامّ (الـCRM، 25/11/2026) — يناديه Vercel Cron نهار الجمعة العشيّة (vercel.json).
 * نفس الحماية متاع /api/cron/emails: «Bearer» مطابق لـ`CRON_SECRET`، والسرّ ناقص في الإنتاج = مرفوض.
 * رسالة وحدة لكلّ مدير في الأسبوع: كي يتنادى مرّتين، الثانية «duplicate».
 */
export async function GET(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET
  if (!secret && process.env.NODE_ENV === 'production') {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }
  if (secret && request.headers.get('authorization') !== `Bearer ${secret}`) {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }
  const result = await sendWeeklyReport()
  return Response.json(result, { headers: { 'Cache-Control': 'no-store' } })
}
