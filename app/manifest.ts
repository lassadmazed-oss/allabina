import type { MetadataRoute } from 'next'

/**
 * بطاقة التطبيق (/manifest.webmanifest) — «نحبّوها منظّمة من الأوّل، تتقبل عند البلاي ستور والآب
 * ستور» (صاحب المشروع، 19/11/2026).
 *
 * بها يُثبَّت الموقع على شاشة الهاتف ويُفتح بلا شريط المتصفّح، ومنها يأخذ غلاف المتجر (TWA على
 * أندرويد، أو Capacitor) اسمه وألوانه وأيقوناته. الأيقونات تُولَّد كلّها من رسم واحد:
 * `npm run icons` (scripts/make-app-icons.mjs).
 */
// الهويّة الصفراء (05/12/2026): لون التطبيق هو الفحمي متاع الرأس (#1b1f22).
// الشعار النهائي (06/12/2026): الأيقونات صفراء على الفحمي، بأسامي جديدة (`labina-*`) باش الهاتف يبدّل القديمة
export const APP_COLORS = { theme: '#1b1f22', background: '#ffffff' } as const

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/ar',
    name: 'اللَّبنة — AL LABINA',
    short_name: 'اللَّبنة',
    description: 'ابنِ دارك وأنت تعرف كلفتها: محاكي الكلفة، الاختيارات، النماذج، والمعماريون.',
    // العربية هي الافتراضية (middleware.ts)؛ الفرنسية من داخل التطبيق
    start_url: '/ar',
    scope: '/',
    display: 'standalone',
    // بلا `orientation` (06/12/2026، «في التابلات يطلع كيف التليفون، جنبين كحل»): «portrait» كان يقفل
    // التطبيق واقف، فأندرويد يحطّو في شبّاك تليفون بين زوز خطوط كحلة كي التابلات بالعرض. بلاها يدور
    // مع الجهاز كيف المتصفّح، ويحترم قفل الدوران متاع الهاتف. ما تحطّش «any»: كروم يدوّر بيها حتّى
    // كي الدوران مقفول.
    lang: 'ar',
    dir: 'rtl',
    background_color: APP_COLORS.background,
    theme_color: APP_COLORS.theme,
    categories: ['lifestyle', 'business'],
    icons: [
      { src: '/icons/labina-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/labina-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/labina-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
