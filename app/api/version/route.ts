export const dynamic = 'force-dynamic'

/**
 * النسخة اللي في الموقع توّا (السرعة 6، 03/12/2026 — «مازال رزين ياسر»). components/FreshOnResume.tsx يقارنها
 * بالنسخة اللي حلّت الصفحة: التطبيق اللي يقعد محلول على التليفون يرجع للنسخة الجديدة كي ترجعلو.
 *
 * علاش: Vercel يخلّي التليفون مربوط بالنسخة اللي حلّ منها حتّى 12 ساعة (Skew Protection)، ونسخة قديمة ما
 * يسخّنها حتّى حدّ (app/api/cron/warm يسخّن الجديدة برك) — كلّ ضغطة بعد شويّة غياب تستنّى ثواني.
 * هذا الطلب ما فيه حتّى ترويسة نسخة، فيمشي ديما للنسخة الجديدة، ويسخّنها في نفس الوقت. ما يقرا حتّى حاجة.
 *
 * `commit` (النشر التلقائي، 08/12/2026 — scripts/release-ci.mjs): الكود اللي في النشرة، يتحطّ وقت
 * `vercel deploy --env APP_COMMIT=…`. بيه يعرف النشر التلقائي شنوّة اللي منشور، وما ينشرش كود ينقصو منّو حاجة.
 */
export function GET(): Response {
  return Response.json(
    { build: process.env.VERCEL_DEPLOYMENT_ID ?? '', commit: process.env.APP_COMMIT ?? '' },
    { headers: { 'Cache-Control': 'no-store' } }
  )
}
