import { warmUp } from '@/lib/warm'

export const dynamic = 'force-dynamic'

/**
 * الخادم يقعد سخون (السرعة، 03/12/2026 — صاحب المشروع: «الابليكاسيون رزينا ياسر»).
 *
 * سجلّات Vercel: كي ما حدّ يحلّ الموقع شويّة، الخادم يتسكّر، وأوّل ضغطة من بعد تستنّى قرابة ثانيتين ونصف حتّى
 * يقوم (قيست على نسخة تجربة: 2.7 ثانية الأولى، 0.4 اللي بعدها). Vercel Cron يناديه كلّ خمس دقايق (vercel.json):
 * نسخة وحدة تقعد قايمة، والاتّصال بالقاعدة محلول (lib/warm.ts). ما يرجّع حتّى معلومة.
 *
 * الحماية كيما بقيّة الـcron: بلا «Bearer» مطابق لـ`CRON_SECRET` ← 401 (السرّ ناقص في الإنتاج: 401 زادة).
 */
export async function GET(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET
  if (!secret && process.env.NODE_ENV === 'production') {
    return new Response(null, { status: 401 })
  }
  if (secret && request.headers.get('authorization') !== `Bearer ${secret}`) {
    return new Response(null, { status: 401 })
  }
  await warmUp()
  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } })
}
