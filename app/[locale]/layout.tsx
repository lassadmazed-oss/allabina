import type { Metadata, Viewport } from 'next'
import { IBM_Plex_Sans_Arabic, Readex_Pro } from 'next/font/google'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { BareBack } from '@/components/BackArrow'
import InstallApp from '@/components/InstallApp'
import FreshOnResume from '@/components/FreshOnResume'
import NavProgress from '@/components/NavProgress'
import PublicOnly from '@/components/PublicOnly'
import SiteFooter from '@/components/SiteFooter'
import { publicCardOpen } from '@/lib/public-cache'
import UploadLimit from '@/components/UploadLimit'
import VisitRecorder from '@/components/VisitRecorder'
import { dirOf, getDict, isLocale } from '@/lib/i18n'
import { ACCOUNT_HINT_SCRIPT } from '@/lib/account-hint'
import { IN_APP_SCRIPT } from '@/lib/in-app'
import { SITE_URL } from '@/lib/seo'
import '../globals.css'

/**
 * الخطوط (06/12/2026، التصميم الجديد allabina-desing): «Readex Pro» للعناوين و«IBM Plex Sans Arabic» للنصّ،
 * عربي وفرنسي وأرقام — كيما التصميم بالضبط، وتتحمّل من موقعنا (next/font)، لا من Google. قبل: «Cairo» وحدو
 * (06/12/2026 الصباح). التحميل المسبّق: المجموعة العربية برك (`subsets`)؛ اللاتينية (الأرقام وAL LABINA) تجي وقت
 * تلزم (unicode-range). Readex ملفّ متغيّر الوزن (300 لـ700)، وPlex بالأوزان اللي يستعملها التصميم (400، 500، 600).
 */
const readex = Readex_Pro({
  subsets: ['arabic'],
  variable: '--font-readex',
  display: 'swap',
  weight: 'variable',
})
const plex = IBM_Plex_Sans_Arabic({
  subsets: ['arabic'],
  variable: '--font-plex',
  display: 'swap',
  weight: ['400'],
})
// Speed (10/12/2026, page-weight #2): only the first screen's fonts are preloaded, Readex (titles) and Plex 400 (text):
// 55 KB instead of 125. Plex 500/600 are the SAME family (next/font keeps the name «IBM Plex Sans Arabic»), declared
// apart only so they are not preloaded: the browser fetches them when text uses them (swap), as it does for Latin.
const plexStrong = IBM_Plex_Sans_Arabic({
  subsets: ['arabic'],
  variable: '--font-plex-strong',
  display: 'swap',
  weight: ['500', '600'],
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
 * بـ`env(safe-area-inset-*)` (app/globals.css). التكبير بالإصبعين يبقى مفتوحاً في المتصفّح؛ داخل تطبيق أندرويد
 * يتقفل بـIN_APP_SCRIPT (lib/in-app.ts)، موش هنا.
 */
/** اللغتين تتحضّرو وقت البناء: الصفحات اللي ما تقراش الجلسة تتخبّى وتتبعث جاهزة */
export function generateStaticParams() {
  return [{ locale: 'ar' }, { locale: 'fr' }]
}

// لون المتصفّح = لون التطبيق (app/manifest.ts، الأيقونات، offline.html) — #1b1f22 يقعد حتّى تتعاود الأيقونات بحبر التصميم #14171A
// (نفس الدرجة تقريب؛ التبديل يلزمو أيقونات جديدة واسم CACHE جديد في sw.js وAPK)
export const viewport: Viewport = { themeColor: '#1b1f22', width: 'device-width', initialScale: 1, viewportFit: 'cover' }

export default async function RootLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  // Saif 17/12/2026: «بطاقة اللّبنة» مخبّية حتّى يكثرو الشركاء — رابطها في أسفل الصفحة ما يتعرضش (محفوظة، زرّ في الإدارة)
  const cardOpen = await publicCardOpen()

  return (
    // suppressHydrationWarning: السكريبت اللي تحت يزيد علامة على <html> قبل ما React يركب (lib/account-hint.ts)
    <html lang={locale} dir={dirOf(locale)} className={`${readex.variable} ${plex.variable} ${plexStrong.variable}`} suppressHydrationWarning>
      <body>
        {/* الصفحات العمومية المخبّية (04/12/2026): اللي عندو حساب ولّا سلّة ما يشوفش «ادخل» يبرق قبل ما يوصل حسابو */}
        <script dangerouslySetInnerHTML={{ __html: ACCOUNT_HINT_SCRIPT }} />
        {/* داخل تطبيق أندرويد (ولّا مثبّت): بلا تكبير (lib/in-app.ts) — في المتصفّح التكبير يقعد */}
        <script dangerouslySetInnerHTML={{ __html: IN_APP_SCRIPT }} />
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
        {/* «الإحصائيات» (23/12/2026): الزيارة تتسجّل بعد ما تبان الصفحة، بلا كعكة (lib/visit-client.ts) */}
        <VisitRecorder />
        {/* أسفل الصفحات العمومية: الشركة، الاتّصال، الخصوصية. الفضاءات والدخول بلا أسفل */}
        <PublicOnly>
          <SiteFooter locale={locale} t={getDict(locale)} cardOpen={cardOpen} />
        </PublicOnly>
      </body>
    </html>
  )
}
