import Link from 'next/link'
import PublicHeader from '@/components/PublicHeader'
import StoryCard from '@/components/StoryCard'
import { Empty, btnGold } from '@/components/ui'
import { getDict, toLocale } from '@/lib/i18n'
import { publicStories } from '@/lib/public-cache'
import { pageSeo } from '@/lib/seo'

/**
 * صفحة عمومية مخبّية (04/12/2026، «سرعة الصفحات العمومية»، المرحلة 2): ما تقراش الجلسة ولا الطلب، فتتحضّر مرّة
 * وتتبعث جاهزة؛ تتجدّد كي الإدارة تبدّل (revalidatePublic) وإلّا كلّ خمس دقايق. الحساب يجي في المتصفّح.
 */
export const revalidate = 300

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/realisations', t), title: t.stories.title }
}

/**
 * قصص النجاح — «كلّ بناء نعملوه قصّة نجاح». لا يظهر هنا إلّا ما نشرته الإدارة:
 * العنوان المكتوب للقصّة وصورها المختارة. لا اسم حريف، لا عنوان، لا مبلغ.
 */
export default async function StoriesPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const stories = await publicStories(60)

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} path="/realisations" />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
        <h1 className="display text-2xl font-extrabold text-brand sm:text-3xl">{t.stories.title}</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">{t.stories.lede}</p>

        {stories.length === 0 ? (
          <div className="mt-6">
            <Empty>{t.stories.empty}</Empty>
          </div>
        ) : (
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {stories.map((s) => (
              <StoryCard key={s.project_id} story={s} locale={locale} t={t} />
            ))}
          </div>
        )}

        <section className="mt-10 rounded-2xl bg-brand-deep px-5 py-8 text-center text-white sm:px-8">
          <h2 className="display text-xl font-bold sm:text-2xl">{t.stories.ctaTitle}</h2>
          <p className="mx-auto mt-2 max-w-xl text-sm text-white/80">{t.stories.ctaLede}</p>
          <Link href={`/${locale}/commencer`} className={`${btnGold} mt-5 min-h-12 px-6 text-base`}>
            {t.stories.cta}
          </Link>
        </section>
      </main>
    </div>
  )
}
