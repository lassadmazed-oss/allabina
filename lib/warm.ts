import 'server-only'
import { SITE_URL } from '@/lib/seo'
import { runDueSocialPosts } from '@/lib/social-publish'
import { sb } from '@/lib/supabase'

/**
 * رحلة صغيرة للقاعدة كلّ خمس دقايق (app/api/cron/warm، 03/12/2026): الخادم يقعد قايم والاتّصال بالقاعدة محلول،
 * فأوّل ضغطة بعد ما حدّ ما حلّ الموقع ما تستنّاش قرابة ثانيتين ونصف. ما تقرا حتّى سطر: عدد برك، وما يرجعش.
 */
export async function warmUp(): Promise<void> {
  const pages = warmPages()
  await sb().from('roles').select('code', { count: 'exact', head: true })
  // المنشورات المبرمجة اللي جا وقتها (السرعة 6، 03/12/2026): هوني، موش ورا صفحات الإدارة — Meta تاخو حتّى دقيقة
  await runDueSocialPosts().catch((e) => console.error('social due', e))
  await pages
}

/**
 * دالّة الصفحات زادة (السرعة 10، 04/12/2026 — «كمّل شوف شنوّة يثقّل»).
 *
 * Vercel يقسم الموقع لستّة دوال، وكلّ وحدة تبرد وحدها. الـcron هذا يخدم في دالّة /api، فكان يسخّنها هي برك؛ ودالّة
 * الصفحات اللي ما تتخبّاش (الإدارة، فضاء الشريك والحريف، الدخول، الكاتالوج، المحاكي، السلّة) تبرد. قيست على نسخ
 * قديمة بطّالة: أوّل صفحة 1.9–2.5 ث، والثانية 0.3–0.6؛ وبعد أوّل صفحة، صفحة أخرى ما تزيد كان 0.1–0.25 ث أوّل مرّة.
 * فالثقل هو كود رسم الصفحات المشترك (Next وReact)، وصفحة وحدة بلا حساب تكفي باش يتحمّل. نطلبوها كاملة (HTML)
 * وتنقّل (RSC)، كيما يطلبها الزائر، من الموقع الحقيقي (نفس النسخة: الـcron ما يخدم كان على النسخة الحيّة).
 *
 * GET بلا كعكات، والصفحة ما تكتب شيء. في التجربة والمعاينة ما يعمل شي.
 */
export const WARM_PAGES = ['/ar/connexion'] as const
export const WARM_AGENT = 'Mozilla/5.0 (compatible; AlLabinaWarm/1.0)'

export async function warmPages(base: string = process.env.VERCEL_ENV === 'production' ? SITE_URL : ''): Promise<void> {
  if (!base) return
  await Promise.all(
    WARM_PAGES.flatMap((path) => [
      hit(`${base}${path}`, { 'user-agent': WARM_AGENT }),
      hit(`${base}${path}`, { 'user-agent': WARM_AGENT, RSC: '1' }),
    ]),
  )
}

async function hit(url: string, headers: Record<string, string>): Promise<void> {
  try {
    const response = await fetch(url, { headers, cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(15_000) })
    await response.arrayBuffer()
  } catch (e) {
    console.error('warm page', url, String(e))
  }
}
