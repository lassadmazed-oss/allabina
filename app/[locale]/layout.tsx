import type { Metadata, Viewport } from 'next'
import { Cairo } from 'next/font/google'
import { notFound } from 'next/navigation'
import PublicOnly from '@/components/PublicOnly'
import SiteFooter from '@/components/SiteFooter'
import UploadLimit from '@/components/UploadLimit'
import { dirOf, getDict, isLocale } from '@/lib/i18n'
import '../globals.css'

const cairo = Cairo({
  subsets: ['arabic', 'latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-cairo',
  display: 'swap',
})

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  const t = getDict(isLocale(locale) ? locale : 'ar')
  return {
    title: { default: t.brand, template: `%s — ${t.brand}` },
    description: t.tagline,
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
    <html lang={locale} dir={dirOf(locale)} className={cairo.variable}>
      <body>
        {children}
        <UploadLimit message={getDict(locale).notify.uploadTooBig} />
        {/* أسفل الصفحات العمومية: الشركة، الاتّصال، الخصوصية. الفضاءات والدخول بلا أسفل */}
        <PublicOnly>
          <SiteFooter locale={locale} t={getDict(locale)} />
        </PublicOnly>
      </body>
    </html>
  )
}
