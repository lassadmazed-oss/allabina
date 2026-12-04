import type { Metadata, Viewport } from 'next'
import { Inter, Noto_Sans_Arabic } from 'next/font/google'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { BareBack } from '@/components/BackArrow'
import InstallApp from '@/components/InstallApp'
import FreshOnResume from '@/components/FreshOnResume'
import NavProgress from '@/components/NavProgress'
import PublicOnly from '@/components/PublicOnly'
import SiteFooter from '@/components/SiteFooter'
import UploadLimit from '@/components/UploadLimit'
import { dirOf, getDict, isLocale } from '@/lib/i18n'
import { ACCOUNT_HINT_SCRIPT } from '@/lib/account-hint'
import { SITE_URL } from '@/lib/seo'
import '../globals.css'

/**
 * الخطّان (التصوّر الثاني، 01/12/2026 — نموذج AL_LABINA_Prototype_V2): «Noto Sans Arabic» للعربية، عناوين ونصّ، بأوزان
 * من 400 لـ 800؛ و«Inter» للفرنسية. نفس الخطّين اللي في النموذج.
 */
const noto = Noto_Sans_Arabic({
  subsets: ['arabic'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-noto',
  display: 'swap',
})
/**
 * Inter ما يتحمّلش مسبّقاً (السرعة 11، 04/12/2026): كان يتحمّل في كلّ صفحة (48 كيلو) والصفحات العربية ما تستعملوش
 * (الحروف اللاتينية والأرقام فيها من Noto). الصفحات الفرنسية تطلبو وحدها كي تلقاه في الـCSS (`html[lang='fr']`).
 */
const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-inter',
  display: 'swap',
  preload: false,
})

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  const lang = isLocale(locale) ? locale : 'ar'
  const t = getDict(lang)
  // البحث: الرابط الأصلي، اللغتين والوصف تعطيهم كلّ صفحة عمومية لروحها (pageSeo في lib/seo.ts)، والفضاءات noindex من
  // التخطيط متاعها. هنا ما نقراوش رؤوس الطلب (الصفحات العمومية المخبّية، 04/12/2026): قبل، المسار كان يجي من رأس
  // يحطّو الـmiddleware، وهذا كان يخلّي كلّ صفحة في الموقع تترسم من جديد لكلّ زائر
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: `${t.brand} — ${t.tagline}`, template: `%s — ${t.brand}` },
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
/** اللغتين تتحضّرو وقت البناء: الصفحات اللي ما تقراش الجلسة تتخبّى وتتبعث جاهزة */
export function generateStaticParams() {
  return [{ locale: 'ar' }, { locale: 'fr' }]
}

export const viewport: Viewport = { themeColor: '#12313c', width: 'device-width', initialScale: 1, viewportFit: 'cover' }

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
    // suppressHydrationWarning: السكريبت اللي تحت يزيد علامة على <html> قبل ما React يركب (lib/account-hint.ts)
    <html lang={locale} dir={dirOf(locale)} className={`${noto.variable} ${inter.variable}`} suppressHydrationWarning>
      <body>
        {/* الصفحات العمومية المخبّية (04/12/2026): اللي عندو حساب ولّا سلّة ما يشوفش «ادخل» يبرق قبل ما يوصل حسابو */}
        <script dangerouslySetInnerHTML={{ __html: ACCOUNT_HINT_SCRIPT }} />
        {/* السرعة (25/11/2026): خيط فوق الشاشة من الضغطة حتّى توصل الصفحة — يقرا العنوان، فيلزمو Suspense وحدو */}
        <Suspense fallback={null}>
          <NavProgress />
        </Suspense>
        {/* «ديما ثمّ فلاش يرجّعني» (24/11/2026): صفحات الدخول بلا رأس، ففلاشها من هنا — ومعه سجلّ الصفحات لكلّ الموقع */}
        <BareBack label={getDict(locale).common.back} />
        {children}
        <UploadLimit message={getDict(locale).notify.uploadTooBig} />
        {/* السرعة 6 (03/12/2026): التطبيق اللي يقعد محلول يرجع للنسخة الجديدة كي ترجعلو بعد غياب */}
        <FreshOnResume build={process.env.VERCEL_DEPLOYMENT_ID ?? ''} />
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
