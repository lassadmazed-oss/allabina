/**
 * «ما لقيناهاش» الصغيرة للروابط بامتداد اللي ما عندهاش علاقة بالموقع (/wp-login.php، /.env، /xmlrpc.php…).
 *
 * أوديت 04/12/2026: الروبوات اللي تفتّش على ثغرات كانت تاخذ قشرة Next الفارغة (__next_error__، قريب 266 كيلو)،
 * لأنّ هالروابط ما تمرّش بالـmiddleware (الملفّات مستثناة) فتطيح في [locale] بلغة غالطة. توّا next.config.mjs
 * يبعثها لهنا بعد ما يلوّج في الملفّات الحقيقية (afterFiles): صفحة صغيرة بالعربي والفرنسي، 404، مخبّية ساعة.
 *
 * ما تقرا حتّى شيء (لا جلسة ولا قاعدة)، فما يلزمهاش حارس.
 *
 * بألوان التصميم الجديد (الدفعة 6، 07/12/2026): الورق الدافي، الحبر، علامة اللَّبنة الذهبية والزرّ الكبسولة الصفراء —
 * كلّ شيء في الصفحة (حتّى طلب خطّ ولا تصويرة)، وتقعد تحت الألفين حرف.
 */
export const dynamic = 'force-static'

const PAGE = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>ما لقيناهاش — اللَّبنة</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:'Readex Pro','IBM Plex Sans Arabic',system-ui,sans-serif;background:linear-gradient(#FBF8F2,#F6F1E6);color:#14171A;text-align:center}main{padding:24px}svg{display:block;width:64px;height:64px;margin:0 auto}h1{margin:16px 0 18px;font-size:26px}p{margin:0 0 10px;color:#4B5158}a{display:inline-block;padding:12px 24px;border-radius:999px;background:#F6C324;color:#14171A;font-weight:700;text-decoration:none}p+p a{padding:8px 18px;background:none;box-shadow:inset 0 0 0 1.5px #E4E0D6}</style>
</head>
<body>
<main>
<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M44.86 17A22 22 0 1 0 44.86 31H36.7A14.5 14.5 0 1 1 36.7 17Z" fill="#E8B347"/><circle cx="24" cy="24" r="6.3" fill="#E8B347"/></svg>
<h1>الصفحة هذي ما لقيناهاش</h1>
<p><a href="/ar">ارجع للصفحة الرئيسية</a></p>
<p lang="fr" dir="ltr">Page introuvable · <a href="/fr">Revenir à l’accueil</a></p>
</main>
</body>
</html>
`

export function GET(): Response {
  return new Response(PAGE, {
    status: 404,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
  })
}
