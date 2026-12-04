import Link from 'next/link'
import PublicHeader from '@/components/PublicHeader'
import Steps from '@/components/Steps'
import { btnPrimary } from '@/components/ui'
import { getSession } from '@/lib/auth'
import { getDict, toLocale } from '@/lib/i18n'
import { pageSeo } from '@/lib/seo'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/comment-ca-marche', t), title: t.site.how }
}

/** «Comment ça marche» (§12.1): نفس الطريق متاع «ابدأ مشروعك» في سبع خطوات، وماذا يُطلب من الحريف ومتى */
export default async function HowItWorksPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const session = await getSession()

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} session={session} path="/comment-ca-marche" />
      <main className="mx-auto max-w-5xl px-4 py-10 sm:py-14">
        <h1 className="display text-3xl font-extrabold text-brand sm:text-4xl">{t.site.how}</h1>
        <p className="mt-2 mb-8 text-ink-soft">{t.site.howLede}</p>

        <Steps t={t} />

        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          <section className="rounded-2xl border border-line bg-surface p-5">
            <h2 className="display text-lg font-bold text-brand">{t.site.howNeed}</h2>
            <p className="mt-1 text-sm leading-7 text-ink-soft">{t.site.howNeedBody}</p>
          </section>
          <section className="rounded-2xl border border-line bg-surface p-5">
            <h2 className="display text-lg font-bold text-brand">{t.site.howForgot}</h2>
            <p className="mt-1 text-sm leading-7 text-ink-soft">{t.site.howForgotBody}</p>
          </section>
        </div>

        <div className="mt-8 flex flex-wrap gap-2">
          {/* مسار واحد (21/11/2026): الكلفة والاختيارات خطوتان داخل «ابدأ مشروعك»؛ والحساب وقت «ابعثلنا» */}
          <Link href={`/${locale}/commencer`} className={btnPrimary}>
            {t.journey.title}
          </Link>
        </div>
      </main>
    </div>
  )
}
