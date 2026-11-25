import type { Metadata, Viewport } from 'next'
import { Alexandria, IBM_Plex_Sans_Arabic } from 'next/font/google'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { BareBack } from '@/components/BackArrow'
import InstallApp from '@/components/InstallApp'
import NavProgress from '@/components/NavProgress'
import PublicOnly from '@/components/PublicOnly'
import SiteFooter from '@/components/SiteFooter'
import UploadLimit from '@/components/UploadLimit'
import { dirOf, getDict, isLocale } from '@/lib/i18n'
import { seoFor } from '@/lib/seo'
import '../globals.css'

/**
 * الخطّان (الأسلوب الأوروبي، 21/11/2026): «Alexandria» للعناوين — هندسي، هادئ، بحروفه اللاتينية
 * والعربية من نفس الرسم؛ و«IBM Plex Sans Arabic» للنصّ والواجهة — واضح في الأرقام والجداول.
 */
const display = Alexandria({
  subsets: ['arabic', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-alexandria',
  display: 'swap',
})
const body = IBM_Plex_Sans_Arabic({
  subsets: ['arabic', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-plex',
  display: 'swap',
})

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  const lang = isLocale(locale) ? locale : 'ar'
  const t = getDict(lang)
  // البحث (25/11/2026): الرابط الأصلي، العربية/الفرنسية، الوصف، صورة المشاركة، وnoindex للفضاءات — lib/seo.ts
  const seo = seoFor(lang, (await headers()).get('x-labina-path'), t)
  return {
    ...seo,
    title: { default: `${t.brand} — ${t.tagline}`, template: `%s — ${t.brand}` },
    description: seo.description ?? t.tagline,
    applicationName: t.brand,
    // مثبَّتاً على شاشة الآيفون: يُفتح بلا شريط المتصفّح، باسمه
    appleWebApp: { capable: true, title: t.brand, statusBarStyle: 'default' },
    // iOS يحوّل أيّ رقم يشبه هاتفاً إلى رابط ويعيد تلوينه: الأثمان والمراجع تبقى كما كُتبت
    formatDetection: { telephone: false, date: false, address: false, email: false },
  }
}

/**
 * `viewportFit: 'cover'`: الصفحة تمتدّ تحت نتوء الآيفون وخطّه السفلي، والأشرطة تبتعد عنهما
 * بـ`env(safe-area-inset-*)` (app/globals.css). التكبير بالإصبعين يبقى مفتوحاً.
 */
export const viewport: Viewport = { themeColor: '#0e3a5b', width: 'device-width', initialScale: 1, viewportFit: 'cover' }

export default async function RootLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()

  return (
    <html lang={locale} dir={dirOf(locale)} className={`${display.variable} ${body.variable}`}>
      <body>
        {/* السرعة (25/11/2026): خيط فوق الشاشة من الضغطة حتّى توصل الصفحة — يقرا العنوان، فيلزمو Suspense وحدو */}
        <Suspense fallback={null}>
          <NavProgress />
        </Suspense>
        {/* «ديما ثمّ فلاش يرجّعني» (24/11/2026): صفحات الدخول بلا رأس، ففلاشها من هنا — ومعه سجلّ الصفحات لكلّ الموقع */}
        <BareBack label={getDict(locale).common.back} />
        {children}
        <UploadLimit message={getDict(locale).notify.uploadTooBig} />
        {/* «ثبّت التطبيق» (25/11/2026): عامل الخدمة، والجاي من الإشهار تتحلّلو الورقة وحدها على التليفون */}
        <InstallApp texts={getDict(locale).install} />
        {/* أسفل الصفحات العمومية: الشركة، الاتّصال، الخصوصية. الفضاءات والدخول بلا أسفل */}
        <PublicOnly>
          <SiteFooter locale={locale} t={getDict(locale)} />
        </PublicOnly>
      </body>
    </html>
  )
}
