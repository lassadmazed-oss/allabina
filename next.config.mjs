import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * حماية الصفحات في المتصفّح (السيكيوريتي، 24/11/2026). قبلها ما كان يخرج كان HSTS متاع Vercel.
 * - CSP: السكريبتات والصور والخطوط من الموقع وحده (ما فمّا حتّى سكريبت ولا صورة من برّا؛ الخطوط تتحمّل مع
 *   البناء). 'unsafe-inline' للسكريبتات: Next يكتب سكريبتات صغيرة في الصفحة. في التطوير زادة eval وws (HMR).
 *   ما تمسّش /api/files: عارض PDF في Chrome يطيح بـobject-src، والمسار يحطّ حمايته وحدو للصور.
 * - صفحاتنا ما تتحطّش داخل موقع آخر (frame-ancestors + X-Frame-Options).
 * - nosniff، والعنوان الكامل ما يمشيش للمواقع الأخرى (Referrer-Policy)، ولا كاميرا ولا ميكرو ولا موقع.
 */
const dev = process.env.NODE_ENV !== 'production'
// Cloudflare Turnstile (24/11/2026): سكريبتو وإطارو من challenges.cloudflare.com — كان مفتاح الموقع موجود
// وقت البناء وحدو (lib/turnstile-core.ts)
const turnstile = (process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? '').trim() ? ' https://challenges.cloudflare.com' : ''
// فيديو قصّة النجاح (24/11/2026): يطلع مباشرة للتخزين (عنوان رفع موقّع) ويتشاف منّو (رابط موقّع) — أصل Supabase وحدو
const storageOrigin = (() => {
  try {
    return process.env.SUPABASE_URL ? ` ${new URL(process.env.SUPABASE_URL).origin}` : ''
  } catch {
    return ''
  }
})()
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ''}${turnstile}`,
  "style-src 'self' 'unsafe-inline'",
  // خريطة «شركاء اللّبنة» (05/12/2026): مربّعات OpenStreetMap — تصاور برك، بلا سكريبت ولا اتّصال
  "img-src 'self' data: blob: https://tile.openstreetmap.org",
  "font-src 'self' data:",
  `connect-src 'self'${storageOrigin}${dev ? ' ws: wss:' : ''}`,
  `media-src 'self' blob:${storageOrigin}`,
  // «وثائقي» (11/12/2026): ملفّ الحريف (PDF) يتحلّ في نافذة في نفس الصفحة، من نفس الموقع ('self')؛ بلا Turnstile
  // frame-src ما يتكتبش وdefault-src 'self' يقبلو، ومع Turnstile لازم 'self' يتكتب معاه
  ...(turnstile ? [`frame-src 'self'${turnstile}`] : []),
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
  ...(dev ? [] : ['upgrade-insecure-requests']),
].join('; ')

/**
 * السرعة 16 (05/12/2026): الشعار وتصاور الرئيسية وأيقونات التطبيق (public/) كان Vercel يبعثهم «max-age=0»، فكلّ
 * زيارة جديدة تسأل الخادم على كلّ وحدة قبل ما تبينها (رحلة كاملة على 4G). توّا المتصفّح يحفظهم نهار، ومن بعد
 * يوريهم ويثبّت في الخلفية (أسبوع). تصويرة تتبدّل بنفس الاسم تبان للّي زار من قبل في أقصى الحالات بعد نهار.
 * sw.js وoffline.html والـmanifest يقعدو كيما هوما (المتصفّح لازم يشوف عامل الخدمة الجديد).
 * الشعار النهائي (06/12/2026) مرسوم SVG في الصفحة (components/Brand.tsx): مجلّد /brand ما عادش موجود.
 */
/**
 * العروض التجارية للتابلات (06/12/2026، «نحبّ نحلّهم على التابلات … في البراوزر»): ملفّات HTML جاهزة في
 * public/presentations (عرض الحريف، المزوّدين، المعماريين + صفحة الاختيار). الروابط القصيرة تتحوّل للملفّ
 * (قبل الـmiddleware، اللي كان يحوّلها لـ/ar/… ويطيح في 404). العروض تاخذ خطّ Readex Pro من Google:
 * الـCSP متاعها وحدها تسمح بـfonts.googleapis.com وfonts.gstatic.com، وباقي الموقع ما يتبدّلش.
 * noindex: ما تطلعش في Google (موش صفحات الموقع).
 * النسخ العربية (07/12/2026، «create ar vertion»): client-ar، fournisseurs-ar، architectes-ar وصفحة اختيارها
 * index-ar، من اليمين لليسار (deck-rtl.css)؛ allabina.site/presentations/ar ← صفحة الاختيار بالعربي.
 */
export const PRESENTATION_DECKS = ['client', 'fournisseurs', 'architectes', 'client-ar', 'fournisseurs-ar', 'architectes-ar']
const presentationsCsp = csp
  .replace("style-src 'self' 'unsafe-inline'", "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com")
  .replace("font-src 'self' data:", "font-src 'self' data: https://fonts.gstatic.com")

/**
 * السرعة 18 (21/12/2026): صور التصميم (/ds: الأيقونات الثلاثية، صورة الرئيسية، الشريحة) وصور المنزل الاقتصادي كانو
 * «max-age=0, must-revalidate» (ما يتسمّاش في vercel.json): كلّ زيارة يعاود يسأل على كلّ وحدة (304)، أكثر من 30 رحلة
 * في الرئيسية للّي يرجع. توّا كيما /accueil: نهار، ومن بعد يوري ويثبّت في الخلفية.
 */
export const PUBLIC_ASSETS = ['/accueil/:file*', '/icons/:file*', '/ds/:file*', '/maison-eco/:file*']
export const PUBLIC_ASSET_CACHE = 'public, max-age=86400, stale-while-revalidate=604800'

/**
 * الشعار النهائي (06/12/2026): أسامي الأيقونات وصورة المشاركة تبدّلت، والأسامي القديمة مازالت برّا الموقع — هواتف
 * ثبّتت التطبيق بالـmanifest القديم، Google حافظ «/icons/icon-512.png» كشعار الشركة، وروابط تبعثت قبل فيها «/og.jpg».
 * تتحوّل للجديدة (تحويل دائم) في عوض 404: اللي يطلب القديمة ياخذ الشعار الجديد.
 */
export const RETIRED_ASSETS = {
  '/icons/icon-192.png': '/icons/labina-192.png',
  '/icons/icon-512.png': '/icons/labina-512.png',
  '/icons/icon-maskable-512.png': '/icons/labina-maskable-512.png',
  '/og.jpg': '/og-labina.jpg',
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  images: {
    formats: ['image/avif', 'image/webp'],
    minimumCacheTTL: 604800,
  },
  // جذر المشروع هو هذا المجلّد، لا أوّل package-lock يُعثر عليه فوقه
  outputFileTracingRoot: dirname(fileURLToPath(import.meta.url)),
  // بناء تجريبي في مجلّد آخر (NEXT_DIST_DIR=.next-check) لا يكسر خادم التطوير الشغّال
  distDir: process.env.NEXT_DIST_DIR || '.next',
  experimental: {
    // رفع الملفّات يمرّ بالعمليات (server actions): صورة 5 ميغا، وثيقة 8 (lib/files.ts)
    serverActions: { bodySizeLimit: '10mb' },
    // السرعة (25/11/2026): صفحة تحلّت من قلّ من 30 ثانية ترجع فوراً من المتصفّح، بلا ما تتعاود في الخادم. Next يفرّغ
    // الكلّ بعد أيّ عملية، فاللي بدّل حاجة يشوفها في بلاصتها.
    // static (06/12/2026، «كيف موقع ثابت»): الصفحة العمومية المحضّرة قبل الضغطة تقعد خمس دقايق (كانت 30 ثانية) — نفس
    // مدّة تجدّدها في الخادم (revalidate = 300)، فالرجوع والتنقّل بين الصفحات اللي تشافت ولّا تحضّرت فوري.
    staleTimes: { dynamic: 30, static: 300 },
  },
  /**
   * الروابط بامتداد اللي ما تبداش بلغة (/wp-login.php، /.env، /wp-admin/x.php…) — أوديت 04/12/2026.
   * الـmiddleware ما يشوفهاش (الملفّات مستثناة)، فكانت تطيح في [locale] بلغة غالطة وترجّع قشرة Next الفارغة
   * (قريب 266 كيلو لكلّ روبو). afterFiles: الملفّات الحقيقية (public، sitemap.xml، robots.txt، الأيقونات…) تتبعث
   * قبل، وهذا يمسك اللي بقى برك ويبعثو لصفحة 404 صغيرة (app/api/introuvable/route.ts).
   *
   * أوديت 06/12/2026: الروابط اللي فيها دوسي يبدا بنقطة (/.git/config، /.aws/credentials، /ar/.git/HEAD) ما عندهاش
   * امتداد في آخرها، فكانت تتحوّل لـ/ar/… وتاخذ صفحة 404 كاملة (21 كيلو، ما تتخبّاش). توّا نفس الـ404 الصغيرة،
   * والـmiddleware ما يشوفهاش (middleware.ts). /.well-known/security.txt ملفّ حقيقي: يتبعث قبل.
   */
  async rewrites() {
    return {
      afterFiles: [
        { source: '/:path((?!ar/|fr/|api/|_next/).*\\.[a-zA-Z0-9]+)', destination: '/api/introuvable' },
        { source: '/:path((?:.*/)?\\.[^/]+(?:/.*)?)', destination: '/api/introuvable' },
      ],
    }
  },
  /**
   * «/simulateur» بلا نوع ← «ابدأ مشروعك» (السرعة 10، 04/12/2026). الصفحة كانت تعمل التحويل هي (permanentRedirect)، فـ
   * Vercel يرسم الصفحة كاملة باش يحوّل: 0.3–0.8 ث على الموقع لتحويل فارغ. هوني يصير في الحافّة، قبل الدالّة.
   * نفس الشرط متاع الصفحة: ما فمّاش نوع (kind) ولا حتّى معطى قديم (type، area، floors، stage، method). اللي يفلت
   * (kind غالط، معطى فارغ) الصفحة تحوّلو كيف قبل.
   */
  async redirects() {
    return [
      {
        source: '/:locale(ar|fr)/simulateur',
        missing: ['kind', 'type', 'area', 'floors', 'stage', 'method'].map((key) => ({ type: 'query', key })),
        destination: '/:locale/commencer',
        permanent: true,
      },
      // «citoyen» ← «client» (Saif، 17/12/2026: «احنا شركة خاصّة»): الإيميلات والـSMS والإشعارات القديمة والمفضّلات
      // تقعد تخدم. مؤقّت (307) باش رجوع للنسخة القديمة ما يتعطّلش بتحويل محفوظ في المتصفّح
      { source: '/:locale(ar|fr)/citoyen/:path*', destination: '/:locale/client/:path*', permanent: false },
      { source: '/:locale(ar|fr)/admin/citoyens/:path*', destination: '/:locale/admin/clients/:path*', permanent: false },
      { source: '/citoyen/:path*', destination: '/ar/client/:path*', permanent: false },
      ...Object.entries(RETIRED_ASSETS).map(([source, destination]) => ({ source, destination, permanent: true })),
      // العروض التجارية: allabina.site/presentations ← صفحة الاختيار، و/presentations/client… ← العرض
      { source: '/presentations', destination: '/presentations/index.html', permanent: false },
      { source: '/presentations/ar', destination: '/presentations/index-ar.html', permanent: false },
      { source: `/presentations/:deck(${PRESENTATION_DECKS.join('|')})`, destination: '/presentations/:deck.html', permanent: false },
    ]
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
          ...(dev ? [] : [{ key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' }]),
        ],
      },
      { source: '/((?!api/).*)', headers: [{ key: 'Content-Security-Policy', value: csp }] },
      // بعد اللي فوق: Next ياخذ آخر قيمة لنفس الرأس
      {
        source: '/presentations/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: presentationsCsp },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      ...PUBLIC_ASSETS.map((source) => ({ source, headers: [{ key: 'Cache-Control', value: PUBLIC_ASSET_CACHE }] })),
      // تطبيق أندرويد (06/12/2026، lib/in-app.ts): الملفّ يتحمّل (موش يتحلّ)، ودايماً آخر نسخة — نفس الاسم لكلّ نسخة
      {
        source: '/app/:file*',
        headers: [
          { key: 'Content-Type', value: 'application/vnd.android.package-archive' },
          { key: 'Content-Disposition', value: 'attachment; filename="allabina.apk"' },
          { key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' },
          { key: 'X-Robots-Tag', value: 'noindex' },
        ],
      },
      // Chrome وأندرويد يقراو هذا باش يعرفو التطبيق متاع الموقع (بلاه يطلع شريط العنوان فوق الموقع في التطبيق)
      { source: '/.well-known/assetlinks.json', headers: [{ key: 'Content-Type', value: 'application/json' }] },
      // «زيد فيديو» لقصّة النجاح (24/11/2026): الصفحة هذي وحدها تنجم تطلب الكاميرا والميكرو (والمتصفّح يسأل صاحبو)
      {
        source: '/:locale/admin/chantiers/:id/histoire/video',
        headers: [{ key: 'Permissions-Policy', value: 'camera=(self), microphone=(self), geolocation=(), payment=(), usb=()' }],
      },
      // «زيد فيديو» لتقرير اليوم (28/11/2026): نفس الشيء، صفحة الفيديو وحدها
      {
        source: '/:locale/admin/chantiers/:id/rapport/:date/video',
        headers: [{ key: 'Permissions-Policy', value: 'camera=(self), microphone=(self), geolocation=(), payment=(), usb=()' }],
      },
    ]
  },
}

export default nextConfig
