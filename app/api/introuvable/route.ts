/**
 * «ما لقيناهاش» الصغيرة للروابط بامتداد اللي ما عندهاش علاقة بالموقع (/wp-login.php، /.env، /xmlrpc.php…).
 *
 * أوديت 04/12/2026: الروبوات اللي تفتّش على ثغرات كانت تاخذ قشرة Next الفارغة (__next_error__، قريب 266 كيلو)،
 * لأنّ هالروابط ما تمرّش بالـmiddleware (الملفّات مستثناة) فتطيح في [locale] بلغة غالطة. توّا next.config.mjs
 * يبعثها لهنا بعد ما يلوّج في الملفّات الحقيقية (afterFiles): صفحة صغيرة بالعربي والفرنسي، 404، مخبّية ساعة.
 *
 * ما تقرا حتّى شيء (لا جلسة ولا قاعدة)، فما يلزمهاش حارس.
 */
export const dynamic = 'force-static'

const PAGE = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>ما لقيناهاش — اللَّبنة</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:system-ui,sans-serif;background:#f7f4ee;color:#12313c;text-align:center}main{padding:24px}a{color:#12313c;font-weight:700}p{margin:8px 0}</style>
</head>
<body>
<main>
<p><strong>الصفحة هذي ما لقيناهاش.</strong></p>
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
