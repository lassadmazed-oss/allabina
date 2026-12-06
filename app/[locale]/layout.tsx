import type { Metadata, Viewport } from 'next'
import { Cairo } from 'next/font/google'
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
import { IN_APP_SCRIPT } from '@/lib/in-app'
import { SITE_URL } from '@/lib/seo'
import '../globals.css'

/**
 * خطّ واحد للموقع الكلّ (06/12/2026): «Cairo»، الخطّ اللي في ملفّ صاحب المشروع `al_labina (2).html` — قال «اقلب بيها
 * الكتيبة الكل». عناوين ونصّ، عربي وفرنسي وأرقام، من نفس العائلة؛ ملفّ متغيّر الوزن (200 لـ1000)، فكلّ الأوزان من
 * ملفّ واحد لكلّ مجموعة حروف. قبل: «Noto Sans Arabic» للعربية و«Inter» للفرنسية (التصوّر الثاني، 01/12/2026).
 * الزوز مجموعات (العربية واللاتينية) يتحمّلو مسبّقاً: كلّ صفحة عربية فيها أرقام و«AL LABINA».
 */
const cairo = Cairo({
  subsets: ['arabic', 'latin'],
  variable: '--font-cairo',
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

  return (
    // suppressHydrationWarning: السكريبت اللي تحت يزيد علامة على <html> قبل ما React يركب (lib/account-hint.ts)
    <html lang={locale} dir={dirOf(locale)} className={cairo.variable} suppressHydrationWarning>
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
        {/* أسفل الصفحات العمومية: الشركة، الاتّصال، الخصوصية. الفضاءات والدخول بلا أسفل */}
        <PublicOnly>
          <SiteFooter locale={locale} t={getDict(locale)} />
        </PublicOnly>
      </body>
    </html>
  )
}
